-- 0050: 26 Aralık haftalık oyunları. Yalnız teslimin en iyi oyun puanı saklanır.
begin;

create table if not exists odev_private.star_scores (
  submission_id uuid primary key references public.submissions(id) on delete cascade,
  best_score smallint not null check (best_score between 0 and 6)
);
alter table odev_private.star_scores enable row level security;
revoke all on table odev_private.star_scores from public, anon, authenticated;

-- Soru metinleri ve seçeneklerin sırası da eşleşmeli. Özel cevap ve açıklama alanlarını katma.
create or replace function odev_private.star_package(g integer, questions jsonb)
returns boolean language sql stable set search_path = pg_catalog as $$
  select case g
    when 3 then 'e553a1acb7544a8c3501c9a2f226296c1a8fe9d801c9d36af061a7df3e01d14a'
    when 4 then '686face5543a866fabc380cc23dbac65361dc47a4475a51b3dab076eb09b9594'
  end = encode(sha256(convert_to(jsonb_agg(jsonb_build_object(
    'id', q->'id', 'type', q->'type', 'text', q->'text', 'options', q->'options') order by o)::text, 'UTF8')), 'hex')
    from jsonb_array_elements(questions) with ordinality x(q, o);
$$;

-- Yalnız hedef pakete geçişte veya paketten çıkışta önceki teslimin hangi sürüme ait
-- olduğunu kaydet. Ödev değiştiğinde teslimleri güncelleme veya kilitleme.
create table if not exists odev_private.star_origins (
  assignment_id uuid not null references public.assignments(id) on delete cascade,
  submission_hash bytea not null,
  matched boolean not null,
  primary key (assignment_id, submission_hash)
);
alter table odev_private.star_origins enable row level security;
revoke all on table odev_private.star_origins from public, anon, authenticated;
create or replace function odev_private.star_record_origins()
returns trigger language plpgsql security definer set search_path = pg_catalog as $$
declare
  was_target boolean := odev_private.star_package(old.grade, old.questions);
begin
  if was_target is distinct from odev_private.star_package(new.grade, new.questions) then
    insert into odev_private.star_origins(assignment_id, submission_hash, matched)
      select old.id, sha256(uuid_send(s.id)), was_target from public.submissions s
      where s.assignment_id = old.id and s.source = 'online' and s.total = 40
      on conflict do nothing;
  end if;
  return null;
end;
$$;
revoke all on function odev_private.star_package(integer,jsonb), odev_private.star_record_origins()
  from public, anon, authenticated;
create or replace trigger assignments_star_origins after update of questions on public.assignments
  for each row when (old.questions is distinct from new.questions
    and (jsonb_array_length(old.questions) = 40 or jsonb_array_length(new.questions) = 40))
  execute function odev_private.star_record_origins();

-- Hem oyuncu hem de sıralamadaki her arkadaş için submit_assignment ile aynı yanıt sınırları.
create or replace function odev_private.star_complete(s public.submissions, questions jsonb)
returns boolean language sql stable set search_path = pg_catalog as $$
  select s.source = 'online' and s.total = 40 and (select count(*) from jsonb_object_keys(s.answers)) = 40
    and jsonb_array_length(s.result_items) = 40
    and not exists (select from odev_private.star_origins o where o.assignment_id = s.assignment_id
                    and o.submission_hash = sha256(uuid_send(s.id)) and not o.matched)
    and not exists (
      select from jsonb_array_elements(questions) with ordinality x(q, o)
      where s.result_items->(o::int - 1)->'id' is distinct from q->'id'
         or s.result_items->(o::int - 1)->'given' is distinct from s.answers->(q->>'id')
         or not exists (select from generate_series(0, jsonb_array_length(q->'options') - 1) i
                        where s.answers->(q->>'id') = to_jsonb(i))
    );
$$;
revoke all on function odev_private.star_complete(public.submissions, jsonb) from public, anon, authenticated;

-- Tekrar kurulum, bakım için ayrıca kapatılmış bir oyun erişimini açmaz.
do $install$
declare
  v_rpc regprocedure := to_regprocedure('public.save_star_round(text,uuid,jsonb)');
  v_enabled boolean := v_rpc is null or has_function_privilege('anon', v_rpc, 'execute');
begin
create or replace function public.save_star_round(p_token text, p_assignment_id uuid, p_picks jsonb)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare
  v_student public.students := odev_private.lock_student(p_token);
  v_set public.assignments;
  v_submission uuid;
  v_sizes integer[];
  v_key integer[];
  v_score integer;
begin
  select * into v_set from public.assignments where id = p_assignment_id
    and class_id = v_student.class_id and grade = v_student.grade for share;
  if not found or clock_timestamp() not between v_set.opens_at and v_set.closes_at then
    raise exception 'SET_KAPALI';
  end if;
  if odev_private.star_package(v_set.grade, v_set.questions) is not true then
    raise exception 'OYUN_YOK';
  end if;
  if v_set.grade = 3 then
    v_sizes := array[3,3,3,3,3,4];
    v_key := array[2,1,0,2,1,0];
  elsif v_set.grade = 4 then
    v_sizes := array[3,4,4,3,4,4];
    v_key := array[1,0,2,1,2,0];
  end if;
  select s.id into v_submission from public.submissions s
    where s.student_id = v_student.id and s.assignment_id = v_set.id
      and odev_private.star_complete(s, v_set.questions) for share;
  if not found then raise exception 'TESLIM_YOK'; end if;

  if jsonb_typeof(p_picks) is distinct from 'array' then raise exception 'CEVAP_GECERSIZ'; end if;
  if jsonb_array_length(p_picks) <> 6 or exists (
    select from jsonb_array_elements(p_picks) with ordinality x(e, o)
    where not exists (select from generate_series(0, v_sizes[o] - 1) i where e = to_jsonb(i))
  ) then raise exception 'CEVAP_GECERSIZ'; end if;
  select count(*) into v_score from jsonb_array_elements(p_picks) with ordinality x(e, o)
    where e = to_jsonb(v_key[o]);

  -- Kilit beklerken çıkış yapılmışsa veya süre dolmuşsa puan yazma.
  perform from public.student_sessions where token = p_token and student_id = v_student.id
    and expires_at > clock_timestamp() for share;
  if not found then raise exception 'OTURUM_YOK'; end if;
  if clock_timestamp() not between v_set.opens_at and v_set.closes_at then raise exception 'SET_KAPALI'; end if;
  insert into odev_private.star_scores as r (submission_id, best_score) values (v_submission, v_score)
    on conflict (submission_id) do update set best_score = excluded.best_score
    where r.best_score < excluded.best_score;

  -- Avatar tohumu yalnız bu teslime özgüdür. Öğrenci ve teslim kimlikleri dönmez.
  return (select jsonb_agg(jsonb_build_object(
      'rank', x.rk, 'score', x.best_score, 'mine', x.id = v_student.id,
      'display_name', x.display_name, 'animal', x.animal,
      'equipped', coalesce((select jsonb_object_agg(i.slot, i.id)
        from jsonb_each(x.equipped) e(slot, item)
        join public.shop_items i on i.slot = e.slot and to_jsonb(i.id) = e.item), '{}'::jsonb),
      'seed', encode(sha256(uuid_send(x.submission_id)), 'hex')
    ) order by x.rk, x.display_name, x.id)
    from (select s.id, s.display_name, s.animal, s.equipped, r.submission_id, r.best_score,
            rank() over (order by r.best_score desc) as rk
          from public.submissions b
          join odev_private.star_scores r on r.submission_id = b.id
          join public.students s on s.id = b.student_id and s.class_id = v_set.class_id and s.grade = v_set.grade
          where b.assignment_id = v_set.id and odev_private.star_complete(b, v_set.questions)) x);
end;
$$;

revoke all on function public.save_star_round(text, uuid, jsonb) from public, anon, authenticated;
  if v_enabled and has_function_privilege('anon', 'public.student_home(text)', 'execute') then
    grant execute on function public.save_star_round(text, uuid, jsonb) to anon;
  end if;
end;
$install$;
notify pgrst, 'reload schema';
commit;
