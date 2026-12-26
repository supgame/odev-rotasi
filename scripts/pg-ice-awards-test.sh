#!/usr/bin/env bash
# pg-star-test.sh içinden, oluşturulmuş geçici kümede çalıştırılır.
if ! declare -F sql > /dev/null; then
  echo 'ICE_TEST=1 bash scripts/pg-star-test.sh ile çalıştırın.' >&2
  exit 1
fi

if [[ $db == yukselt ]]; then
  sql "$db" -f supabase/migrations/0051_mangala_yildiz.sql
fi

# Oyunun önceden kaydettiği puan, 0052 yükseltmesinden ve etkinlik kaydından önce oluşur.
sql "$db" <<'SQL'
set role anon;
select public.save_star_round('t-M', t.id('A3'), t.picks(3,6)) is not null as onceki_puan;
SQL
if [[ $db == yukselt ]]; then sql "$db" -f "$ice_mig"; fi
ice_await_marker() {
  local marker=$1 holder=$2
  for ((attempt=0; attempt<500; attempt++)); do
    [[ -f $tmp/$db.$marker ]] && return 0
    sleep 0.01
  done
  wait "$holder"
  echo "Kupa testi bağlantısı hazır olamadı: $marker" >&2
  exit 1
}

sql "$db" <<'SQL'
create function t.ice_wait_for_peers(names text[]) returns void language plpgsql as $$
begin
  for i in 1..500 loop
    perform pg_stat_clear_snapshot();
    if (select count(distinct application_name) from pg_stat_activity
      where application_name=any(names) and pg_backend_pid()=any(pg_blocking_pids(pid)))=cardinality(names) then
      return;
    end if;
    perform pg_sleep(0.01);
  end loop;
  raise exception 'Beklenen bağlantılar kilitte görülmedi: %', names;
end $$;

insert into public.classes(name,code,teacher_id) values ('Kupa denemesi','ICE_RACE','00000000-0000-0000-0000-000000000001');
with student as (
  insert into public.students(class_id,display_name,animal,grade,gender)
  select id,'D','cat',3,'kiz' from public.classes where code='ICE_RACE' returning id
)
insert into t.ids select 'D',id from student;
with assignment as (
  insert into public.assignments(class_id,grade,title,opens_at,closes_at,questions)
  select c.id,a.grade,'ICE_RACE',a.opens_at,a.closes_at,a.questions
  from public.classes c cross join public.assignments a where c.code='ICE_RACE' and a.id=t.id('A3') returning id
)
insert into t.ids select 'ICE_RACE',id from assignment;
insert into public.student_sessions(token,student_id) values ('t-D',t.id('D'));
set role anon;
select public.submit_assignment('t-D',t.id('ICE_RACE'),(select answers from t.bank where grade=3)) is not null;
select public.save_star_round('t-D',t.id('ICE_RACE'),t.picks(3,6)) is not null;
SQL

# İlk etkinliğin kaydı açık işlemdeyken önceden puanı olan öğrenci silinir.
PGDATABASE=$db sql "$db" > /dev/null <<'SQL' &
begin;
set local statement_timeout='10s';
select odev_private.register_ice_event(t.id('ICE_RACE'));
do $$ begin
  assert (select best_score from odev_private.ice_entries where assignment_id=t.id('ICE_RACE')
    and student_id=t.id('D'))=6, 'Eşzamanlı silme testinin başlangıç puanı yok';
end $$;
\! touch "$PGHOST/$PGDATABASE.ice_register_rr"
select t.ice_wait_for_peers(array['ice_delete_rr']);
commit;
SQL
ice_holder=$!
ice_await_marker ice_register_rr "$ice_holder"
PGAPPNAME=ice_delete_rr sql "$db" <<'SQL'
set statement_timeout='10s';
begin isolation level repeatable read;
do $$ begin
  assert not exists (select from odev_private.ice_events);
  begin
    delete from public.students where id=t.id('D');
    raise exception 'Eski anlık görüntüyle silme reddedilmedi';
  exception when serialization_failure then null;
  end;
end $$;
commit;
SQL
wait "$ice_holder"
sql "$db" <<'SQL'
do $$ begin
  assert exists (select from public.students where id=t.id('D'));
  assert exists (select from odev_private.ice_entries where student_id=t.id('D'));
end $$;
-- Sadece yapay veritabanını sonraki geçerli silme yarışı için hazırla.
delete from odev_private.ice_entries where assignment_id=t.id('ICE_RACE');
delete from odev_private.ice_events where assignment_id=t.id('ICE_RACE');
SQL

# İlk etkinliğin kaydı açık işlemdeyken önceden puanı olan öğrenci silinir.
PGDATABASE=$db sql "$db" > /dev/null <<'SQL' &
begin;
set local statement_timeout='10s';
select odev_private.register_ice_event(t.id('ICE_RACE'));
do $$ begin
  assert (select best_score from odev_private.ice_entries where assignment_id=t.id('ICE_RACE')
    and student_id=t.id('D'))=6, 'Eşzamanlı silme testinin başlangıç puanı yok';
end $$;
\! touch "$PGHOST/$PGDATABASE.ice_register"
select t.ice_wait_for_peers(array['ice_delete']);
commit;
SQL
ice_holder=$!
ice_await_marker ice_register "$ice_holder"
PGAPPNAME=ice_delete sql "$db" <<'SQL'
set statement_timeout='10s';
delete from public.students where id=t.id('D');
SQL
wait "$ice_holder"
sql "$db" <<'SQL'
do $$ begin
  assert not exists (select from public.students where id=t.id('D'));
  assert not exists (select from odev_private.ice_entries where assignment_id=t.id('ICE_RACE')),
      'Kayıtla eşzamanlı silinen öğrencinin vade öncesi puanı kaldı';
end $$;
delete from odev_private.ice_events where assignment_id=t.id('ICE_RACE');
delete from public.classes where code='ICE_RACE';
SQL

sql "$db" -f supabase/tests/buz_kupalari.sql


# Geçerli oturumla gelen istek kupa yazma kilidinde beklerken oturum süresi dolar.
sql "$db" <<'SQL'
insert into public.student_sessions(token,student_id,expires_at)
values ('t-short',t.id('S'),clock_timestamp()+interval '4 seconds');
SQL
PGDATABASE=$db sql "$db" > /dev/null <<'SQL' &
begin;
set local statement_timeout='10s';
select odev_private.ice_barrier(true);
\! touch "$PGHOST/$PGDATABASE.ice_session"
select t.ice_wait_for_peers(array['ice_expiry']);
do $$ declare deadline timestamptz; begin
  select expires_at into strict deadline from public.student_sessions where token='t-short';
  assert clock_timestamp()<deadline, 'İstek kilide girmeden oturumun süresi doldu';
  perform pg_sleep(extract(epoch from deadline-clock_timestamp())+0.05);
end $$;
commit;
SQL
ice_holder=$!
ice_await_marker ice_session "$ice_holder"
PGAPPNAME=ice_expiry sql "$db" <<'SQL'
set statement_timeout='10s';
set role anon;
do $$ declare result text; begin
  result:=t.ice_save_error('short','A4',t.picks(4,6));
  assert result='OTURUM_YOK',result;
end $$;
SQL
wait "$ice_holder"
sql "$db" <<'SQL'
do $$ begin
  assert not exists (select from odev_private.ice_entries where assignment_id=t.id('A4') and student_id=t.id('S'));
  assert not exists (select from odev_private.star_scores where submission_id=t.sub('S','A4'));
end $$;
SQL

# İlk bağlantı vadeden önce yüksek puanı kaydeder, kesinleştirmeyi bekletir.
# Kupa sonucu ve öğrenci ana ekranı vade geçince ilk bağlantının kilidinde bekler.
sql "$db" <<'SQL'
update odev_private.ice_events set closes_at=clock_timestamp()+interval '2 seconds'
where assignment_id=t.id('A4');
SQL
PGDATABASE=$db sql "$db" > /dev/null <<'SQL' &
begin;
set local statement_timeout='10s';
set local role anon;
select public.save_star_round('t-F',t.id('A4'),t.picks(4,6));
reset role;
select pg_sleep(greatest(0,extract(epoch from closes_at-clock_timestamp()))+0.05)
from odev_private.ice_events where assignment_id=t.id('A4');
\! touch "$PGHOST/$PGDATABASE.ice_ready"
select t.ice_wait_for_peers(array['ice_wait','ice_home']);
commit;
SQL
ice_holder=$!
ice_await_marker ice_ready "$ice_holder"
PGAPPNAME=ice_wait sql "$db" <<'SQL' &
set statement_timeout='10s';
set plpgsql.check_asserts=on;
begin read only;
set local role anon;
do $$ declare
  result jsonb := public.student_ice_prizes('t-F');
begin
  assert result->'final'='true'::jsonb, result::text;
  assert (select jsonb_object_agg(w->>'display_name',w->'stars')
          from jsonb_array_elements(result->'winners') w)='{"F":6,"H":4,"W":2}'::jsonb,
          'Vade sonrasındaki okuma kesinleşen en iyi puanı kullanmalı';
end $$;
commit;
SQL
ice_reader=$!
PGAPPNAME=ice_home sql "$db" <<'SQL' &
set statement_timeout='10s';
begin read only;
set local role anon;
do $$ declare
  baseline bigint := (select stars from t.ice_baseline where k='H');
  result jsonb := public.student_home('t-H');
begin
  assert (result#>>'{me,stars}')::bigint=baseline+4, 'Öğrenci ana ekranı vade öncesi sıralamayı kullandı';
end $$;
commit;
SQL
home_reader=$!
wait "$ice_holder"
wait "$ice_reader"
wait "$home_reader"
sql "$db" <<'SQL'
set role anon;
do $$ begin
  assert t.ice_save_error('W','A4',t.picks(4,6))='SET_KAPALI', 'Vade sonrası puan kabul edildi';
end $$;
SQL
sql "$db" -f "$ice_mig"
sql "$db" <<'SQL'
set plpgsql.check_asserts=on;
do $$ declare b record; begin
  for b in select * from t.ice_baseline where k in ('F','H','W') loop
    assert odev_private.mangala_funds(b.id)=b.stars+case b.k when 'F' then 6 when 'H' then 4 else 2 end,
      b.k||' vade yarışı sonrasında kupa ödülü';
  end loop;
  assert (select count(*) from odev_private.ice_events)=2, 'Kurulum tekrarı etkinlikleri değiştirdi';
  assert (select best_score from odev_private.ice_entries where assignment_id=t.id('A4') and student_id=t.id('F'))=6,
      'Kurulum tekrarı en iyi puanı değiştirdi';
  assert public.student_ice_prizes('t-F')->'final'='true'::jsonb;
end $$;
SQL
# Bakım sırasında normal oyun ve kupa erişimini geri açma.
sql "$db" -c 'revoke all on function public.student_home(text) from anon'
sql "$db" -f "$ice_mig"
sql "$db" <<'SQL'
do $$ begin
  assert not has_function_privilege('anon','public.save_star_round(text,uuid,jsonb)','execute');
  assert not has_function_privilege('anon','public.student_ice_prizes(text)','execute');
end $$;
grant execute on function public.student_home(text) to anon;
SQL
sql "$db" -f "$ice_mig"
sql "$db" <<'SQL'
do $$ begin
  assert not has_function_privilege('anon','public.save_star_round(text,uuid,jsonb)','execute');
  assert not has_function_privilege('anon','public.student_ice_prizes(text)','execute');
end $$;
SQL
echo "$db · kupa kaydı, vade, dereceler, gizlilik, yıldız, harcama ve yarış geçti."
