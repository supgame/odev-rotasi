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
  select c.id,n,'none',3,2 from public.classes c cross join unnest(array['A','B','C','D','E','F','G','H','I','J','K','L']) n where code='Race';
insert into public.student_sessions(token,student_id) select display_name,id from public.students;
insert into public.shop_items(id,slot,name,price) values ('test_race','hat','Kutu',2);
SQL
race() {
  local label=$1 first=$2 second=$3 expected=$4 first_pid second_pid
  # İlk işlem kilidi bırakmadan ikinci işlemin bu kilitte beklediğini gözle.
  PGAPPNAME="mangala-hold-$label" query >"$PGHOST/first" <<SQL &
begin;
$first;
\! touch "$PGHOST/ready-$label"
\! for i in \$(seq 1 500); do [ -f "$PGHOST/release-$label" ] && break; sleep .02; done
commit;
SQL
  first_pid=$!
  for i in {1..100}; do [[ -f "$PGHOST/ready-$label" ]] && break; sleep .02; done
  [[ -f "$PGHOST/ready-$label" ]]
  PGAPPNAME="mangala-$label" query -c "$second" >"$PGHOST/second" 2>"$PGHOST/second-error" &
  second_pid=$!
  local waiting=f
  for i in {1..100}; do
    waiting=$(query -c "
      select exists (
        select from pg_stat_activity waiter
        join pg_stat_activity holder on holder.pid = any(pg_blocking_pids(waiter.pid))
        where waiter.application_name = 'mangala-$label'
          and holder.application_name = 'mangala-hold-$label'
      )")
    [[ $waiting == t ]] && break
    kill -0 "$second_pid" 2>/dev/null || break
    sleep .02
  done
  touch "$PGHOST/release-$label"
  wait "$first_pid"
  if [[ $waiting != t ]]; then
    cat "$PGHOST/second-error" >&2
    echo "$label işlemi öğrenci kilidinde beklemedi" >&2
    exit 1
  fi
  if [[ -z $expected ]]; then
    wait "$second_pid"
  else
    if wait "$second_pid"; then echo "$label işlemi ikinci kez tamamlandı" >&2; exit 1; fi
    grep -Fq -- "$expected" "$PGHOST/second-error"
  fi
}

invite() {
  query -c "select public.student_social('$1','invite2',(select student_id from public.student_sessions where token='$2'))#>>'{game,id}'"
}

accept() {
  printf "select public.student_social('%s','accept2',null,'%s')->>'stars'" "$1" "$2"
}

stars() {
  query -c "select public.student_social('$1','state2')->>'stars'"
}

game=$(invite A B)
race twice-accept "$(accept B "$game")" "$(accept B "$game")" OYUN_YOK
[[ $(stars A) == 0 && $(stars B) == 0 ]]

for order in shop accept; do
  if [[ $order == shop ]]; then host=C guest=D; else host=E guest=F; fi
  game=$(invite "$host" "$guest")
  accept_sql=$(accept "$guest" "$game")
  shop_sql="select public.buy_item('$host','test_race',2)->>'stars'"
  if [[ $order == shop ]]; then
    race shop-first "$shop_sql" "$accept_sql" OYUN_BASLAYAMADI
    [[ $(stars "$guest") == 2 ]]
  else
    race accept-first "$accept_sql" "$shop_sql" YETERSIZ_YILDIZ
    [[ $(stars "$guest") == 0 ]]
  fi
  [[ $(stars "$host") == 0 ]]
done
[[ $(query -c 'select count(*) from odev_private.mangala_fees') == 0 ]]
[[ $(query -c "select count(*) from public.purchases where item_id='test_race'") == 1 ]]

query <<'SQL'
with homework as (
  insert into public.assignments(class_id,grade,title,opens_at,closes_at,questions)
    select id,3,'Yarış ödevi',now() - interval '1 hour',now() + interval '1 hour',
      '[{"id":"q","type":"mc","text":"1+1","options":["1","2"],"answer":1}]'::jsonb
    from public.classes where code='Race' returning id
)
insert into public.submissions(assignment_id,student_id,answers,correct,total,stars_earned,source)
  select homework.id, s.student_id, '{}', 0, 1, 10, 'online'
    from homework cross join public.student_sessions s where token='H';
SQL
game=$(invite G H)
query -c "$(accept H "$game")" >/dev/null
query -c "update odev_private.mangala_games set board='{0,0,0,0,0,1,14,1,0,0,0,0,0,32}',turn=host where id='$game'"
finish="select public.student_social('G','move2',null,'$game',5,1)->>'stars'"
race last-move "$finish" "$finish" OYUN_YOK
[[ $(cat "$PGHOST/first") == 0 ]]
[[ $(stars G) == 0 && $(stars H) == 14 ]]
[[ $(query -c "select count(*)=2 and sum(delta)=0 from odev_private.mangala_transfers where game_id='$game'") == t ]]
[[ $(query -c 'select count(*) from odev_private.mangala_rewards') == 0 ]]
[[ $(query -c 'select count(*) from odev_private.mangala_scores') == 0 ]]
[[ $(query -c "select version from odev_private.mangala_games where id='$game'") == 2 ]]

# Rakip son taşı bırakırken vazgeçmek kaydı tersine çevirmesin.
game=$(invite I J)
query -c "$(accept J "$game")" >/dev/null
query -c "update odev_private.mangala_games set board='{0,0,0,0,0,1,31,1,0,0,0,0,0,15}',turn=host where id='$game'"
race resign-last "select public.student_social('I','resign2',null,'$game')->>'stars'" \
  "select public.student_social('I','move2',null,'$game',5,1)" OYUN_YOK
[[ $(stars I) == 0 && $(stars J) == 4 ]]
[[ $(query -c "select count(*)=2 and sum(delta)=0 from odev_private.mangala_transfers where game_id='$game'") == t ]]

# Yıldızın tek kaynağı olan ödev silinirken son hamle beklemeli. Gelir
# kalkınca oyuncu borçlanmamalı, kazanana karşılıksız yıldız yazılmamalı.
query <<'SQL'
update public.students set stars_bonus=0 where display_name='K';
insert into public.submissions(assignment_id,student_id,answers,correct,total,stars_earned,source)
  select a.id,s.student_id,'{}',0,1,10,'online'
  from public.assignments a cross join public.student_sessions s where s.token='K';
SQL
game=$(invite K L)
query -c "$(accept L "$game")" >/dev/null
query -c "update odev_private.mangala_games set board='{0,0,0,0,0,1,14,1,0,0,0,0,0,32}',turn=host where id='$game'"
race delete-last "delete from public.assignments where title='Yarış ödevi'" \
  "select public.student_social('K','move2',null,'$game',5,1)#>>'{game,stake}'" ''
[[ $(cat "$PGHOST/second") == 0 ]]
[[ $(stars K) == 0 && $(stars L) == 2 ]]
[[ $(query -c "select count(*) from odev_private.mangala_transfers where game_id='$game'") == 0 ]]
# Bu kez kazananın ödevi siliniyor. Kaybedenin ayırdığı iki yıldız yine de aktarılır.
query <<'SQL'
with homework as (
  insert into public.assignments(class_id,grade,title,opens_at,closes_at,questions)
    select id,3,'Kazananın ödevi',now() - interval '1 hour',now() + interval '1 hour',
      '[{"id":"q","type":"mc","text":"1+1","options":["1","2"],"answer":1}]'::jsonb
    from public.classes where code='Race' returning id
)
insert into public.submissions(assignment_id,student_id,answers,correct,total,stars_earned,source)
  select homework.id, s.student_id, '{}', 0, 1, 10, 'online'
    from homework cross join public.student_sessions s where token='K';
SQL
game=$(invite K L)
query -c "$(accept L "$game")" >/dev/null
race delete-winner "delete from public.assignments where title='Kazananın ödevi'" \
  "select public.student_social('L','resign2',null,'$game')#>>'{game,stake}'" ''
[[ $(cat "$PGHOST/second") == 2 ]]
[[ $(stars K) == 2 && $(stars L) == 0 ]]
[[ $(query -c "select count(*)=2 and sum(delta)=0 from odev_private.mangala_transfers where game_id='$game'") == t ]]
echo 'İki kabul, iki yönde alışveriş, son hamle tekrarı, vazgeçme ve gelir silinmesi yarışları geçti.'
