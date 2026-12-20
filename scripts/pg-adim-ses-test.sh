#!/usr/bin/env bash
# Ağsız, geçici PostgreSQL 15. pg_cron zamanlama kaydı olarak taklit edilir.
set -eu -o pipefail
cd "$(dirname "$0")/.."
ct="rota-adim-ses-test-$$"
tmp=$(mktemp -d)
cleanup() { podman stop --time 1 "$ct" >/dev/null 2>&1 || true; rm -rf "$tmp"; }
trap cleanup EXIT
podman run --rm --detach --pull=never --network none --name "$ct" -e POSTGRES_HOST_AUTH_METHOD=trust docker.io/library/postgres:15-alpine >/dev/null
for i in $(seq 1 40); do podman exec "$ct" pg_isready -h 127.0.0.1 -U postgres -q && break; sleep .5; done
podman exec "$ct" pg_isready -h 127.0.0.1 -U postgres -q

sql() {
  local db=$1; shift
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

sql postgres <<'SQL'
create role anon;
create role authenticated;
create role disarida;
create database yukselt;
create database kurulum;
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

fixture() {
  cat <<'SQL'
insert into auth.users values ('00000000-0000-0000-0000-000000000002');
create schema t;
grant usage on schema t to anon, authenticated;
create table t.ids (k text primary key, id uuid not null);
grant select on t.ids to anon, authenticated;
create function t.id(p text) returns uuid language sql stable as $$ select id from t.ids where k = p $$;
create function t.clip(n int) returns text language sql immutable as $$
  select 'data:audio/webm;base64,' || encode(decode(lpad(to_hex(n), 2, '0'), 'hex'), 'base64')
$$;

insert into public.classes (name, code, teacher_id) values
  ('Deneme', 'C1', '00000000-0000-0000-0000-000000000001'),
  ('Başka sınıf', 'C2', '00000000-0000-0000-0000-000000000002');
insert into t.ids select code, id from public.classes where code in ('C1', 'C2');

insert into public.students (class_id, display_name, animal, grade) values
  (t.id('C1'), 'A', 'cat', 3), (t.id('C1'), 'B', 'cat', 3), (t.id('C1'), 'X', 'cat', 3),
  (t.id('C2'), 'Y', 'cat', 3);
insert into t.ids select display_name, id from public.students where class_id in (t.id('C1'), t.id('C2'));
insert into public.student_sessions (token, student_id)
  select 'tok-' || k, id from t.ids where k in ('A', 'B', 'X', 'Y');
insert into public.student_sessions (token, student_id, created_at, expires_at)
  values ('expired', t.id('A'), now() - interval '1 day', now() - interval '1 second');

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', false);
do $$ declare task record; begin
  for task in select * from (values ('legacy-audio', 1), ('multi', 16), ('close', 2), ('delete', 2),
      ('student-delete', 2), ('race', 2), ('race-old', 1)) as cases(title, clips) loop
    if to_regprocedure('public.teacher_create_audio_task(uuid,uuid[],text,text,timestamptz,integer)') is null then
      perform public.teacher_create_task(t.id('C1'), array[t.id('A'), t.id('B')], task.title, 'Oku.', 'audio', now() + interval '1 day');
    else
      perform public.teacher_create_audio_task(t.id('C1'), array[t.id('A'), t.id('B')], task.title, 'Oku.', now() + interval '1 day', task.clips);
    end if;
  end loop;
  -- Temiz kurulumda farklı sayılı çalışma ayrı göreve atanır.
  if to_regprocedure('public.teacher_create_audio_task(uuid,uuid[],text,text,timestamptz,integer)') is not null then
    perform public.teacher_create_audio_task(t.id('C1'), array[t.id('B')], 'multi-second', 'Oku.', now() + interval '1 day', 2);
  end if;
  perform public.teacher_create_task(t.id('C1'), array[t.id('A'), t.id('B')], 'legacy-photo', 'Yaz.', 'photo', now() + interval '1 day');
end $$;
reset role;
insert into t.ids select title, id from odev_private.individual_tasks where class_id = t.id('C1');
update odev_private.individual_tasks set closes_at = now() - interval '1 second' where id = t.id('close');

-- Yükseltmede 0045 öncesi, temiz kurulumda tek adımlı ses ve fotoğraf teslimi.
set role anon;
select public.submit_task('tok-A', t.id('legacy-audio'), t.clip(1));
select public.submit_task('tok-A', t.id('legacy-photo'), 'data:image/jpeg;base64,/9j/2Q==');
reset role;
SQL
}

{
  auth_schema
  for migration in supabase/migrations/*.sql; do
    [[ ${migration##*/} < 0045_ ]] || continue
    cat "$migration"
    printf '\n'
    if [[ ${migration##*/} == 0027_bireysel_odevler.sql ]]; then cat supabase/tests/bireysel_odevler.sql; fi
  done
  fixture
  cat <<'SQL'
create temporary table old_tasks as select * from odev_private.individual_tasks;
create temporary table old_media as select * from odev_private.individual_task_media;
create temporary table old_recipients as select * from odev_private.individual_task_recipients;
create temporary table old_functions as
  select oid, pg_get_functiondef(oid) definition, proacl from pg_proc
  where pronamespace in ('public'::regnamespace, 'odev_private'::regnamespace) and prokind = 'f';
SQL
  cat supabase/migrations/0045_adim_sesleri.sql
  cat <<'SQL'
do $$ begin
  assert not exists (select * from old_tasks except select id, class_id, title, instruction, kind, closes_at, created_at from odev_private.individual_tasks), 'eski görev değişti';
  assert not exists (select from odev_private.individual_tasks where expected_clips is not null), 'eski göreve sayı atandı';
  assert not exists (select * from old_media except select * from odev_private.individual_task_media), 'eski medya değişti';
  assert not exists (select * from old_recipients except select * from odev_private.individual_task_recipients), 'eski teslim değişti';
  assert not exists (select from old_functions f left join pg_proc p on p.oid = f.oid
    where p.oid is null or pg_get_functiondef(p.oid) is distinct from f.definition or p.proacl is distinct from f.proacl), 'eski RPC değişti';
end $$;
SQL
  cat supabase/tests/bireysel_odevler.sql
  cat supabase/tests/adim_sesleri.sql
} | sql yukselt

{
  auth_schema
  cat supabase/KURULUM_TEK_SEFER.sql
  fixture
  cat <<'SQL'
do $$ begin
  assert not exists (select from odev_private.individual_tasks where kind = 'audio' and expected_clips is null);
end $$;
SQL
  cat supabase/tests/bireysel_odevler.sql
  cat supabase/tests/adim_sesleri.sql
} | sql kurulum

# Aynı öğrencinin kilidini bir işlemde tutup öteki teslimi paralel bağlantıyla dene.
race() {
  local db=$1 task=$2 first=$3 first_valid=${4:-true}
  {
    printf 'begin; set role anon;\n%s;\n\\echo KILIT_ALINDI\nselect pg_sleep(2);\ncommit;\n' "$first"
  } | sql "$db" >"$tmp/first" &
  local pid=$!
  for i in $(seq 1 50); do
    rg -q KILIT_ALINDI "$tmp/first" && break
    sleep .1
  done
  if ! rg -q KILIT_ALINDI "$tmp/first"; then cat "$tmp/first"; wait "$pid"; exit 1; fi
  local second_valid=false
  if sql "$db" >"$tmp/second" <<SQL
set role anon;
select public.submit_task_clips('tok-A', t.id('$task'), array[t.clip(8), t.clip(9)]);
SQL
  then second_valid=true; fi
  if [[ $first_valid == true ]]; then
    wait "$pid"
    [[ $second_valid == false ]] && rg -q 'ZATEN_GONDERILDI' "$tmp/second" || { cat "$tmp/second"; exit 1; }
  else
    if wait "$pid"; then echo "Eksik eski teslim kabul edildi" >&2; exit 1; fi
    rg -q 'MEDYA_GECERSIZ' "$tmp/first" && [[ $second_valid == true ]] || { cat "$tmp/first" "$tmp/second"; exit 1; }
  fi
}

# Ayrı bağlantıda otomatik COMMIT: eksik/fazla kayıt hata verir ve teslim geri alınır.
count_error() {
  local db=$1 submission=$2
  if sql "$db" >"$tmp/count" <<SQL
set role anon;
$submission;
SQL
  then echo "Yanlış sayıda kayıt kabul edildi" >&2; exit 1; fi
  rg -q 'MEDYA_GECERSIZ' "$tmp/count" || { cat "$tmp/count"; exit 1; }
}

for db in yukselt kurulum; do
  count_error "$db" "select public.submit_task('tok-A', t.id('typed-three'), t.clip(1))"
  count_error "$db" "select public.submit_task_clips('tok-A', t.id('typed-three'), array[t.clip(1), t.clip(2)])"
  count_error "$db" "select public.submit_task_clips('tok-A', t.id('typed-three'), array[t.clip(1), t.clip(2), t.clip(3), t.clip(4)])"
  count_error "$db" "select public.submit_task_clips('tok-A', t.id('typed-one'), array[t.clip(1), t.clip(2)])"
  sql "$db" <<'SQL'
do $$ begin
  assert not exists (select from odev_private.individual_task_recipients
    where task_id in (t.id('typed-one'), t.id('typed-three')) and submitted_at is not null);
  assert not exists (select from odev_private.individual_task_media
    where task_id in (t.id('typed-one'), t.id('typed-three')));
  assert not exists (select from odev_private.individual_task_clips
    where task_id in (t.id('typed-one'), t.id('typed-three')));
end $$;
set role anon;
select public.submit_task('tok-A', t.id('typed-one'), t.clip(1));
select public.submit_task_clips('tok-A', t.id('typed-three'), array[t.clip(1), t.clip(2), t.clip(3)]);
select public.submit_task_clips('tok-A', t.id('typed-max'), array(select t.clip(n) from generate_series(1, 16) n order by n));
reset role;
SQL
  # Bir öğrencinin tam teslimi diğerinin eksik teslimini tamamlamaz.
  count_error "$db" "select public.submit_task_clips('tok-X', t.id('typed-three'), array[t.clip(8), t.clip(9)])"
  sql "$db" <<'SQL'
set role anon;
select public.submit_task_clips('tok-X', t.id('typed-three'), array[t.clip(8), t.clip(9), t.clip(10)]);
reset role;
SQL
  race "$db" typed-race "select public.submit_task('tok-A', t.id('typed-race'), t.clip(5))" false
  race "$db" race "select public.submit_task_clips('tok-A', t.id('race'), array[t.clip(6), t.clip(7)])"
  race "$db" race-old "select public.submit_task('tok-A', t.id('race-old'), t.clip(5))"
  sql "$db" <<'SQL'
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', false);
do $$ begin
  assert public.teacher_task_clips(t.id('typed-one'), t.id('A')) = array[t.clip(1)];
  assert public.teacher_task_clips(t.id('typed-three'), t.id('A')) = array[t.clip(1), t.clip(2), t.clip(3)];
  assert public.teacher_task_clips(t.id('typed-three'), t.id('X')) = array[t.clip(8), t.clip(9), t.clip(10)];
  assert public.teacher_task_clips(t.id('typed-race'), t.id('A')) = array[t.clip(8), t.clip(9)];
  assert cardinality(public.teacher_task_clips(t.id('typed-max'), t.id('A'))) = 16;
  assert public.teacher_task_clips(t.id('race'), t.id('A')) = array[t.clip(6), t.clip(7)];
  assert public.teacher_task_clips(t.id('race-old'), t.id('A')) = array[t.clip(5)];
end $$;
reset role;
SQL
done

echo '0045 yükseltme, tek kurulum, eski RPC, yetki, kayıt sayısı, sınır, atomiklik, sıra, süre ve eşzamanlı teslim geçti'
