#!/usr/bin/env bash
# Yalnız izole, geçici PostgreSQL. Kurulum için yerel test sunucusunda pg_cron gerekir.
set -euo pipefail
cd "$(dirname "$0")/.."
unset PGHOSTADDR PGDATABASE PGOPTIONS PGSERVICE PGSERVICEFILE
export PGUSER=postgres PGPORT=5432
PGHOST=$(mktemp -d /tmp/mangala.XXXXXXXX)
export PGHOST
cleanup() {
  pg_ctl -D "$PGHOST/data" -m immediate -w stop >/dev/null || true
  rm -rf "$PGHOST"
}
trap cleanup EXIT
initdb -D "$PGHOST/data" -U postgres -A trust --locale=C -E UTF8 >/dev/null
pg_ctl -D "$PGHOST/data" -l "$PGHOST/pg.log" -o "-h '' -k $PGHOST -c fsync=off" -w start >/dev/null
query() { psql -XAtq -d postgres -v ON_ERROR_STOP=1 "$@"; }
query <<'SQL'
create role anon;
create role authenticated;
create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
insert into auth.users values ('00000000-0000-0000-0000-000000000001');
SQL
query -f supabase/KURULUM_TEK_SEFER.sql
query -f supabase/tests/mangala.sql
query <<'SQL'
insert into public.classes(name,code,teacher_id) select 'Test','Race',id from auth.users;
insert into public.students(class_id,display_name,animal,grade,stars_bonus)
  select c.id,n,'none',3,2 from public.classes c cross join unnest(array['A','B','C','D','E','F']) n where code='Race';
insert into public.student_sessions(token,student_id) select display_name,id from public.students;
insert into public.shop_items(id,slot,name,price) values ('test_race','hat','Kutu',2);
SQL
race() {
  local host=$1 guest=$2 first=$3 expected=$4 game accept shop second
  game=$(query -c "select public.student_social('$host','invite',(select student_id from public.student_sessions where token='$guest'))#>>'{game,id}'")
  accept="select public.student_social('$guest','accept',null,'$game')->>'stars'"
  shop="select public.buy_item('$host','test_race',2)->>'stars'"
  case $first in
    twice) first=$accept; second=$accept ;;
    shop) first=$shop; second=$accept ;;
    accept) first=$accept; second=$shop ;;
  esac
  # İlk işlem kilidi aldıktan sonra ikincisini ayrı bir bağlantıda başlat.
  query >"$PGHOST/first" <<SQL &
begin;
$first;
\! touch "$PGHOST/ready-$host"
select pg_sleep(0.7);
commit;
SQL
  local pid=$!
  for i in {1..100}; do [[ -f "$PGHOST/ready-$host" ]] && break; sleep .01; done
  [[ -f "$PGHOST/ready-$host" ]]
  if query -c "$second" >"$PGHOST/second" 2>&1; then echo 'Beklenmeyen ikinci harcama'; exit 1; fi
  wait "$pid"
  grep -q "$expected" "$PGHOST/second"
  [[ $(query -c "select public.student_social('$host')->>'stars'") == 0 ]]
  [[ $(query -c "select public.student_social('$guest')->>'stars'") == 2 ]]
  [[ $(query -c "select count(*) from odev_private.mangala_fees where game_id='$game'") == "$5" ]]
  echo "$host / $guest · ikinci işlem $expected · bakiye 0 / 2 · ücret sayısı $5"
}
race A B twice OYUN_YOK 1
race C D shop YETERSIZ_YILDIZ 0
race E F accept YETERSIZ_YILDIZ 1
