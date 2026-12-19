#!/usr/bin/env bash
# 0043 (ödev ilerlemesi / taslak) için yerel, ağsız, geçici PostgreSQL 15. .env veya canlı veritabanı kullanılmaz.
# İki kurulum denenir: 0001..0042 göç zinciri + 0043 ve 0043 içeren KURULUM_TEK_SEFER.sql. pg_cron yalnız kayıt olarak taklit edilir.
set -eu -o pipefail
cd "$(dirname "$0")/.."
mig=${ILERLEME_GOC:-supabase/migrations/0043_odev_ilerleme.sql}
ct="rota-ilerleme-test-$$"
podman run --rm --detach --pull=never --network none --name "$ct" -e POSTGRES_HOST_AUTH_METHOD=trust docker.io/library/postgres:15-alpine >/dev/null
trap 'podman stop --time 1 "$ct" >/dev/null' EXIT
for i in $(seq 1 40); do podman exec "$ct" pg_isready -h 127.0.0.1 -U postgres -q && break; sleep .5; done
podman exec "$ct" pg_isready -h 127.0.0.1 -U postgres -q
sql() { local db=$1; shift; podman exec -i "$ct" psql -h 127.0.0.1 -X -q -v ON_ERROR_STOP=1 -U postgres -d "$db" "$@" 2>&1; }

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

# 0043 öncesi şema anlık görüntüsü; sonrasında yalnız ekleme olduğu doğrulanır.
snapshot() {
  cat <<'SQL'
create schema t;
grant usage on schema t to anon, authenticated;
create table t.defs as select p.oid::regprocedure::text f, pg_get_functiondef(p.oid) d, p.proacl::text acl,
  p.provolatile, p.prosecdef, p.proconfig::text cfg
 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public','odev_private') and p.prokind = 'f';
create table t.tabs as select c.oid::regclass::text r, c.relacl::text acl, c.relrowsecurity, c.relforcerowsecurity
 from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in ('public','odev_private');
create table t.cols as select attrelid::regclass::text r, attname, format_type(atttypid, atttypmod) ty, attnotnull
 from pg_attribute a join pg_class c on c.oid = a.attrelid join pg_namespace n on n.oid = c.relnamespace
 where n.nspname in ('public','odev_private') and attnum > 0 and not attisdropped;
create table t.pol as select schemaname, tablename, policyname, permissive, roles::text, cmd, qual, with_check from pg_policies;
create table t.con as select conrelid::regclass::text r, conname, pg_get_constraintdef(oid) d from pg_constraint
 where connamespace in ('public'::regnamespace, 'odev_private'::regnamespace);
create table t.trg as select tgrelid::regclass::text r, tgname, pg_get_triggerdef(oid) d from pg_trigger where not tgisinternal;
SQL
}

additive() {
  cat <<'SQL'
do $$ declare rec record; begin
 -- Eski fonksiyonlar birebir aynı; yalnız beş yeni fonksiyon eklendi.
 assert not exists (select f, d, acl, provolatile, prosecdef, cfg from t.defs
   except select p.oid::regprocedure::text, pg_get_functiondef(p.oid), p.proacl::text, p.provolatile, p.prosecdef, p.proconfig::text
   from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public','odev_private') and p.prokind = 'f'), 'eski fonksiyon değişti';
 assert (select array_agg(p.oid::regprocedure::text order by p.oid::regprocedure::text) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname in ('public','odev_private') and p.prokind = 'f' and p.oid::regprocedure::text not in (select f from t.defs))
   = array['odev_private.drop_drafts_on_student_move()', 'odev_private.drop_drafts_on_submission()',
           'odev_private.prune_drafts_on_assignment()', 'save_homework_progress(text,uuid,jsonb)',
           'teacher_homework_progress(uuid)'], 'beklenmeyen yeni fonksiyon: '||(select string_agg(p.oid::regprocedure::text, ', ')
   from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public','odev_private') and p.prokind = 'f'
   and p.oid::regprocedure::text not in (select f from t.defs));
 assert not exists (select * from t.tabs except select c.oid::regclass::text, c.relacl::text, c.relrowsecurity, c.relforcerowsecurity
   from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in ('public','odev_private')), 'eski tablo/yetki değişti';
 assert (select array_agg(c.oid::regclass::text order by c.oid::regclass::text) from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname in ('public','odev_private') and c.oid::regclass::text not in (select x.r from t.tabs x))
   = array['odev_private.homework_drafts', 'odev_private.homework_drafts_pkey', 'odev_private.homework_drafts_student_idx'], 'beklenmeyen yeni ilişki';
 assert not exists (select * from t.cols except select attrelid::regclass::text, attname, format_type(atttypid, atttypmod), attnotnull
   from pg_attribute where attnum > 0 and not attisdropped), 'eski sütun değişti';
 assert not exists ((select * from t.pol except select schemaname, tablename, policyname, permissive, roles::text, cmd, qual, with_check from pg_policies)
   union all (select schemaname, tablename, policyname, permissive, roles::text, cmd, qual, with_check from pg_policies except select * from t.pol)), 'RLS değişti';
 assert not exists (select * from t.con except select conrelid::regclass::text, conname, pg_get_constraintdef(oid) from pg_constraint), 'eski kısıt değişti';
 assert not exists (select conname from pg_constraint where connamespace in ('public'::regnamespace, 'odev_private'::regnamespace)
   and conrelid <> 'odev_private.homework_drafts'::regclass and (conrelid::regclass::text, conname::text) not in (select x.r, x.conname::text from t.con x)), 'eski tabloya kısıt eklendi';
 assert not exists (select * from t.trg except select tgrelid::regclass::text, tgname, pg_get_triggerdef(oid) from pg_trigger where not tgisinternal), 'eski tetikleyici değişti';
 assert (select array_agg(tgname::text order by tgname::text) from pg_trigger where not tgisinternal and (tgrelid::regclass::text, tgname::text) not in (select x.r, x.tgname::text from t.trg x))
   = array['assignments_prune_drafts', 'students_drop_drafts', 'submissions_drop_drafts'], 'beklenmeyen tetikleyici';

 -- Yetki ve güvenlik: her yeni fonksiyon SECURITY DEFINER + search_path=pg_catalog, PUBLIC'e kapalı.
 for rec in select p.oid f, p.proname from pg_proc p where p.oid::regprocedure::text not in (select f from t.defs)
   and p.pronamespace in ('public'::regnamespace, 'odev_private'::regnamespace) and p.prokind = 'f' loop
  assert (select prosecdef and proconfig = array['search_path=pg_catalog'] from pg_proc where oid = rec.f), rec.proname;
  assert not exists (select from pg_proc p, aclexplode(p.proacl) g where p.oid = rec.f and g.grantee = 0), 'public açık: '||rec.proname;
  assert has_function_privilege('anon', rec.f, 'execute') = (rec.proname = 'save_homework_progress'), 'anon: '||rec.proname;
  assert has_function_privilege('authenticated', rec.f, 'execute') = (rec.proname = 'teacher_homework_progress'), 'authenticated: '||rec.proname;
 end loop;
 assert (select prorettype = 'void'::regtype and provolatile = 'v' from pg_proc where oid = 'public.save_homework_progress(text,uuid,jsonb)'::regprocedure);
 assert (select provolatile = 's' from pg_proc where oid = 'public.teacher_homework_progress(uuid)'::regprocedure);
 assert not exists (select from pg_class c, aclexplode(c.relacl) g where c.oid = 'odev_private.homework_drafts'::regclass
   and g.grantee in (0, 'anon'::regrole, 'authenticated'::regrole)), 'taslak tablosu açık';
 assert (select relrowsecurity from pg_class where oid = 'odev_private.homework_drafts'::regclass);
 assert not has_table_privilege('anon', 'odev_private.homework_drafts', 'select,insert,update,delete');
 assert not has_table_privilege('authenticated', 'odev_private.homework_drafts', 'select,insert,update,delete');
end $$;
SQL
}

scenario() {
  cat <<'SQL'
-- Yalnız test yardımcıları.
create function t.err(p text) returns text language plpgsql as $$
begin execute p; return 'OK'; exception when others then return sqlerrm; end $$;
create table t.ids (k text primary key, id uuid);
create function t.id(p text) returns uuid language sql stable as $$ select id from t.ids where k = p $$;
create table t.ans (k text primary key, a jsonb);
create table t.bad (n text, a jsonb);
grant select on t.ids, t.ans, t.bad to anon, authenticated;
-- Taslağı yalnız test sahibi okur; öğrenci/öğretmen rolleri tabloya erişemez.
create function t.d(p_student text, p_set text) returns jsonb language sql volatile security definer as $$
 select d.answers from odev_private.homework_drafts d join public.students s on s.id = d.student_id
 where s.display_name = p_student and d.assignment_id = t.id(p_set) $$;
create function t.u(p_student text, p_set text) returns timestamptz language sql volatile security definer as $$
 select d.updated_at from odev_private.homework_drafts d join public.students s on s.id = d.student_id
 where s.display_name = p_student and d.assignment_id = t.id(p_set) $$;
create function t.n() returns bigint language sql volatile security definer as $$ select count(*) from odev_private.homework_drafts $$;
create function t.save(p_student text, p_set text, p_changes jsonb) returns text language sql as $$
 select t.err(format('select public.save_homework_progress(%L, t.id(%L), %L)', p_student, p_set, p_changes)) $$;
create function t.teacher(p_sub text) returns void language sql as $$
 select set_config('request.jwt.claim.sub', coalesce(p_sub, ''), false) $$;
-- n soruluk defter: her 5. soru açık uç, ilk soruda defterHtml.
create function t.wb(n int) returns jsonb language sql immutable as $$
 select jsonb_agg(case when i % 5 = 0
   then jsonb_build_object('id', n||'M'||i, 'type', 'open', 'text', 'Açık soru '||i, 'options', '[]'::jsonb)
   else jsonb_build_object('id', n||'M'||i, 'type', 'mc', 'text', 'Soru '||i, 'options', '["A","B","C"]'::jsonb,
     'answer', i % 3, 'explanation', 'Çünkü '||i) end
  || case when i = 1 then jsonb_build_object('defterHtml', '<p>'||repeat('x', 80000)||'</p>', 'defterSurum', 'aralik18-v1')
     else '{}'::jsonb end order by i)
 from generate_series(1, n) i $$;
create function t.quiz(ids text[]) returns jsonb language sql immutable as $$
 select jsonb_agg(case when i = 'q2'
   then jsonb_build_object('id', i, 'type', 'tf', 'text', 'Soru '||i, 'options', '["Doğru","Yanlış"]'::jsonb, 'answer', 0)
   else jsonb_build_object('id', i, 'type', 'mc', 'text', 'Soru '||i, 'options', '["A","B","C"]'::jsonb, 'answer', 1, 'explanation', 'E') end order by o)
 from unnest(ids) with ordinality u(i, o) $$;

insert into auth.users values ('00000000-0000-0000-0000-000000000002');
insert into public.classes (name, code, teacher_id) values
 ('K1', 'K1', '00000000-0000-0000-0000-000000000001'), ('K2', 'K2', '00000000-0000-0000-0000-000000000002');
insert into public.students (class_id, display_name, animal, grade)
 select c.id, n, 'cat', g from public.classes c join (values
  ('K1','A3',3), ('K1','B3',3), ('K1','C3',3), ('K1','M3',3), ('K1','X3',3), ('K1','R1',3), ('K1','R2',3), ('K1','A4',4), ('K2','Z3',3)
 ) v(k, n, g) on v.k = c.code;
insert into public.student_sessions (token, student_id) select display_name, id from public.students where display_name ~ '^[A-Z][0-9]$';
insert into public.student_sessions (token, student_id, created_at, expires_at)
 select 'eski', id, now() - interval '1 hour', now() - interval '1 minute' from public.students where display_name = 'A3';

with x as (insert into public.assignments (class_id, grade, title, opens_at, closes_at, questions)
 select c.id, v.g, v.k, now() + v.o, now() + v.c, v.q from public.classes c join (values
  ('K1', 'D3', 3, interval '-1 hour', interval '3 days', t.wb(70)),
  ('K1', 'D4', 4, interval '-1 hour', interval '3 days', t.wb(77)),
  ('K1', 'Q3', 3, interval '-1 hour', interval '3 days', t.quiz(array['q1','q2','q3'])),
  ('K1', 'G3', 3, interval '-2 hour', interval '3 days', t.quiz(array['q1','q2','q3'])),
  ('K1', 'H3', 3, interval '-2 hour', interval '3 days', t.quiz(array['q1','q2'])),
  ('K1', 'J3', 3, interval '-2 hour', interval '3 days', t.quiz(array['q1','q2'])),
  ('K1', 'F3', 3, interval '1 hour', interval '3 days', t.quiz(array['q1','q2'])),
  ('K1', 'S3', 3, interval '-3 days', interval '-1 second', t.quiz(array['q1','q2'])),
  ('K2', 'E3', 3, interval '-1 hour', interval '3 days', t.quiz(array['q1','q2']))
 ) v(cls, k, g, o, c, q) on v.cls = c.code returning id, title)
 insert into t.ids select title, id from x;
insert into t.ids select display_name, id from public.students where display_name ~ '^[A-Z][0-9]$';

insert into t.ans select k, jsonb_object_agg(q->>'id', case when q->>'type' = 'open' then '"Tamam"' else q->'answer' end)
 from t.ids, public.assignments a, jsonb_array_elements(a.questions) q where a.id = t.ids.id and k in ('D3', 'D4') group by k;
insert into t.bad (n, a) values
 ('dizi', '[]'), ('metin', '"x"'), ('sayi', '5'), ('json null', 'null'), ('sql null', null),
 ('bilinmeyen', '{"yok":0}'), ('bilinmeyen null', '{"yok":null}'),
 ('mc tasma', '{"70M1":3}'), ('mc eksi', '{"70M1":-1}'), ('mc metin', '{"70M1":"0"}'), ('mc ondalik', '{"70M1":1.5}'),
 ('mc bool', '{"70M1":true}'), ('mc partial', '{"70M1":{"partial":"a"}}'), ('mc dizi', '{"70M1":[0]}'),
 ('open sayi', '{"70M5":1}'), ('open bos', '{"70M5":"  \n "}'), ('open noktalama', '{"70M5":"...!? -"}'),
 ('open emoji', '{"70M5":"😀😀"}'), ('open uzun', jsonb_build_object('70M5', repeat('a', 1201))),
 ('open dizi', '{"70M5":["a"]}'), ('open bool', '{"70M5":true}'),
 ('partial bos', '{"70M5":{"partial":""}}'), ('partial uzun', jsonb_build_object('70M5', jsonb_build_object('partial', repeat('a', 1201)))),
 ('partial sayi', '{"70M5":{"partial":1}}'), ('partial null', '{"70M5":{"partial":null}}'), ('partial ek', '{"70M5":{"partial":"a","x":1}}'),
 ('partial yok', '{"70M5":{}}'), ('karisik', '{"70M1":0,"70M2":9}'), ('karisik bilinmeyen', '{"70M1":0,"zz":null}'),
 ('buyuk', jsonb_build_object('70M5', repeat('a', 400001)));

set role anon;
do $$ declare tk text; r record; h jsonb; u timestamptz; begin
 -- Oturum: sahte, boş, süresi dolmuş, null.
 foreach tk in array array['yok', '', 'eski', null] loop
  assert t.save(tk, 'D3', '{"70M1":0}') = 'OTURUM_YOK', coalesce(tk, 'null');
 end loop;
 -- Başka sınıf, başka seviye, olmayan, açılmamış, kapanmış ödev.
 assert t.save('Z3', 'D3', '{"70M1":0}') = 'SET_KAPALI';
 assert t.save('A4', 'D3', '{"70M1":0}') = 'SET_KAPALI';
 assert t.save('A3', 'D4', '{"77M1":0}') = 'SET_KAPALI';
 assert t.save('A3', 'E3', '{"q1":0}') = 'SET_KAPALI';
 assert t.save('A3', 'F3', '{"q1":0}') = 'SET_KAPALI';
 assert t.save('A3', 'S3', '{"q1":0}') = 'SET_KAPALI';
 assert t.save('A3', 'yok', '{"q1":0}') = 'SET_KAPALI';
 assert t.err($q$select public.save_homework_progress('A3', gen_random_uuid(), '{"q1":0}')$q$) = 'SET_KAPALI';
 -- Geçersiz biçim, kimlik, aralık ve uzunluk: hiçbir şey yazılmaz.
 for r in select * from t.bad loop
  assert t.save('A3', 'D3', r.a) = 'CEVAP_GECERSIZ', r.n;
 end loop;
 assert t.save('A3', 'Q3', '{"q2":2}') = 'CEVAP_GECERSIZ', 'D-Y aralık';
 assert t.save('A3', 'Q3', '{"q1":"Metin"}') = 'CEVAP_GECERSIZ', 'şıklıya metin';
 assert t.save('A3', 'Q3', '{"q3":{"partial":"x"}}') = 'CEVAP_GECERSIZ', 'şıklıya yarım';
 assert t.save('A3', 'Q3', '{"70M1":0}') = 'CEVAP_GECERSIZ', 'başka ödevin sorusu';
 assert t.n() = 0;
 -- Boş değişiklik: kayıt açmaz.
 assert t.save('A3', 'D3', '{}') = 'OK' and t.n() = 0;
 assert t.save('A3', 'D3', '{"70M4":null}') = 'OK' and t.n() = 0;

 -- 0 geçerli şıktır; 1.0 tam sayıya iner, açık uç kırpılır, yarım metin aynen kalır.
 assert t.save('A3', 'D3', '{"70M1":0}') = 'OK';
 assert t.d('A3', 'D3') = '{"70M1":0}', t.d('A3', 'D3')::text;
 u := t.u('A3', 'D3');
 assert t.save('A3', 'D3', jsonb_build_object('70M2', 1.0, '70M5', E'  Cevap bir \n', '70M10', jsonb_build_object('partial', '  yar'))) = 'OK';
 assert t.d('A3', 'D3') = '{"70M1":0,"70M2":1,"70M5":"Cevap bir","70M10":{"partial":"  yar"}}', t.d('A3', 'D3')::text;
 assert (t.d('A3', 'D3')->'70M2')::text = '1';
 assert t.u('A3', 'D3') > u;
 -- Öteki cihaz yalnız kendi sorusunu yazar; ilgisiz cevaplar kalır.
 assert t.save('A3', 'D3', '{"70M3":2}') = 'OK';
 assert t.d('A3', 'D3') = '{"70M1":0,"70M2":1,"70M3":2,"70M5":"Cevap bir","70M10":{"partial":"  yar"}}', t.d('A3', 'D3')::text;
 -- null yalnız o anahtarı siler; yarım metin bitmiş metne döner.
 assert t.save('A3', 'D3', '{"70M2":null,"70M10":"Bitti 10"}') = 'OK';
 assert t.d('A3', 'D3') = '{"70M1":0,"70M3":2,"70M5":"Cevap bir","70M10":"Bitti 10"}', t.d('A3', 'D3')::text;
 u := t.u('A3', 'D3');
 assert t.save('A3', 'D3', '{}') = 'OK' and t.u('A3', 'D3') = u, 'boş istek zamanı değiştirdi';
 assert t.save('A3', 'D3', '{"70M4":null}') = 'OK' and t.u('A3', 'D3') = u, 'olmayan silme zamanı değiştirdi';
 -- Sınırlar: 1200 harf, 1200 karakterlik yarım metin.
 assert t.save('A3', 'D3', jsonb_build_object('70M15', E' \t'||repeat('ş', 1200)||' ', '70M20', jsonb_build_object('partial', repeat('ğ', 1200)))) = 'OK';
 assert t.d('A3', 'D3')->>'70M15' = repeat('ş', 1200) and t.d('A3', 'D3')->'70M20'->>'partial' = repeat('ğ', 1200);
 assert t.save('A3', 'D3', '{"70M15":null,"70M20":null}') = 'OK';
 -- Hepsi silinince satır kalmaz.
 assert t.save('B3', 'D3', '{"70M1":1}') = 'OK' and t.d('B3', 'D3') = '{"70M1":1}';
 assert t.save('B3', 'D3', '{"70M1":null}') = 'OK' and t.d('B3', 'D3') is null;

 -- Öğrenci taslağı okuyamaz: tablo kapalı, ana ekranda yok.
 assert t.err('select count(*) from odev_private.homework_drafts') like 'permission denied%';
 h := public.student_home_with_schedule('A3');
 assert h::text not like '%Cevap bir%' and h::text not like '%Bitti 10%', 'ana ekranda taslak';
 assert public.student_home('A3')::text not like '%Cevap bir%';

 -- Ödev ilerleme verisi: öğretmen testleri için.
 assert t.save('C3', 'D3', '{"70M1":1,"70M2":0,"70M5":"x yaz","70M10":{"partial":"y"}}') = 'OK';
 assert t.save('A4', 'D4', '{"77M1":2}') = 'OK';
 assert t.save('Z3', 'E3', '{"q1":0}') = 'OK';
 assert t.save('B3', 'D3', '{"70M2":2}') = 'OK';
 assert t.save('M3', 'D3', '{"70M2":2}') = 'OK';
 assert t.save('X3', 'D3', '{"70M2":2}') = 'OK';
 assert t.save('C3', 'G3', '{"q1":0,"q2":1,"q3":2}') = 'OK';
 assert t.save('C3', 'H3', '{"q1":0}') = 'OK';
 assert t.save('C3', 'J3', '{"q1":0}') = 'OK';
 -- Var olan sınav (şık + D-Y): taslak, gönderim ve sonrası.
 assert t.save('A3', 'Q3', '{"q1":0,"q2":1}') = 'OK' and t.d('A3', 'Q3') = '{"q1":0,"q2":1}';
 assert t.n() = 11, t.n()::text;
 -- Öğretmen fonksiyonu öğrenciye kapalı.
 assert t.err($q$select * from public.teacher_homework_progress(t.id('D3'))$q$) like 'permission denied%';
end $$;
reset role;

-- Öğretmen kapsamı.
set role authenticated;
do $$ declare v jsonb; begin
 assert t.err($q$select public.save_homework_progress('A3', t.id('D3'), '{"70M1":1}')$q$) like 'permission denied%';
 assert t.err('select count(*) from odev_private.homework_drafts') like 'permission denied%';
 perform t.teacher(null);
 assert t.err($q$select * from public.teacher_homework_progress(t.id('D3'))$q$) = 'YETKISIZ', 'oturumsuz';
 perform t.teacher('00000000-0000-0000-0000-000000000002');
 assert t.err($q$select * from public.teacher_homework_progress(t.id('D3'))$q$) = 'YETKISIZ', 'başka öğretmen';
 assert t.err($q$select * from public.teacher_homework_progress(gen_random_uuid())$q$) = 'YETKISIZ';
 assert t.err($q$select * from public.teacher_homework_progress(null)$q$) = 'YETKISIZ';
 assert (select jsonb_agg(to_jsonb(p) - 'updated_at') from public.teacher_homework_progress(t.id('E3')) p)
   = jsonb_build_array(jsonb_build_object('student_id', t.id('Z3'), 'answers', '{"q1":0}'::jsonb));
 perform t.teacher('00000000-0000-0000-0000-000000000001');
 assert t.err($q$select * from public.teacher_homework_progress(t.id('E3'))$q$) = 'YETKISIZ', 'K2 ödevi';
 select jsonb_agg(to_jsonb(p)) into v from public.teacher_homework_progress(t.id('D3')) p;
 assert jsonb_array_length(v) = 5, v::text;
 assert (select array_agg(e->>'student_id' order by o) from jsonb_array_elements(v) with ordinality x(e, o))
   = array[t.id('A3'), t.id('B3'), t.id('C3'), t.id('M3'), t.id('X3')]::text[], v::text;
 assert not exists (select from jsonb_array_elements(v) e where (select array_agg(k order by k) from jsonb_object_keys(e) k)
   <> array['answers', 'student_id', 'updated_at']), 'öğretmen satırında fazla alan';
 assert v->0->'answers' = '{"70M1":0,"70M3":2,"70M5":"Cevap bir","70M10":"Bitti 10"}', v->0::text;
 assert (select count(*) from public.teacher_homework_progress(t.id('D4'))) = 1;
 assert (select count(*) from public.teacher_homework_progress(t.id('F3'))) = 0;
end $$;
reset role;

-- Gönderim taslağı siler, puana ve gönderilen cevaba dokunmaz; sonra yazım reddedilir.
set role anon;
do $$ declare v jsonb; begin
 v := public.submit_assignment('A3', t.id('Q3'), '{"q1":1,"q2":0,"q3":2}');
 assert v->'correct' = '2' and v->'stars_earned' = '12', v::text;
 assert t.d('A3', 'Q3') is null, 'sınav taslağı kaldı';
 assert t.save('A3', 'Q3', '{"q1":0}') = 'ZATEN_GONDERILDI';
 assert t.save('A3', 'Q3', '{}') = 'ZATEN_GONDERILDI';
 assert t.d('A3', 'D3') is not null, 'başka ödevin taslağı silindi';
 v := public.submit_workbook('A3', t.id('D3'), (select a from t.ans where k = 'D3'));
 assert v->'correct' = '56' and v->'total' = '70' and v->'stars_earned' = '66', v::text;
 assert t.d('A3', 'D3') is null, 'defter taslağı kaldı';
 assert t.save('A3', 'D3', '{"70M1":0}') = 'ZATEN_GONDERILDI';
end $$;
reset role;
do $$ begin
 assert (select answers from public.submissions where assignment_id = t.id('Q3')) = '{"q1":1,"q2":0,"q3":2}';
 assert (select answers from public.submissions where assignment_id = t.id('D3')) = (select a from t.ans where k = 'D3');
 assert (select (correct, stars_earned) from public.submissions where assignment_id = t.id('D3')) = (56, 66);
end $$;

-- Kâğıt notu (0 doğru) taslağı siler; öğretmen işlemleri RLS ile.
set role authenticated;
do $$ declare q jsonb; begin
 perform t.teacher('00000000-0000-0000-0000-000000000001');
 assert t.d('B3', 'D3') is not null;
 perform public.teacher_add_paper(t.id('D3'), t.id('B3'), 0);
 assert t.d('B3', 'D3') is null, 'kâğıt sonrası taslak kaldı';
 -- Yalnız html/açıklama/doğru cevap değişir: taslaklar kalır.
 update public.assignments set questions = jsonb_set(jsonb_set(jsonb_set(questions,
   '{0,defterHtml}', to_jsonb('<p>'||repeat('y', 80000)||'</p>')), '{2,explanation}', '"Yeni"'), '{2,answer}', '0') where id = t.id('D3');
 assert t.d('C3', 'D3') = '{"70M1":1,"70M2":0,"70M5":"x yaz","70M10":{"partial":"y"}}', t.d('C3', 'D3')::text;
 -- Şıkları değişen 70M1, metni değişen 70M2 ve 70M5 düşer; 70M10 kalır.
 update public.assignments set questions = jsonb_set(jsonb_set(jsonb_set(questions,
   '{0,options}', '["A","B","C","D"]'), '{1,text}', '"Yeni soru"'), '{4,text}', '"Yeni açık"') where id = t.id('D3');
 assert t.d('C3', 'D3') = '{"70M10":{"partial":"y"}}', t.d('C3', 'D3')::text;
 assert t.d('M3', 'D3') is null and t.d('X3', 'D3') is null, '70M2 taslağı kaldı';
 -- Soru silme: q2 silinir, q3 kimliği değişir (yeni soru); q1 kalır. Sonra q1 de silinince satır gider.
 update public.assignments set questions = t.quiz(array['q1', 'q4']) where id = t.id('G3');
 assert t.d('C3', 'G3') = '{"q1":0}', t.d('C3', 'G3')::text;
 update public.assignments set questions = t.quiz(array['q4', 'q5']) where id = t.id('G3');
 assert t.d('C3', 'G3') is null;
 -- Seviye değişimi (gönderim yok): o ödevin bütün taslakları gider.
 update public.assignments set grade = 4 where id = t.id('H3');
 assert t.d('C3', 'H3') is null;
 -- Ödev silme.
 delete from public.assignments where id = t.id('J3');
 assert t.d('C3', 'J3') is null;
end $$;
reset role;
-- Öğrenci taşıma ve silme: önce bir taslak daha yaz.
set role anon;
do $$ begin
 assert t.save('M3', 'D3', '{"70M3":1}') = 'OK';
 assert t.save('X3', 'D3', '{"70M3":1}') = 'OK';
end $$;
reset role;
set role authenticated;
do $$ begin
 perform t.teacher('00000000-0000-0000-0000-000000000001');
 perform public.teacher_reset_pin(t.id('M3'));
 update public.students set grade = 4 where id = t.id('M3');
 assert t.d('M3', 'D3') is null, 'seviye değişince taslak kaldı';
 delete from public.students where id = t.id('X3');
 assert (select count(*) from public.teacher_homework_progress(t.id('D3'))) = 1, 'yalnız C3 kalmalı';
 -- Başka öğretmen K1 ödevini değiştiremez (RLS); taslaklar etkilenmez.
 perform t.teacher('00000000-0000-0000-0000-000000000002');
 update public.assignments set questions = t.quiz(array['q9']) where id = t.id('Q3');
end $$;
reset role;
do $$ begin
 assert not exists (select from odev_private.homework_drafts d left join public.students s on s.id = d.student_id where s.id is null);
 assert (select count(*) from odev_private.homework_drafts d join public.students s on s.id = d.student_id where s.display_name = 'X3') = 0;
 assert (select questions from public.assignments where id = t.id('Q3')) = t.quiz(array['q1','q2','q3']);
end $$;
-- Kapanış: süre bitince yazım reddedilir, mevcut taslak değişmez.
update public.assignments set closes_at = now() - interval '1 second' where id = t.id('E3');
set role anon;
do $$ begin
 assert t.save('Z3', 'E3', '{"q1":1}') = 'SET_KAPALI';
 assert t.d('Z3', 'E3') = '{"q1":0}';
end $$;
reset role;
SQL
}

race() {
  local db=$1 log
  # 1) Taslak önce kilitler, gönderim bekler; gönderim bitince taslak silinmiş olmalı.
  sql "$db" >/dev/null <<'SQL' &
set role anon;
begin;
select public.save_homework_progress('R1', t.id('D3'), '{"70M1":0,"70M5":"Yarış"}');
select pg_sleep(2.5);
commit;
SQL
  local saver=$!
  sleep 1
  local start=$(date +%s%N)
  sql "$db" -c "set role anon; select public.submit_workbook('R1', t.id('D3'), (select a from t.ans where k = 'D3'))" >/dev/null
  local waited=$(( ($(date +%s%N) - start) / 1000000 ))
  wait "$saver"
  (( waited > 500 )) || { echo "yarış 1: gönderim taslak kilidini beklemedi ($waited ms)" >&2; exit 1; }

  # 2) Gönderim önce kilitler, taslak bekler ve ZATEN_GONDERILDI alır.
  sql "$db" >/dev/null <<'SQL' &
set role anon;
begin;
select public.submit_workbook('R2', t.id('D3'), (select a from t.ans where k = 'D3'));
select pg_sleep(2.5);
commit;
SQL
  local submitter=$!
  sleep 1
  if log=$(sql "$db" -c "set role anon; select public.save_homework_progress('R2', t.id('D3'), '{\"70M1\":0}')"); then
    echo "yarış 2: gönderimden sonra taslak yazıldı" >&2; exit 1
  fi
  grep -q ZATEN_GONDERILDI <<<"$log" || { echo "$log" >&2; exit 1; }
  wait "$submitter"
  sql "$db" <<'SQL'
do $$ begin
 assert t.d('R1', 'D3') is null and t.d('R2', 'D3') is null, 'yarışta taslak kaldı';
 assert (select count(*) from public.submissions where assignment_id = t.id('D3') and student_id in (t.id('R1'), t.id('R2'))) = 2;
end $$;
SQL
}

{
  auth_schema
  for m in supabase/migrations/*.sql; do [[ ${m##*/} < 0043_ ]] || continue; cat "$m"; printf '\n'; done
  snapshot; cat "$mig"; additive; scenario
} | sql yukselt
race yukselt
echo "0001..0042 + 0043 yükseltme OK"

# Yeni kurulum bağımsız çalışır. Yükseltme ile aynı SQL'i kullandığını da doğrula.
cmp <(sed -n '/^-- 0043:/,$p' supabase/KURULUM_TEK_SEFER.sql) supabase/migrations/0043_odev_ilerleme.sql
{ auth_schema; cat supabase/KURULUM_TEK_SEFER.sql; echo 'create schema t; grant usage on schema t to anon, authenticated;'; scenario; } | sql kurulum
race kurulum
echo "KURULUM_TEK_SEFER (0043 dahil) OK"

# Tek kez uygulanır: ikinci deneme hata verir ve hiçbir şeyi değiştirmez.
before=$(sql kurulum -tA -c "select count(*), (select count(*) from odev_private.homework_drafts) from pg_proc")
if out=$(sql kurulum < "$mig"); then echo "0043 ikinci kez uygulandı" >&2; exit 1; fi
grep -q 'already exists' <<<"$out" || { echo "$out" >&2; exit 1; }
[[ $(sql kurulum -tA -c "select count(*), (select count(*) from odev_private.homework_drafts) from pg_proc") == "$before" ]]
echo "0043 ikinci uygulama reddedildi OK"
echo "ilerleme: oturum + sınıf/seviye/pencere + geçersiz/0/sınır + birleştirme/silme + öğrenci okuyamaz + öğretmen kapsamı + gönderim/defter/kâğıt + yarış + soru değişimi/silme + seviye/öğrenci/ödev silme + kapanış + yetki/search_path + yalnız ekleme OK"
