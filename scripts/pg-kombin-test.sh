#!/usr/bin/env bash
# Yerel ve ağsız PostgreSQL 15. pg_cron yalnız zamanlama kaydı olarak taklit edilir.
set -eu -o pipefail
cd "$(dirname "$0")/.."
wait_migration=${1:-supabase/migrations/0040_mesaj_bekleme.sql}
if [[ $# -gt 1 || ($# -eq 1 && ! -r $wait_migration) ]]; then
  echo "Kullanım: $0 [0040_mesaj_bekleme.sql yolu]" >&2
  exit 2
fi

ct="rota-kombin-test-$$"
podman run --rm --detach --pull=never --network none --name "$ct" -e POSTGRES_HOST_AUTH_METHOD=trust docker.io/library/postgres:15-alpine >/dev/null
trap 'podman stop --time 1 "$ct" >/dev/null' EXIT
for i in $(seq 1 40); do
  podman exec "$ct" pg_isready -h 127.0.0.1 -U postgres -q && break
  sleep .5
done
podman exec "$ct" pg_isready -h 127.0.0.1 -U postgres -q

sql() {
  podman exec -i "$ct" psql -h 127.0.0.1 -X -q -v ON_ERROR_STOP=1 -U postgres -d "$1" 2>&1
}

podman exec -i "$ct" sh -c 'd=$(pg_config --sharedir)/extension
printf "comment = %s\ndefault_version = %s\nrelocatable = false\nschema = pg_catalog\n" "'"'"'yerel test'"'"'" "'"'"'1'"'"'" > "$d/pg_cron.control"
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

up_to_0039() {
  auth_schema
  for migration in supabase/migrations/*.sql; do
    [[ ${migration##*/} < 0040_ ]] || continue
    cat "$migration"
    printf '\n'
  done
}

sql postgres <<'SQL'
create role anon;
create role authenticated;
create role disarida;
create database yukseltilen;
create database yeni_kurulum;
SQL

test_sql=supabase/tests/kombin.sql
outfit_migration=supabase/migrations/0041_kombin.sql

{ up_to_0039; cat "$outfit_migration" "$test_sql"; } | sql yukseltilen
echo '0039 → 0041 geçti'

# Bu test sınıf sohbeti RPC'lerini doğrudan çağırır; 0046 onları kaldırdığı için kurulum 0046 öncesinde (tarihli sınır) kesilir.
# 0046'nın kendi sınaması: supabase/tests/sohbetsiz_bes_hane.sql.
{ auth_schema; sed '/^-- 0046:/,$d' supabase/KURULUM_TEK_SEFER.sql; cat "$test_sql"; } | sql yeni_kurulum
echo 'Tek seferde kurulum geçti'

if [[ -r $wait_migration ]]; then
  sql postgres <<'SQL'
create database once_bekleme;
create database sonra_bekleme;
SQL
  { up_to_0039; cat "$wait_migration" "$outfit_migration" "$test_sql"; } | sql once_bekleme
  echo '0039 → 0040 → 0041 geçti'
  { up_to_0039; cat "$outfit_migration" "$wait_migration" "$test_sql"; } | sql sonra_bekleme
  echo '0039 → 0041 → 0040 geçti'
fi

# Yanıt kaybolduğu için aynı gönderim iki bağlantıdan gelirse ikinci istek ilkini bekler.
sql yeni_kurulum <<'SQL'
insert into public.classes (id, name, code, teacher_id)
values ('10000000-0000-0000-0000-000000000001', 'Örnek', 'KART', '00000000-0000-0000-0000-000000000001');
insert into public.students (id, class_id, display_name, animal, grade, pin) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Bir', 'cat', 3, '1234'),
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'İki', 'cat', 3, '1234');
insert into public.student_sessions (token, student_id) values ('bir', '20000000-0000-0000-0000-000000000001');
SQL
send_card() {
  cat <<'SQL'
set local role anon;
select public.student_send_outfit('bir', '20000000-0000-0000-0000-000000000002',
  '30000000-0000-0000-0000-000000000001', '{"hat":"hat_crown"}');
SQL
}
{ echo 'begin;'; send_card; echo 'select pg_sleep(0.4); commit;'; } | sql yeni_kurulum >/dev/null &
first=$!
{ echo 'begin;'; send_card; echo 'commit;'; } | sql yeni_kurulum >/dev/null
wait "$first"
sql yeni_kurulum <<'SQL'
do $$ begin
  assert (select count(*) = 1 and bool_and(outfit = '{"hat":"hat_crown"}'::jsonb)
    from odev_private.classmate_messages where sender_id = '20000000-0000-0000-0000-000000000001');
  assert public.student_messages('bir', '20000000-0000-0000-0000-000000000002')->0->'outfit'
    = '{"hat":"hat_crown"}'::jsonb;
end $$;
SQL
echo 'İki ayrı bağlantıdan aynı kimlikle gönderim tek kart oluşturdu'
