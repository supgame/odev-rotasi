-- ICE_TEST=1 bash scripts/pg-star-test.sh ile yalnız geçici kümede.
set plpgsql.check_asserts=on;

create function t.ice_register_error(k text) returns text language plpgsql as $$
begin
  perform odev_private.register_ice_event(t.id(k));
  return 'BAŞARI';
exception when raise_exception then return sqlerrm;
end $$;

create function t.ice_save_error(n text,k text,p jsonb) returns text language plpgsql as $$
begin
  perform public.save_star_round('t-'||n,t.id(k),p);
  return 'BAŞARI';
exception when raise_exception then return sqlerrm;
end $$;

create function t.ice_read_error(token text) returns text language plpgsql as $$
begin
  perform public.student_ice_prizes(token);
  return 'BAŞARI';
exception when raise_exception then return sqlerrm;
end $$;

create function t.ice_winners(result jsonb) returns jsonb language sql immutable as $$
  select jsonb_object_agg(w->>'display_name',jsonb_build_array(w->'rank',w->'stars',w->'mine'))
  from jsonb_array_elements(result->'winners') w
$$;

do $$ declare r regrole; k text; begin
  assert (select relrowsecurity from pg_class where oid='odev_private.ice_events'::regclass);
  assert (select relrowsecurity from pg_class where oid='odev_private.ice_entries'::regclass);
  foreach r in array array['anon','authenticated','disarida']::regrole[] loop
    assert has_function_privilege(r,'public.student_ice_prizes(text)','execute')=(r='anon'::regrole);
    assert not has_function_privilege(r,'odev_private.register_ice_event(uuid)','execute');
    assert not has_table_privilege(r,'odev_private.ice_events','select,insert,update,delete,truncate,references,trigger');
    assert not has_table_privilege(r,'odev_private.ice_registration','select,insert,update,delete,truncate,references,trigger');
    assert not has_table_privilege(r,'odev_private.ice_entries','select,insert,update,delete,truncate,references,trigger');
  end loop;
  foreach k in array array['FUT3','END3','OPTION3','OTHER4','yok'] loop
    assert t.ice_register_error(k)='OYUN_YOK', k;
  end loop;
  assert not exists (select from odev_private.ice_events);

  assert t.ice_register_error('A3')='BAŞARI';
  assert t.ice_register_error('A3')='BAŞARI';
  assert t.ice_register_error('ALT3')='OYUN_KAYITLI';
  assert (select count(*) from odev_private.ice_events)=1;
  assert (select e.enabled and e.class_id=a.class_id and e.grade=a.grade and e.closes_at=a.closes_at
          from odev_private.ice_events e join public.assignments a on a.id=e.assignment_id);
  assert (select best_score from odev_private.ice_entries where assignment_id=t.id('A3')
          and student_id=t.id('M'))=6, 'Etkinlikten önceki çevrimiçi puan taşınmadı';
end $$;

begin read only;
set local role anon;
do $$ declare result jsonb := public.student_ice_prizes('t-M'); begin
  assert result->'final'='false'::jsonb and result->'winners'='[]'::jsonb;
  assert (result->>'closes_at')::timestamptz > clock_timestamp();
  assert (result->>'server_now')::timestamptz between transaction_timestamp() and clock_timestamp();
  assert (select array_agg(k order by k) from jsonb_object_keys(result) k)=array['closes_at','final','server_now','winners'];
  assert public.student_ice_prizes('t-B') is null, 'Yabancı sınıf';
  assert public.student_ice_prizes('t-F') is null, 'Aynı sınıf, etkinliği olmayan sınıf düzeyi';
  assert t.ice_read_error('t-old')='OTURUM_YOK';
  assert t.ice_read_error('yok')='OTURUM_YOK';
end $$;
commit;

select odev_private.register_ice_event(t.id('A4'));
insert into public.students(class_id,display_name,animal,grade,stars_bonus,gender)
select a.id,n,'cat',g,25,'kiz'
from public.classes a cross join (values ('V',3),('H',4),('W',4),('S',4)) v(n,g) where a.code='A';
insert into t.ids select display_name,id from public.students where display_name in ('V','H','W','S');
insert into public.student_sessions(token,student_id)
select 't-'||k,id from t.ids where k in ('V','H','W','S');

-- Y/Z geçerli teslimle yüksek puan alır. Biri vadeden önce silinir, diğeri uygunluğunu kaybeder.
update public.submissions set answers=(select answers from t.bank where grade=3)
where id in (t.sub('Y','A3'),t.sub('Z','A3'));
set role anon;
do $$ declare f record; begin
  for f in select * from (values ('V','A3',3),('H','A4',4),('W','A4',4),('S','A4',4)) a(n,k,g) loop
    perform public.submit_assignment('t-'||f.n,t.id(f.k),(select answers from t.bank where grade=f.g));
  end loop;
  for f in select * from (values ('N','A3',3,6),('P','A3',3,3),('R','A3',3,1),('Y','A3',3,6),
      ('Z','A3',3,6),('V','A3',3,6),('F','A4',4,1),('H','A4',4,5),('W','A4',4,2),('B','B3',3,6))
      a(n,k,g,score) loop
    perform public.save_star_round('t-'||f.n,t.id(f.k),t.picks(f.g,f.score));
  end loop;
  perform public.save_star_round('t-N',t.id('A3'),t.picks(3,2));
  assert t.ice_save_error('X','A3',t.picks(3,6))='TESLIM_YOK';
  assert t.ice_save_error('B','A3',t.picks(3,6))='SET_KAPALI';
end $$;
reset role;
do $$ begin
  assert (select best_score from odev_private.ice_entries where assignment_id=t.id('A3')
          and student_id=t.id('N'))=6;
  assert not exists (select from odev_private.ice_entries where student_id in (t.id('B'),t.id('X')));
end $$;

delete from public.students where id=t.id('Y');
update public.submissions set source='kagit' where id=t.sub('Z','A3');
delete from public.submissions where id=t.sub('V','A3');
delete from public.student_sessions where student_id=t.id('V');
update public.students set class_id=(select id from public.classes where code='B') where id=t.id('V');
insert into public.student_sessions(token,student_id) values ('t-V',t.id('V'));

create table t.ice_baseline as
select k, i.id, odev_private.mangala_funds(i.id) stars
from t.ids i where k in ('M','N','P','R','Z','V','F','H','W','B');
grant select on t.ice_baseline to anon, authenticated;
grant usage on schema t to authenticated;

insert into public.shop_items(id,slot,name,price)
select 'ice-check','hat','Deneme',stars+3 from t.ice_baseline where k='M';
create function t.ice_buy_error(price integer) returns text language plpgsql as $$
begin
  perform public.buy_item('t-M','ice-check',price);
  return 'BAŞARI';
exception when raise_exception then return sqlerrm;
end $$;

set role anon;
do $$ declare stars int := (select b.stars from t.ice_baseline b where k='M'); begin
  assert t.ice_buy_error(stars+3)='YETERSIZ_YILDIZ', 'Vade öncesi ödül harcandı';
end $$;
reset role;

update odev_private.ice_events set closes_at=clock_timestamp()-interval '1 second'
where assignment_id=t.id('A3');

begin read only;
set local role anon;
do $$ declare result jsonb := public.student_ice_prizes('t-M'); begin
  assert result->'final'='true'::jsonb and (result->>'closes_at')::timestamptz < clock_timestamp();
  assert t.ice_winners(result)='{"M":[1,6,true],"N":[1,6,false],"P":[3,2,false]}'::jsonb, result::text;
  assert not exists (
    select from jsonb_array_elements(result->'winners') w
    where (select array_agg(k order by k) from jsonb_object_keys(w) k)<>array['display_name','mine','rank','stars']);
  assert t.ice_winners(public.student_ice_prizes('t-N'))->'N'='[1,6,true]'::jsonb;
  assert t.ice_winners(public.student_ice_prizes('t-U'))->'M'='[1,6,false]'::jsonb;
  assert public.student_ice_prizes('t-B') is null and public.student_ice_prizes('t-V') is null;
  assert public.student_ice_prizes('t-F')->'winners'='[]'::jsonb;
end $$;
commit;


-- Başka sınıfta biten kupa, bu öğrencinin salt okunur işlemini etkilemez.
begin isolation level repeatable read read only;
do $$ begin
  assert odev_private.balance(t.id('B'))=(select stars from t.ice_baseline where k='B');
end $$;
set local role anon;
do $$ begin
  assert public.student_ice_prizes('t-B') is null;
  assert (public.student_home('t-B')#>>'{me,stars}')::bigint=(select stars from t.ice_baseline where k='B');
end $$;
commit;

do $$ declare b record; delta integer; begin
  foreach delta in array array[0,1] loop
    for b in select * from t.ice_baseline loop
      assert odev_private.balance(b.id)=b.stars+case b.k when 'M' then 6 when 'N' then 6 when 'P' then 2 else 0 end,
        b.k||' mağaza bakiyesi';
      assert odev_private.balance(b.id)=odev_private.mangala_funds(b.id), b.k||' Mangala bakiyesi';
    end loop;
    perform odev_private.register_ice_event(t.id('A3'));
  end loop;
  assert (select closes_at>clock_timestamp() from public.assignments where id=t.id('A3')), 'Ana ödev vadesi değişti';
end $$;

set role anon;
do $$ declare stars int := (select b.stars from t.ice_baseline b where k='M'); begin
  assert t.ice_save_error('R','A3',t.picks(3,6))='SET_KAPALI';
  assert public.student_home('t-M')#>>'{me,stars}'=(stars+6)::text;
  assert public.student_social('t-M','state2')->>'stars'=(stars+6)::text;
  assert public.buy_item('t-M','ice-check',stars+3)->>'stars'='3';
  assert public.buy_item('t-M','ice-check',stars+3)->>'stars'='3', 'Tekrar alışveriş fazla yıldız düşürdü';
end $$;
reset role;

set request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
set role authenticated;
do $$ declare
  m uuid := (select id from t.ice_baseline where k='M');
  class_id uuid := (select s.class_id from public.students s where id=m);
begin
  assert (select stars from public.teacher_star_balances(class_id) where student_id=m)=3;
  assert public.teacher_student_preview(class_id,m)#>>'{home,me,stars}'='3';
end $$;
reset role;

-- Sınıf değiştirebilmek için eski teslim ve oturum kaldırılır.
-- Ödev yıldızı teslimle birlikte eksilir. Kupa yıldızı hesapta kalır.
update t.ice_baseline b set stars=b.stars-s.stars_earned
from public.submissions s where b.k='N' and s.id=t.sub('N','A3');
delete from public.submissions where id=t.sub('N','A3');
delete from public.student_sessions where student_id=t.id('N');
update public.students set class_id=(select id from public.classes where code='B') where id=t.id('N');
insert into public.student_sessions(token,student_id) values ('t-N',t.id('N'));
-- Kazanan silinirse yalnız anonim puanı kalır, alt sıra yükselmez.
delete from public.students where id=t.id('M');
do $$ begin
  assert odev_private.balance(t.id('N'))=(select stars+6 from t.ice_baseline where k='N');
  assert (select count(*) from odev_private.ice_entries where assignment_id=t.id('A3')
    and student_id is null and best_score=6)=1, 'Silinen kazananın anonim puanı kayboldu';
  assert odev_private.balance(t.id('P'))=(select stars+2 from t.ice_baseline where k='P');
  assert odev_private.balance(t.id('R'))=(select stars from t.ice_baseline where k='R');
end $$;
set role anon;
do $$ begin
  assert t.ice_winners(public.student_ice_prizes('t-P'))='{"P":[3,2,true]}'::jsonb;
  assert public.student_ice_prizes('t-N') is null;
end $$;
reset role;
