-- Yalnız yerel deneme veritabanında, 0051 kurulduktan sonra: psql -X -f supabase/tests/mangala.sql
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
    (values ('M48','A',3,4), ('M48','B',4,2), ('M48','C',3,2), ('M48X','D',3,2))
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
  assert public.student_social('m48-A','state2') = jsonb_build_object(
    'seen', '{}'::jsonb, 'game', null, 'expired_game', null, 'stars', 2);
  perform public.student_social('m48-B','touch2');
  perform public.student_social('m48-B','touch2');
  perform public.student_social('m48-D','touch2');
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
    assert not has_table_privilege(role_name,'odev_private.mangala_transfers','select,insert,update,delete');
    assert not has_function_privilege(role_name,'odev_private.mangala_balance_at(uuid,timestamptz)','execute');
    assert not has_function_privilege(role_name,'odev_private.mangala_funds(uuid)','execute');
    assert not has_table_privilege(role_name,'odev_private.mangala_scores','select,insert,update,delete');
    assert not has_table_privilege(role_name,'odev_private.mangala_rewards','select,insert,update,delete');
    assert not has_function_privilege(role_name,
      'odev_private.mangala_homework(uuid,uuid,date,timestamptz)','execute');
  end loop;
  assert pg_temp.err('m48-invalid','state2') = 'OTURUM_YOK';
  assert pg_temp.err('m48-A',null) = 'ISLEM_GECERSIZ';
  assert pg_temp.err('m48-A','update') = 'ISLEM_GECERSIZ';
  assert (select count(*) from odev_private.student_presence where student_id in (a,b,c,d)) = 2;
  assert public.student_social('m48-A','state2')->'seen' = jsonb_build_object(b,'recent');
  assert public.student_social('m48-B','state2')->'seen' = '{}'::jsonb;
  assert public.student_social('m48-D','state2')->'seen' = '{}'::jsonb;
  update odev_private.student_presence set last_seen = ((istanbul_day - 1) + time '00:01')
    at time zone 'Europe/Istanbul' where student_id = b;
  assert public.student_social('m48-A','state2')->'seen' = jsonb_build_object(b,'yesterday');
  update odev_private.student_presence set last_seen = clock_timestamp() - interval '6 minutes'
    where student_id = b returning last_seen into last_seen_at;
  assert public.student_social('m48-A','state2')->'seen' = jsonb_build_object(b,
    case when (last_seen_at at time zone 'Europe/Istanbul')::date = istanbul_day then 'today' else 'yesterday' end);
  update odev_private.student_presence set last_seen = clock_timestamp() - interval '72 hours' where student_id = b;
  assert public.student_social('m48-A','state2')->'seen' = jsonb_build_object(b,'older');

  assert pg_temp.err('m48-A','invite2',a) = 'ARKADAS_YOK';
  assert pg_temp.err('m48-A','invite2',d) = 'ARKADAS_YOK';
  gid := (public.student_social('m48-C','invite2',a)#>>'{game,id}')::uuid;
  assert public.student_social('m48-A','decline2',null,gid)->'game' = 'null'::jsonb;
  j := public.student_social('m48-A','invite2',b);
  gid := (j#>>'{game,id}')::uuid;
  assert j->>'stars' = '2' and j#>>'{game,status}' = 'pending' and j#>>'{game,stake}' = '2' and not j ? 'league';
  assert (j#>>'{game,expires_at}')::timestamptz between clock_timestamp()+interval '299 seconds' and clock_timestamp()+interval '5 minutes';
  assert public.student_social('m48-B','state2')->'game' = j->'game';
  assert public.student_social('m48-B')->'game' = 'null'::jsonb;
  assert pg_temp.err('m48-B','accept',null,gid) = 'GUNCELLE';
  assert pg_temp.err('m48-B','decline',null,gid) = 'GUNCELLE';
  assert pg_temp.err('m48-C','invite',d) = 'GUNCELLE';
  assert public.student_social('m48-C','state2')->'game' = 'null'::jsonb;
  assert public.student_social('m48-D','state2')->'game' = 'null'::jsonb;
  assert pg_temp.err('m48-B','invite2',a) = 'OYUN_MESGUL';
  assert pg_temp.err('m48-A','invite2',c) = 'OYUN_MESGUL';
  assert pg_temp.err('m48-D','accept2',null,gid) = 'OYUN_YOK';
  assert pg_temp.err('m48-C','decline2',null,gid) = 'OYUN_YOK';
  assert pg_temp.err('m48-A','accept2',null,gid) = 'OYUN_YOK';
  assert pg_temp.err('m48-A','decline2',null,gid) = 'OYUN_YOK';
  assert pg_temp.err('m48-B','cancel2',null,gid) = 'OYUN_YOK';
  assert pg_temp.err('m48-B','move2',null,gid,7,0) = 'OYUN_YOK';
  assert public.student_social('m48-A','cancel2',null,gid)->'game' = 'null'::jsonb;
  assert pg_temp.err('m48-A','invite2',c) = 'DAVET_BEKLE';
  update odev_private.mangala_games set expires_at = clock_timestamp() + interval '60 seconds' where id = gid;
  assert pg_temp.err('m48-A','invite2',b) = 'DAVET_BEKLE';
  gid := (public.student_social('m48-A','invite2',c)#>>'{game,id}')::uuid;
  assert public.student_social('m48-C','decline2',null,gid)->'game' = 'null'::jsonb;
  assert odev_private.balance(a) = 2 and odev_private.balance(c) = 2;
  update odev_private.mangala_games set expires_at = clock_timestamp() where host = a;
  gid := (public.student_social('m48-A','invite2',b)#>>'{game,id}')::uuid;
  update odev_private.mangala_games set expires_at = clock_timestamp() where id = gid;
  assert pg_temp.err('m48-B','accept2',null,gid) = 'OYUN_YOK';
  assert public.student_social('m48-A','state2')->'game' = 'null'::jsonb;

  -- Davetten sonraki alışveriş ve üçüncü kişi kabul hakkı vermez.
  gid := (public.student_social('m48-A','invite2',b)#>>'{game,id}')::uuid;
  assert public.buy_item('m48-A','m48_item',2)->>'stars' = '0';
  assert pg_temp.err('m48-B','accept2',null,gid) = 'OYUN_BASLAYAMADI';
  assert public.student_social('m48-B','state2')->>'stars' = '2';
  update public.students set stars_bonus=6 where id=a;
  j := public.student_social('m48-B','accept2',null,gid);
  assert j->>'stars' = '0' and j#>>'{game,status}' = 'playing' and j#>>'{game,version}' = '1';
  assert j#>'{game,board}' = '[4,4,4,4,4,4,0,4,4,4,4,4,4,0]'::jsonb;
  assert (j#>>'{game,expires_at}')::timestamptz between clock_timestamp()+interval '23 hours 59 minutes' and clock_timestamp()+interval '24 hours';
  assert pg_temp.err('m48-B','accept2',null,gid) = 'OYUN_YOK';
  assert pg_temp.err('m48-C','resign2',null,gid) = 'OYUN_YOK';
  assert public.student_home('m48-A')#>>'{me,stars}' = '0';
  begin
    perform public.buy_item('m48-B','m48_item',2);
    assert false, 'Ayrılmış yıldızlar harcandı';
  exception when raise_exception then assert sqlerrm = 'YETERSIZ_YILDIZ'; end;
  assert public.teacher_student_preview(k,a)#>>'{home,me,stars}' = '0';
  assert (select stars from public.teacher_star_balances(k) where student_id = a) = 0;
  assert (select count(*) from odev_private.mangala_fees where student_id = a) = 1;

  assert pg_temp.err('m48-B','resign',null,gid) = 'GUNCELLE';
  assert pg_temp.err('m48-B','move',null,gid,7,1) = 'GUNCELLE';
  if (j#>>'{game,turn}')::uuid = a then
    first_tok := 'm48-A'; other_tok := 'm48-B'; first_pit := 3;
  else
    first_tok := 'm48-B'; other_tok := 'm48-A'; first_pit := 10;
  end if;
  assert pg_temp.err(other_tok,'move2',null,gid,0,1) = 'SIRA_SENDE_DEGIL';
  assert pg_temp.err(first_tok,'move2',null,gid,6,1) = 'HAMLE_GECERSIZ';
  assert pg_temp.err(first_tok,'move2',null,gid,(first_pit+7)%14,1) = 'HAMLE_GECERSIZ';
  assert pg_temp.err(first_tok,'move2',null,gid,null,1) = 'HAMLE_GECERSIZ';
  assert pg_temp.err(first_tok,'move2',null,gid,first_pit,null) = 'OYUN_GUNCELLENDI';
  j := public.student_social(first_tok,'move2',null,gid,first_pit,1);
  assert j#>>'{game,version}' = '2' and j#>>'{game,turn}' = odev_private.session_student(first_tok)::text;
  assert pg_temp.err(first_tok,'move2',null,gid,first_pit,1) = 'OYUN_GUNCELLENDI';
  assert public.student_social(other_tok,'state2')->'game' = j->'game';
  j := public.student_social('m48-A','resign2',null,gid);
  assert j#>>'{game,reason}' = 'resign' and (j#>>'{game,winner}')::uuid = b;
  assert pg_temp.err('m48-B','resign2',null,gid) = 'OYUN_YOK';
  assert j->>'stars' = '0' and public.student_social('m48-B','state2')->>'stars' = '4';
  assert (select count(*)=2 and sum(delta)=0 from odev_private.mangala_transfers where game_id=gid);
  assert pg_temp.err('m48-A','invite2',b) = 'YILDIZ_YETERSIZ';
  assert not j ? 'league' and not (j->'game') ? 'rewarded';
  assert pg_temp.err('m48-A','move2',null,gid,0,1) = 'OYUN_YOK';
  -- Henüz kabul edilmemiş davet yıldız ayırmaz. Az yıldızlı alıcı reddedebilir.
  gid := (public.student_social('m48-B','invite2',a)#>>'{game,id}')::uuid;
  assert public.student_social('m48-B','state2')->>'stars' = '4';
  assert pg_temp.err('m48-A','accept2',null,gid) = 'YILDIZ_YETERSIZ';
  perform public.student_social('m48-A','decline2',null,gid);
  assert odev_private.balance(a) = 0 and odev_private.balance(b) = 4;
end;
$$;

-- Gerçek davet, kabul ve son hamle RPC'leri. Yalnız maçın son pozisyonu hazırlanır.
create function pg_temp.finish_match(host_tok text, guest_tok text, host_total integer)
returns jsonb language plpgsql as $$
declare
  host_id uuid := odev_private.session_student(host_tok);
  guest_id uuid := odev_private.session_student(guest_tok);
  gid uuid := (public.student_social(host_tok,'invite2',guest_id)#>>'{game,id}')::uuid;
begin
  perform public.student_social(guest_tok,'accept2',null,gid);
  update odev_private.mangala_games set
    board = array[0,0,0,0,0,1,host_total-2,1,0,0,0,0,0,48-host_total], turn = host_id
    where id = gid;
  return public.student_social(host_tok,'move2',null,gid,5,1);
end;
$$;

do $$
declare
  a uuid := odev_private.session_student('m48-A');
  b uuid := odev_private.session_student('m48-B');
  c uuid := odev_private.session_student('m48-C');
  d uuid := odev_private.session_student('m48-D');
  gid uuid;
  j jsonb;
  n integer;
begin
  -- Önceki harcama ve ödül korunur. Yeni maçlarda teslim gerekmez.
  insert into odev_private.mangala_rewards(student_id,week_start,game_id)
    values (a,date_trunc('week', now())::date,gen_random_uuid());
  update public.students set stars_bonus=10 where id=a;
  update public.students set stars_bonus=6 where id=b;
  assert odev_private.balance(a)=6 and odev_private.balance(b)=8;
  j := pg_temp.finish_match('m48-A','m48-B',24);
  assert j#>>'{game,reason}'='complete' and j#>'{game,winner}'='null'::jsonb;
  assert odev_private.balance(a)=6 and odev_private.balance(b)=8;
  assert not exists (select from odev_private.mangala_transfers where game_id=(j#>>'{game,id}')::uuid);
  j := pg_temp.finish_match('m48-A','m48-B',33);
  assert j#>>'{game,winner}'=a::text and j->>'stars'='8' and odev_private.balance(b)=6;
  j := pg_temp.finish_match('m48-A','m48-B',30);
  assert j->>'stars'='10' and odev_private.balance(b)=4;
  j := pg_temp.finish_match('m48-A','m48-B',16);
  assert j#>>'{game,winner}'=b::text and j->>'stars'='8' and odev_private.balance(b)=6;
  assert (select count(*) from odev_private.mangala_rewards where student_id=a)=1;
  assert not exists (select from odev_private.mangala_scores where student_id in (a,b));
  assert public.teacher_student_preview((select class_id from public.students where id=a),a)#>>'{home,me,stars}'='8';
  select count(*) into n from odev_private.mangala_transfers where student_id in (a,b);
  assert n=8;
  -- 24 saat kaybolan tahtada iadeyi yeni maça veya zamanlayıcıya bağlama.
  gid := (public.student_social('m48-A','invite2',b)#>>'{game,id}')::uuid;
  perform public.student_social('m48-B','accept2',null,gid);
  assert odev_private.balance(a)=6 and odev_private.balance(b)=4;
  update odev_private.mangala_games set expires_at=clock_timestamp() where id=gid;
  assert odev_private.balance(a)=8 and odev_private.balance(b)=6;
  assert public.student_social('m48-A','state2')->>'expired_game'=gid::text;
  assert public.student_social('m48-B','state2')->>'expired_game'=gid::text;
  assert public.student_social('m48-C','state2')->>'expired_game' is null;
  assert pg_temp.err('m48-B','resign2',null,gid)='OYUN_YOK';
  -- Başlamış ücretsiz maç ve bekleyen eski davet.
  insert into odev_private.mangala_games(host,guest,turn,expires_at)
    values (a,b,a,now()+interval '5 minutes') returning id into gid;
  assert pg_temp.err('m48-B','accept2',null,gid)='GUNCELLE';
  update odev_private.mangala_games set status='playing' where id=gid;
  j := public.student_social('m48-B','resign2',null,gid);
  assert j#>>'{game,stake}'='0' and odev_private.balance(a)=8 and odev_private.balance(b)=6;
  assert (select count(*) from odev_private.mangala_transfers where student_id in (a,b))=n;
  -- Öğretmen kaybedenin tek yıldız kaynağını kaldırırsa borç yazılmaz.
  update odev_private.mangala_games set expires_at=clock_timestamp() where host=c and status='closed';
  gid := (public.student_social('m48-C','invite2',a)#>>'{game,id}')::uuid;
  perform public.student_social('m48-A','accept2',null,gid);
  update public.students set stars_bonus=0 where id=c;
  assert odev_private.balance(c)=0;
  j := public.student_social('m48-C','resign2',null,gid);
  assert j#>>'{game,stake}'='0' and odev_private.balance(a)=8 and odev_private.balance(c)=0;
  update public.students set stars_bonus=2 where id=c;
  gid := (public.student_social('m48-C','invite2',a)#>>'{game,id}')::uuid;
  perform public.student_social('m48-A','accept2',null,gid);
  assert odev_private.balance(a)=6;
  perform public.student_logout('m48-C');
  update public.students set class_id = (select class_id from public.students where id=d) where id=c;
  assert odev_private.balance(a)=8 and odev_private.balance(c)=2;
  assert not exists(select from odev_private.mangala_games where id=gid);
  delete from public.students where id=b;
  assert odev_private.balance(a)=8;
  assert (select count(*) from odev_private.mangala_transfers where student_id=a)=4;
  perform public.student_logout('m48-A');
  assert pg_temp.err('m48-A','touch2')='OTURUM_YOK';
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
\echo 'Mangala, yaklaşık etkinlik, yetki ve iki yönlü yıldız kontrolleri geçti.'
