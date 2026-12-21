-- Yalnız deneme veritabanı. 0045 veya 0046 kurulu olabilir. Proje kökünden psql ile çalıştırılır:
--   psql -X -v ON_ERROR_STOP=1 -f supabase/tests/sohbetsiz_bes_hane.sql
-- 0046'yı begin/commit satırları olmadan bu işlemin içinde iki kez uygular, sonunda her şeyi geri alır.
\set ON_ERROR_STOP on
\set gecis `sed -e '/^begin;$/d' -e '/^commit;$/d' supabase/migrations/0046_sohbetsiz_bes_hane.sql`
begin;
set local client_min_messages = warning;

-- 0045 durumu: 4 haneli veya boş şifreler.
drop trigger if exists students_assign_pin on public.students;
drop index if exists public.students_class_pin_idx;
alter table public.students drop constraint if exists students_pin_check, alter column pin drop not null;

insert into auth.users (id) values
  ('46000000-0000-4000-8000-000000000001'), ('46000000-0000-4000-8000-000000000002');
insert into public.classes (id, name, code, teacher_id) values
  ('46000000-0000-4000-8000-0000000000c1', 'Sentetik 1', 'T46A', '46000000-0000-4000-8000-000000000001'),
  ('46000000-0000-4000-8000-0000000000c2', 'Sentetik 2', 'T46B', '46000000-0000-4000-8000-000000000002');
-- s1 ile s2 aynı eski şifreyi kullanır, s3 şifresizdir, s30 zaten geçerli 5 haneli şifreye sahiptir.
insert into public.students (id, class_id, display_name, animal, grade, pin, stars_bonus)
select ('46000000-0000-4000-8000-0000000001' || lpad(n::text, 2, '0'))::uuid, '46000000-0000-4000-8000-0000000000c1',
  'Öğrenci ' || n, 'none', 3, case when n <= 2 then '1234' when n = 30 then '90817' when n > 3 then lpad(n::text, 4, '0') end, 7
from generate_series(1, 30) n;
insert into public.students (id, class_id, display_name, animal, grade, pin) values
  ('46000000-0000-4000-8000-000000000201', '46000000-0000-4000-8000-0000000000c2', 'Komşu', 'none', 3, '1234');
insert into public.student_sessions (token, student_id) values
  ('t46-eski-1', '46000000-0000-4000-8000-000000000101'), ('t46-eski-2', '46000000-0000-4000-8000-000000000102');
insert into public.assignments (id, class_id, grade, title, opens_at, closes_at, questions) values
  ('46000000-0000-4000-8000-0000000000a1', '46000000-0000-4000-8000-0000000000c1', 3, 'Sentetik ödev',
   now() - interval '1 day', now() + interval '1 day',
   '[{"id":"q1","type":"tf","text":"Deneme","options":["Doğru","Yanlış"],"answer":0}]');
insert into public.submissions (assignment_id, student_id, answers, correct, total, stars_earned, source) values
  ('46000000-0000-4000-8000-0000000000a1', '46000000-0000-4000-8000-000000000101', '{"q1":0}', 1, 1, 11, 'online');
insert into odev_private.classmate_messages
  (client_id, class_id, sender_id, recipient_id, body, status, delivered_at, expires_at)
values (gen_random_uuid(), '46000000-0000-4000-8000-0000000000c1', '46000000-0000-4000-8000-000000000101',
  '46000000-0000-4000-8000-000000000102', 't46-gizli-metin', 'approved', now(), now() + interval '30 days');
update odev_private.classmate_messages set read_at = clock_timestamp() where body = 't46-gizli-metin';
insert into odev_private.activity_events
  (class_id, kind, student_id, student_name, peer_id, peer_name, source)
values ('46000000-0000-4000-8000-0000000000c1', 'conversation', '46000000-0000-4000-8000-000000000101', 'Öğrenci 1',
  '46000000-0000-4000-8000-000000000102', 'Öğrenci 2', 'app');

create temp table t46_eski on commit drop as select id, pin from public.students;
-- Veritabanında önceden duran gerçek hesaplar ve oturumlar (sentetikler hariç) bu testte değişmemelidir.
create temp table t46_oturum on commit drop as
  select token, student_id, expires_at from public.student_sessions where token not like 't46-%';
create temp table t46_sayim on commit drop as select
  (select count(*) from odev_private.classmate_messages) as mesaj,
  (select count(*) from odev_private.activity_events) as etkinlik,
  (select count(*) from public.submissions) as teslim,
  (select count(*) from public.assignments) as odev,
  (select count(*) from odev_private.individual_tasks) as gorev,
  (select count(*) from public.purchases) as alis,
  (select count(*) from public.student_sessions) as oturum,
  (select md5(coalesce(string_agg((to_jsonb(s) - 'pin')::text, '' order by s.id), '')) from public.students s) as hesap,
  (select md5(coalesce(string_agg(to_jsonb(j)::text, '' order by j.jobname), '')) from cron.job j) as temizlik;

-- Bakım: öğrenci rolünün bütün çalıştırma izinleri kapalıdır.
revoke execute on all functions in schema public from anon;
create temp table t46_izin on commit drop as
  select p.oid::regprocedure::text as islev, p.proacl from pg_proc p where p.pronamespace = 'public'::regnamespace;

:gecis

create function pg_temp.sayim_ayni() returns boolean language sql as $$
  select (mesaj, etkinlik, teslim, odev, gorev, alis, oturum) = (
      (select count(*) from odev_private.classmate_messages), (select count(*) from odev_private.activity_events),
      (select count(*) from public.submissions), (select count(*) from public.assignments),
      (select count(*) from odev_private.individual_tasks), (select count(*) from public.purchases),
      (select count(*) from public.student_sessions))
    and hesap = (select md5(coalesce(string_agg((to_jsonb(s) - 'pin')::text, '' order by s.id), '')) from public.students s)
    and temizlik = (select md5(coalesce(string_agg(to_jsonb(j)::text, '' order by j.jobname), '')) from cron.job j)
  from t46_sayim;
$$;

-- Geçişin sonucu.
do $$
declare
  v_ad text;
begin
  -- Geçerli 5 haneli şifre aynen kalır (0046 zaten kurulu olabilir), diğerleri yeni 5 hane alır.
  assert (select bool_and(s.pin ~ '^[1-9][0-9]{4}$'
      and (s.pin is not distinct from e.pin) = coalesce(e.pin ~ '^[1-9][0-9]{4}$', false))
    from public.students s join t46_eski e using (id)), 'Her öğrenci geçerli 5 hane, geçerli olan değişmez';
  assert (select pin = '90817' from public.students where id = '46000000-0000-4000-8000-000000000130'), 'Mevcut 5 hane';
  assert (select count(*) from public.students s join t46_eski e using (id)
      where e.pin ~ '^[1-9][0-9]{4}$' and s.pin <> e.pin) = 0, 'Mevcut 5 haneli hesaplar değişmedi';
  assert not exists (select from t46_oturum o join t46_eski e on e.id = o.student_id
      left join public.student_sessions n on n.token = o.token
      where e.pin ~ '^[1-9][0-9]{4}$' and n.expires_at is distinct from o.expires_at), 'Mevcut hesapların oturumu korunur';
  assert not exists (select from public.students group by class_id, pin having count(*) > 1), 'Sınıfta benzersiz';
  assert (select bool_and(expires_at < statement_timestamp()) from public.student_sessions where token like 't46-eski-%');
  assert pg_temp.sayim_ayni(), 'Eski veriler ve temizlik işleri korunur';
  assert not exists (select from pg_proc p where p.pronamespace = 'public'::regnamespace
    and has_function_privilege('anon', p.oid, 'execute')), 'Bakımda anon kapalı kalır';
  assert not exists (select from pg_proc p left join t46_izin i on i.islev = p.oid::regprocedure::text
    where p.pronamespace = 'public'::regnamespace and (i.islev is null or i.proacl is distinct from p.proacl)), 'İzinler aynı';
  foreach v_ad in array array['anon', 'authenticated'] loop
    assert not has_function_privilege(v_ad, 'odev_private.new_pin(uuid)', 'execute');
    assert not has_function_privilege(v_ad, 'odev_private.assign_pin()', 'execute');
    assert not has_table_privilege(v_ad, 'odev_private.classmate_messages', 'select,insert,update,delete');
  end loop;
  assert not exists (select from pg_proc p where p.pronamespace = 'public'::regnamespace
    and (p.proname like 'student\_%message%' or p.proname = 'student_send_outfit' or p.proname like 'teacher\_%message%'));
end;
$$;

-- İkinci uygulama: şifre ve yeni açılmış oturum aynı kalır.
insert into public.student_sessions (token, student_id) values ('t46-yeni', '46000000-0000-4000-8000-000000000103');
update t46_sayim set oturum = oturum + 1;
create temp table t46_ilk on commit drop as select id, pin from public.students;
:gecis
do $$
begin
  assert not exists (select from public.students s join t46_ilk i using (id) where s.pin <> i.pin), 'İkinci çalıştırma';
  assert odev_private.session_student('t46-yeni') = '46000000-0000-4000-8000-000000000103';
  assert pg_temp.sayim_ayni();
  assert not exists (select from pg_proc p where p.pronamespace = 'public'::regnamespace
    and has_function_privilege('anon', p.oid, 'execute'));
end;
$$;

create function pg_temp.hata(p_sql text) returns text language plpgsql as $$
begin
  execute p_sql;
  return null;
exception when others then
  return case when sqlstate = 'P0001' then sqlerrm else sqlstate end;
end;
$$;

-- Öğretmen kendi rolüyle öğrenci ekler. Gönderdiği şifre kullanılmaz.
select set_config('request.jwt.claim.sub', '46000000-0000-4000-8000-000000000001', true),
  set_config('request.jwt.claims', '{"sub":"46000000-0000-4000-8000-000000000001"}', true) \g /dev/null
set local role authenticated;
insert into public.students (class_id, display_name, animal, grade, pin)
select '46000000-0000-4000-8000-0000000000c1', 'Eklenen ' || n, 'none', 4, case when n % 2 = 0 then '1234' end
from generate_series(1, 300) n;
reset role;
do $$
declare
  v_class uuid := '46000000-0000-4000-8000-0000000000c1';
  v_s4 uuid := '46000000-0000-4000-8000-000000000104';
begin
  assert (select count(*) = 330 and count(distinct pin) = 330 and bool_and(pin ~ '^[1-9][0-9]{4}$')
    from public.students where class_id = v_class);
  assert pg_temp.hata(format('update public.students set pin = null where id = %L', v_s4)) = '23502';
  assert (select bool_and(pg_temp.hata(format('update public.students set pin = %L where id = %L', kotu, v_s4)) = '23514')
    from unnest(array['1234', '01234', '11111', '99999', '12345', '56789', '67890', '98765', '54321', '43210', '123456']) kotu);
  assert pg_temp.hata(format('update public.students set pin = (select pin from public.students where id = %L) where id = %L',
    '46000000-0000-4000-8000-000000000105', v_s4)) = '23505';
end;
$$;

-- Giriş, kilit ve sıfırlama.
do $$
declare
  v_s1 uuid := '46000000-0000-4000-8000-000000000101';
  v_pin text := (select pin from public.students where id = '46000000-0000-4000-8000-000000000101');
  v_yanlis text := case when v_pin = '20468' then '20469' else '20468' end;
  v_sonuc jsonb;
  v_token text;
  v_n integer;
begin
  assert pg_temp.hata('select public.student_home(''t46-eski-1'')') = 'OTURUM_YOK', 'Eski oturum kapalı';
  assert public.student_login('T46A', v_s1, '1234')->>'code' = 'PIN_HATALI', 'Eski 4 hane';
  assert public.student_login('T46A', v_s1, null)->>'code' = 'PIN_HATALI';
  v_sonuc := public.student_login('T46A', v_s1, v_pin);
  v_token := v_sonuc->>'token';
  assert length(v_token) = 64 and position(v_pin in (v_sonuc - 'token')::text) = 0;
  assert public.student_home(v_token)->'me'->>'id' = v_s1::text;
  assert (select pin = v_pin from public.students where id = v_s1), 'Giriş şifreyi değiştirmez';

  delete from public.login_attempts where student_id = v_s1;
  for v_n in 1..5 loop v_sonuc := public.student_login('T46A', v_s1, v_yanlis); end loop;
  assert v_sonuc->>'code' = 'KILITLI';
  assert public.student_login('T46A', v_s1, v_pin)->>'code' = 'KILITLI', 'Kilitte doğru şifre de geçmez';
  assert (select count(*) = 7 from odev_private.activity_events where student_id = v_s1 and kind = 'login_failed');
  assert (select count(*) = 1 from odev_private.activity_events where student_id = v_s1 and kind = 'login_locked');

  perform public.teacher_reset_pin(v_s1);
  assert (select pin ~ '^[1-9][0-9]{4}$' and pin <> v_pin from public.students where id = v_s1);
  assert pg_temp.hata(format('select public.student_home(%L)', v_token)) = 'OTURUM_YOK', 'Sıfırlama oturumu kapatır';
  assert not exists (select from public.login_attempts where student_id = v_s1);
  assert (select count(*) = 1 from odev_private.activity_events where student_id = v_s1 and kind = 'pin_reset');
  assert public.student_login('T46A', v_s1, v_pin)->>'code' = 'PIN_HATALI';
  assert public.student_login('T46A', v_s1, (select pin from public.students where id = v_s1)) ? 'token';
  assert pg_temp.hata('select public.teacher_reset_pin(''46000000-0000-4000-8000-000000000201'')') = 'YETKISIZ';
end;
$$;

-- Etkinlik: profil kalır, sohbet ne yazılır ne okunur.
do $$
declare
  v_class uuid := '46000000-0000-4000-8000-0000000000c1';
  v_s2 uuid := '46000000-0000-4000-8000-000000000102';
  v_tum jsonb;
begin
  assert pg_temp.hata(format('select public.student_activity(''t46-yeni'', ''conversation'', null, %L)', v_s2)) = 'ETKINLIK_GECERSIZ';
  assert pg_temp.hata('select public.student_activity(''t46-yeni'', ''conversation'', null, null)') = 'ETKINLIK_GECERSIZ';
  perform public.student_activity('t46-yeni', 'profile', null, v_s2);
  select jsonb_agg(e) into v_tum
  from unnest(array['login', 'messages', 'homework', 'shop', 'other', 'correspondence', 'failures', null]) k,
    jsonb_array_elements(public.teacher_activity(v_class, p_category => k)) e;
  assert not exists (select from jsonb_array_elements(v_tum) e
    where e->>'kind' in ('message_sent', 'message_read', 'conversation') or e ?| array['text', 'note', 'read_at']);
  assert position('t46-gizli-metin' in v_tum::text) = 0;
  assert not exists (select from public.students s where s.class_id = v_class and exists (
    select from jsonb_array_elements(v_tum) e where e->>'detail' = s.pin)), 'Şifre geçmişe yazılmaz';
  assert (select jsonb_agg(e->>'kind') = '["profile"]' from jsonb_array_elements(
    public.teacher_activity(v_class, p_category => 'messages')) e);
  assert public.teacher_activity(v_class, p_category => 'correspondence') = '[]';
  assert (select count(*) = 1 from odev_private.classmate_messages where body = 't46-gizli-metin' and read_at is not null);
end;
$$;

rollback;
\echo 0046 sohbetsiz beş hane: geçti
