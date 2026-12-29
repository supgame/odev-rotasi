-- scripts/pg-oyuncu-test.sh yalnız geçici yerel kümede çalıştırır.
\set ON_ERROR_STOP on

\if :{?prepare}
begin;
insert into auth.users(id) values
 ('56000000-0000-4000-8000-000000000001'),
 ('56000000-0000-4000-8000-000000000002');
insert into public.classes(id,name,code,teacher_id) values
 ('56000000-0000-4000-8000-0000000000c1','Birleşik Sınıf','O56A','56000000-0000-4000-8000-000000000001'),
 ('56000000-0000-4000-8000-0000000000c2','Diğer Sınıf','O56B','56000000-0000-4000-8000-000000000002');
insert into public.students(id,class_id,display_name,animal,grade,gender,stars_bonus) values
 ('56000000-0000-4000-8000-000000000301','56000000-0000-4000-8000-0000000000c1','Deneme 3','cat',3,'kiz',8),
 ('56000000-0000-4000-8000-000000000302','56000000-0000-4000-8000-0000000000c1','Gerçek 3','none',3,'erkek',8),
 ('56000000-0000-4000-8000-000000000401','56000000-0000-4000-8000-0000000000c1','Deneme 4','none',4,'erkek',8),
 ('56000000-0000-4000-8000-000000000402','56000000-0000-4000-8000-0000000000c1','Gerçek 4','none',4,'kiz',8),
 ('56000000-0000-4000-8000-000000000403','56000000-0000-4000-8000-0000000000c2','Diğer Deneme','none',4,'kiz',0);
insert into public.student_sessions(token,student_id) values
 ('o56-eski','56000000-0000-4000-8000-000000000401'),
 ('o56-arkadas','56000000-0000-4000-8000-000000000302'),
 ('o56-gercek','56000000-0000-4000-8000-000000000402');
insert into odev_private.student_presence(student_id,last_seen) values
 ('56000000-0000-4000-8000-000000000301',clock_timestamp()),
 ('56000000-0000-4000-8000-000000000302',clock_timestamp());
insert into odev_private.mangala_games(id,host,guest,turn,stake,expires_at)
values ('56000000-0000-4000-8000-0000000000d1','56000000-0000-4000-8000-000000000401',
 '56000000-0000-4000-8000-000000000402','56000000-0000-4000-8000-000000000401',2,clock_timestamp()+interval '5 minutes');
insert into odev_private.multiplication_runs(student_id,class_id,started_at,questions,answers,correct,seconds)
select s.id,s.class_id,clock_timestamp()-interval '6 minutes',
  to_jsonb(array_fill(jsonb_build_object('a',1,'b',1,'answer',1),array[20])),
  to_jsonb(array_fill(case when n.correct=20 then 1 else 0 end,array[20])),n.correct,n.seconds
from (values ('56000000-0000-4000-8000-000000000401'::uuid,20,10),
             ('56000000-0000-4000-8000-000000000402'::uuid,0,30)) n(id,correct,seconds)
join public.students s on s.id=n.id;
insert into odev_private.ice_events(assignment_id,class_id,grade,closes_at) values
 ('56000000-0000-4000-8000-0000000000e1','56000000-0000-4000-8000-0000000000c1',4,clock_timestamp()-interval '1 minute');
insert into odev_private.ice_entries(assignment_id,student_id,best_score) values
 ('56000000-0000-4000-8000-0000000000e1','56000000-0000-4000-8000-000000000401',6),
 ('56000000-0000-4000-8000-0000000000e1','56000000-0000-4000-8000-000000000402',3);
insert into odev_private.test_profiles(student_id,pin_hash)
select id,extensions.crypt('4582',extensions.gen_salt('bf'))
from public.students where id in ('56000000-0000-4000-8000-000000000301',
 '56000000-0000-4000-8000-000000000401','56000000-0000-4000-8000-000000000403');
commit;
\else
begin;
set local client_min_messages = warning;
set local plpgsql.check_asserts = on;

do $$
declare
  rpc text;
begin
  foreach rpc in array array['public.teacher_test_profiles(text)','public.teacher_test_login(text,uuid,text)']
  loop
    assert has_function_privilege('authenticated',rpc,'execute'), rpc;
    assert not has_function_privilege('anon',rpc,'execute'), rpc;
    assert not has_function_privilege('disarida',rpc,'execute'), rpc;
  end loop;
  assert not has_table_privilege('anon','odev_private.test_profiles','select');
  assert not has_table_privilege('authenticated','odev_private.test_profiles','select');
  perform set_config('test.oyuncu_real_pin', (select pin from public.students
    where id='56000000-0000-4000-8000-000000000402'), true);
end $$;

-- Reddedilen öğrenci girişinin önceki denemeleri ve hareket kaydını değiştirmediğini sına.
insert into public.login_attempts(student_id,at)
values ('56000000-0000-4000-8000-000000000301',clock_timestamp()-interval '20 minutes');
set local role anon;
do $$
declare
  demo constant uuid := '56000000-0000-4000-8000-000000000301';
  peer constant uuid := '56000000-0000-4000-8000-000000000302';
  pupil constant uuid := '56000000-0000-4000-8000-000000000402';
  payload jsonb;
  pin text;
  game_id uuid;
begin
  payload := public.roster('O56A')->'students';
  assert array(select e->>'id' from jsonb_array_elements(payload) e order by e->>'id')
    = array[peer::text,pupil::text], 'Kodla girilen listede yalnız gerçek öğrenciler';
  assert not exists(select from jsonb_array_elements(payload) e where e->>'is_test'='true');
  assert public.roster('O56B')->'students'='[]'::jsonb;

  foreach pin in array array['4582','0000'] loop
    begin
      payload := public.student_login('O56A',demo,pin);
      assert payload->>'code'='PIN_HATALI' and not (payload ?| array['test_profile','token']);
    exception when raise_exception then
      assert sqlerrm='PIN_HATALI', sqlerrm;
    end;
  end loop;

  payload := public.student_login('O56A',pupil,current_setting('test.oyuncu_real_pin'));
  assert length(payload->>'token') > 0 and not (payload ? 'test_profile');
  assert public.student_home(payload->>'token')#>>'{me,id}'=pupil::text;
  assert public.student_login('O56A',pupil,'2348')->>'code'='PIN_HATALI';

  foreach payload in array array[public.student_home('o56-gercek'),
                                 public.student_home_with_schedule('o56-gercek')] loop
    assert array(select e->>'id' from jsonb_array_elements(payload->'classmates') e)
      = array[peer::text], 'Öğrenci ana ekranında yalnız gerçek arkadaş';
    assert payload#>>'{me,stars}'='14', '8 yıldız ve birincilikten 6 yıldız';
  end loop;

  payload := public.student_social('o56-gercek','state2');
  assert payload->'seen'=jsonb_build_object(peer,'recent');
  assert payload->'game'='null'::jsonb, 'Eski deneme daveti gerçek öğrenciye görünmez';
  begin
    perform public.student_activity('o56-gercek','profile',null,demo);
    raise assert_failure using message='Deneme profili için arkadaş etkinliği yazıldı';
  exception when raise_exception then
    assert sqlerrm='ARKADAS_YOK', sqlerrm;
  end;
  perform public.student_activity('o56-gercek','profile',null,peer);

  begin
    perform public.student_social('o56-gercek','invite2',demo);
    raise assert_failure using message='Deneme profiline davet gönderildi';
  exception when raise_exception then
    assert sqlerrm='ARKADAS_YOK', sqlerrm;
  end;
  payload := public.student_social('o56-gercek','invite2',peer);
  game_id := (payload#>>'{game,id}')::uuid;
  assert game_id is not null and payload#>>'{game,guest}'=peer::text;
  assert public.student_social('o56-arkadas','state2')->'game'=payload->'game';
  assert public.student_social('o56-gercek','cancel2',null,game_id)->'game'='null'::jsonb;
  assert public.student_social('o56-arkadas','state2')->'game'='null'::jsonb;

  payload := public.multiplication_race('o56-gercek','read','[]')->'rows';
  assert jsonb_array_length(payload)=1 and payload->0->>'name'='Gerçek 4' and payload->0->>'rank'='1';
  payload := public.student_ice_prizes('o56-gercek');
  assert payload->'final'='true'::jsonb and payload->'winners' =
    '[{"display_name":"Gerçek 4","mine":true,"rank":1,"stars":6}]'::jsonb,
    'Geçmiş deneme puanı ödüle ve gerçek öğrencinin sırasına katılmaz';
end $$;
reset role;

do $$
begin
  assert (select count(*)=1 and min(at)<clock_timestamp()-interval '19 minutes'
    from public.login_attempts where student_id='56000000-0000-4000-8000-000000000301'),
    'Açık deneme girişi önceki sayacı değiştirdi';
  assert not exists(select from odev_private.activity_events
    where student_id='56000000-0000-4000-8000-000000000301' and kind like 'login_%');
  assert not exists(select from public.student_sessions s join odev_private.test_profiles t using(student_id));
  assert exists(select from odev_private.activity_events
    where student_id='56000000-0000-4000-8000-000000000402'
      and peer_id='56000000-0000-4000-8000-000000000302' and kind='profile');
end $$;

set local role authenticated;
do $$
declare
  demo constant uuid := '56000000-0000-4000-8000-000000000301';
  other_demo constant uuid := '56000000-0000-4000-8000-000000000403';
  peer constant uuid := '56000000-0000-4000-8000-000000000302';
  pupil constant uuid := '56000000-0000-4000-8000-000000000402';
  payload jsonb;
  pin text;
begin
  -- Oturum iddiası eksik veya öğretmen başka bir sınıfın sahibi.
  foreach pin in array array['','56000000-0000-4000-8000-000000000002'] loop
    perform set_config('request.jwt.claim.sub',pin,true);
    begin
      perform public.teacher_test_profiles('O56A');
      raise assert_failure using message='Başka sınıfın deneme listesi döndü';
    exception when raise_exception then
      assert sqlerrm='YETKISIZ', sqlerrm;
    end;
    begin
      perform public.teacher_test_login('O56A',demo,'4582');
      raise assert_failure using message='Başka sınıfın deneme oturumu açıldı';
    exception when raise_exception then
      assert sqlerrm='YETKISIZ', sqlerrm;
    end;
  end loop;
  assert public.teacher_test_profiles('O56B')->0->>'id'=other_demo::text;

  perform set_config('request.jwt.claim.sub','56000000-0000-4000-8000-000000000001',true);
  payload := public.teacher_test_profiles('O56A');
  assert array(select e->>'id' from jsonb_array_elements(payload) e order by e->>'id')
    = array[demo::text,'56000000-0000-4000-8000-000000000401'], 'Öğretmen yalnız kendi deneme profillerini görür';
  assert not exists(select from jsonb_array_elements(payload) e where
    (select array_agg(k order by k) from jsonb_object_keys(e) k)
      <> array['animal','display_name','equipped','gender','grade','has_pin','id','is_test']
      or (e->'is_test' is distinct from 'true'::jsonb)
      or (e->'has_pin' is distinct from 'true'::jsonb));
  assert payload @> '[{"id":"56000000-0000-4000-8000-000000000301","grade":3,"animal":"cat","gender":"kiz","display_name":"Deneme 3"},
                     {"id":"56000000-0000-4000-8000-000000000401","grade":4,"display_name":"Deneme 4"}]'::jsonb;

  foreach pin in array array['0000','12345'] loop
    begin
      payload := public.teacher_test_login('O56A',demo,pin);
      assert payload->>'code'='PIN_HATALI' and not (payload ?| array['test_profile','token']);
    exception when raise_exception then
      assert sqlerrm='PIN_HATALI', sqlerrm;
    end;
  end loop;
  begin
    perform public.teacher_test_login('O56A',pupil,current_setting('test.oyuncu_real_pin'));
    raise assert_failure using message='Öğretmen deneme girişi gerçek profili açtı';
  exception when raise_exception then
    assert sqlerrm='YETKISIZ', sqlerrm;
  end;
  begin
    perform public.teacher_test_login('O56A',other_demo,'4582');
    raise assert_failure using message='Öğretmen doğru sınıf koduyla yabancı deneme profili açtı';
  exception when raise_exception then
    assert sqlerrm='YETKISIZ', sqlerrm;
  end;
  payload := public.teacher_test_login('O56A',demo,'4582');
  assert (select array_agg(k order by k) from jsonb_object_keys(payload) k)=array['prizes','snapshot','test_profile'];
  assert jsonb_typeof(payload#>'{test_profile,owned}')='array';
  assert payload#>>'{test_profile,me,id}'=demo::text;
  assert not ((payload#>'{test_profile,me}') ?| array['pin','pin_hash','class_id','token']);
  assert payload#>>'{test_profile,me,stars}'='8';
  assert (select array_agg(k order by k) from jsonb_object_keys(payload->'snapshot') k)
    = array['home','practice','tasks'];
  assert payload#>>'{snapshot,home,me,id}'=demo::text;
  assert array(select e->>'id' from jsonb_array_elements(payload#>'{snapshot,home,classmates}') e order by e->>'id')
    = array[peer::text,pupil::text], 'Deneme görünümünün sınıf arkadaşları gerçek oyuncular';
  assert payload->'prizes'='null'::jsonb;
  payload := public.teacher_test_login('O56A','56000000-0000-4000-8000-000000000401','4582');
  assert payload#>'{prizes,winners}'='[{"display_name":"Gerçek 4","mine":false,"rank":1,"stars":6}]'::jsonb;
  assert payload#>>'{test_profile,me,stars}'='8';
  begin
    perform public.teacher_student_preview('56000000-0000-4000-8000-0000000000c1',demo);
    raise assert_failure using message='Deneme öğrencisinin önizlemesi PIN olmadan açıldı';
  exception when raise_exception then
    assert sqlerrm='YETKISIZ', sqlerrm;
  end;

  payload := public.teacher_student_preview('56000000-0000-4000-8000-0000000000c1',pupil);
  assert array(select e->>'id' from jsonb_array_elements(payload#>'{home,classmates}') e)
    = array[peer::text], 'Öğretmen önizlemesinde yalnız gerçek arkadaş';
  payload := public.teacher_multiplication_ranks('O56A');
  assert jsonb_array_length(payload)=1 and payload->0->>'name'='Gerçek 4' and payload->0->>'rank'='1';
end $$;
reset role;

do $$
begin
  assert not exists(select from public.student_sessions s join odev_private.test_profiles t using(student_id));
end $$;
rollback;
\endif
