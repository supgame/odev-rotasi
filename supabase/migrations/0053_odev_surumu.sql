-- 0053: Aynı atamada ilk sürümle çalışanların soru ve seçeneklerini koru.
-- Kurulum tek başına hiçbir ödevi değiştirmez. Cevap anahtarları yalnız öğretmen ve sunucuda.
begin;
set local lock_timeout = '4s';

alter table public.assignments add column if not exists previous_questions jsonb;
create table if not exists odev_private.original_readers (
  assignment_id uuid not null references public.assignments(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  primary key(assignment_id, student_id)
);
alter table odev_private.original_readers enable row level security;
revoke all on odev_private.original_readers from public, anon, authenticated;

-- Öğretmenin tarih/başlık düzenlemesi geçerli. Arşiv yalnız yönetici geçişinde,
-- var olan soruların birebir kopyası olarak oluşturulur. Eski bir açık sekme
-- tarihi kaydederken yeni paketi geri alamaz.
create or replace function odev_private.keep_editions()
returns trigger language plpgsql set search_path = pg_catalog as $$
begin
  if tg_op = 'INSERT' then
    if new.previous_questions is null then return new; end if;
  elsif new.previous_questions is not distinct from old.previous_questions then
    if old.previous_questions is null or
       (new.questions = old.questions and new.grade = old.grade and new.class_id = old.class_id)
    then return new; end if;
  elsif old.previous_questions is null and new.previous_questions = old.questions
        and old.class_id = new.class_id and old.grade = new.grade
        and pg_has_role(current_user, (select relowner from pg_class where oid = tg_relid), 'USAGE') then
    return new;
  end if;
  raise exception 'ODEV_SURUMU_KORUNUYOR';
end;
$$;
revoke all on function odev_private.keep_editions() from public, anon, authenticated;
create or replace trigger assignments_keep_editions before insert or update of previous_questions,questions,grade,class_id
on public.assignments for each row execute function odev_private.keep_editions();

create or replace function odev_private.reader_questions(aid uuid, sid uuid, current_questions jsonb)
returns jsonb language sql stable set search_path = pg_catalog as $$
  select coalesce((select a.previous_questions
    from odev_private.original_readers r join public.assignments a on a.id = r.assignment_id
    where r.assignment_id = aid and r.student_id = sid), current_questions);
$$;
revoke all on function odev_private.reader_questions(uuid,uuid,jsonb) from public, anon, authenticated;

-- Çevrimdışıyken veya açık eski sekmede ilk işaret, geçişten sonra gelebilir.
-- RPC önce öğrenciyi ve atamayı kilitler. Yeni taslak veya teslim varsa eski
-- sekme sürümü değiştiremez. Geçersiz bir yanıt tüm işlemi geri alır.
create or replace function odev_private.write_questions(a public.assignments, sid uuid, changes jsonb)
returns jsonb language plpgsql volatile set search_path = pg_catalog as $$
begin
  if a.previous_questions is null then return a.questions; end if;
  if exists(select from odev_private.original_readers where assignment_id=a.id and student_id=sid)
    then return a.previous_questions; end if;
  if jsonb_typeof(changes)='object' and not exists(
      select from odev_private.homework_drafts where assignment_id=a.id and student_id=sid)
    and not exists(select from public.submissions where assignment_id=a.id and student_id=sid)
  then
    if exists(select from jsonb_array_elements(a.previous_questions) q
              where jsonb_typeof(changes->(q->>'id'))='number') then
      insert into odev_private.original_readers values(a.id,sid);
      return a.previous_questions;
    end if;
  end if;
  -- Eski açık sekme yeni istemcinin hata kodunu henüz tanımıyor.
  -- Güncel taslak varken eski paketin kaydını anlaşılır bir mesajla reddet.
  if exists(select from jsonb_array_elements(a.previous_questions) q where changes ? (q->>'id')) and
      exists(select from odev_private.homework_drafts where assignment_id=a.id and student_id=sid) then
    raise exception 'Ödevin diğer sürümünde kayıtlı cevapların var. Devam etmek için sayfayı yenile.';
  end if;
  return a.questions;
end;
$$;
revoke all on function odev_private.write_questions(public.assignments,uuid,jsonb) from public,anon,authenticated;

-- Mevcut oturum, erişim, süre ve not kurallarını ve fonksiyon izinlerini koru.
-- Tam olarak bir ekleme noktası beklenir. Farklı bir kurulum varsa işlem iptal olur.
do $migration$
declare
  spec record;
  definition text;
begin
  for spec in select * from (values
    ('public.student_home(text)',
      'v_assignment_json := jsonb_build_object(',
      'v_assignment.questions := odev_private.reader_questions(v_assignment.id, v_student_id, v_assignment.questions);
    v_assignment_json := jsonb_build_object('),
    -- Sadece cihazda kalan yanıt varsa eski metni göstermek için. Her iki
    -- sürümde de öğrenciye yalnız açık alanlar döner. Mevcut taslak önceliklidir.
    ('public.student_home(text)',
      'v_result := odev_private.result(v_submission);',
      'v_result := odev_private.result(v_submission);
    elsif v_assignment.previous_questions is not null
       and v_assignment.questions <> v_assignment.previous_questions
       and not exists(select from odev_private.homework_drafts d where d.assignment_id=v_assignment.id and d.student_id=v_student_id)
    then
      v_assignment_json := v_assignment_json || jsonb_build_object(''resume_questions'', (
        select jsonb_agg(jsonb_build_object(''id'', q->''id'', ''type'', q->''type'',
          ''text'', q->''text'', ''options'', q->''options'') order by n)
        from jsonb_array_elements(v_assignment.previous_questions) with ordinality x(q,n)));'),
    ('public.teacher_student_preview(uuid,uuid)',
      'v_open_assignment := jsonb_build_object(',
      'v_assignment.questions := odev_private.reader_questions(v_assignment.id, p_student_id, v_assignment.questions);
    v_open_assignment := jsonb_build_object('),
    ('public.submit_assignment(text,uuid,jsonb)',
      'v_total := jsonb_array_length(v_set.questions);',
      'v_set.questions := odev_private.write_questions(v_set, v_student.id, p_answers);
  v_total := jsonb_array_length(v_set.questions);'),
    ('public.save_homework_progress(text,uuid,jsonb)',
      'select count(*) into v_count from jsonb_object_keys(p_changes);',
      'v_set.questions := odev_private.write_questions(v_set, v_student.id, p_changes);
  select count(*) into v_count from jsonb_object_keys(p_changes);'),
    ('odev_private.star_complete(public.submissions,jsonb)',
      'from jsonb_array_elements(questions) with ordinality',
      'from jsonb_array_elements(odev_private.reader_questions(s.assignment_id, s.student_id, questions)) with ordinality'),
    ('odev_private.prune_drafts_on_assignment()',
      'v_keep := array(',
      'if old.previous_questions is null and new.previous_questions = old.questions then return null; end if;
  v_keep := array('),
    ('odev_private.ice_changed()',
      'target := old.id;',
      'if tg_op = ''UPDATE'' then
      if old.previous_questions is null and new.previous_questions = old.questions
         and old.opens_at = new.opens_at and odev_private.star_package(new.grade, new.questions)
         and odev_private.star_package(old.grade, old.questions) then return null; end if;
    end if;
    target := old.id;')
  ) t(signature, anchor, patched)
  loop
    definition := pg_get_functiondef(spec.signature::regprocedure);
    if strpos(definition, spec.patched) > 0 then continue; end if;
    if cardinality(string_to_array(definition, spec.anchor)) <> 2 then
      raise exception 'BEKLENMEYEN_ISLEV %', spec.signature;
    end if;
    execute replace(definition, spec.anchor, spec.patched);
  end loop;
end;
$migration$;

-- İki sınıfın ilk ve düzeltilmiş tam paketleri. Kısmi eşleşme oyunu açmaz.
create or replace function odev_private.star_package(g integer, questions jsonb)
returns boolean language sql stable set search_path = pg_catalog as $$
  select encode(sha256(convert_to(jsonb_agg(jsonb_build_object(
    'id', q->'id', 'type', q->'type', 'text', q->'text', 'options', q->'options') order by o)::text, 'UTF8')), 'hex')
    = any(case g
       when 3 then array['e553a1acb7544a8c3501c9a2f226296c1a8fe9d801c9d36af061a7df3e01d14a',
                         '476ad77a53c2fdabee8dc8db09fc697253eea1a5cfce08d1664f8cd15b8daf2e']
       when 4 then array['686face5543a866fabc380cc23dbac65361dc47a4475a51b3dab076eb09b9594',
                         '59badfa95070f1814108a557c1d0e9f920ad92749e6317bb59a1cd437261baa4']
      end)
  from jsonb_array_elements(questions) with ordinality x(q, o);
$$;

-- 0052 ile aynı anahtar ve kayıt. 4. sınıfın 4. turu artık dört grafik içeriyor.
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
    v_sizes := array[3,4,4,4,4,4];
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

  -- İstemcinin gönderdiği puanı veya sırayı kabul etme. Yarışma kilidini
  -- son oturum ve zaman kontrollerinden ÖNCE al. En iyi puan değişmese de uygula.
  perform from odev_private.ice_registration where singleton for share;
  if exists (select from odev_private.ice_events where assignment_id = v_set.id) then
    perform odev_private.ice_barrier(true);
    if exists (select from odev_private.ice_events where assignment_id = v_set.id
        and closes_at <= clock_timestamp()) then raise exception 'SET_KAPALI'; end if;
  end if;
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

notify pgrst, 'reload schema';
commit;
