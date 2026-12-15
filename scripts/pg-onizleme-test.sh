#!/usr/bin/env bash
# Ağsız, geçici PostgreSQL 15. pg_cron yalnız zamanlama kaydı olarak taklit edilir.
set -eu -o pipefail
cd "$(dirname "$0")/.."
ct="rota-onizleme-test-$$"
podman run --rm --detach --pull=never --network none --name "$ct" -e POSTGRES_HOST_AUTH_METHOD=trust docker.io/library/postgres:15-alpine >/dev/null
trap 'podman stop --time 1 "$ct" >/dev/null' EXIT
for i in $(seq 1 40); do podman exec "$ct" pg_isready -h 127.0.0.1 -U postgres -q && break; sleep .5; done
podman exec "$ct" pg_isready -h 127.0.0.1 -U postgres -q

sql() {
  local db=$1
  podman exec -i "$ct" psql -h 127.0.0.1 -X -q -v ON_ERROR_STOP=1 -U postgres -d "$db" 2>&1
}

podman exec -i "$ct" sh -c 'd=$(pg_config --sharedir)/extension
printf "comment = %s\ndefault_version = %s\nrelocatable = false\nschema = pg_catalog\n" "'"'yerel test'"'" "'"'1'"'" > "$d/pg_cron.control"
cat > "$d/pg_cron--1.sql"' <<'SQL'
create schema cron;
create table cron.job (jobname text primary key, schedule text, command text, active boolean not null default true);
create function cron.schedule(text, text, text) returns bigint language sql as $$
  insert into cron.job (jobname, schedule, command) values ($1, $2, $3) returning 1::bigint;
$$;
SQL

auth_schema() {
  cat <<'SQL'
create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
$$;
insert into auth.users values ('00000000-0000-0000-0000-000000000001');
SQL
}

sql postgres <<'SQL'
create role anon;
create role authenticated;
create role disarida;
create database yukselt;
create database kurulum;
SQL

{
  auth_schema
  for migration in supabase/migrations/*.sql; do
    [[ ${migration##*/} < 0039_ ]] || continue
    cat "$migration"
    printf '\n'
  done
  cat <<'SQL'
create temporary table onizleme_once_rpc as
select oid, pg_get_functiondef(oid) as definition, proacl
from pg_proc where pronamespace = 'public'::regnamespace
  and proname in ('student_home', 'student_home_with_schedule', 'student_tasks');
SQL
  cat supabase/migrations/0039_ogrenci_onizleme.sql
  cat <<'SQL'
do $$ begin
  assert (select count(*) = 3 from onizleme_once_rpc);
  assert not exists (select 1 from onizleme_once_rpc f left join pg_proc p on p.oid = f.oid
    where p.oid is null or pg_get_functiondef(p.oid) is distinct from f.definition or p.proacl is distinct from f.proacl);
end $$;
SQL
  cat supabase/tests/ogrenci_onizleme.sql
} | sql yukselt

{
  auth_schema
  cat supabase/KURULUM_TEK_SEFER.sql
  cat supabase/tests/ogrenci_onizleme.sql
} | sql kurulum

echo '0039 yükseltmesi ve tek seferde kurulum geçti'
