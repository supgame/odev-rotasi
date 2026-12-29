-- 0055: İki sınıf düzeyinde izole deneme profilleri. Hesaplar ve şifreler bu dosyaya yazılmaz.
begin;
set local lock_timeout = '4s';

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
do $$ begin
  if to_regprocedure('extensions.crypt(text,text)') is null then
    raise exception 'pgcrypto için extensions şeması gerekli';
  end if;
end $$;
create table if not exists odev_private.test_profiles (
  student_id uuid primary key references public.students(id) on delete cascade,
  pin_hash text not null check (length(pin_hash) = 60 and left(pin_hash,4) = '$2a$')
);
alter table odev_private.test_profiles enable row level security;
revoke all on odev_private.test_profiles from public, anon, authenticated;

-- Dönüşüm girişle aynı satır üzerinde sıralanır. Eski oturumlar ve
-- bir önceki şifreye ait kilit kaldırılır, sonuç ve hareket geçmişi kalır.
create or replace function odev_private.isolate_test_profile()
returns trigger language plpgsql security definer set search_path = pg_catalog as $$
begin
  perform from public.students where id = new.student_id for update;
  delete from public.student_sessions where student_id = new.student_id;
  delete from public.login_attempts where student_id = new.student_id;
  return new;
end;
$$;
revoke all on function odev_private.isolate_test_profile() from public, anon, authenticated;
create or replace trigger isolate_test_profile before insert or update on odev_private.test_profiles
for each row execute function odev_private.isolate_test_profile();

-- Gerçek oturum yolu başka bir giriş yöntemi eklense de kapalı kalır.
create or replace function odev_private.guard_student_session()
returns trigger language plpgsql security definer set search_path = pg_catalog as $$
begin
  perform from public.students where id = new.student_id for key share;
  if exists (select from odev_private.test_profiles where student_id = new.student_id) then
    raise exception 'TEST_PROFILE';
  end if;
  return new;
end;
$$;
revoke all on function odev_private.guard_student_session() from public, anon, authenticated;
create or replace trigger guard_student_session before insert or update of student_id on public.student_sessions
for each row execute function odev_private.guard_student_session();

create or replace function public.roster(p_class_code text)
returns jsonb
language plpgsql stable security definer set search_path = pg_catalog
as $$
declare
  v_class public.classes%rowtype;
begin
  select * into v_class from public.classes where code = p_class_code;
  if not found then
    raise exception 'SINIF_YOK';
  end if;
  return jsonb_build_object(
    'class', jsonb_build_object('name', v_class.name),
    'students', (select coalesce(jsonb_agg(jsonb_build_object(
      'id', s.id, 'display_name', s.display_name, 'animal', s.animal,
      'grade', s.grade, 'equipped', s.equipped, 'has_pin', s.pin is not null,
      'gender', s.gender, 'is_test', t.student_id is not null
    ) order by s.display_name, s.id), '[]'::jsonb)
    from public.students s left join odev_private.test_profiles t on t.student_id = s.id
    where s.class_id = v_class.id)
  );
end;
$$;

-- 0046 ile aynı kilit, hata ve kayıt akışı. Deneme girişinde beş haneli
-- alan geçersizdir. Yalnız bu profile ait sınırlı bir kopya döner.
create or replace function public.student_login(p_class_code text, p_student_id uuid, p_pin text)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare
  v_student public.students;
  v_now timestamptz;
  v_count integer;
  v_first timestamptz;
  v_last timestamptz;
  v_error text;
  v_token text;
  v_hash text;
  v_valid boolean;
begin
  select s.* into v_student from public.students s
  join public.classes c on c.id = s.class_id
  where c.code = p_class_code and s.id = p_student_id for update of s;
  if not found then raise exception 'PIN_HATALI'; end if;
  v_now := clock_timestamp();

  select count(*), min(at), max(at) into v_count, v_first, v_last
  from (select at from public.login_attempts where student_id = p_student_id
    order by at desc limit 5) recent;
  if v_count = 5 and v_last - v_first <= interval '10 minutes'
     and v_now < v_last + interval '10 minutes' then
    perform odev_private.record_activity(v_student, 'login_locked', null, v_now);
    -- PostgREST hata kodunu döndürür, satır ve deneme geri alınmaz.
    perform set_config('response.status', '429', true);
    return jsonb_build_object('code', 'KILITLI', 'message', 'KILITLI');
  end if;
  delete from public.login_attempts where student_id = p_student_id and at <= v_now - interval '10 minutes';

  select pin_hash into v_hash from odev_private.test_profiles where student_id = p_student_id;
  v_valid := case
    when v_hash is null then v_student.pin = p_pin
    when p_pin ~ '^[0-9]{4}$' then extensions.crypt(p_pin, v_hash) = v_hash
    else false end;
  if v_valid is not true then
    insert into public.login_attempts(student_id, at) values (p_student_id, v_now);
    select count(*) into v_count from public.login_attempts where student_id = p_student_id;
    v_error := case when v_count >= 5 then 'KILITLI' else 'PIN_HATALI' end;
    perform odev_private.record_activity(v_student, 'login_failed', v_error, v_now);
    perform set_config('response.status', case when v_count >= 5 then '429' else '403' end, true);
    return jsonb_build_object('code', v_error, 'message', v_error);
  end if;

  if v_hash is not null then
    perform odev_private.record_activity(v_student, 'login_ok', null, v_now);
    return jsonb_build_object('test_profile', jsonb_build_object(
      'me', jsonb_build_object('id', v_student.id, 'display_name', v_student.display_name,
        'grade', v_student.grade, 'animal', v_student.animal, 'gender', v_student.gender,
        'stars', odev_private.balance(p_student_id), 'equipped', v_student.equipped),
      'owned', odev_private.owned(p_student_id)
    ));
  end if;
  delete from public.student_sessions where student_id = p_student_id and expires_at <= v_now;
  v_token := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  insert into public.student_sessions(token, student_id, expires_at)
    values (v_token, p_student_id, v_now + interval '60 days');
  perform odev_private.record_activity(v_student, 'login_ok', null, v_now);
  return jsonb_build_object('token', v_token);
end;
$$;

create or replace function public.teacher_reset_pin(p_student_id uuid)
returns void language plpgsql security definer set search_path = pg_catalog as $$
declare
  v_student public.students;
begin
  select s.* into v_student from public.students s join public.classes c on c.id = s.class_id
    where s.id = p_student_id and c.teacher_id = auth.uid() for update of s for share of c;
  if not found then raise exception 'YETKISIZ'; end if;
  if exists (select from odev_private.test_profiles where student_id = p_student_id) then
    raise exception 'TEST_PROFILE';
  end if;
  -- Öğrencinin eski şifresi hâlâ satırda olduğundan yenisi ondan da farklıdır.
  update public.students set pin = odev_private.new_pin(v_student.class_id) where id = p_student_id;
  delete from public.student_sessions where student_id = p_student_id;
  delete from public.login_attempts where student_id = p_student_id;
  perform odev_private.record_activity(v_student, 'pin_reset');
end;
$$;

-- Deneme profiline dönüştürülen bir hesabın daha önceki turu da
-- gerçek yarışmacıların sırasını veya yıldız sayısını değiştiremez.
create or replace function odev_private.multiplication_ranks(p_class uuid, p_me uuid, p_now timestamptz)
returns jsonb language sql stable set search_path = pg_catalog as $$
  with results as (
    select s.id, s.display_name, r.correct, coalesce(r.seconds, 300) as seconds
    from odev_private.multiplication_runs r
    join public.students s on s.id = r.student_id and s.class_id = r.class_id and s.grade = 4
    where r.class_id = p_class and not exists (select from odev_private.test_profiles t where t.student_id = s.id)
      and (r.seconds is not null or r.started_at + interval '300 seconds' <= p_now)
  ), ranked as (
    select *, rank() over (order by correct desc, seconds) as place from results
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'rank', place, 'name', display_name, 'mine', id is not distinct from p_me,
    'correct', correct, 'seconds', seconds, 'points', correct * 1000 + 300 - seconds
  ) order by place, display_name, id), '[]'::jsonb) from ranked;
$$;

revoke all on function odev_private.multiplication_ranks(uuid,uuid,timestamptz) from public, anon, authenticated;
notify pgrst, 'reload schema';
commit;
