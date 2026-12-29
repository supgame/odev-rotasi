#!/usr/bin/env bash
# Yalnız geçici yerel küme ve yapay öğrenciler. Ağ bağlantısı açılmaz.
set -euo pipefail
cd "$(dirname "$0")/.."
[[ ! -f .check/pg19-env ]] || source .check/pg19-env
unset PGDATABASE PGHOSTADDR PGSERVICE PGSERVICEFILE PGOPTIONS
tmp=$(mktemp -d /tmp/rota-deneme.XXXXXX)
cleanup() {
  pg_ctl -D "$tmp/data" -m immediate stop >/dev/null 2>&1 || true
  rm -rf -- "$tmp"
}
trap cleanup EXIT
export PGHOST=$tmp PGUSER=postgres PGPORT=5432
initdb -D "$tmp/data" -U postgres -A trust --locale=C -E UTF8 > "$tmp/init.log"
pg_ctl -D "$tmp/data" -l "$tmp/pg.log" -o "-h '' -k $tmp -c fsync=off" -w start >/dev/null
sql() { psql -h "$tmp" -U postgres -X -q -v ON_ERROR_STOP=1 -d "$db" "$@"; }
mig=supabase/migrations/0055_deneme.sql
full=supabase/KURULUM_TEK_SEFER.sql
cmp <(sed -n '/^-- 0055:/,/^commit;$/p' "$full") "$mig"
db=postgres
sql <<'SQL'
create role anon;
create role authenticated;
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
      [[ ${m##*/} < 0055_ ]] || continue
      cat "$m"; printf '\n'
    done | sql > "$tmp/install.log"
    sql -f "$mig"
  else
    # Bu test 0055'teki halka açık deneme girişini sınar.
    sed '/^-- 0056:/,$d' "$full" | sql > "$tmp/install.log"
  fi
  if [[ $db == yukselt ]]; then
    # Applying the migration twice must preserve its functions, guards and grants.
    sql -f "$mig"
  fi
  sql -f supabase/tests/deneme.sql
  echo "$db · 0055 deneme profilleri, giriş/oturum, reset, sıra, kayıt ve yetkiler geçti."
done
