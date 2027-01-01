#!/usr/bin/env bash
# Yalnız geçici yerel küme ve yapay öğrenciler. Ağ bağlantısı açılmaz.
set -euo pipefail
cd "$(dirname "$0")/.."
[[ ! -f .check/pg19-env ]] || source .check/pg19-env
unset PGDATABASE PGHOSTADDR PGSERVICE PGSERVICEFILE PGOPTIONS
tmp=$(mktemp -d /tmp/rota-oyuncu.XXXXXX)
cleanup() {
  pg_ctl -D "$tmp/data" -m immediate stop >/dev/null 2>&1 || true
  rm -rf -- "$tmp"
}
trap cleanup EXIT
export PGHOST=$tmp PGUSER=postgres PGPORT=5432
initdb -D "$tmp/data" -U postgres -A trust --locale=C -E UTF8 > "$tmp/init.log"
pg_ctl -D "$tmp/data" -l "$tmp/pg.log" -o "-h '' -k $tmp -c fsync=off" -w start >/dev/null
sql() { psql -h "$tmp" -U postgres -X -q -v ON_ERROR_STOP=1 -d "$db" "$@"; }
mig=supabase/migrations/0056_oyuncu.sql
full=supabase/KURULUM_TEK_SEFER.sql
test_file=supabase/tests/oyuncu.sql
cmp <(sed -n '/^-- 0056:/,/^commit;$/p' "$full") "$mig"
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
      [[ ${m##*/} < 0056_ ]] || continue
      cat "$m"; printf '\n'
    done | sql > "$tmp/install.log"
    # Önceki göçten kalan profilleri ve sıralama kayıtlarını taşı.
    sql -v prepare=1 -f "$test_file"
    sql -f "$mig"
  else
    # Bu tarihsel senaryo, 0058’de kapatılan yarışma girişlerini açıkken sınar.
    sed '/^-- 0058:/,$d' "$full" | sql > "$tmp/install.log"
    sql -v prepare=1 -f "$test_file"
  fi
  sql -f "$test_file"
  echo "$db · 0056 giriş, sahiplik, arkadaşlar ve ödüller geçti."
  sql -f "$mig"
  sql -f "$test_file"
  echo "$db · 0056 tekrar uygulandı, aynı denetimler geçti."
done
