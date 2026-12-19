-- 0043: Ödev ilerlemesi (taslak cevaplar). Yalnız ekleme yapar; eski tablo, fonksiyon ve yetkiler değişmez.
-- Taslak puan taşımaz, gönderilen cevaba dokunmaz. Öğrenci taslağı sunucudan okuyamaz; yalnız kendi
-- sınıfının öğretmeni görür. Gönderim (çevrim içi, defter, kâğıt) taslağı siler.
begin;

create table odev_private.homework_drafts (
  assignment_id uuid not null references public.assignments(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  answers jsonb not null check (jsonb_typeof(answers) = 'object' and answers <> '{}'::jsonb),
  updated_at timestamptz not null default now(),
  primary key (assignment_id, student_id)
);
create index homework_drafts_student_idx on odev_private.homework_drafts(student_id);
alter table odev_private.homework_drafts enable row level security;
revoke all on table odev_private.homework_drafts from public, anon, authenticated;

-- Soru başına birleştirme: yalnız gelen anahtarlar değişir, null anahtarı siler, öteki cihazın cevapları kalır.
-- Şık/D-Y: 0-tabanlı tam sayı. Açık uç: gönderimle aynı kuralla bitmiş metin (kırpılarak saklanır)
-- ya da yalnız {"partial": "..."} biçiminde yarım metin.
create function public.save_homework_progress(p_token text, p_assignment_id uuid, p_changes jsonb)
returns void language plpgsql security definer set search_path = pg_catalog as $$
declare
  v_student public.students;
  v_set public.assignments;
  v_count integer;
  v_valid integer;
  v_put jsonb;
  v_clear text[];
begin
  -- Öğrenci satırı kilidi gönderim fonksiyonları ve kâğıt notuyla aynı sırayı kurar:
  -- gönderim önce biterse aşağıdaki kontrol onu görür, taslak önce biterse gönderim tetikleyicisi siler.
  v_student := odev_private.lock_student(p_token);
  select * into v_set from public.assignments where id = p_assignment_id
    and class_id = v_student.class_id and grade = v_student.grade for share;
  if not found or clock_timestamp() not between v_set.opens_at and v_set.closes_at then
    raise exception 'SET_KAPALI';
  end if;
  if exists (select from public.submissions where student_id = v_student.id
             and assignment_id = v_set.id) then raise exception 'ZATEN_GONDERILDI'; end if;
  if jsonb_typeof(p_changes) is distinct from 'object' or octet_length(p_changes::text) > 400000 then
    raise exception 'CEVAP_GECERSIZ';
  end if;
  select count(*) into v_count from jsonb_object_keys(p_changes);
  if v_count = 0 then return; end if;

  select count(*),
    coalesce(jsonb_object_agg(c.key, case
        when q->>'type' in ('mc', 'tf') then to_jsonb((c.value #>> '{}')::numeric::integer)
        when jsonb_typeof(c.value) = 'string'
          then to_jsonb(regexp_replace(c.value #>> '{}', '^[[:space:]]+|[[:space:]]+$', '', 'g'))
        else jsonb_build_object('partial', c.value->>'partial') end)
      filter (where c.value <> 'null'::jsonb), '{}'::jsonb),
    coalesce(array_agg(c.key) filter (where c.value = 'null'::jsonb), array[]::text[])
    into v_valid, v_put, v_clear
  from jsonb_each(p_changes) c
  join jsonb_array_elements(v_set.questions) q on q->>'id' = c.key
  where c.value = 'null'::jsonb
    or (q->>'type' in ('mc', 'tf') and exists (
      select from generate_series(0, jsonb_array_length(q->'options') - 1) idx where c.value = to_jsonb(idx)))
    or (q->>'type' = 'open' and jsonb_typeof(c.value) = 'string'
      and length(regexp_replace(c.value #>> '{}', '^[[:space:]]+|[[:space:]]+$', '', 'g')) between 1 and 1200
      and (c.value #>> '{}') ~ '[0-9A-Za-zÇĞİÖŞÜçğıöşüÂâÎîÛû]')
    or (q->>'type' = 'open' and jsonb_typeof(c.value) = 'object' and c.value - 'partial' = '{}'::jsonb
      and jsonb_typeof(c.value->'partial') = 'string' and length(c.value->>'partial') between 1 and 1200);
  -- Tek bir geçersiz anahtar ya da değer bütün isteği reddeder.
  if v_valid <> v_count then raise exception 'CEVAP_GECERSIZ'; end if;

  if v_put = '{}'::jsonb then
    update odev_private.homework_drafts d set answers = d.answers - v_clear, updated_at = clock_timestamp()
      where d.assignment_id = v_set.id and d.student_id = v_student.id and d.answers ?| v_clear
        and d.answers - v_clear <> '{}'::jsonb;
    delete from odev_private.homework_drafts d
      where d.assignment_id = v_set.id and d.student_id = v_student.id and d.answers - v_clear = '{}'::jsonb;
  else
    insert into odev_private.homework_drafts as d (assignment_id, student_id, answers, updated_at)
      values (v_set.id, v_student.id, v_put, clock_timestamp())
      on conflict (assignment_id, student_id)
      do update set answers = (d.answers - v_clear) || excluded.answers, updated_at = excluded.updated_at;
  end if;
end;
$$;

-- Öğretmen yalnız kendi sınıfındaki ödevin, o sınıf ve seviyedeki henüz göndermemiş öğrencilerinin taslağını görür.
create function public.teacher_homework_progress(p_assignment_id uuid)
returns table(student_id uuid, answers jsonb, updated_at timestamptz)
language plpgsql stable security definer set search_path = pg_catalog as $$
#variable_conflict use_column
declare
  v_set public.assignments;
begin
  select a.* into v_set from public.assignments a join public.classes c on c.id = a.class_id
  where a.id = p_assignment_id and c.teacher_id = auth.uid();
  if not found then raise exception 'YETKISIZ'; end if;
  return query
    select d.student_id, d.answers, d.updated_at from odev_private.homework_drafts d
    join public.students s on s.id = d.student_id and s.class_id = v_set.class_id and s.grade = v_set.grade
    where d.assignment_id = v_set.id
      and not exists (select from public.submissions x where x.assignment_id = d.assignment_id and x.student_id = d.student_id)
    order by s.display_name, s.id;
end;
$$;

-- Her gönderim yolu (submit_assignment, submit_workbook, teacher_add_paper) satır ekler.
create function odev_private.drop_drafts_on_submission()
returns trigger language plpgsql security definer set search_path = pg_catalog as $$
begin
  delete from odev_private.homework_drafts where assignment_id = new.assignment_id and student_id = new.student_id;
  return null;
end;
$$;
create trigger submissions_drop_drafts after insert on public.submissions
for each row execute function odev_private.drop_drafts_on_submission();

-- Soru değişince yalnız türü, metni ya da şıkları aynı kalan soruların taslağı korunur.
-- Sınıf/seviye değişirse ödevin bütün taslakları silinir.
create function odev_private.prune_drafts_on_assignment()
returns trigger language plpgsql security definer set search_path = pg_catalog as $$
declare v_keep text[];
begin
  if new.class_id is distinct from old.class_id or new.grade is distinct from old.grade then
    delete from odev_private.homework_drafts where assignment_id = new.id;
    return null;
  end if;
  v_keep := array(
    select n->>'id' from jsonb_array_elements(new.questions) n
    join jsonb_array_elements(old.questions) o on o->>'id' = n->>'id'
    where o->'type' = n->'type' and o->'text' = n->'text' and o->'options' = n->'options');
  delete from odev_private.homework_drafts d where d.assignment_id = new.id
    and not exists (select from jsonb_object_keys(d.answers) k where k = any(v_keep));
  update odev_private.homework_drafts d
    set answers = (select jsonb_object_agg(e.key, e.value) from jsonb_each(d.answers) e where e.key = any(v_keep))
    where d.assignment_id = new.id
      and exists (select from jsonb_object_keys(d.answers) k where k <> all(v_keep));
  return null;
end;
$$;
create trigger assignments_prune_drafts after update of questions, class_id, grade on public.assignments
for each row when (old.questions is distinct from new.questions or old.class_id is distinct from new.class_id
  or old.grade is distinct from new.grade)
execute function odev_private.prune_drafts_on_assignment();

create function odev_private.drop_drafts_on_student_move()
returns trigger language plpgsql security definer set search_path = pg_catalog as $$
begin
  delete from odev_private.homework_drafts where student_id = new.id;
  return null;
end;
$$;
create trigger students_drop_drafts after update of class_id, grade on public.students
for each row when (old.class_id is distinct from new.class_id or old.grade is distinct from new.grade)
execute function odev_private.drop_drafts_on_student_move();

revoke all on function public.save_homework_progress(text, uuid, jsonb), public.teacher_homework_progress(uuid),
  odev_private.drop_drafts_on_submission(), odev_private.prune_drafts_on_assignment(),
  odev_private.drop_drafts_on_student_move() from public, anon, authenticated;
grant execute on function public.save_homework_progress(text, uuid, jsonb) to anon;
grant execute on function public.teacher_homework_progress(uuid) to authenticated;

notify pgrst, 'reload schema';

commit;
