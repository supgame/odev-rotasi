#!/usr/bin/env bash
# Yerel, ağsız ve geçici PostgreSQL 15. pg_cron, yalnız zamanlama kaydı olarak taklit edilir.
set -eu -o pipefail
cd "$(dirname "$0")/.."
ct="rota-etkinlik-test-$$"
podman run --rm --detach --pull=never --network none --name "$ct" -e POSTGRES_HOST_AUTH_METHOD=trust docker.io/library/postgres:15-alpine >/dev/null
trap 'podman stop --time 1 "$ct" >/dev/null' EXIT
for i in $(seq 1 40); do podman exec "$ct" pg_isready -h 127.0.0.1 -U postgres -q && break; sleep .5; done
sql() {
  local db=$1
  shift
  podman exec -i "$ct" psql -h 127.0.0.1 -X -q -v ON_ERROR_STOP=1 -U postgres -d "$db" "$@" 2>&1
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

roles() {
  cat <<'SQL'
create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
$$;
insert into auth.users values ('00000000-0000-0000-0000-000000000001');
SQL
}

{ echo 'create role anon; create role authenticated; create role disarida;'
  echo 'create database yukselt; create database kurulum;' ; } | sql postgres

{ roles
  for migration in supabase/migrations/*.sql; do
    [[ ${migration##*/} < 0035_ ]] || continue
    cat "$migration"
    printf '\n'
  done
  cat supabase/tests/etkinlik_gecis.sql
  cat supabase/migrations/0035_hesap_etkinligi.sql
  cat supabase/tests/hesap_etkinligi.sql
} | sql yukselt

# Çıkış ve PIN sıfırlama henüz sunucuda sürerken başlayan iki iş,
# hesap kilidinden sonra eski oturumla yazma izni alamaz.
sql yukselt <<'SQL'
insert into public.student_sessions(token, student_id) values
  ('test-logout-race', '20000000-0000-0000-0000-000000000002'),
  ('test-pin-reset-race', '20000000-0000-0000-0000-000000000006');
SQL

sql yukselt >/dev/null <<'SQL' &
set application_name = 'etkinlik_oturum_iptali';
begin;
set local role anon;
do $$ begin perform public.student_logout('test-logout-race'); end $$;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
do $$ begin perform public.teacher_reset_pin('20000000-0000-0000-0000-000000000006'); end $$;
reset role;
select pg_sleep(5);
commit;
SQL
revoker=$!

wait_for_pg() {
  for i in $(seq 1 30); do
    if [[ $(sql yukselt -Atc "$1") = t ]]; then return; fi
    sleep .1
  done
  echo 'PostgreSQL eşzamanlılık testi beklenen kilit durumuna ulaşmadı' >&2
  return 1
}
wait_for_pg "select exists (select from pg_stat_activity where application_name = 'etkinlik_oturum_iptali' and wait_event = 'PgSleep')"

write_blocked_activity() {
  {
    printf "set test.revoked_token = '%s';\nset test.blocked_event_id = '%s';\n" "$1" "$2"
    cat <<'SQL'
set application_name = 'etkinlik_bekleyen_istek';
set role anon;
do $$ begin
  perform public.student_activity(current_setting('test.revoked_token'), 'profile', null,
    '20000000-0000-0000-0000-000000000001', current_setting('test.blocked_event_id')::uuid);
  raise exception 'İptal edilen oturum, bekledikten sonra etkinlik yazdı';
exception when raise_exception then
  if sqlerrm <> 'OTURUM_YOK' then raise; end if;
end $$;
SQL
  } | sql yukselt
}
write_blocked_activity test-logout-race '60000000-0000-0000-0000-000000000001' &
logout_write=$!
write_blocked_activity test-pin-reset-race '60000000-0000-0000-0000-000000000002' &
reset_write=$!
wait_for_pg "select count(*) = 2 from pg_stat_activity where application_name = 'etkinlik_bekleyen_istek' and wait_event_type = 'Lock'"
wait "$revoker" "$logout_write"
wait "$reset_write"
sql yukselt <<'SQL'
do $$ begin
  assert not exists (select from odev_private.activity_events where client_event_id in
    ('60000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000002'));
end $$;
SQL
echo 'Çıkış ve PIN sıfırlama bekleyen etkinlik isteklerini durdurdu'

{ roles
  cat supabase/KURULUM_TEK_SEFER.sql
  cat supabase/tests/bireysel_odevler.sql
  cat <<'SQL'
do $$ begin
  assert to_regclass('odev_private.activity_events') is not null;
  assert (select schedule from cron.job where jobname = 'odev-rotasi-expired-activity') = '23 * * * *';
  assert to_regprocedure('public.teacher_activity(uuid,uuid,uuid,text,timestamptz,timestamptz,text)') is not null;
  assert to_regprocedure('public.teacher_review_message(uuid,boolean)') is null;
end $$;
SQL
} | sql kurulum
echo '0035 geçişi, etkinlik sorguları ve tek seferde kurulum geçti'
