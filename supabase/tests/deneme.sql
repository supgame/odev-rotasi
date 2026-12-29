-- Sentetik hesaplarla 0055 deneme profilinin davranışını sınar.
-- Proje kökünden, 0055 migration'ı kurulduktan sonra çalıştırılır.
\set ON_ERROR_STOP on
begin;
set local client_min_messages = warning;

insert into auth.users(id) values
 ('55000000-0000-4000-8000-000000000001'),
 ('55000000-0000-4000-8000-000000000002') on conflict do nothing;
insert into public.classes(id,name,code,teacher_id) values
 ('55000000-0000-4000-8000-0000000000c1','Birleşik Deneme','D55A','55000000-0000-4000-8000-000000000001');
insert into public.students(id,class_id,display_name,animal,grade,pin,stars_bonus) values
 ('55000000-0000-4000-8000-000000000301','55000000-0000-4000-8000-0000000000c1','Aynı Ad','none',3,'12345',8),
 ('55000000-0000-4000-8000-000000000302','55000000-0000-4000-8000-0000000000c1','Aynı Ad','none',3,'12346',9),
 ('55000000-0000-4000-8000-000000000401','55000000-0000-4000-8000-0000000000c1','Aynı Ad','none',4,'12347',10),
 ('55000000-0000-4000-8000-000000000402','55000000-0000-4000-8000-0000000000c1','Normal 4','none',4,'12348',0);
insert into public.student_sessions(token,student_id) values
 ('d55-eski-3','55000000-0000-4000-8000-000000000301'),
 ('d55-eski-4','55000000-0000-4000-8000-000000000401'),
 ('d55-normal-4','55000000-0000-4000-8000-000000000402');
insert into public.login_attempts(student_id,at) values
 ('55000000-0000-4000-8000-000000000301',clock_timestamp());

-- 4. sınıf deneme öğrencisinin eski turu dönüşümden sonra sıralamadan çıkar.
insert into odev_private.multiplication_runs(student_id,class_id,started_at,questions,answers,correct,seconds)
select '55000000-0000-4000-8000-000000000401','55000000-0000-4000-8000-0000000000c1',clock_timestamp()-interval '6 minutes',
 jsonb_agg(jsonb_build_object('a',1,'b',1,'answer',1) order by n), '[]',0,null from generate_series(1,20) n;
insert into odev_private.multiplication_runs(student_id,class_id,started_at,questions,answers,correct,seconds)
select '55000000-0000-4000-8000-000000000402','55000000-0000-4000-8000-0000000000c1',clock_timestamp()-interval '400 seconds',
 jsonb_agg(jsonb_build_object('a',1,'b',1,'answer',1) order by n), '[]',0,null from generate_series(1,20) n;

-- Hash/salt dışına yalnız sahte 4582 bu testte verilir.
create temp table d55_old_pins on commit drop as select id,pin from public.students
 where id in ('55000000-0000-4000-8000-000000000301','55000000-0000-4000-8000-000000000401');
insert into odev_private.test_profiles(student_id,pin_hash)
values ('55000000-0000-4000-8000-000000000301',extensions.crypt('4582',extensions.gen_salt('bf'))),
       ('55000000-0000-4000-8000-000000000401',extensions.crypt('4582',extensions.gen_salt('bf')));

do $$
declare
  v jsonb;
  v_roster jsonb;
  v_old text;
begin
  assert not exists(select from public.student_sessions where token like 'd55-eski-%'), 'eski oturumlar iptal';
  assert not exists(select from public.login_attempts where student_id in (
    '55000000-0000-4000-8000-000000000301','55000000-0000-4000-8000-000000000401')), 'eski kilit/deneme sıfırlandı';

  v_roster := public.roster('D55A');
  assert jsonb_array_length(v_roster->'students')=4;
  assert (select count(*)=2 from jsonb_array_elements(v_roster->'students') s where s->>'is_test'='true');
  assert (select count(*)=2 from jsonb_array_elements(v_roster->'students') s where s->>'is_test'='false');
  assert (select count(*)=1 from jsonb_array_elements(v_roster->'students') s where s->>'grade'='3' and s->>'is_test'='true');
  assert (select count(*)=1 from jsonb_array_elements(v_roster->'students') s where s->>'grade'='4' and s->>'is_test'='true');

  -- Deneme hesabı 4 rakamla girer; beş rakam ve önceki parola biçimi geçmez.
  select pin into v_old from d55_old_pins where id='55000000-0000-4000-8000-000000000301';
  v := public.student_login('D55A','55000000-0000-4000-8000-000000000301',v_old);
  assert v->>'code'='PIN_HATALI';
  v := public.student_login('D55A','55000000-0000-4000-8000-000000000301','4582');
  assert v ? 'test_profile' and not (v ? 'token') and not (v::text like '%'||'pin_hash'||'%');
  assert (v->'test_profile'->'me'->>'id')='55000000-0000-4000-8000-000000000301';
  assert not (v->'test_profile'->'me' ? 'pin') and not (v->'test_profile'->'me' ? 'class_id');

  -- Eski, beş haneli gerçek parola normal öğrenci için çalışmayı sürdürür.
  select pin into v_old from public.students where id='55000000-0000-4000-8000-000000000302';
  v := public.student_login('D55A','55000000-0000-4000-8000-000000000302',v_old);
  assert v ? 'token' and not (v ? 'test_profile');
  -- Normal profilde yalnız mevcut 5 hane kabul edilir.
  v := public.student_login('D55A','55000000-0000-4000-8000-000000000302','2345');
  assert v->>'code'='PIN_HATALI';

  -- Beş yanlış deneme kilitler; doğru parola da kilit boyunca reddedilir.
  v := public.student_login('D55A','55000000-0000-4000-8000-000000000401','4582');
  assert v ? 'test_profile' and not (v ? 'token');
  assert not exists(select from public.student_sessions where student_id='55000000-0000-4000-8000-000000000401');
  for i in 1..5 loop
    v := public.student_login('D55A','55000000-0000-4000-8000-000000000401','0000');
  end loop;
  assert v->>'code'='KILITLI';
  assert public.student_login('D55A','55000000-0000-4000-8000-000000000401','4582')->>'code'='KILITLI';
  assert (select count(*)=5 from public.login_attempts where student_id='55000000-0000-4000-8000-000000000401');
  assert (select count(*)=1 from odev_private.activity_events where student_id='55000000-0000-4000-8000-000000000401' and kind='login_locked'),
    (select coalesce(string_agg(kind||':'||coalesce(detail,''),','),'<none>') from odev_private.activity_events where student_id='55000000-0000-4000-8000-000000000401');

  -- Doğrudan kayıtla da deneme hesabına gerçek oturum verilemez.
  begin
    insert into public.student_sessions(token,student_id) values ('d55-yeni-engel','55000000-0000-4000-8000-000000000301');
    assert false, 'deneme profiline gerçek session yazılmamalı';
  exception when raise_exception then assert sqlerrm='TEST_PROFILE'; end;
end $$;

-- Önceki bloktaki beklenen engel kontrolünden sonra diğer kontroller ayrı çalışır.
do $$
declare v jsonb; v_old text;
begin
  assert not exists(select from public.student_sessions where token='d55-yeni-engel');
  -- Öğretmen gerçek öğrenciyi sıfırlayabilir; yeni PIN beş hanelidir, eski şifre değişir, oturum iptal olur.
  insert into public.student_sessions(token,student_id) values ('d55-normal-once','55000000-0000-4000-8000-000000000302');
  perform set_config('request.jwt.claim.sub','55000000-0000-4000-8000-000000000001',true);
  v_old := (select pin from public.students where id='55000000-0000-4000-8000-000000000302');
  perform public.teacher_reset_pin('55000000-0000-4000-8000-000000000302');
  assert (select pin ~ '^[1-9][0-9]{4}$' and pin<>v_old from public.students where id='55000000-0000-4000-8000-000000000302');
  assert not exists(select from public.student_sessions where token='d55-normal-once');
  begin
    perform public.teacher_reset_pin('55000000-0000-4000-8000-000000000301');
    assert false, 'deneme PIN sıfırlanmamalı';
  exception when raise_exception then assert sqlerrm='TEST_PROFILE'; end;

  -- Deneme 4 öğrencisinin eski turu sıralamaya girmez, normal öğrencinin turu sıralamada kalır.
  perform set_config('request.jwt.claim.sub','55000000-0000-4000-8000-000000000001',true);
  v := public.teacher_multiplication_ranks('D55A');
  assert jsonb_array_length(v)=1 and v->0->>'name'='Normal 4';
  v := public.multiplication_race('d55-normal-4','read','[]');
  assert jsonb_array_length(v->'rows')=1 and v#>>'{rows,0,name}'='Normal 4';
  assert not exists(select from public.student_sessions where student_id='55000000-0000-4000-8000-000000000401');
  assert (select count(*)=1 from odev_private.activity_events where student_id='55000000-0000-4000-8000-000000000301' and kind='login_ok');
  assert (select count(*)=1 from odev_private.activity_events where student_id='55000000-0000-4000-8000-000000000401' and kind='login_locked');
  assert (select count(*)=1 from odev_private.activity_events where student_id='55000000-0000-4000-8000-000000000401' and kind='login_ok');
  v := public.teacher_activity('55000000-0000-4000-8000-0000000000c1','55000000-0000-4000-8000-000000000301');
  assert exists(select from jsonb_array_elements(v) e where e->>'kind'='login_ok');
  assert exists(select from jsonb_array_elements(v) e where e->>'kind'='login_failed');
  assert not exists(select from jsonb_array_elements(v) e
    where e ? 'pin' or e ? 'pin_hash' or e->>'detail' ~ '4582|12345');
  v := public.teacher_activity('55000000-0000-4000-8000-0000000000c1','55000000-0000-4000-8000-000000000302');
  assert exists(select from jsonb_array_elements(v) e where e->>'kind'='pin_reset');
  assert has_function_privilege('anon','public.roster(text)','execute');
  assert has_function_privilege('anon','public.student_login(text,uuid,text)','execute');
  assert has_function_privilege('authenticated','public.teacher_reset_pin(uuid)','execute');
  assert has_function_privilege('authenticated','public.teacher_activity(uuid,uuid,uuid,text,timestamptz,timestamptz,text)','execute');
  assert not has_table_privilege('anon','odev_private.test_profiles','select');
  assert not has_table_privilege('authenticated','odev_private.test_profiles','select');
end $$;
rollback;
