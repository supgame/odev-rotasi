#!/usr/bin/env bash
# 0044 (tekrar oyunu skoru + Kapibara/Kuromi fiyatı) için yerel, ağsız, geçici PostgreSQL 15 testi.
# Önbellekteki ikililerle /tmp altında YENİ bir küme kurar (yalnız unix soketi, TCP kapalı), sonunda siler.
# .env, canlı veritabanı ya da var olan bir küme kullanılmaz. Üç veritabanı:
#  yukselt : 0001..0043 + taban veri + 0044 (yalnız ekleme, eski veri aynen) + senaryo + yarış
#  kurulum : KURULUM_TEK_SEFER.sql (0044 dahil) + aynı senaryo + yarış + ikinci uygulama reddi
#  ilerleme: KURULUM üstünde 0043'ün kendi senaryosu (regresyon)
set -eu -o pipefail
cd "$(dirname "$0")/.."
mig=supabase/migrations/0044_tekrar_oyunu.sql

# Yalnız ikili yolları için; PGHOST aşağıda kendi kümemize çevrilir.
[[ -f .check/pg19-env ]] && source .check/pg19-env
command -v initdb >/dev/null && command -v pg_ctl >/dev/null && command -v psql >/dev/null \
  || { echo "initdb/pg_ctl/psql yok (.check/pg19-env)" >&2; exit 1; }
# Önbellekteki pg_cron test uzantısı yalnız plan kaydını taklit eder. Önbelleğe yazma.
ext="${PGBASE:-}/package/native/share/postgresql/extension"
if [[ -d $ext && ! -f $ext/pg_cron.control ]]; then
  echo "pg_cron test uzantısı önbellekte yok" >&2
  exit 1
fi

tmp=$(mktemp -d /tmp/rota-review.XXXXXX)
cleanup() { pg_ctl -D "$tmp/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$tmp"; }
trap cleanup EXIT
initdb -D "$tmp/data" -U postgres -A trust --locale=C -E UTF8 >"$tmp/init.log"
pg_ctl -D "$tmp/data" -l "$tmp/pg.log" -o "-h '' -k $tmp -c fsync=off" -w start >/dev/null
export PGHOST=$tmp PGUSER=postgres PGPORT=5432
unset PGDATABASE PGHOSTADDR PGSERVICE PGSERVICEFILE PGOPTIONS
sql() { local db=$1; shift; psql -h "$tmp" -X -q -b -v ON_ERROR_STOP=1 -U postgres -d "$db" "$@" 2>&1; }

sql postgres <<'SQL'
create role anon;
create role authenticated;
create database yukselt;
create database kurulum;
create database ilerleme;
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

# 0044'ten önce de kurulabilen taban veri: iki sınıf, iki seviye, sunu1 ve eski ödevler, teslimler, alımlar.
setup() {
  cat <<'SQL'
insert into auth.users values ('00000000-0000-0000-0000-000000000002');
create schema t;
grant usage on schema t to anon, authenticated;
create table t.ids (k text primary key, id uuid);
create table t.val (k text primary key, v bigint);
grant select on t.ids, t.val to anon, authenticated;
create function t.id(p text) returns uuid language sql stable as $$ select id from t.ids where k = p $$;
create table t.bank(grade int primary key, questions jsonb not null);
grant select on t.bank to authenticated;
SQL
  # Gerçek banka dosyasını doğrudan okur, 12 soruluk asıl ödev için test cevapları ekler.
  node --input-type=module <<'JS'
import { readFileSync } from 'node:fs'
const bank = JSON.parse(readFileSync('src/review/bank.json', 'utf8'))
const keys = {3:[1,0,2,4,1,0,1,1,3,0,2,1],4:[1,2,3,0,2,1,2,0,4,1,2,0]}
for (const [grade, questions] of Object.entries(bank)) {
  const rows = questions.map(({id,type,text,options}, i)=>({id,type,text,options,answer:keys[grade][i],explanation:'Test çözümü'}))
  console.log(`insert into t.bank values (${grade}, $fixture$${JSON.stringify(rows)}$fixture$::jsonb);`)
}
JS
  cat <<'SQL'
create function t.real(g int) returns jsonb language sql stable as $$ select questions from t.bank where grade = g $$;
-- Sahte/eski setler: n soru, kimlik öneki, sıra ters mi, kaçıncı soru D-Y.
create function t.sunu(pfx text, n int, rev boolean default false, tf int default 0) returns jsonb language sql immutable as $$
 select jsonb_agg(case when i = tf
   then jsonb_build_object('id', pfx||lpad(i::text, 2, '0'), 'type', 'tf', 'text', 'Soru '||i, 'options', '["Doğru","Yanlış"]'::jsonb, 'answer', 0)
   else jsonb_build_object('id', pfx||lpad(i::text, 2, '0'), 'type', 'mc', 'text', 'Soru '||i, 'options', '["A","B","C"]'::jsonb,
     'answer', 1, 'explanation', 'Çünkü '||i) end
   order by case when rev then -i else i end)
 from generate_series(1, n) i $$;
create function t.all1(q jsonb) returns jsonb language sql immutable as $$
 select jsonb_object_agg(e->>'id', coalesce(e->'answer', '1'::jsonb)) from jsonb_array_elements(q) e $$;

insert into public.classes (name, code, teacher_id) values
 ('K1', 'K1', '00000000-0000-0000-0000-000000000001'), ('K2', 'K2', '00000000-0000-0000-0000-000000000002');
insert into public.students (class_id, display_name, animal, grade, pin, stars_bonus, equipped, gender)
 select c.id, n, 'cat', g, '7391', b, '{"hat":"hat_cap"}'::jsonb, 'kiz' from public.classes c join (values
  ('K1','A3',3,4242), ('K1','B3',3,4242), ('K1','C3',3,4242), ('K1','D3',3,4242), ('K1','E3',3,4242),
  ('K1','R3',3,0), ('K1','X3',3,0), ('K1','A4',4,1000), ('K1','B4',4,200), ('K2','Z3',3,4242)
 ) v(k, n, g, b) on v.k = c.code;
insert into public.student_sessions (token, student_id) select 'tok-'||display_name, id from public.students;
insert into public.student_sessions (token, student_id, created_at, expires_at)
 select 'eski', id, now() - interval '1 hour', now() - interval '1 minute' from public.students where display_name = 'A3';
insert into t.ids select display_name, id from public.students;

with x as (insert into public.assignments (class_id, grade, title, opens_at, closes_at, questions)
 select c.id, v.g, v.k, now() + v.o, now() + v.c, v.q from public.classes c join (values
  ('K1', 'S3', 3, interval '-1 hour', interval '3 days', t.real(3)),
  ('K2', 'Z',  3, interval '-1 hour', interval '3 days', t.real(3)),
  ('K1', 'KAP', 3, interval '-1 hour', interval '3 days', t.real(3)),
  ('K1', 'TERS', 3, interval '-1 hour', interval '3 days', (select jsonb_agg(q order by o desc) from jsonb_array_elements(t.real(3)) with ordinality x(q, o))),
  ('K1', 'ON1', 3, interval '-1 hour', interval '3 days', t.real(3) - 11),
  ('K1', 'ON3', 3, interval '-1 hour', interval '3 days', t.real(3) || t.sunu('extra-', 1)),
  ('K1', 'DY', 3, interval '-1 hour', interval '3 days', jsonb_set(t.real(3), '{4}', (t.real(3)->4) || '{"type":"tf","options":["Doğru","Yanlış"],"answer":0}')),
  ('K1', 'S4in3', 3, interval '-1 hour', interval '3 days', t.real(4)),
  ('K1', 'SUNU2', 3, interval '-1 hour', interval '3 days', jsonb_set(t.real(3), '{0,id}', '"sunu2-3-01"')),
  ('K1', 'METIN', 3, interval '-1 hour', interval '3 days', jsonb_set(t.real(3), '{0,text}', '"Değişik soru"')),
  ('K1', 'SIK', 3, interval '-1 hour', interval '3 days', jsonb_set(t.real(3), '{0,options,0}', '"Değişik seçenek"')),
  ('K1', 'SIK_SIRA', 3, interval '-1 hour', interval '3 days', jsonb_set(t.real(3), '{0,options}', '["Bahçede","bahçede"]')),
  ('K1', 'SIK_ADET', 3, interval '-1 hour', interval '3 days', jsonb_set(t.real(3), '{0,options}', '["bahçede","Bahçede","Başka"]')),
  ('K1', 'SAHTE', 3, interval '-1 hour', interval '3 days', t.sunu('sunu1-3-', 12)),
  ('K1', 'ESKI', 3, interval '-1 hour', interval '3 days', t.sunu('q', 3)),
  ('K1', 'GELECEK', 3, interval '1 hour', interval '3 days', t.real(3))
 ) v(cls, k, g, o, c, q) on v.cls = c.code returning id, title)
 insert into t.ids select title, id from x;

-- 4. sınıfın gerçek bankası normal öğretmen yetkisiyle kaydedilir; 6 seçenekli MC de kabul edilmeli.
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', false);
insert into public.assignments (class_id, grade, title, opens_at, closes_at, questions)
select c.id, 4, 'S4', now() - interval '1 hour', now() + interval '3 days', t.real(4) from public.classes c where c.code = 'K1';
reset role;
insert into t.ids select title,id from public.assignments where title = 'S4';

-- Test verileri için ayrı, salt okunur kopyalar; öğrenci rolü gerçek tabloyu okuyamaz.
create table t.ans as select id, t.all1(questions) as answers from public.assignments;
create table t.prices as select id, price from public.shop_items;
grant select on t.ans, t.prices to anon;

set role anon;
do $$ declare s text; v jsonb; begin
 foreach s in array array['A3','B3','C3','D3','R3','X3'] loop
  perform public.submit_assignment('tok-'||s, t.id('S3'), (select answers from t.ans where id = t.id('S3')));
 end loop;
 foreach s in array array['KAP','TERS','ON1','ON3','DY','S4in3','SUNU2','METIN','SIK','SIK_SIRA','SIK_ADET','SAHTE','ESKI'] loop
  perform public.submit_assignment('tok-A3', t.id(s), (select answers from t.ans where id = t.id(s)));
 end loop;
 -- Altı şıklı 4-03: 5. indeks geçerli yanlış, 6. indeks aralık dışında, 3. indeks doğru.
 v := public.submit_assignment('tok-A4', t.id('S4'), jsonb_set((select answers from t.ans where id = t.id('S4')), '{sunu1-4-03}', '5'));
 assert v->>'correct' = '11' and v#>>'{items,2,given}' = '5' and v#>>'{items,2,answer}' = '3', v::text;
 begin
   perform public.submit_assignment('tok-B4', t.id('S4'), jsonb_set((select answers from t.ans where id = t.id('S4')), '{sunu1-4-03}', '6'));
   raise exception 'Geçersiz indeks kabul edildi';
 exception when others then assert sqlerrm = 'CEVAP_GECERSIZ', sqlerrm;
 end;
 v := public.submit_assignment('tok-B4', t.id('S4'), (select answers from t.ans where id = t.id('S4')));
 assert v->>'correct' = '12' and v#>>'{items,2,given}' = '3' and v#>>'{items,2,ok}' = 'true', v::text;
 perform public.submit_assignment('tok-Z3', t.id('Z'), (select answers from t.ans where id = t.id('Z')));
 -- Var olan (o günkü fiyatla) hayvan alımları.
 perform public.buy_item('tok-A4', 'pet_capybara', (select price from t.prices where id = 'pet_capybara'));
 perform public.buy_item('tok-A4', 'pet_kuromi', (select price from t.prices where id = 'pet_kuromi'));
end $$;
reset role;
insert into t.val select 'A4', odev_private.balance(t.id('A4'));
insert into t.val select 'fiyat', sum(price_paid) from public.purchases where student_id = t.id('A4');
SQL
}

# 0044 öncesi şema ve veri anlık görüntüsü.
snapshot() {
  cat <<'SQL'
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
create table t.nsp as select nspname, nspacl::text acl from pg_namespace;
-- Her tablonun verisi (fiyatı değişen iki ürün hariç).
create function t.digest() returns table(r text, h text) language plpgsql as $$
declare rec record; begin
 for rec in select c.oid::regclass::text rel from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname in ('public','odev_private') and c.relkind = 'r' and c.oid::regclass::text <> 'odev_private.review_scores' loop
  r := rec.rel;
  execute format('select coalesce(md5(string_agg(x::text, %L order by x::text)), %L) from %s x %s', E'\n', '-', rec.rel,
    case when rec.rel = 'shop_items' then $w$where x.id not in ('pet_capybara', 'pet_kuromi')$w$ else '' end) into h;
  return next;
 end loop;
end $$;
create table t.data as select * from t.digest();
create table t.pets as select id, slot, name, price, legacy_price from public.shop_items where id in ('pet_capybara', 'pet_kuromi');
SQL
}

additive() {
  cat <<'SQL'
do $$ begin
 assert not exists (select f, d, acl, provolatile, prosecdef, cfg from t.defs
   except select p.oid::regprocedure::text, pg_get_functiondef(p.oid), p.proacl::text, p.provolatile, p.prosecdef, p.proconfig::text
   from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public','odev_private') and p.prokind = 'f'), 'eski fonksiyon değişti';
 assert (select array_agg(p.oid::regprocedure::text order by p.oid::regprocedure::text) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname in ('public','odev_private') and p.prokind = 'f' and p.oid::regprocedure::text not in (select f from t.defs))
   = array['save_review_round(text,uuid,jsonb)'], 'beklenmeyen yeni fonksiyon';
 assert not exists (select * from t.tabs except select c.oid::regclass::text, c.relacl::text, c.relrowsecurity, c.relforcerowsecurity
   from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in ('public','odev_private')), 'eski tablo/yetki değişti';
 assert (select array_agg(c.oid::regclass::text order by c.oid::regclass::text) from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname in ('public','odev_private') and c.oid::regclass::text not in (select x.r from t.tabs x))
   = array['odev_private.review_scores', 'odev_private.review_scores_pkey', 'odev_private.review_scores_student_idx'], 'beklenmeyen yeni ilişki';
 assert not exists (select * from t.cols except select attrelid::regclass::text, attname, format_type(atttypid, atttypmod), attnotnull
   from pg_attribute where attnum > 0 and not attisdropped), 'eski sütun değişti';
 assert not exists ((select * from t.pol except select schemaname, tablename, policyname, permissive, roles::text, cmd, qual, with_check from pg_policies)
   union all (select schemaname, tablename, policyname, permissive, roles::text, cmd, qual, with_check from pg_policies except select * from t.pol)), 'RLS politikası değişti';
 assert not exists (select * from t.con except select conrelid::regclass::text, conname, pg_get_constraintdef(oid) from pg_constraint), 'eski kısıt değişti';
 assert not exists (select conname from pg_constraint where connamespace in ('public'::regnamespace, 'odev_private'::regnamespace)
   and conrelid <> 'odev_private.review_scores'::regclass and (conrelid::regclass::text, conname::text) not in (select x.r, x.conname::text from t.con x)), 'eski tabloya kısıt';
 assert not exists ((select * from t.trg except select tgrelid::regclass::text, tgname, pg_get_triggerdef(oid) from pg_trigger where not tgisinternal)
   union all (select tgrelid::regclass::text, tgname, pg_get_triggerdef(oid) from pg_trigger where not tgisinternal except select * from t.trg)), 'tetikleyici değişti';
 assert not exists (select * from t.nsp except select nspname, nspacl::text from pg_namespace), 'şema yetkisi değişti';
 -- Veri: alımlar, ödenmiş fiyatlar, yıldızlar, öğrenciler, ödevler, teslimler, öteki ürünler aynen.
 assert not exists (select * from t.data except select * from t.digest()), 'eski veri değişti: '||
   (select string_agg(r, ', ') from (select * from t.data except select * from t.digest()) z);
 -- Yalnız iki ürünün fiyatı: legacy_price, ad ve bölme aynı.
 assert (select array_agg((id, price, legacy_price)::text order by id) from public.shop_items where id in ('pet_capybara', 'pet_kuromi'))
   = array['(pet_capybara,180,80)', '(pet_kuromi,250,80)'], 'fiyat';
 assert not exists (select id, slot, name, legacy_price from t.pets except select id, slot, name, legacy_price from public.shop_items);
 assert (select v from t.val where k = 'fiyat') = 160, 'eski alım 80+80 değil';
end $$;
SQL
}

scenario() {
  cat <<'SQL'
create function t.err(p text) returns text language plpgsql as $$
begin execute p; return 'OK'; exception when others then return sqlerrm; end $$;
create function t.play(p_tok text, p_set text, p_picks jsonb) returns text language sql as $$
 select t.err(format('select public.save_review_round(%L, t.id(%L), %L)', p_tok, p_set, p_picks)) $$;
create function t.r(p_tok text, p_set text, p_picks jsonb) returns jsonb language sql as $$
 select public.save_review_round(p_tok, t.id(p_set), p_picks) $$;
-- Puan tablosunu yalnız test sahibi okur.
create function t.best(p_student text, p_set text) returns smallint language sql security definer as $$
 select best_score from odev_private.review_scores where student_id = t.id(p_student) and assignment_id = t.id(p_set) $$;
create function t.n() returns bigint language sql security definer as $$ select count(*) from odev_private.review_scores $$;
create function t.short(v jsonb) returns text language sql immutable as $$
 select string_agg(format('%s:%s:%s:%s', e->>'display_name', e->>'rank', e->>'score', e->>'mine'), ' ' order by o)
 from jsonb_array_elements(v) with ordinality x(e, o) $$;
create table t.bad (n text, a jsonb);
grant select on t.bad to anon;
insert into t.bad values ('boş', '[]'), ('5', '[1,2,0,2,1]'), ('7', '[1,2,0,2,1,0,0]'), ('3', '[3,2,0,2,1,0]'),
 ('eksi', '[-1,2,0,2,1,0]'), ('metin', '["1",2,0,2,1,0]'), ('null öğe', '[null,2,0,2,1,0]'), ('ondalık', '[1.5,2,0,2,1,0]'),
 ('bool', '[true,2,0,2,1,0]'), ('dizi öğe', '[[1],2,0,2,1,0]'), ('nesne', '{"0":1}'), ('metin kök', '"120210"'),
 ('sayı kök', '6'), ('json null', 'null'), ('sql null', null), ('büyük', '[100000000000,2,0,2,1,0]');

set role anon;
do $$ declare tk text; r record; v jsonb; s text; begin
 -- Varsayılan erişim kapalı.
 assert t.err('select count(*) from odev_private.review_scores') like 'permission denied%';
 -- Oturum.
 foreach tk in array array['yok', '', 'eski', 'A3', null] loop
  assert t.play(tk, 'S3', '[1,2,0,2,1,0]') = 'OTURUM_YOK', coalesce(tk, 'null');
 end loop;
 -- Sınıf, şube, seviye, pencere: başka sınıf, başka seviye, olmayan, açılmamış ödev.
 assert t.play('tok-Z3', 'S3', '[1,2,0,2,1,0]') = 'SET_KAPALI';
 assert t.play('tok-A3', 'Z', '[1,2,0,2,1,0]') = 'SET_KAPALI';
 assert t.play('tok-A4', 'S3', '[1,2,0,2,1,0]') = 'SET_KAPALI';
 assert t.play('tok-A3', 'S4', '[1,2,0,2,1,0]') = 'SET_KAPALI';
 assert t.play('tok-A3', 'GELECEK', '[1,2,0,2,1,0]') = 'SET_KAPALI';
 assert t.play('tok-A3', 'yok', '[1,2,0,2,1,0]') = 'SET_KAPALI';
 assert t.err($q$select public.save_review_round('tok-A3', gen_random_uuid(), '[1,2,0,2,1,0]')$q$) = 'SET_KAPALI';
 -- Yalnız gerçek sunu1 seti: sıra, adet, ID, tür, metin ve seçeneklerde her fark reddedilir.
 foreach s in array array['TERS','ON1','ON3','DY','S4in3','SUNU2','METIN','SIK','SIK_SIRA','SIK_ADET','SAHTE','ESKI'] loop
  assert t.play('tok-A3', s, '[1,2,0,2,1,0]') = 'OYUN_YOK', s;
 end loop;
 -- Teslim yoksa oyun puanı yazılmaz.
 assert t.play('tok-E3', 'S3', '[1,2,0,2,1,0]') = 'TESLIM_YOK';
 -- Geçersiz seçimler.
 for r in select * from t.bad loop
  assert t.play('tok-A3', 'S3', r.a) = 'CEVAP_GECERSIZ', r.n;
 end loop;
 assert t.n() = 0, 'reddedilen istek yazdı';

 -- Puanı sunucu çözümden hesaplar ([1,2,0,2,1,0]); asıl ödevin cevapları etkilemez.
 v := t.r('tok-A3', 'S3', '[1,2,0,2,1,0]');
 assert t.short(v) = 'A3:1:6:true', v::text;
 assert (select array_agg(k order by k) from jsonb_object_keys(v->0) k)
   = array['animal','display_name','equipped','gender','mine','rank','score','seed'], 'fazla alan: '||v::text;
 assert v->0 = jsonb_build_object('rank', 1, 'score', 6, 'mine', true, 'display_name', 'A3', 'animal', 'cat',
   'equipped', '{"hat":"hat_cap"}'::jsonb, 'gender', 'kiz', 'seed', t.id('A3')::text), v::text;
 assert t.short(t.r('tok-B3', 'S3', '[0,0,1,0,0,1]')) = 'A3:1:6:false B3:2:0:true';
 assert t.short(t.r('tok-C3', 'S3', '[1,2,0,0,0,1]')) = 'A3:1:6:false C3:2:3:true B3:3:0:false';
 -- Eşit puan eşit sıra; sonraki sıra atlanır.
 assert t.short(t.r('tok-D3', 'S3', '[1,2,0,2,0,1]')) = 'A3:1:6:false D3:2:4:true C3:3:3:false B3:4:0:false';
 assert t.short(t.r('tok-C3', 'S3', '[1,2,0,2,0,2]')) = 'A3:1:6:false C3:2:4:true D3:2:4:false B3:4:0:false';
 -- En iyi puan kalır: düşük puan yazılmaz.
 assert t.short(t.r('tok-C3', 'S3', '[0,0,0,0,0,0]')) = 'A3:1:6:false C3:2:4:true D3:2:4:false B3:4:0:false';
 assert t.short(t.r('tok-A3', 'S3', '[2,1,2,1,2,1]')) = 'A3:1:6:true C3:2:4:false D3:2:4:false B3:4:0:false';
 -- 1.0 tam sayıdır.
 assert t.short(t.r('tok-B3', 'S3', '[1.0,0,0,0,0,0]')) = 'A3:1:6:false C3:2:4:false D3:2:4:false B3:4:3:true';
 assert t.best('A3', 'S3') = 6 and t.best('B3', 'S3') = 3 and t.best('C3', 'S3') = 4 and t.best('D3', 'S3') = 4;
 -- Öteki sınıf ve seviye kendi sırasını görür; K1/3. sınıf verisi sızmaz.
 v := t.r('tok-Z3', 'Z', '[1,2,0,2,1,1]');
 assert t.short(v) = 'Z3:1:5:true', v::text;
 v := t.r('tok-A4', 'S4', '[0,2,0,2,1,0]');
 assert t.short(v) = 'A4:1:5:true', v::text;
 v := t.r('tok-B4', 'S4', '[1,2,0,2,1,0]');
 assert t.short(v) = 'B4:1:6:true A4:2:5:false', v::text;
 v := t.r('tok-A3', 'S3', '[1,2,0,2,1,0]');
 assert t.short(v) = 'A3:1:6:true C3:2:4:false D3:2:4:false B3:4:3:false', v::text;
 -- Yanıtta PIN, oturum, yıldız, ödev cevabı/kimliği, sınıf ya da öğretmen bilgisi yok.
 assert not exists (select from jsonb_array_elements(v) row where
   (select array_agg(k order by k) from jsonb_object_keys(row) k) <>
   array['animal','display_name','equipped','gender','mine','rank','score','seed']
   or row->>'seed' <> t.id(row->>'display_name')::text), v::text;
 assert t.n() = 7, t.n()::text;
 -- Öğretmen rolü de yalnız RPC'yi çağıramaz, tabloya erişemez.
end $$;
reset role;

set role authenticated;
do $$ begin
 perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', false);
 assert t.err($q$select public.save_review_round('tok-A3', t.id('S3'), '[1,2,0,2,1,0]')$q$) like 'permission denied%';
 assert t.err('select count(*) from odev_private.review_scores') like 'permission denied%';
end $$;
reset role;

-- Yetki ve güvenlik özellikleri.
do $$ declare f oid := 'public.save_review_round(text,uuid,jsonb)'::regprocedure; begin
 assert (select prosecdef and proconfig = array['search_path=pg_catalog'] and provolatile = 'v' from pg_proc where oid = f);
 assert not exists (select from pg_proc p, aclexplode(p.proacl) g where p.oid = f and g.grantee = 0), 'PUBLIC açık';
 assert has_function_privilege('anon', f, 'execute') and not has_function_privilege('authenticated', f, 'execute');
 assert (select relrowsecurity from pg_class where oid = 'odev_private.review_scores'::regclass);
 assert not exists (select from pg_class c, aclexplode(c.relacl) g where c.oid = 'odev_private.review_scores'::regclass
   and g.grantee in (0, 'anon'::regrole, 'authenticated'::regrole)), 'puan tablosu açık';
 assert not has_table_privilege('anon', 'odev_private.review_scores', 'select,insert,update,delete');
 assert not has_table_privilege('authenticated', 'odev_private.review_scores', 'select,insert,update,delete');
 assert not has_schema_privilege('anon', 'odev_private', 'usage') and not has_schema_privilege('authenticated', 'odev_private', 'create');
 -- Kısıt: 0-6 dışı puan hiçbir yoldan girmez.
 assert t.err($q$insert into odev_private.review_scores values (gen_random_uuid(), gen_random_uuid(), 7)$q$) like '%check%'
   or t.err($q$insert into odev_private.review_scores values (gen_random_uuid(), gen_random_uuid(), 7)$q$) like '%violates%';
end $$;

-- Teslim silinirse sıradan düşer ve yeniden oynayamaz; öğrenci silinirse puanı da gider; ödev kapanınca yazım durur.
delete from public.submissions where student_id = t.id('D3') and assignment_id = t.id('S3');
delete from public.students where id = t.id('B3');
update public.assignments set closes_at = now() - interval '1 second' where id = t.id('KAP');
set role anon;
do $$ declare v jsonb; begin
 assert t.play('tok-D3', 'S3', '[1,2,0,2,1,0]') = 'TESLIM_YOK';
 v := t.r('tok-C3', 'S3', '[0,0,0,0,0,0]');
 assert t.short(v) = 'A3:1:6:false C3:2:4:true', v::text;
 assert t.play('tok-A3', 'KAP', '[1,2,0,2,1,0]') = 'SET_KAPALI';
 assert t.n() = 6, t.n()::text;
end $$;
reset role;

-- Fiyat: var olan alım ve bakiye aynen; eski fiyat ve fiyatsız eski istemci reddedilir; yeni fiyat düşülür.
set role anon;
do $$ declare b bigint; begin
 assert (select v from t.val where k = 'A4') = (select stars from jsonb_to_record(public.student_home('tok-A4')->'me') x(stars bigint)), 'A4 bakiyesi değişti';
 assert public.student_home('tok-A4')->'owned' @> '["pet_capybara","pet_kuromi"]';
 -- Sahip olunan ürün yeniden ücret almaz.
 perform public.buy_item('tok-A4', 'pet_capybara', 180);
 perform public.buy_item('tok-A4', 'pet_kuromi', 80);
 assert (select v from t.val where k = 'A4') = (public.student_home('tok-A4')->'me'->>'stars')::bigint, 'sahip olunana ücret';
 b := (public.student_home('tok-B4')->'me'->>'stars')::bigint;
 assert b = 222, b::text;
 assert t.err($q$select public.buy_item('tok-B4', 'pet_capybara', 80)$q$) = 'FIYAT_DEGISTI';
 assert t.err($q$select public.buy_item('tok-B4', 'pet_kuromi', 80)$q$) = 'FIYAT_DEGISTI';
 assert t.err($q$select public.buy_item('tok-B4', 'pet_capybara')$q$) = 'FIYAT_DEGISTI', 'eski istemci 80e aldı';
 assert t.err($q$select public.buy_item('tok-B4', 'pet_kuromi', 250)$q$) = 'YETERSIZ_YILDIZ';
 assert t.err($q$select public.buy_item('tok-B4', 'pet_capybara', 180)$q$) = 'OK';
 assert (public.student_home('tok-B4')->'me'->>'stars')::bigint = 42;
end $$;
reset role;
do $$ begin
 assert (select price_paid from public.purchases where student_id = t.id('B4') and item_id = 'pet_capybara') = 180;
 -- Fiyatsız eski SQL yolu da değişen üründe reddedilir.
 assert t.err($q$insert into public.purchases (student_id, item_id) values (t.id('B4'), 'pet_kuromi')$q$) = 'FIYAT_DEGISTI';
 assert (select sum(price_paid) from public.purchases where student_id = t.id('A4')) = (select v from t.val where k = 'fiyat');
end $$;
SQL
}

race() {
  local db=$1 pids=() p
  # Aynı öğrenci aynı anda 6 tur gönderir: en yüksek puan kalır, kayıt tek satırdır.
  for p in '[0,0,1,0,0,1]' '[1,2,0,2,1,1]' '[1,0,0,0,0,1]' '[1,2,0,0,0,1]' '[1,2,1,2,1,1]' '[0,2,1,0,0,1]'; do
    sql "$db" -c "set role anon; select public.save_review_round('tok-R3', t.id('S3'), '$p')" >/dev/null & pids+=($!)
  done
  for p in "${pids[@]}"; do wait "$p"; done
  # Kilitli tur geri alınırsa puan da geri alınır; bekleyen tur kendi puanını yazar.
  sql "$db" >/dev/null <<'SQL' &
set role anon;
begin;
select public.save_review_round('tok-X3', t.id('S3'), '[1,2,0,2,1,0]');
select pg_sleep(2);
rollback;
SQL
  local holder=$!
  sleep 0.7
  local start=$(date +%s%N)
  sql "$db" -c "set role anon; select public.save_review_round('tok-X3', t.id('S3'), '[1,2,0,0,0,0]')" >/dev/null
  local waited=$(( ($(date +%s%N) - start) / 1000000 ))
  wait "$holder"
  (( waited > 500 )) || { echo "yarış: ikinci tur kilidi beklemedi ($waited ms)" >&2; exit 1; }
  sql "$db" <<'SQL'
do $$ begin
 assert t.best('R3', 'S3') = 5, 'yarışta en iyi puan kayboldu: '||t.best('R3', 'S3');
 assert (select count(*) from odev_private.review_scores where student_id = t.id('R3')) = 1;
 assert t.best('X3', 'S3') = 4, 'geri alınan puan kaldı: '||t.best('X3', 'S3');
end $$;
SQL
}

# 1) Yükseltme: 0001..0043 + taban veri, sonra 0044.
{
  auth_schema
  for m in supabase/migrations/*.sql; do [[ ${m##*/} < 0044_ ]] || continue; cat "$m"; printf '\n'; done
  setup
  echo "do \$\$ begin assert (select price from public.shop_items where id = 'pet_capybara') = 80; end \$\$;"
  snapshot; cat "$mig"; additive; scenario
} | sql yukselt
race yukselt
echo "0001..0043 + 0044 yükseltme ve gerçek banka (6 seçenekli 4-03 öğretmen kaydı, öğrenci teslimi ve sınır kontrolü) OK"

# 2) Yeni kurulum: KURULUM sonu birebir 0044.
cmp <(sed -n '/^-- 0044:/,$p' supabase/KURULUM_TEK_SEFER.sql) "$mig"
{ auth_schema; cat supabase/KURULUM_TEK_SEFER.sql; setup; scenario; } | sql kurulum
race kurulum
sql kurulum -c "do \$\$ begin assert (select sum(price_paid) from public.purchases where student_id = t.id('A4')) = 430; end \$\$;"
echo "KURULUM_TEK_SEFER (0044 dahil) OK"

# Tek kez uygulanır: ikinci deneme hata verir, hiçbir şeyi değiştirmez.
state="select count(*), (select count(*) from odev_private.review_scores), (select string_agg(id||price, ',' order by id) from public.shop_items) from pg_proc"
before=$(sql kurulum -tA -c "$state")
if out=$(sql kurulum < "$mig"); then echo "0044 ikinci kez uygulandı" >&2; exit 1; fi
grep -q 'already exists' <<<"$out" || { echo "$out" >&2; exit 1; }
[[ $(sql kurulum -tA -c "$state") == "$before" ]]
echo "0044 ikinci uygulama reddedildi OK"

# 3) Regresyon: 0043 senaryosu ve yarışı, 0044 içeren tek seferlik kurulumda.
eval "$(sed -n '/^scenario() {/,/^}/p' scripts/pg-ilerleme-test.sh | sed '1s/^scenario()/ilerleme_scenario()/')"
eval "$(sed -n '/^race() {/,/^}/p' scripts/pg-ilerleme-test.sh | sed '1s/^race()/ilerleme_race()/')"
{
  auth_schema | grep -v "^insert into auth.users"
  echo "insert into auth.users values ('00000000-0000-0000-0000-000000000001');"
  cat supabase/KURULUM_TEK_SEFER.sql
  echo 'create schema t; grant usage on schema t to anon, authenticated;'
  ilerleme_scenario
} | sql ilerleme
ilerleme_race ilerleme
echo "0043 ilerleme senaryosu (0044 kurulumunda) OK"

# İstemci kataloğu ile göç aynı fiyatta.
node --input-type=module -e "
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { SPECIES } from './src/avatar/catalog.ts'
const p = id => SPECIES.find(s => s.id === id).price
assert.equal(p('capybara'), 180); assert.equal(p('kuromi'), 250)
const m = readFileSync('$mig', 'utf8')
assert.ok(m.includes(\"('pet_capybara', 180), ('pet_kuromi', 250)\"))
"
echo "katalog fiyatı = göç fiyatı OK"
echo "tekrar oyunu: oturum + sınıf/seviye/pencere + yalnız gerçek sunu1 (12 soru ID, tür, metin ve seçenekler birebir sırayla) + teslim + geçersiz seçim + sunucu puanı + en iyi puan + eşit sıra + sızıntı yok + varsayılan erişim kapalı + yarış/geri alma + fiyat/eski alım/eski istemci + yalnız ekleme + 0043 regresyonu OK"

# Aynı gerçek banka, ağsız demo API ve önizleme. Vite bellekte derler; .env okunmaz.
node --input-type=module <<'JS'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { build } from 'vite'
const bank = JSON.parse(readFileSync('src/review/bank.json', 'utf8'))
const key = {3:[1,0,2,4,1,0,1,1,3,0,2,1],4:[1,2,3,0,2,1,2,0,4,1,2,0]}
const questions = g => bank[g].map(({id,type,text,options}, i) => ({id,type,text,options,answer:key[g][i]}))
const migration = readFileSync('supabase/migrations/0044_tekrar_oyunu.sql', 'utf8')
assert.deepEqual(JSON.parse(migration.split('$bank$')[1]), Object.fromEntries(Object.entries(bank).map(([g, q]) => [g, q.map(({id,type,text,options}) => ({id,type,text,options}))])))
const entryId = 'review-demo-test-entry'
const [bundle] = await build({configFile:false, envFile:false, logLevel:'error',
  define:{'import.meta.env.VITE_SUPABASE_URL':'undefined','import.meta.env.VITE_SUPABASE_ANON_KEY':'undefined'},
  plugins:[{name:entryId, resolveId(id) { if(id.endsWith(entryId)) return entryId }, load(id) {
    if(id === entryId) return "export { mockApi } from '/src/data/mock.ts'\nexport { saveRound } from '/src/review/scores.ts'"
  }}], build:{write:false, lib:{entry:entryId, formats:['es']},rolldownOptions:{output:{codeSplitting:false}}}})
const entry = bundle.output.find(o => o.type === 'chunk')
const now = Date.now()
const assign = (g, id) => ({id,title:id ?? 'yeni',grade:g,opens_at:new Date(now-10000).toISOString(),closes_at:new Date(now+3600000).toISOString(),questions:questions(g)})
const student = (id,g=3) => ({id,display_name:id,animal:'cat',pin:'7493',stars_bonus:500,equipped:{},grade:g})
const done = (sid,aid) => ({assignment_id:aid,student_id:sid,answers:{},correct:12,total:12,stars_earned:22,source:'kagit',created_at:new Date(now).toISOString()})
const mutations = {
  id:q=>{q[0].id='sunu2-3-01'},
  type:q=>{q[0].type='tf'},
  text:q=>{q[0].text+='!'},
  choice:q=>{q[0].options[0]+='!'},
  choiceOrder:q=>{q[0].options.reverse()},
  choiceCount:q=>{q[0].options.push('başka')},
  questionOrder:q=>{q.reverse()},
  questionCount:q=>{q.pop()},
}
const altered = Object.entries(mutations).map(([id, mutate]) => { const a = assign(3,id); a.questions = structuredClone(a.questions); mutate(a.questions); return a })
const fixture = {cls:{name:'test',code:'DEMO',goal_target:100,goal_reward:''},students:[student('a'),student('b'),student('c'),student('d',4),student('e',4),student('f')],assignments:[assign(3,'s3'),...altered],submissions:[done('a','s3'),done('b','s3'),done('c','s3'),...altered.map(a=>done('a',a.id))],purchases:[{student_id:'a',item_id:'pet_capybara'},{student_id:'a',item_id:'pet_kuromi'}],sessions:{ta:'a',tb:'b',tc:'c',td:'d',te:'e',tf:'f'},fails:{},teacher:true,immediateMessages:true}
let value=JSON.stringify(fixture), writes=0, quota=false
Object.defineProperty(globalThis,'localStorage',{value:{getItem:()=>value,setItem:(_,data)=>{if(quota)throw Error('quota');value=data;writes++}},configurable:true})
Object.defineProperty(globalThis,'fetch',{value:()=>{throw Error('network forbidden')},configurable:true})
const { mockApi,saveRound } = await import('data:text/javascript;base64,'+Buffer.from(entry.code+'\n//# sourceURL=review-demo-test.js').toString('base64'))
const right=[1,2,0,2,1,0], low=[0,0,0,0,0,0]
assert.deepEqual(await saveRound('preview','s3',right),[])
assert.equal(writes,0)
await assert.rejects(mockApi.reviewRound('invalid','s3',right),/OTURUM_YOK/)
await assert.rejects(mockApi.reviewRound('td','s3',right),/SET_KAPALI/)
await assert.rejects(mockApi.reviewRound('tf','s3',right),/TESLIM_YOK/)
for (const a of altered) await assert.rejects(mockApi.reviewRound('ta',a.id,right),/OYUN_YOK/,a.id)
await assert.rejects(mockApi.reviewRound('ta','s3',new Array(6)),/CEVAP_GECERSIZ/)
await assert.rejects(saveRound('ta','s3',new Array(6)),/CEVAP_GECERSIZ/)
assert.equal(writes,0)
const ranks = x=>x.map(r=>[r.display_name,r.rank,r.score,r.mine])
assert.deepEqual(ranks(await saveRound('ta','s3',right)),[['a',1,6,true]])
assert.deepEqual(ranks(await saveRound('tb','s3',low)),[['a',1,6,false],['b',2,2,true]])
assert.deepEqual(ranks(await saveRound('tc','s3',low)),[['a',1,6,false],['b',2,2,false],['c',2,2,true]])
assert.deepEqual(ranks(await saveRound('ta','s3',low)),[['a',1,6,true],['b',2,2,false],['c',2,2,false]])
// Normal demo öğretmen ödev kaydı ve altı şıklı gerçek sorunun teslimi.
await mockApi.tSaveAssignment(assign(4,undefined))
const a4 = JSON.parse(value).assignments.find(a=>a.grade===4)
const answers = Object.fromEntries(a4.questions.map(q=>[q.id,q.answer]))
assert.equal(a4.questions[2].options.length,6)
await assert.rejects(mockApi.submit('td',a4.id,{...answers,'sunu1-4-03':6}),/CEVAP_GECERSIZ/)
const wrong = await mockApi.submit('td',a4.id,{...answers,'sunu1-4-03':5})
assert.equal(wrong.correct,11)
assert.equal(wrong.items[2].given,5)
const correct = await mockApi.submit('te',a4.id,answers)
assert.equal(correct.correct,12)
assert.deepEqual(ranks(await saveRound('td',a4.id,right)),[['d',1,6,true]])
assert.deepEqual(ranks(await saveRound('te',a4.id,right)),[['d',1,6,false],['e',1,6,true]])
assert.equal((await mockApi.home('ta')).me.stars,500+fixture.submissions.filter(s=>s.student_id==='a').length*22-160)
await assert.rejects(mockApi.buy('tb','pet_capybara',80),/FIYAT_DEGISTI/)
await mockApi.buy('tb','pet_capybara',180)
assert.equal((await mockApi.home('tb')).me.stars,342)
quota=true
await assert.rejects(saveRound('tb','s3',right),/quota/)
quota=false
assert.equal(JSON.parse(value).reviewScores.find(r=>r.student_id==='b').best_score,2)
await mockApi.tDeleteStudent('b')
assert(!JSON.parse(value).reviewScores.some(r=>r.student_id==='b'))
await mockApi.tDeleteAssignment('s3')
assert(!JSON.parse(value).reviewScores.some(r=>r.assignment_id==='s3'))
console.log('Demo + önizleme: gerçek banka, tüm alan/sıra farkları, asıl 4-03 altı şık kayıt ve teslimi, en iyi/eşit sıra, fiyat/ödeme, yazma hatası, silme temizliği, ağ yok OK')
JS
