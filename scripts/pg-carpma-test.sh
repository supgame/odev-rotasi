#!/usr/bin/env bash
# Yalnız geçici yerel küme ve yapay öğrenciler. Ağ bağlantısı açılmaz.
set -euo pipefail
cd "$(dirname "$0")/.."
[[ ! -f .check/pg19-env ]] || source .check/pg19-env
unset PGDATABASE PGHOSTADDR PGSERVICE PGSERVICEFILE PGOPTIONS
tmp=$(mktemp -d /tmp/rota-carpma.XXXXXX)
cleanup() {
  pg_ctl -D "$tmp/data" -m immediate stop >/dev/null 2>&1 || true
  rm -rf -- "$tmp"
}
trap cleanup EXIT
export PGHOST=$tmp PGUSER=postgres PGPORT=5432
initdb -D "$tmp/data" -U postgres -A trust --locale=C -E UTF8 > "$tmp/init.log"
pg_ctl -D "$tmp/data" -l "$tmp/pg.log" -o "-h '' -k $tmp -c fsync=off" -w start >/dev/null
sql() { psql -h "$tmp" -U postgres -X -q -v ON_ERROR_STOP=1 -d "$db" "$@"; }
mig=supabase/migrations/0054_carpma.sql
full=supabase/KURULUM_TEK_SEFER.sql
cmp <(sed -n '/^-- 0054:/,/^commit;$/p' "$full") "$mig"
db=postgres
sql <<'SQL'
create role anon;
create role authenticated;
create role disarida;
create database yukselt;
create database kurulum;
SQL
for db in yukselt kurulum; do
  sql <<'SQL'
create schema auth;
create table auth.users(id uuid primary key);
insert into auth.users values ('00000000-0000-0000-0000-000000000001');
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
$$;
SQL
  if [[ $db == yukselt ]]; then
    for m in supabase/migrations/*.sql; do
      [[ ${m##*/} < 0054_ ]] || continue
      cat "$m"; printf '\n'
    done | sql > "$tmp/install.log"
    sql -f "$mig"
  else
    # Bu tarihsel senaryo, 0058’de kapatılan yarışma girişlerini açıkken sınar.
    sed '/^-- 0058:/,$d' "$full" | sql > "$tmp/install.log"
  fi
  sql -v pairs="$(cat src/race/pairs.json)" -f supabase/tests/carpma.sql

  # Eşzamanlı başlangıçlarda soru sırası, çakışan kayıtlarda ilk yanıt aynı kalmalı.
  for action in start save; do
    pids=()
    for n in 1 2 3 4; do
      args='[]'; key=questions
      if [[ $action == save ]]; then args="[$n]"; key=answers; fi
      sql -Atc "set role anon; select public.multiplication_race('R','$action','$args')->'$key'" > "$tmp/$n" &
      pids+=($!)
    done
    for pid in "${pids[@]}"; do wait "$pid"; done
    for n in 2 3 4; do cmp "$tmp/1" "$tmp/$n"; done
  done
  grep -Eq '^\[[1-4]\]$' "$tmp/1"

  # Açık okuma işlemi son yanıtın yazma kilidini engellememeli.
  sql > /dev/null <<'SQL' &
begin;
set role anon;
select public.multiplication_race('R','read','[]');
\! touch "$PGHOST/reading"
\! for i in $(seq 1 300); do test -f "$PGHOST/wrote" && break; sleep .01; done
commit;
SQL
  reader=$!
  for ((i=0; i<300; i++)); do [[ ! -f $tmp/reading ]] || break; sleep 0.01; done
  [[ -f $tmp/reading ]]
  sql <<'SQL'
set lock_timeout = '800ms';
set role anon;
do $$ declare r jsonb; begin
  r := public.multiplication_race('R','read','[]');
  r := public.multiplication_race('R','save',(r->'answers') || (t.key(r->'questions') - 0));
  assert r->>'state'='finished';
end $$;
SQL
  touch "$tmp/wrote"
  wait "$reader"
  rm "$tmp/reading" "$tmp/wrote"

  # Birinci bağlantı öğrenci kilidini tutuyor. İkinci bağlantı süresinde
  # kayıt çağırıyor. Üçüncü bağlantı süre dolduktan sonra sonucu okuyor.
  sql <<'SQL'
insert into public.students(class_id,display_name,animal,grade)
  select id,'W','none',4 from public.classes where code='A';
insert into public.student_sessions(token,student_id) select 'W',id from public.students where display_name='W';
select public.multiplication_race('W','start','[]') is not null;
update odev_private.multiplication_runs set started_at=clock_timestamp()-interval '299 seconds'
  where student_id=(select id from public.students where display_name='W');
SQL
  sql > /dev/null <<'SQL' &
begin;
select id from public.students where display_name='W' for update;
\! touch "$PGHOST/grading"
select pg_sleep(1.6);
commit;
SQL
  locker=$!
  for ((i=0; i<300; i++)); do [[ ! -f $tmp/grading ]] || break; sleep 0.01; done
  [[ -f $tmp/grading ]]
  sql <<'SQL' &
set role anon;
do $$ declare a jsonb; begin
  a := t.key(public.multiplication_race('W','read','[]')->'questions');
  assert public.multiplication_race('W','save',a)->>'state'='finished';
end $$;
SQL
  writer=$!
  sleep 1.1
  sql <<'SQL'
set role anon;
do $$ declare r jsonb; begin
  r := public.multiplication_race('W','read','[]');
  assert r->>'state'='finished' and exists(select from jsonb_array_elements(r->'rows') x
      where x->>'mine'='true' and x->>'correct'='20'), r::text;
end $$;
SQL
  wait "$writer" "$locker"
  rm "$tmp/grading"

  # Oturum öğrenci kilidini beklerken iptal edilirse deneme başlamaz.
  sql > /dev/null <<'SQL' &
begin;
select id from public.students where display_name='L' for update;
\! touch "$PGHOST/locked"
do $$ begin
  for i in 1..500 loop
    perform pg_stat_clear_snapshot();
    if exists (select from pg_stat_activity where application_name='carpma_wait'
               and pg_backend_pid()=any(pg_blocking_pids(pid))) then return; end if;
    perform pg_sleep(0.01);
  end loop;
  raise exception 'Oturum beklemedi';
end $$;
select public.student_logout('L');
commit;
SQL
  holder=$!
  for ((i=0; i<500; i++)); do [[ ! -f $tmp/locked ]] || break; sleep 0.01; done
  [[ -f $tmp/locked ]]
  PGAPPNAME=carpma_wait sql <<'SQL'
set role anon;
do $$ begin assert t.err('L','start','[]')='OTURUM_YOK'; end $$;
SQL
  wait "$holder"
  rm "$tmp/locked"
  sql -c 'create table t.before as table odev_private.multiplication_runs'
  sql -f "$mig"
  sql <<'SQL'
do $$ begin
  assert not exists (table t.before except table odev_private.multiplication_runs);
  assert not exists (table odev_private.multiplication_runs except table t.before);
  assert has_function_privilege('anon','public.multiplication_race(text,text,jsonb)','execute');
  assert has_function_privilege('authenticated','public.teacher_multiplication_ranks(text)','execute');
end $$;
revoke execute on function public.student_home(text) from anon;
revoke execute on function public.teacher_multiplication_ranks(text) from authenticated;
SQL
  sql -f "$mig"
  sql -c 'grant execute on function public.student_home(text) to anon'
  sql -f "$mig"
  sql <<'SQL'
do $$ begin
  assert not has_function_privilege('anon','public.multiplication_race(text,text,jsonb)','execute');
  assert not has_function_privilege('authenticated','public.teacher_multiplication_ranks(text)','execute');
end $$;
SQL
  echo "$db · çarpma, süre, sıra, sınıf ve oturum sınırları, eşzamanlı kayıt ve bakım kilitleri geçti."
done
