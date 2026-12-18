#!/usr/bin/env bash
# 0042 (etkileşimli defter) için yerel, ağsız, geçici PostgreSQL 15. .env veya canlı veritabanı kullanılmaz.
set -eu -o pipefail
cd "$(dirname "$0")/.."
mig=supabase/migrations/0042_defter.sql
ct="rota-defter-test-$$"
podman run --rm --detach --pull=never --network none --name "$ct" -e POSTGRES_HOST_AUTH_METHOD=trust docker.io/library/postgres:15-alpine >/dev/null
trap 'podman stop --time 1 "$ct" >/dev/null' EXIT
for i in $(seq 1 40); do podman exec "$ct" pg_isready -h 127.0.0.1 -U postgres -q && break; sleep .5; done
psql() { podman exec -i "$ct" psql -h 127.0.0.1 -X -q -v ON_ERROR_STOP=1 -U postgres "$@" 2>&1; }

{
cat <<'SQL'
create role anon;
create role authenticated;
create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql as $$ select null::uuid $$;
SQL
sed '/^-- Gerçek sınıf kaydı/,$d' supabase/KURULUM_TEK_SEFER.sql
cat <<'SQL'
-- Yalnız test yardımcıları.
create schema t;
grant usage on schema t to anon, authenticated;
create function t.err(p text) returns text language plpgsql as $$
begin execute p; return 'OK'; exception when others then return sqlerrm; end $$;
create table t.ids (k text primary key, id uuid);
create function t.id(p text) returns uuid language sql stable as $$ select id from t.ids where k = p $$;
create table t.ans (k text primary key, a jsonb);
create table t.bad (n text, a jsonb);
grant select on t.ids, t.ans, t.bad to anon, authenticated;
-- n soruluk defter: her 5. soru açık uç, ilk soruda html_len uzunlukta defterHtml.
create function t.wb(n int, html_len int default 80000) returns jsonb language sql immutable as $$
 select jsonb_agg(case when i % 5 = 0
   then jsonb_build_object('id', n||'M'||i, 'type', 'open', 'text', 'Açık soru '||i, 'options', '[]'::jsonb)
   else jsonb_build_object('id', n||'M'||i, 'type', 'mc', 'text', 'Soru '||i, 'options', '["A","B","C"]'::jsonb,
     'answer', i % 3, 'explanation', 'Çünkü '||i) end
  || case when i = 1 then jsonb_build_object('defterHtml', '<p>'||repeat('x', html_len - 7)||'</p>', 'defterSurum', 'aralik18-v1')
     else '{}'::jsonb end order by i)
 from generate_series(1, n) i $$;

-- Eski doğrulayıcının kararları: eski setler aynen kalmalı.
create table t.vq (n text primary key, q jsonb, wb boolean, beklenen boolean, once boolean);
insert into t.vq (n, q, wb, beklenen) values
 ('null', null, false, null), ('nesne', '{}', false, null), ('bos', '[]', false, null), ('sayi', '[1]', false, null),
 ('mc', '[{"id":"a","type":"mc","text":"S","options":["A","B"],"answer":1}]', false, null),
 ('tf', '[{"id":"a","type":"tf","text":"S","options":["Doğru","Yanlış"],"answer":0,"explanation":"x"}]', false, null),
 ('tf yanlis secenek', '[{"id":"a","type":"tf","text":"S","options":["Evet","Hayır"],"answer":0}]', false, null),
 ('ek alan', '[{"id":"a","type":"mc","text":"S","options":["A","B"],"answer":0,"resim":"r"}]', false, null),
 ('mukerrer', '[{"id":"a","type":"mc","text":"S","options":["A","B"],"answer":0},{"id":"a","type":"mc","text":"S","options":["A","B"],"answer":0}]', false, null),
 ('cevap metin', '[{"id":"a","type":"mc","text":"S","options":["A","B"],"answer":"0"}]', false, null),
 ('cevap ondalik', '[{"id":"a","type":"mc","text":"S","options":["A","B"],"answer":1.5}]', false, null),
 ('cevap tasma', '[{"id":"a","type":"mc","text":"S","options":["A","B"],"answer":2}]', false, null),
 ('cevapsiz', '[{"id":"a","type":"mc","text":"S","options":["A","B"]}]', false, null),
 ('aciklama sayi', '[{"id":"a","type":"mc","text":"S","options":["A","B"],"answer":0,"explanation":1}]', false, null),
 ('bos secenek', '[{"id":"a","type":"mc","text":"S","options":["A"," "],"answer":0}]', false, null),
 ('eski open', '[{"id":"a","type":"open","text":"S","options":["A","B"],"answer":0}]', true, false),
 ('kucuk open', '[{"id":"a","type":"open","text":"S","options":[]}]', true, false);
-- 70 şıklı + defterHtml: eski kurala göre geçerli, öyle kalmalı.
insert into t.vq select 'sadece mc defter', jsonb_agg(case when v->>'type' = 'open'
   then jsonb_build_object('id', v->>'id', 'type', 'mc', 'text', 'S', 'options', '["A","B"]'::jsonb, 'answer', 0) else v end
   order by o), false, null
 from jsonb_array_elements(t.wb(70)) with ordinality e(v, o);
insert into t.vq (n, q, wb, beklenen) values
 ('defter 70', t.wb(70), true, true), ('defter 77', t.wb(77), true, true),
 ('defter 71', t.wb(71), true, false), ('defter 69', t.wb(69), true, false),
 ('html 70000', t.wb(70, 70000), true, true), ('html 400000', t.wb(70, 400000), true, true),
 ('html 69999', t.wb(70, 69999), true, false), ('html 400001', t.wb(70, 400001), true, false),
 ('html sayi', jsonb_set(t.wb(70), '{0,defterHtml}', '1'), true, false),
 ('surum yanlis', jsonb_set(t.wb(70), '{0,defterSurum}', '"aralik18-v2"'), true, false),
 ('surum yok', t.wb(70) #- '{0,defterSurum}', true, false),
 ('html ikinci soruda', jsonb_set(t.wb(70), '{1,defterHtml}', '"x"'), true, false),
 ('surum ikinci soruda', jsonb_set(t.wb(70), '{1,defterSurum}', '"aralik18-v1"'), true, false),
 ('open secenekli', jsonb_set(t.wb(70), '{4,options}', '["A","B"]'), true, false),
 ('open cevapli', jsonb_set(t.wb(70), '{4,answer}', '0'), true, false),
 ('open secenek yok', t.wb(70) #- '{4,options}', true, false),
 ('mc tasma', jsonb_set(t.wb(70), '{1,answer}', '3'), true, false),
 ('mc cevapsiz', t.wb(70) #- '{1,answer}', true, false),
 ('mc tek secenek', jsonb_set(t.wb(70), '{1,options}', '["A"]'), true, false),
 ('mc bos secenek', jsonb_set(t.wb(70), '{1,options}', '["A",""]'), true, false),
 ('tf defterde', jsonb_set(jsonb_set(t.wb(70), '{1,type}', '"tf"'), '{1,options}', '["Doğru","Yanlış"]'), true, false),
 ('mukerrer id', jsonb_set(t.wb(70), '{2,id}', '"70M2"'), true, false),
 ('bos metin', jsonb_set(t.wb(70), '{2,text}', '" "'), true, false),
 ('aciklama sayi d', jsonb_set(t.wb(70), '{2,explanation}', '1'), true, false),
 ('eleman sayi', jsonb_set(t.wb(70), '{2}', '5'), true, false);
update t.vq set once = odev_private.valid_questions(q);
update t.vq set beklenen = once where not wb;

-- 0042 öncesi şema anlık görüntüsü.
create table t.defs as select p.oid::regprocedure::text f, pg_get_functiondef(p.oid) d, p.proacl::text acl,
  p.provolatile, p.prosecdef, p.proconfig::text cfg
 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public','odev_private');
create table t.tabs as select c.oid::regclass::text r, c.relacl::text acl, c.relrowsecurity, c.relforcerowsecurity
 from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in ('public','odev_private');
create table t.pol as select schemaname, tablename, policyname, permissive, roles::text, cmd, qual, with_check from pg_policies;
create table t.con as select conrelid::regclass::text r, conname, pg_get_constraintdef(oid) d from pg_constraint
 where connamespace in ('public'::regnamespace, 'odev_private'::regnamespace);
create table t.trg as select tgrelid::regclass::text r, tgname, pg_get_triggerdef(oid) d from pg_trigger where not tgisinternal;
SQL
cat "$mig"
cat <<'SQL'
do $$ declare r record; begin
 for r in select * from t.vq loop
  assert odev_private.valid_questions(r.q) is not distinct from r.beklenen, 'valid_questions: '||r.n;
  if r.wb then assert r.once is not true, 'eski kural defteri kabul ediyordu: '||r.n; end if;
 end loop;
 assert (select once from t.vq where n = 'mc') and (select once from t.vq where n = 'sadece mc defter');
 -- Yalnız valid_questions gövdesi değişti, yetkisi ve öznitelikleri aynı; yalnız iki yeni fonksiyon eklendi.
 assert not exists (select f, d, acl, provolatile, prosecdef, cfg from t.defs where f <> 'odev_private.valid_questions(jsonb)'
   except select p.oid::regprocedure::text, pg_get_functiondef(p.oid), p.proacl::text, p.provolatile, p.prosecdef, p.proconfig::text
   from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public','odev_private')), 'eski fonksiyon değişti';
 assert (select array_agg(n.nspname||'.'||p.proname order by p.proname) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname in ('public','odev_private') and p.oid::regprocedure::text not in (select f from t.defs))
   = array['public.read_workbook','public.submit_workbook'], 'beklenmeyen yeni fonksiyon';
 assert (select (acl, provolatile, prosecdef, cfg) from t.defs where f = 'odev_private.valid_questions(jsonb)')
   = (select (proacl::text, provolatile, prosecdef, proconfig::text) from pg_proc where oid = 'odev_private.valid_questions(jsonb)'::regprocedure);
 assert not exists ((select * from t.tabs except select c.oid::regclass::text, c.relacl::text, c.relrowsecurity, c.relforcerowsecurity
   from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in ('public','odev_private'))
   union all (select c.oid::regclass::text, c.relacl::text, c.relrowsecurity, c.relforcerowsecurity
   from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in ('public','odev_private') except select * from t.tabs)), 'tablo/yetki değişti';
 assert not exists ((select * from t.pol except select schemaname, tablename, policyname, permissive, roles::text, cmd, qual, with_check from pg_policies)
   union all (select schemaname, tablename, policyname, permissive, roles::text, cmd, qual, with_check from pg_policies except select * from t.pol)), 'RLS değişti';
 assert not exists ((select * from t.con except select conrelid::regclass::text, conname, pg_get_constraintdef(oid) from pg_constraint
   where connamespace in ('public'::regnamespace, 'odev_private'::regnamespace))
   union all (select conrelid::regclass::text, conname, pg_get_constraintdef(oid) from pg_constraint
   where connamespace in ('public'::regnamespace, 'odev_private'::regnamespace) except select * from t.con)), 'kısıt değişti';
 assert not exists ((select * from t.trg except select tgrelid::regclass::text, tgname, pg_get_triggerdef(oid) from pg_trigger where not tgisinternal)
   union all (select tgrelid::regclass::text, tgname, pg_get_triggerdef(oid) from pg_trigger where not tgisinternal except select * from t.trg)), 'tetikleyici değişti';
 for r in select unnest(array['public.read_workbook(text,uuid)','public.submit_workbook(text,uuid,jsonb)'])::regprocedure f loop
  assert has_function_privilege('anon', r.f, 'execute'), r.f::text;
  assert not has_function_privilege('authenticated', r.f, 'execute'), r.f::text;
  assert not exists (select from pg_proc p, aclexplode(p.proacl) g where p.oid = r.f and g.grantee = 0), 'public açık';
  assert (select prosecdef and proconfig = array['search_path=pg_catalog'] from pg_proc where oid = r.f), r.f::text;
 end loop;
 assert (select provolatile = 's' and prorettype = 'text'::regtype from pg_proc where oid = 'public.read_workbook(text,uuid)'::regprocedure);
 assert (select provolatile = 'v' and prorettype = 'jsonb'::regtype from pg_proc where oid = 'public.submit_workbook(text,uuid,jsonb)'::regprocedure);
end $$;

-- Veri: K1 ve K2 sınıfları, 3 ve 4. sınıf öğrencileri.
insert into auth.users values ('00000000-0000-0000-0000-000000000001');
insert into public.classes (name, code, teacher_id) select n, n, id from auth.users, unnest(array['K1','K2']) n;
insert into public.students (class_id, display_name, animal, grade)
 select c.id, c.code||'-'||g, 'cat', g from public.classes c, unnest(array[3,4]) g;
insert into public.students (class_id, display_name, animal, grade) select id, 'K1-3b', 'cat', 3 from public.classes where code = 'K1';
insert into public.student_sessions (token, student_id) select display_name, id from public.students;
insert into public.student_sessions (token, student_id, created_at, expires_at)
 select 'eski', id, now() - interval '1 hour', now() - interval '1 minute' from public.students where display_name = 'K1-3';

do $$ begin
 begin
  insert into public.assignments (class_id, grade, title, opens_at, closes_at, questions)
  select id, 3, 'Bozuk', now(), now() + interval '1 day', jsonb_set(t.wb(70), '{4,answer}', '0') from public.classes where code = 'K1';
  raise exception 'bozuk defter tabloya girdi';
 exception when check_violation then null; end;
end $$;
-- D3: 17.00'da açılacak 70 soruluk defter (henüz açılmadı). D4: açık 77 soruluk defter.
with x as (insert into public.assignments (class_id, grade, title, opens_at, closes_at, questions)
 select id, 3, 'Defter 3', now() + interval '1 hour', now() + interval '3 days', t.wb(70) from public.classes where code = 'K1' returning id)
 insert into t.ids select 'D3', id from x;
with x as (insert into public.assignments (class_id, grade, title, opens_at, closes_at, questions)
 select id, 4, 'Defter 4', now() - interval '1 hour', now() + interval '3 days', t.wb(77) from public.classes where code = 'K1' returning id)
 insert into t.ids select 'D4', id from x;
-- Eski tür ödevler: K2-3 normal, K2-4 sürüm işaretli ama açık uçsuz (eski kuralla geçerli).
with x as (insert into public.assignments (class_id, grade, title, opens_at, closes_at, questions)
 select id, 3, 'Normal', now() - interval '1 hour', now() + interval '3 days',
 '[{"id":"q1","type":"mc","text":"S","options":["A","B"],"answer":1,"explanation":"E"},{"id":"q2","type":"tf","text":"S","options":["Doğru","Yanlış"],"answer":0}]'
 from public.classes where code = 'K2' returning id)
 insert into t.ids select 'N3', id from x;
with x as (insert into public.assignments (class_id, grade, title, opens_at, closes_at, questions)
 select id, 4, 'Sadece MC', now() - interval '1 hour', now() + interval '3 days', (select q from t.vq where n = 'sadece mc defter')
 from public.classes where code = 'K2' returning id)
 insert into t.ids select 'M4', id from x;

-- Cevaplar: her 7. şık yanlış, açık uçlar boşluklu; 5. soru tam 1200 harf.
insert into t.ans select 'D3', jsonb_object_agg(q->>'id', case
   when q->>'type' = 'mc' then case when pos % 7 = 0 then to_jsonb(((q->>'answer')::int + 1) % 3) else q->'answer' end
   when pos = 5 then to_jsonb(E' \n\t'||repeat('ş', 1200)||E'  \n')
   else to_jsonb(E'  Cevap '||pos||E'\n ') end)
 from public.assignments a, jsonb_array_elements(a.questions) with ordinality x(q, pos) where a.id = t.id('D3');
update t.ans set a = jsonb_set(a, '{70M1}', '1.0') where k = 'D3';
insert into t.ans select 'D4', jsonb_object_agg(q->>'id', case when q->>'type' = 'mc' then q->'answer' else '"Tamam"' end)
 from public.assignments a, jsonb_array_elements(a.questions) with ordinality x(q, pos) where a.id = t.id('D4');
insert into t.ans select 'M4', jsonb_object_agg(q->>'id', q->'answer')
 from public.assignments a, jsonb_array_elements(a.questions) q where a.id = t.id('M4');
-- Eski gönderim biçimi: açık uçlara 0 verilir.
insert into t.ans select 'D3 eski', jsonb_object_agg(q->>'id', case when q->>'type' = 'mc' then q->'answer' else '0' end)
 from public.assignments a, jsonb_array_elements(a.questions) q where a.id = t.id('D3');
insert into t.bad select n, (select a from t.ans where k = 'D3') || v from (values
 ('mc tasma', '{"70M2":3}'::jsonb), ('mc metin', '{"70M2":"0"}'), ('mc ondalik', '{"70M2":1.5}'), ('mc eksi', '{"70M2":-1}'),
 ('mc null', '{"70M2":null}'), ('fazla anahtar', '{"fazla":0}'), ('open bos', '{"70M10":"  \n "}'),
 ('open noktalama', '{"70M10":"...!? -"}'), ('open emoji', '{"70M10":"😀😀"}'), ('open uzun', jsonb_build_object('70M10', repeat('a', 1201))),
 ('open sayi', '{"70M10":5}'), ('open null', '{"70M10":null}'), ('open dizi', '{"70M10":["a"]}')) v(n, v);
insert into t.bad select 'eksik', a - '70M1' from t.ans where k = 'D3';
insert into t.bad select 'eksik open', a - '70M10' from t.ans where k = 'D3';
insert into t.bad values ('dizi', '[]'), ('null', null), ('metin', '"x"'), ('bos nesne', '{}');
create table t.sayim as select count(*) n from public.submissions;
grant select on t.sayim to anon;

set role anon;
do $$ declare r record; v jsonb; tk text; begin
 -- 17.00 öncesi: defter okunamaz, gönderilemez, ana ekranda görünmez.
 assert t.err($q$select public.read_workbook('K1-3', t.id('D3'))$q$) = 'SET_KAPALI';
 assert t.err(format('select public.submit_workbook(%L, t.id(%L), %L)', 'K1-3', 'D3', (select a from t.ans where k = 'D3'))) = 'SET_KAPALI';
 assert public.student_home('K1-3')->'assignment' = 'null'::jsonb;
 -- Sahte/süresi dolmuş/boş oturum.
 foreach tk in array array['yok', '', 'eski', null] loop
  assert t.err(format('select public.read_workbook(%L, t.id(%L))', tk, 'D4')) = 'OTURUM_YOK', tk;
  assert t.err(format('select public.submit_workbook(%L, t.id(%L), %L)', tk, 'D4', (select a from t.ans where k = 'D4'))) = 'OTURUM_YOK', tk;
 end loop;
 -- Başka sınıf, başka seviye, olmayan ödev.
 assert t.err($q$select public.read_workbook('K2-4', t.id('D4'))$q$) = 'SET_KAPALI';
 assert t.err($q$select public.read_workbook('K1-3', t.id('D4'))$q$) = 'SET_KAPALI';
 assert t.err($q$select public.read_workbook('K1-4', gen_random_uuid())$q$) = 'SET_KAPALI';
 assert t.err($q$select public.read_workbook('K1-4', null)$q$) = 'SET_KAPALI';
 assert t.err(format('select public.submit_workbook(%L, t.id(%L), %L)', 'K2-4', 'D4', (select a from t.ans where k = 'D4'))) = 'SET_KAPALI';
 assert t.err(format('select public.submit_workbook(%L, t.id(%L), %L)', 'K1-3', 'D4', (select a from t.ans where k = 'D4'))) = 'SET_KAPALI';
 -- Tablo doğrudan okunamaz.
 assert t.err('select count(*) from public.assignments') like 'permission denied%';
 assert t.err('select count(*) from public.submissions') like 'permission denied%';
 assert (select count(*) from t.sayim) = 1 and (select n from t.sayim) = 0;
end $$;
reset role;
-- 17.00 sonrası.
update public.assignments set opens_at = now() - interval '1 second' where id = t.id('D3');
set role anon;
do $$ declare r record; v jsonb; h jsonb; begin
 assert public.read_workbook('K1-3', t.id('D3')) = '<p>'||repeat('x', 80000 - 7)||'</p>';
 assert length(public.read_workbook('K1-4', t.id('D4'))) = 80000;
 h := public.student_home('K1-3');
 assert h->'assignment'->>'id' = t.id('D3')::text;
 assert jsonb_array_length(h->'assignment'->'questions') = 70;
 assert h->'assignment'->'questions'->4 = '{"id":"70M5","type":"open","text":"Açık soru 5","options":[]}';
 assert h::text not like '%defter%' and h::text not like '%xxxxxxxx%' and h::text not like '%"answer"%' and h::text not like '%Çünkü%', 'student_home sızıntı';
 -- Geçersiz cevaplar kayıt bırakmaz.
 for r in select * from t.bad loop
  assert t.err(format('select public.submit_workbook(%L, t.id(%L), %L)', 'K1-3', 'D3', r.a)) = 'CEVAP_GECERSIZ', r.n;
 end loop;
 -- Eski gönderim fonksiyonu deftere hep CEVAP_GECERSIZ verir.
 assert t.err(format('select public.submit_assignment(%L, t.id(%L), %L)', 'K1-3', 'D3', (select a from t.ans where k = 'D3 eski'))) = 'CEVAP_GECERSIZ';
 assert t.err(format('select public.submit_assignment(%L, t.id(%L), %L)', 'K1-3', 'D3', (select a from t.ans where k = 'D3'))) = 'CEVAP_GECERSIZ';
 assert t.err(format('select public.submit_assignment(%L, t.id(%L), %L)', 'K1-4', 'D4', (select a from t.ans where k = 'D4'))) = 'CEVAP_GECERSIZ';
 assert (select n from t.sayim) = 0;
 -- Geçerli gönderim: 56 şık, 8'i yanlış.
 v := public.submit_workbook('K1-3', t.id('D3'), (select a from t.ans where k = 'D3'));
 assert v->'correct' = '48' and v->'total' = '70' and v->'stars_earned' = '58', v::text;
 assert jsonb_array_length(v->'items') = 56;
 assert not exists (select from jsonb_array_elements(v->'items') i where i->>'id' ~ '^70M[0-9]*[05]$'), 'açık uç puanda';
 assert not exists (select from jsonb_array_elements(v->'items') i
   where not (i ?& array['id','given','answer','ok','explanation']) or (select count(*) from jsonb_object_keys(i)) <> 5);
 assert v->'items'->0 = '{"id":"70M1","given":1,"answer":1,"ok":true,"explanation":"Çünkü 1"}', v->'items'->0;
 assert v->'items'->5 = '{"id":"70M7","given":2,"answer":1,"ok":false,"explanation":"Çünkü 7"}', v->'items'->5;
 assert v::text not like '%Cevap %' and v::text not like '%xxxxxxxx%' and v::text not like '%şşş%', 'sonuç sızıntı';
 assert t.err(format('select public.submit_workbook(%L, t.id(%L), %L)', 'K1-3', 'D3', (select a from t.ans where k = 'D3'))) = 'ZATEN_GONDERILDI';
 assert t.err(format('select public.submit_workbook(%L, t.id(%L), %L)', 'K1-3', 'D3', (select a from t.bad where n = 'dizi'))) = 'ZATEN_GONDERILDI';
 assert t.err(format('select public.submit_assignment(%L, t.id(%L), %L)', 'K1-3', 'D3', (select a from t.ans where k = 'D3 eski'))) = 'ZATEN_GONDERILDI';
 h := public.student_home('K1-3');
 assert h->'my_result' = v and h->'me'->'stars' = '58', h::text;
 assert public.read_workbook('K1-3', t.id('D3')) is not null, 'gönderim sonrası açık defter okunur';
 -- 77 soruluk defter, tümü doğru.
 v := public.submit_workbook('K1-4', t.id('D4'), (select a from t.ans where k = 'D4'));
 assert v->'correct' = '62' and v->'total' = '77' and v->'stars_earned' = '72' and jsonb_array_length(v->'items') = 62, v::text;
 -- Normal ödev regresyonu: yeni RPC'ler reddeder, eski gönderim aynen çalışır.
 assert t.err($q$select public.read_workbook('K2-3', t.id('N3'))$q$) = 'DEFTER_YOK';
 assert t.err($q$select public.submit_workbook('K2-3', t.id('N3'), '{"q1":1,"q2":0}')$q$) = 'DEFTER_YOK';
 assert t.err($q$select public.read_workbook('K2-4', t.id('M4'))$q$) = 'DEFTER_YOK';
 assert t.err(format('select public.submit_workbook(%L, t.id(%L), %L)', 'K2-4', 'M4', (select a from t.ans where k = 'D3 eski'))) = 'DEFTER_YOK';
 v := public.submit_assignment('K2-3', t.id('N3'), '{"q1":0,"q2":0}');
 assert v = '{"correct":1,"total":2,"stars_earned":11,"items":[{"id":"q1","given":0,"answer":1,"ok":false,"explanation":"E"},{"id":"q2","given":0,"answer":0,"ok":true}]}', v::text;
 assert t.err($q$select public.submit_assignment('K2-3', t.id('N3'), '{"q1":1,"q2":0}')$q$) = 'ZATEN_GONDERILDI';
 v := public.submit_assignment('K2-4', t.id('M4'), (select a from t.ans where k = 'M4'));
 assert v->'correct' = '70' and v->'total' = '70', v::text;
end $$;
reset role;
do $$ begin
 assert (select answers from public.submissions where assignment_id = t.id('D3'))
   = (select jsonb_object_agg(q->>'id', case when q->>'type' = 'mc' then case when pos % 7 = 0 then to_jsonb(((q->>'answer')::int + 1) % 3) else q->'answer' end
       when pos = 5 then to_jsonb(repeat('ş', 1200)) else to_jsonb('Cevap '||pos) end)
      from public.assignments a, jsonb_array_elements(a.questions) with ordinality x(q, pos) where a.id = t.id('D3')), 'kayıtlı cevaplar';
 assert (select count(*) from public.submissions) = 4;
 assert (select (correct, total, stars_earned, source) from public.submissions where assignment_id = t.id('D3')) = (48, 70, 58, 'online'::text);
end $$;
-- Kapanış: K1-3b hiç göndermedi, kapanınca okuyamaz ve gönderemez.
update public.assignments set closes_at = now() - interval '1 second', opens_at = now() - interval '1 day' where id = t.id('D3');
set role anon;
do $$ begin
 assert t.err($q$select public.read_workbook('K1-3b', t.id('D3'))$q$) = 'SET_KAPALI';
 assert t.err(format('select public.submit_workbook(%L, t.id(%L), %L)', 'K1-3b', 'D3', (select a from t.ans where k = 'D3'))) = 'SET_KAPALI';
 assert t.err($q$select public.read_workbook('K1-3', t.id('D3'))$q$) = 'SET_KAPALI';
 assert public.student_home('K1-3b')->'assignment' = 'null'::jsonb;
end $$;
reset role;
-- Öğretmen rolü yeni RPC'leri çağıramaz.
set role authenticated;
do $$ begin
 assert t.err($q$select public.read_workbook('K1-4', t.id('D4'))$q$) like 'permission denied%';
 assert t.err($q$select public.submit_workbook('K1-4', t.id('D4'), '{}')$q$) like 'permission denied%';
end $$;
reset role;
select 'valid_questions geriye uyum + defter 70/77 + 17.00 önce/sonra + oturum + sınıf/seviye + kapanış + mükerrer + MC/eksik/açık + sızıntı + eski gönderim + normal ödev + yetki OK' as defter;
SQL
} | psql

# Tek kez uygulanır: ikinci deneme hata verir ve hiçbir şeyi değiştirmez.
if out=$(psql < "$mig"); then echo "0042 ikinci kez uygulandı" >&2; exit 1; fi
grep -q 'already exists' <<<"$out" || { echo "$out" >&2; exit 1; }
psql -tA -c "select count(*) from pg_proc where proname in ('read_workbook','submit_workbook')" | grep -qx 2
echo "0042 ikinci uygulama reddedildi OK"
