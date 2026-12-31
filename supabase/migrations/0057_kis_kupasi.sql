-- 0057: Kış Rotası Bilgi Kupası. İki ödev açılmadan önce kurulur.
-- Yeniden üretim ve yerel kontrol: scripts/pg-kis-kupasi-test.sh --sync
begin;
set local lock_timeout = '4s';

-- Yalnız bu haftanın geçerli teslimleri. İlk turdan önce puan yoktur.
-- Yıldız, mağaza ve önceki yarışmaların kayıtlarına dokunulmaz.
create table if not exists odev_private.winter_scores (
  submission_id uuid primary key references public.submissions(id) on delete cascade,
  best_score smallint check (best_score between 0 and 6)
);
alter table odev_private.winter_scores enable row level security;
revoke all on odev_private.winter_scores from public, anon, authenticated;

-- Başlık ve tarihler değişebilir. Öğrencinin gördüğü tüm sorular ve seçenek
-- sıraları aynı olmalı. Başka bir ödevin aynı içeriği kullanması yeterli olmaz.
create or replace function odev_private.winter_package(a public.assignments)
returns boolean language sql stable set search_path = pg_catalog as $$
  select a.previous_questions is null and
    encode(sha256(convert_to(jsonb_agg(jsonb_build_array(q->'id', q->'type', q->'text', q->'options')
      order by pos)::text, 'UTF8')), 'hex') =
    case
      when a.grade = 3 and a.id = '0de60031-2026-4dec-a003-000000000040' and jsonb_array_length(a.questions) = 40
        then 'b1588c1366b24e445c41dd392efdc52586a9ef61df763e189ebe3c5edc519d17'
      when a.grade = 4 and a.id = '0de60031-2026-4dec-a004-000000000050' and jsonb_array_length(a.questions) = 50
        then '088c34d695966b1870df1779aa792c929145e903e329f760d92c0db417701d08'
    end
  from jsonb_array_elements(a.questions) with ordinality t(q,pos);
$$;

-- Aynı denetim hem turu kaydeden öğrenciye hem sıralamadaki her teslime uygulanır.
create or replace function odev_private.winter_complete(s public.submissions, questions jsonb)
returns boolean language sql stable set search_path = pg_catalog as $$
  select s.source = 'online' and s.total = jsonb_array_length(questions)
    and s.total = (select count(*) from jsonb_object_keys(s.answers))
    and s.total = jsonb_array_length(s.result_items)
    and s.correct = count(*) filter (where given = q->'answer')
    and bool_and((item->'id' = q->'id' and item->'given' = given
      and item->'answer' = q->'answer' and item->'ok' = to_jsonb(given = q->'answer')
      and exists (select from generate_series(0, jsonb_array_length(q->'options') - 1) i
                  where given = to_jsonb(i))) is true)
  from jsonb_array_elements(questions) with ordinality t(q,pos)
  cross join lateral (select s.answers->(q->>'id') given, s.result_items->(pos::int-1) item) r;
$$;

-- Teslimdeki asıl soru metni sonuçlarda saklanmaz. Yalnız bu iki kimlikte,
-- ödev satırı teslim tarafından kilitliyken paketi doğrula. Sonradan değişen
-- bir metin, başka sorularla tamamlanmış bir teslimi yarışmaya sokamaz.
create or replace function odev_private.winter_entry()
returns trigger language plpgsql security definer set search_path = pg_catalog as $$
begin
  insert into odev_private.winter_scores(submission_id)
    select new.id from public.assignments a
    where a.id = new.assignment_id and odev_private.winter_package(a)
      and odev_private.winter_complete(new, a.questions)
      and exists (select from odev_private.players s where s.id = new.student_id
                  and s.class_id = a.class_id and s.grade = a.grade);
  return null;
end;
$$;
revoke all on function odev_private.winter_package(public.assignments),
  odev_private.winter_complete(public.submissions,jsonb), odev_private.winter_entry()
  from public, anon, authenticated;
create or replace trigger winter_entry after insert on public.submissions
  for each row when (new.source = 'online' and new.assignment_id in
    ('0de60031-2026-4dec-a003-000000000040','0de60031-2026-4dec-a004-000000000050'))
  execute function odev_private.winter_entry();

-- Bakımda kapatılan erişimi tekrar kurulum açmaz.
do $install$
declare
  rpc regprocedure := to_regprocedure('public.save_winter_round(text,uuid,jsonb)');
  enabled boolean := rpc is null or has_function_privilege('anon',rpc,'execute');
begin
create or replace function public.save_winter_round(p_token text, p_assignment_id uuid, p_picks jsonb)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare
  v_student public.students := odev_private.lock_student(p_token);
  v_set public.assignments;
  v_submission uuid;
  v_sizes integer[];
  v_key integer[];
  v_score integer;
begin
  if not exists (select from odev_private.players where id = v_student.id) then
    raise exception 'OTURUM_YOK';
  end if;
  select * into v_set from public.assignments where id = p_assignment_id
    and class_id = v_student.class_id and grade = v_student.grade for share;
  if not found or clock_timestamp() not between v_set.opens_at and v_set.closes_at then
    raise exception 'SET_KAPALI';
  end if;
  if odev_private.winter_package(v_set) is not true then raise exception 'OYUN_YOK'; end if;
  if v_set.grade = 3 then
    v_sizes := array[3,4,3,4,4,4];
    v_key := array[1,2,2,0,2,1];
  elsif v_set.grade = 4 then
    v_sizes := array[4,3,3,4,4,4];
    v_key := array[1,0,2,0,2,1];
  end if;
  select s.id into v_submission from public.submissions s
    join odev_private.winter_scores r on r.submission_id = s.id
    where s.student_id = v_student.id and s.assignment_id = v_set.id
      and odev_private.winter_complete(s, v_set.questions) for share of s for update of r;
  if not found then raise exception 'TESLIM_YOK'; end if;

  if jsonb_typeof(p_picks) is distinct from 'array' then raise exception 'CEVAP_GECERSIZ'; end if;
  if jsonb_array_length(p_picks) <> 6 or exists (
    select from jsonb_array_elements(p_picks) with ordinality x(e, pos)
    where not exists (select from generate_series(0, v_sizes[pos] - 1) i where e = to_jsonb(i))
  ) then raise exception 'CEVAP_GECERSIZ'; end if;
  select count(*) into v_score from jsonb_array_elements(p_picks) with ordinality x(e, pos)
    where e = to_jsonb(v_key[pos]);

  -- Kilit beklerken oturum sona ermiş veya tarih geçmiş olabilir.
  perform from public.student_sessions where token = p_token and student_id = v_student.id
    and expires_at > clock_timestamp() for share;
  if not found then raise exception 'OTURUM_YOK'; end if;
  if clock_timestamp() not between v_set.opens_at and v_set.closes_at then raise exception 'SET_KAPALI'; end if;
  update odev_private.winter_scores set best_score = v_score
    where submission_id = v_submission and (best_score is null or best_score < v_score);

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
          join odev_private.winter_scores r on r.submission_id = b.id and r.best_score is not null
          join odev_private.players s on s.id = b.student_id and s.class_id = v_set.class_id and s.grade = v_set.grade
          where b.assignment_id = v_set.id and odev_private.winter_complete(b, v_set.questions)) x);
end;
$$;
revoke all on function public.save_winter_round(text,uuid,jsonb) from public, anon, authenticated;
if enabled and has_function_privilege('anon','public.student_home(text)','execute') then
  grant execute on function public.save_winter_round(text,uuid,jsonb) to anon;
end if;
end;
$install$;
notify pgrst, 'reload schema';
commit;
