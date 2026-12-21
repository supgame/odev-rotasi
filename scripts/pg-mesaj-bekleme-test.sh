#!/usr/bin/env bash
# Ağsız, geçici PostgreSQL 15. pg_cron yalnız zamanlama kaydı olarak taklit edilir.
set -eu -o pipefail
cd "$(dirname "$0")/.."
ct="rota-mesaj-bekleme-test-$$"
podman run --rm --detach --pull=never --network none --name "$ct" -e POSTGRES_HOST_AUTH_METHOD=trust docker.io/library/postgres:15-alpine >/dev/null
trap 'podman stop --time 1 "$ct" >/dev/null' EXIT
for i in $(seq 1 40); do podman exec "$ct" pg_isready -h 127.0.0.1 -U postgres -q && break; sleep .5; done
podman exec "$ct" pg_isready -h 127.0.0.1 -U postgres -q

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

test_data() {
  cat <<'SQL'
insert into public.classes (id, name, code, teacher_id) values
  ('10000000-0000-0000-0000-000000000001', 'Birinci', 'MESAJ', '00000000-0000-0000-0000-000000000001'),
  ('10000000-0000-0000-0000-000000000002', 'İkinci', 'BASKA', '00000000-0000-0000-0000-000000000001');
insert into public.students (id, class_id, display_name, animal, grade, pin) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'A', 'cat', 3, '1234'),
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'B', 'cat', 3, '1234'),
  ('20000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001', 'C', 'cat', 3, '1234'),
  ('20000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000002', 'D', 'cat', 3, '1234'),
  ('20000000-0000-0000-0000-000000000005', '10000000-0000-0000-0000-000000000001', 'E', 'cat', 3, null);
insert into public.student_sessions (token, student_id) values
  ('mesaj-a', '20000000-0000-0000-0000-000000000001'),
  ('mesaj-b', '20000000-0000-0000-0000-000000000002'),
  ('mesaj-c', '20000000-0000-0000-0000-000000000003');
insert into public.student_sessions (token, student_id, created_at, expires_at) values
  ('suresi-dolmus', '20000000-0000-0000-0000-000000000001', now() - interval '2 hours', now() - interval '1 hour');

insert into odev_private.classmate_messages
  (client_id, class_id, sender_id, recipient_id, note, body, status, created_at, delivered_at, expires_at)
select gen_random_uuid(), '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001',
  '20000000-0000-0000-0000-000000000002', case when i = 1 then 'merhaba' end,
  case when i > 1 then 'Eski mesaj' end, 'approved', delivered_at, delivered_at, delivered_at + interval '720 hours'
from generate_series(1, 31) i
cross join lateral (select now() - (i + 4) * interval '1 minute' as delivered_at) history;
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
    [[ ${migration##*/} < 0040_ ]] || continue
    cat "$migration"
    printf '\n'
  done
  test_data
  cat supabase/migrations/0040_mesaj_bekleme.sql
  cat supabase/tests/mesaj_bekleme.sql
} | sql yukselt

{
  auth_schema
  # Sınıf sohbeti RPC'lerini doğrudan çağırdığı için 0046 öncesinde (tarihli sınır) kesilir; 0046: sohbetsiz_bes_hane.sql.
  sed '/^-- 0046:/,$d' supabase/KURULUM_TEK_SEFER.sql
  test_data
  cat supabase/tests/mesaj_bekleme.sql
} | sql kurulum

wait_for_writer() {
  local db=$1
  for i in $(seq 1 40); do
    if [[ $(sql "$db" -Atc "select exists (select from pg_stat_activity
      where datname = current_database() and application_name = 'mesaj_yazan' and wait_event = 'PgSleep')") = t ]]; then
      return
    fi
    sleep .05
  done
  echo 'Mesaj eşzamanlılık testi başlangıç kilidine ulaşmadı' >&2
  return 1
}

hold_send() {
  local db=$1 token=$2 peer=$3 client=$4 waiters=$5
  sql "$db" -v token="$token" -v peer="$peer" -v client="$client" -v waiters="$waiters" <<'SQL'
set application_name = 'mesaj_yazan';
set statement_timeout = '10s';
begin;
set local role anon;
select public.student_send_message(:'token', :'peer', :'client', 'merhaba', null)->>'id' as yazilan;
reset role;
set local test.waiters = :waiters;
do $$
begin
  for i in 1..100 loop
    perform pg_stat_clear_snapshot();
    if (select count(*) from pg_stat_activity where datname = current_database()
      and application_name = 'mesaj_bekleyen' and wait_event_type = 'Lock') = current_setting('test.waiters')::integer then
      return;
    end if;
    perform pg_sleep(.05);
  end loop;
  raise exception 'Eşzamanlı istekler beklenen kilide gelmedi';
end $$;
commit;
SQL
}

for db in yukselt kurulum; do
  # C → B serisini üç mesajda 6 saniyeye çıkar. Bekleyen iki işlemin biri aynı kimliği kullanır.
  sql "$db" <<'SQL'
insert into odev_private.classmate_messages
  (client_id, class_id, sender_id, recipient_id, note, status, created_at, delivered_at, expires_at)
select gen_random_uuid(), '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000003',
  '20000000-0000-0000-0000-000000000002', 'merhaba', 'approved', sent_at, sent_at, sent_at + interval '720 hours'
from (values (now() - interval '16 seconds'), (now() - interval '8 seconds')) history(sent_at);
SQL
  hold_send "$db" mesaj-c '20000000-0000-0000-0000-000000000002' '50000000-0000-0000-0000-000000000001' 2 &
  writer=$!
  wait_for_writer "$db"
  sql "$db" <<'SQL' &
set application_name = 'mesaj_bekleyen';
set statement_timeout = '10s';
set role anon;
do $$
declare response jsonb;
begin
  response := public.student_send_message('mesaj-c', '20000000-0000-0000-0000-000000000002',
    '50000000-0000-0000-0000-000000000001', 'merhaba', null);
  assert (response->>'wait_ms')::integer between 1 and 6000;
end $$;
SQL
  retry=$!
  sql "$db" <<'SQL' &
set application_name = 'mesaj_bekleyen';
set statement_timeout = '10s';
set role anon;
do $$
begin
  perform public.student_send_message('mesaj-c', '20000000-0000-0000-0000-000000000002',
    '50000000-0000-0000-0000-000000000002', 'tebrik', null);
  raise exception 'Kilit sonrasında bekleme uygulanmadı';
exception when raise_exception then
  if sqlerrm !~ '^MESAJ_BEKLE:[1-9][0-9]{0,3}$' or split_part(sqlerrm, ':', 2)::integer > 6000 then raise; end if;
end $$;
SQL
  blocked=$!
  wait "$writer"
  wait "$retry"
  wait "$blocked"

  sql "$db" <<'SQL'
do $$ begin
  assert (select count(*) = 1 from odev_private.classmate_messages
    where client_id = '50000000-0000-0000-0000-000000000001');
  assert (select count(*) = 1 from odev_private.activity_events where message_id =
    (select id from odev_private.classmate_messages where client_id = '50000000-0000-0000-0000-000000000001'));
  assert not exists (select from odev_private.classmate_messages where client_id = '50000000-0000-0000-0000-000000000002');
end $$;
update odev_private.classmate_messages m set created_at = m.created_at - interval '65 seconds',
  delivered_at = m.delivered_at - interval '65 seconds'
where least(m.sender_id, m.recipient_id) = '20000000-0000-0000-0000-000000000002'
  and greatest(m.sender_id, m.recipient_id) = '20000000-0000-0000-0000-000000000003';
SQL

  # Şimdi karşılıklı iki yazma aynı sırada hesap kilitlerini alıp başarıyla tamamlanır.
  hold_send "$db" mesaj-b '20000000-0000-0000-0000-000000000003' '50000000-0000-0000-0000-000000000003' 1 &
  writer=$!
  wait_for_writer "$db"
  sql "$db" <<'SQL' &
set application_name = 'mesaj_bekleyen';
set statement_timeout = '10s';
set role anon;
do $$
declare response jsonb;
begin
  response := public.student_send_message('mesaj-c', '20000000-0000-0000-0000-000000000002',
    '50000000-0000-0000-0000-000000000004', 'merhaba', null);
  assert (response->>'wait_ms')::integer between 1 and 2000;
end $$;
SQL
  reply=$!
  wait "$writer"
  wait "$reply"
  sql "$db" <<'SQL'
do $$ begin
  assert (select count(*) = 2 and count(distinct sender_id) = 2 from odev_private.classmate_messages
    where client_id in ('50000000-0000-0000-0000-000000000003', '50000000-0000-0000-0000-000000000004'));
  assert (public.student_messages_with_wait('mesaj-b', '20000000-0000-0000-0000-000000000003')->>'wait_ms')::integer = 0;
end $$;
SQL
  echo "$db: eşzamanlı bekleme, aynı kimlikle tek kayıt ve karşılıklı gönderim geçti"
done

echo '0040 yükseltmesi ve tek seferde kurulum geçti'
