-- Yalnız yerel deneme veritabanında, 0049 kurulduktan sonra: psql -X -f supabase/tests/mangala.sql
\set ON_ERROR_STOP on
begin;
set local timezone = 'America/Los_Angeles';
set local plpgsql.check_asserts = on;
insert into auth.users(id) values ('48000000-0000-4000-8000-000000000001');
set local request.jwt.claim.sub = '48000000-0000-4000-8000-000000000001';
insert into public.classes(name,code,teacher_id)
  select code, code, auth.uid() from (values ('M48'),('M48X')) t(code);
insert into public.students(class_id, display_name, animal, grade, stars_bonus)
  select c.id, x.n, 'none', x.grade, x.stars from
    (values ('M48','A',3,4), ('M48','B',4,2), ('M48','C',3,0), ('M48X','D',3,2))
    x(code,n,grade,stars) join public.classes c using (code);
insert into public.student_sessions(token, student_id)
  select 'm48-' || s.display_name, s.id from public.students s join public.classes c on c.id = s.class_id
  where c.code in ('M48','M48X');
insert into public.shop_items(id,slot,name,price) values ('m48_item','hat','Deneme',2);
-- 0048 döneminde ödenmiş ücret yeni maçlardan bağımsız kalır.
insert into odev_private.mangala_fees(game_id,student_id,paid)
  select gen_random_uuid(),student_id,2 from public.student_sessions where token = 'm48-A';

create function pg_temp.err(tok text, act text, target uuid default null, game uuid default null,
  pit integer default null, version integer default null) returns text language plpgsql as $$
begin
  perform public.student_social(tok, act, target, game, pit, version);
  return 'BEKLENMEYEN_BASARI';
exception when raise_exception then return sqlerrm;
end;
$$;

set local role anon;
do $$
begin
  assert public.student_social('m48-A') = jsonb_build_object(
    'seen', '{}'::jsonb, 'game', null, 'stars', 2, 'league', jsonb_build_object(
      'week', date_trunc('week', clock_timestamp() at time zone 'Europe/Istanbul')::date,
      'reward', 'homework', 'scores', '[]'::jsonb));
  perform public.student_social('m48-B','touch');
  perform public.student_social('m48-B','touch');
  perform public.student_social('m48-D','touch');
end;
$$;
reset role;

do $$
declare
  a uuid := odev_private.session_student('m48-A');
  b uuid := odev_private.session_student('m48-B');
  c uuid := odev_private.session_student('m48-C');
  d uuid := odev_private.session_student('m48-D');
  k uuid := (select class_id from public.students where id = a);
  gid uuid;
  j jsonb;
  first_tok text;
  other_tok text;
  first_pit integer;
  last_seen_at timestamptz;
  istanbul_day date := (clock_timestamp() at time zone 'Europe/Istanbul')::date;
  rpc text := 'public.student_social(text,text,uuid,uuid,integer,integer)';
  role_name text;
begin
  assert has_function_privilege('anon',rpc,'execute');
  assert not has_function_privilege('authenticated',rpc,'execute');
  foreach role_name in array array['anon','authenticated'] loop
    assert not has_function_privilege(role_name,'odev_private.mangala_move(integer[],boolean,integer)','execute');
    assert not has_function_privilege(role_name,'odev_private.clear_social_on_transfer()','execute');
    assert not has_table_privilege(role_name,'odev_private.student_presence','select,insert,update,delete');
    assert not has_table_privilege(role_name,'odev_private.mangala_games','select,insert,update,delete');
    assert not has_table_privilege(role_name,'odev_private.mangala_fees','select,insert,update,delete');
    assert not has_table_privilege(role_name,'odev_private.mangala_scores','select,insert,update,delete');
    assert not has_table_privilege(role_name,'odev_private.mangala_rewards','select,insert,update,delete');
    assert not has_function_privilege(role_name,
      'odev_private.mangala_homework(uuid,uuid,date,timestamptz)','execute');
  end loop;
  assert pg_temp.err('m48-invalid','state') = 'OTURUM_YOK';
  assert pg_temp.err('m48-A',null) = 'ISLEM_GECERSIZ';
  assert pg_temp.err('m48-A','update') = 'ISLEM_GECERSIZ';
  assert (select count(*) from odev_private.student_presence where student_id in (a,b,c,d)) = 2;
  assert public.student_social('m48-A')->'seen' = jsonb_build_object(b,'recent');
  assert public.student_social('m48-B')->'seen' = '{}'::jsonb;
  assert public.student_social('m48-D')->'seen' = '{}'::jsonb;
  update odev_private.student_presence set last_seen = ((istanbul_day - 1) + time '00:01')
    at time zone 'Europe/Istanbul' where student_id = b;
  assert public.student_social('m48-A')->'seen' = jsonb_build_object(b,'yesterday');
  update odev_private.student_presence set last_seen = clock_timestamp() - interval '6 minutes'
    where student_id = b returning last_seen into last_seen_at;
  assert public.student_social('m48-A')->'seen' = jsonb_build_object(b,
    case when (last_seen_at at time zone 'Europe/Istanbul')::date = istanbul_day then 'today' else 'yesterday' end);
  update odev_private.student_presence set last_seen = clock_timestamp() - interval '72 hours' where student_id = b;
  assert public.student_social('m48-A')->'seen' = jsonb_build_object(b,'older');

  assert pg_temp.err('m48-A','invite',a) = 'ARKADAS_YOK';
  assert pg_temp.err('m48-A','invite',d) = 'ARKADAS_YOK';
  gid := (public.student_social('m48-C','invite',a)#>>'{game,id}')::uuid;
  assert public.student_social('m48-A','decline',null,gid)->'game' = 'null'::jsonb;
  j := public.student_social('m48-A','invite',b);
  gid := (j#>>'{game,id}')::uuid;
  assert j->>'stars' = '2' and j#>>'{game,status}' = 'pending' and j#>'{game,rewarded}' = 'false'::jsonb;
  assert (j#>>'{game,expires_at}')::timestamptz between clock_timestamp()+interval '299 seconds' and clock_timestamp()+interval '5 minutes';
  assert public.student_social('m48-B')->'game' = j->'game';
  assert public.student_social('m48-C')->'game' = 'null'::jsonb;
  assert public.student_social('m48-D')->'game' = 'null'::jsonb;
  assert pg_temp.err('m48-B','invite',a) = 'OYUN_MESGUL';
  assert pg_temp.err('m48-A','invite',c) = 'OYUN_MESGUL';
  assert pg_temp.err('m48-D','accept',null,gid) = 'OYUN_YOK';
  assert pg_temp.err('m48-C','decline',null,gid) = 'OYUN_YOK';
  assert pg_temp.err('m48-A','accept',null,gid) = 'OYUN_YOK';
  assert pg_temp.err('m48-A','decline',null,gid) = 'OYUN_YOK';
  assert pg_temp.err('m48-B','cancel',null,gid) = 'OYUN_YOK';
  assert pg_temp.err('m48-B','move',null,gid,7,0) = 'OYUN_YOK';
  assert public.student_social('m48-A','cancel',null,gid)->'game' = 'null'::jsonb;
  assert pg_temp.err('m48-A','invite',c) = 'DAVET_BEKLE';
  update odev_private.mangala_games set expires_at = clock_timestamp() + interval '60 seconds' where id = gid;
  assert pg_temp.err('m48-A','invite',b) = 'DAVET_BEKLE';
  gid := (public.student_social('m48-A','invite',c)#>>'{game,id}')::uuid;
  assert public.student_social('m48-C','decline',null,gid)->'game' = 'null'::jsonb;
  assert odev_private.balance(a) = 2 and odev_private.balance(c) = 0;
  update odev_private.mangala_games set expires_at = clock_timestamp() where host = a;
  gid := (public.student_social('m48-A','invite',b)#>>'{game,id}')::uuid;
  update odev_private.mangala_games set expires_at = clock_timestamp() where id = gid;
  assert pg_temp.err('m48-B','accept',null,gid) = 'OYUN_YOK';
  assert public.student_social('m48-A')->'game' = 'null'::jsonb;

  -- Mağazada kalan yıldız harcansa bile iki sıfır bakiyeli arkadaş oynayabilir.
  gid := (public.student_social('m48-A','invite',b)#>>'{game,id}')::uuid;
  assert public.buy_item('m48-A','m48_item',2)->>'stars' = '0';
  assert public.buy_item('m48-B','m48_item',2)->>'stars' = '0';
  j := public.student_social('m48-B','accept',null,gid);
  assert j->>'stars' = '0' and j#>>'{game,status}' = 'playing' and j#>>'{game,version}' = '1';
  assert j#>'{game,board}' = '[4,4,4,4,4,4,0,4,4,4,4,4,4,0]'::jsonb;
  assert (j#>>'{game,expires_at}')::timestamptz between clock_timestamp()+interval '23 hours 59 minutes' and clock_timestamp()+interval '24 hours';
  assert pg_temp.err('m48-B','accept',null,gid) = 'OYUN_YOK';
  assert pg_temp.err('m48-C','resign',null,gid) = 'OYUN_YOK';
  assert public.student_home('m48-A')#>>'{me,stars}' = '0';
  assert public.teacher_student_preview(k,a)#>>'{home,me,stars}' = '0';
  assert (select stars from public.teacher_star_balances(k) where student_id = a) = 0;
  assert (select count(*) from odev_private.mangala_fees where student_id = a) = 1;

  if (j#>>'{game,turn}')::uuid = a then
    first_tok := 'm48-A'; other_tok := 'm48-B'; first_pit := 3;
  else
    first_tok := 'm48-B'; other_tok := 'm48-A'; first_pit := 10;
  end if;
  assert pg_temp.err(other_tok,'move',null,gid,0,1) = 'SIRA_SENDE_DEGIL';
  assert pg_temp.err(first_tok,'move',null,gid,6,1) = 'HAMLE_GECERSIZ';
  assert pg_temp.err(first_tok,'move',null,gid,(first_pit+7)%14,1) = 'HAMLE_GECERSIZ';
  assert pg_temp.err(first_tok,'move',null,gid,null,1) = 'HAMLE_GECERSIZ';
  assert pg_temp.err(first_tok,'move',null,gid,first_pit,null) = 'OYUN_GUNCELLENDI';
  j := public.student_social(first_tok,'move',null,gid,first_pit,1);
  assert j#>>'{game,version}' = '2' and j#>>'{game,turn}' = odev_private.session_student(first_tok)::text;
  assert pg_temp.err(first_tok,'move',null,gid,first_pit,1) = 'OYUN_GUNCELLENDI';
  assert public.student_social(other_tok)->'game' = j->'game';
  j := public.student_social('m48-A','resign',null,gid);
  assert j#>>'{game,reason}' = 'resign' and (j#>>'{game,winner}')::uuid = b;
  assert pg_temp.err('m48-B','resign',null,gid) = 'OYUN_YOK';
  assert j#>'{game,rewarded}' = 'false'::jsonb;
  assert j#>'{league,scores}' = '[]'::jsonb;

  -- Önceki sonuç yeni oyunu engellemez. Beraberlikte her iki hazine puanı lige yazılır.
  j := public.student_social('m48-A','invite',b);
  assert j#>>'{game,status}' = 'pending';
  gid := (j#>>'{game,id}')::uuid;
  perform public.student_social('m48-B','accept',null,gid);
  update odev_private.mangala_games set board = '{0,0,0,0,0,1,22,1,0,0,0,0,0,24}', turn = a where id = gid;
  assert pg_temp.err('m48-A','move',null,gid,0,1) = 'HAMLE_GECERSIZ';
  j := public.student_social('m48-A','move',null,gid,5,1);
  assert j#>>'{game,reason}' = 'complete' and j#>'{game,winner}' = 'null'::jsonb;
  assert j#>'{game,board}' = '[0,0,0,0,0,0,24,0,0,0,0,0,0,24]'::jsonb;
  assert j->>'stars' = '0' and j#>'{game,rewarded}' = 'false'::jsonb;
  assert jsonb_array_length(j#>'{league,scores}') = 2;
  assert j#>'{league,scores}' @> jsonb_build_array(
    jsonb_build_object('id',a,'best',24), jsonb_build_object('id',b,'best',24));
  assert public.student_social('m48-C')#>'{league,scores}' = j#>'{league,scores}';
  assert public.student_social('m48-D')#>'{league,scores}' = '[]'::jsonb;
  begin
    perform public.buy_item('m48-C','m48_item',2);
    raise exception 'Mağaza eksi bakiyeye izin verdi';
  exception when raise_exception then assert sqlerrm = 'YETERSIZ_YILDIZ', sqlerrm;
  end;
  update odev_private.mangala_games set expires_at = clock_timestamp() where host = a;
  assert public.student_social('m48-A')->'game' = 'null'::jsonb;
  -- Süresi dolan maçın tahtası ve puanı kayda girmez.
  update odev_private.mangala_games set expires_at = clock_timestamp() where host = c;
  gid := (public.student_social('m48-C','invite',b)#>>'{game,id}')::uuid;
  perform public.student_social('m48-B','accept',null,gid);
  update odev_private.mangala_games set expires_at = clock_timestamp() where id = gid;
  assert pg_temp.err('m48-C','move',null,gid,3,1) = 'OYUN_YOK';
  assert public.student_social('m48-C')->'game' = 'null'::jsonb and odev_private.balance(c) = 0;
  assert (public.student_social('m48-C')#>'{league,scores}') = j#>'{league,scores}';

  -- Sınıf değiştirilebildiği durumda eski davet ve son görülme yeni sınıfa taşınmaz.
  perform public.student_social('m48-C','touch');
  perform public.student_social('m48-C','invite',a);
  perform public.student_logout('m48-C');
  update public.students set class_id = (select class_id from public.students where id = d) where id = c;
  assert public.student_social('m48-D')->'seen' = '{}'::jsonb;
  assert public.student_social('m48-A')->'game' = 'null'::jsonb;
  assert odev_private.balance(c) = 0;
  delete from public.students where id = b;
  assert odev_private.balance(a) = 0;
  assert public.student_social('m48-A')->'seen' = '{}'::jsonb;
  perform public.student_logout('m48-A');
  assert pg_temp.err('m48-A','touch') = 'OTURUM_YOK';
end;
$$;

create function pg_temp.submit_for_league(tok text, delivered_at timestamptz)
returns void language plpgsql as $$
declare
  who public.students := (select s from public.students s where s.id = odev_private.session_student(tok));
  aid uuid;
begin
  insert into public.assignments(class_id,grade,title,opens_at,closes_at,questions)
    values (who.class_id,who.grade,'Lig denemesi',delivered_at - interval '1 hour',delivered_at + interval '1 hour',
      '[{"id":"q","type":"mc","text":"1+1","options":["1","2"],"answer":1}]'::jsonb)
    returning id into aid;
  insert into public.submissions(assignment_id,student_id,answers,correct,total,stars_earned,source,created_at)
    values (aid,who.id,'{}',0,1,10,'kagit',delivered_at);
end;
$$;

-- Gerçek davet, kabul ve son hamle RPC'leri. Yalnız maçın son pozisyonu hazırlanır.
create function pg_temp.finish_match(host_tok text, guest_tok text, host_total integer)
returns jsonb language plpgsql as $$
declare
  host_id uuid := odev_private.session_student(host_tok);
  guest_id uuid := odev_private.session_student(guest_tok);
  gid uuid := (public.student_social(host_tok,'invite',guest_id)#>>'{game,id}')::uuid;
begin
  perform public.student_social(guest_tok,'accept',null,gid);
  update odev_private.mangala_games set
    board = array[0,0,0,0,0,1,host_total-2,1,0,0,0,0,0,48-host_total], turn = host_id
    where id = gid;
  return public.student_social(host_tok,'move',null,gid,5,1);
end;
$$;

do $$
declare
  week_start date := date_trunc('week', clock_timestamp() at time zone 'Europe/Istanbul')::date;
  starts_at timestamptz := week_start::timestamp at time zone 'Europe/Istanbul';
  a uuid;
  b uuid;
  c uuid;
  d uuid;
  k uuid;
  destination uuid;
  j jsonb;
  expected_scores jsonb;
begin
  insert into public.classes(name,code,teacher_id)
    select code, code, auth.uid() from (values ('M49'),('M49X')) t(code);
  insert into public.students(class_id,display_name,animal,grade)
    select cls.id, x.n, 'none', 3 from
      (values ('M49','A'),('M49','B'),('M49','C'),('M49X','D')) x(code,n)
      join public.classes cls using (code);
  insert into public.student_sessions(token,student_id)
    select 'm49-' || s.display_name, s.id from public.students s join public.classes cls on cls.id = s.class_id
    where cls.code in ('M49','M49X');
  a := odev_private.session_student('m49-A');
  b := odev_private.session_student('m49-B');
  c := odev_private.session_student('m49-C');
  d := odev_private.session_student('m49-D');
  select class_id into k from public.students where id = a;
  select class_id into destination from public.students where id = d;

  -- Bir önceki haftanın son anındaki teslim ve puan bu haftaya sayılmaz.
  perform pg_temp.submit_for_league('m49-A',starts_at - interval '1 microsecond');
  insert into odev_private.mangala_scores(student_id,week_start,best) values (b,week_start - 7,48);
  insert into odev_private.mangala_rewards(student_id,week_start,game_id,earned)
    values (a,week_start - 7,gen_random_uuid(),2);
  assert public.student_social('m49-A')#>'{league,scores}' = '[]'::jsonb;
  assert public.student_social('m49-A')#>>'{league,reward}' = 'homework';
  j := pg_temp.finish_match('m49-A','m49-B',32);
  assert j#>>'{game,winner}' = a::text and j#>'{game,rewarded}' = 'false'::jsonb;
  assert j->>'stars' = '12' and j#>>'{league,reward}' = 'homework';
  assert (select best from odev_private.mangala_scores where student_id = b) = 16;

  -- İleri tarihli teslim ödül hakkı vermez. Pazartesi 00.00 dahildir.
  perform pg_temp.submit_for_league('m49-A',starts_at + interval '7 days');
  assert public.student_social('m49-A')#>>'{league,reward}' = 'homework';
  perform pg_temp.submit_for_league('m49-A',starts_at);
  j := public.student_social('m49-A');
  assert j#>>'{league,reward}' = 'ready' and j#>'{game,rewarded}' = 'false'::jsonb;
  -- Ödevini veren oyuncu kaybettiğinde ödül hakkı devam eder.
  j := pg_temp.finish_match('m49-A','m49-B',18);
  assert j#>>'{game,winner}' = b::text and j#>'{game,rewarded}' = 'false'::jsonb;
  assert j->>'stars' = '32' and j#>>'{league,reward}' = 'ready';
  assert public.student_social('m49-B')->>'stars' = '0';

  j := pg_temp.finish_match('m49-A','m49-B',28);
  assert j#>>'{game,winner}' = a::text and j#>'{game,rewarded}' = 'true'::jsonb;
  assert j->>'stars' = '34' and j#>>'{league,reward}' = 'earned';
  expected_scores := jsonb_build_array(jsonb_build_object('id',a,'best',32),jsonb_build_object('id',b,'best',30));
  assert jsonb_array_length(j#>'{league,scores}') = 2;
  assert j#>'{league,scores}' @> expected_scores and j#>'{league,scores}' <@ expected_scores;
  assert public.student_social('m49-A')#>'{game,rewarded}' = 'true'::jsonb;
  j := public.student_social('m49-B');
  assert j#>'{game,rewarded}' = 'false'::jsonb and j#>>'{league,reward}' = 'homework';
  assert j#>'{league,scores}' @> expected_scores and j#>'{league,scores}' <@ expected_scores;
  assert public.student_social('m49-C')->'game' = 'null'::jsonb;
  assert public.student_social('m49-D')->'game' = 'null'::jsonb;
  assert public.student_social('m49-D')#>'{league,scores}' = '[]'::jsonb;
  assert public.student_home('m49-A')#>>'{me,stars}' = '34';
  assert public.teacher_student_preview(k,a)#>>'{home,me,stars}' = '34';
  assert (select stars from public.teacher_star_balances(k) where student_id = a) = 34;

  j := pg_temp.finish_match('m49-A','m49-B',36);
  assert j#>'{game,rewarded}' = 'false'::jsonb and j->>'stars' = '34';
  assert j#>'{league,scores}' @> jsonb_build_array(
    jsonb_build_object('id',a,'best',36),jsonb_build_object('id',b,'best',30));

  -- Eski sınıfta teslimi bulunan iki öğrenci için yönetimsel aktarımı canlandır.
  -- Bu senaryoda eski kayıtlar kalsın diye yalnız sınıf değiştirme kısıtı açılır.
  perform pg_temp.submit_for_league('m49-C',starts_at);
  perform public.student_logout('m49-A');
  perform public.student_logout('m49-C');
  alter table public.students disable trigger students_preserve_ancestry;
  update public.students set class_id = destination where id in (a,c);
  alter table public.students enable trigger students_preserve_ancestry;
  insert into public.student_sessions(token,student_id) values ('m49-A',a),('m49-C',c);
  assert public.student_social('m49-A')->'game' = 'null'::jsonb;
  assert public.student_social('m49-A')->>'stars' = '34';
  assert public.student_social('m49-D')#>'{league,scores}' = '[]'::jsonb;
  assert public.student_social('m49-B')#>'{league,scores}' = jsonb_build_array(jsonb_build_object('id',b,'best',30));
  assert public.student_social('m49-C')#>>'{league,reward}' = 'homework';
  j := pg_temp.finish_match('m49-C','m49-D',30);
  assert j#>'{game,rewarded}' = 'false'::jsonb and j->>'stars' = '10';
  perform pg_temp.submit_for_league('m49-A',starts_at);
  j := pg_temp.finish_match('m49-A','m49-D',26);
  assert j#>'{game,rewarded}' = 'false'::jsonb and j->>'stars' = '44';
  assert j#>'{league,scores}' @> jsonb_build_array(jsonb_build_object('id',a,'best',26));
  delete from public.students where id = d;
  assert public.student_social('m49-A')->'game' = 'null'::jsonb;
  assert public.student_social('m49-A')->>'stars' = '44';
  assert (select count(*) from odev_private.mangala_rewards where student_id = a) = 2;
end;
$$;

do $$
declare r record;
begin
  -- Tek taş, karşı kuyuyu alma ve rakibin çift olan kuyusunu toplama.
  select * into r from odev_private.mangala_move('{1,0,1,0,0,0,20,1,0,0,0,3,0,22}',true,0);
  assert r.board = '{0,0,1,0,0,0,24,1,0,0,0,0,0,22}'::int[] and not r.done and not r.again;
  select * into r from odev_private.mangala_move('{3,1,0,0,0,0,20,1,0,0,0,0,3,20}',false,12);
  assert r.board = '{0,1,0,0,0,0,20,1,0,0,0,0,1,25}'::int[];
  -- Bir turu aşan dağıtımda karşı hazine atlanır.
  select * into r from odev_private.mangala_move('{15,0,0,0,0,0,10,0,0,0,0,0,0,23}',true,0);
  assert r.board = '{2,2,1,1,1,1,11,1,1,1,1,1,1,23}'::int[];
  -- Rakibin son kuyusu çift olup alınırsa önce boşalan taraf kalan taşları alır.
  select * into r from odev_private.mangala_move('{2,0,0,0,0,3,20,1,0,0,0,0,0,22}',true,5);
  assert r.done and r.board = '{0,0,0,0,0,0,23,0,0,0,0,0,0,25}'::int[];
end;
$$;
rollback;
\echo 'Mangala, yaklaşık etkinlik, yetki, lig ve bakiye kontrolleri geçti.'
