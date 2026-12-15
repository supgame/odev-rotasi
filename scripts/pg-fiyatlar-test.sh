#!/usr/bin/env bash
# Fiyat geçişini yerel, ağsız bir PostgreSQL 15 veritabanında sınar.
set -eu -o pipefail
cd "$(dirname "$0")/.."
ct="rota-fiyatlar-test-$$"
podman run --rm --detach --pull=never --network none --name "$ct" -e POSTGRES_HOST_AUTH_METHOD=trust docker.io/library/postgres:15-alpine >/dev/null
trap 'podman stop --time 1 "$ct" >/dev/null' EXIT
for i in $(seq 1 40); do podman exec "$ct" pg_isready -h 127.0.0.1 -U postgres -q && break; sleep .5; done
sql() {
  podman exec -i "$ct" psql -h 127.0.0.1 -X -q -v ON_ERROR_STOP=1 -U postgres "$@"
}

# Yalnız cron zamanlamasını kaydeden yerel uzantı.
podman exec -i "$ct" sh -c 'd=$(pg_config --sharedir)/extension
printf "comment = %s\ndefault_version = %s\nrelocatable = false\nschema = pg_catalog\n" "'"'yerel test'"'" "'"'1'"'" > "$d/pg_cron.control"
cat > "$d/pg_cron--1.sql"' <<'SQL'
create schema cron;
create table cron.job (jobname text primary key, schedule text, command text, active boolean not null default true);
create function cron.schedule(text, text, text) returns bigint language sql as $$
  insert into cron.job (jobname, schedule, command) values ($1, $2, $3) returning 1::bigint;
$$;
SQL

{
  cat <<'SQL'
create role anon;
create role authenticated;
create role disarida;
create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
insert into auth.users values ('00000000-0000-0000-0000-000000000001');
SQL
  for migration in supabase/migrations/*.sql; do
    [[ ${migration##*/} < 0037_ ]] || continue
    cat "$migration"
    printf '\n'
  done
  cat <<'SQL'
insert into public.classes (name, code, teacher_id) select 'Deneme', 'TEST', id from auth.users;
insert into public.students (class_id, display_name, animal, grade, stars_bonus, equipped)
select c.id, v.name, 'dog', 3, v.bonus, v.equipped::jsonb
from public.classes c cross join (values
  ('eski-alim', 200, '{"hair":"hair_short"}'),
  ('eski-takili', 70, '{"hair":"hair_buzz","face":"hair_fringe"}'),
  ('yeni', 150, '{}'),
  ('yildiz-yok', 0, '{}'),
  ('dogrudan', 110, '{}')
) v(name, bonus, equipped);
insert into public.student_sessions (token, student_id) select display_name, id from public.students;
insert into public.purchases (student_id, item_id)
select id, item_id from public.students cross join (values ('hair_short'), ('hat_tophat')) items(item_id)
where display_name = 'eski-alim';

create temp table fiyat_gecisi as
select s.id, s.equipped, s.stars_bonus, odev_private.balance(s.id) as stars,
  (select count(*) from odev_private.activity_events e where e.student_id = s.id and e.kind = 'buy') as buy_count
from public.students s;
create temp table eski_alimlar as
select p.student_id, p.item_id, p.created_at, i.price from public.purchases p join public.shop_items i on i.id = p.item_id;
SQL
  cat supabase/migrations/0037_fiyatlar.sql
  cat supabase/tests/fiyatlar.sql
  cat supabase/migrations/0038_hayvansiz_baslangic.sql
  cat supabase/tests/hayvansiz_baslangic.sql
} | sql

echo '0037 fiyat geçişi, bakiye ve 0038 hayvan alıp takma sözleşmesi geçti'
