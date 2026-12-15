#!/usr/bin/env bash
# 0030 ve 0033 için yerel, ağsız ve geçici PostgreSQL 15. Proje .env dosyasını veya dışarıdaki bir veritabanını kullanmaz.
set -eu -o pipefail
cd "$(dirname "$0")/.."
ct="rota-planli-test-$$"
podman run --rm --detach --pull=never --network none --name "$ct" -e POSTGRES_HOST_AUTH_METHOD=trust docker.io/library/postgres:15-alpine >/dev/null
trap 'podman stop --time 1 "$ct" >/dev/null' EXIT
for i in $(seq 1 40); do podman exec "$ct" pg_isready -h 127.0.0.1 -U postgres -q && break; sleep .5; done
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
create temporary table old_home as select pg_get_functiondef('public.student_home(text)'::regprocedure) as body;
SQL
cat supabase/migrations/0030_sonraki_odev_saati.sql
cat <<'SQL'
create temporary table old_schedule as select pg_get_functiondef('public.next_assignment_open(text)'::regprocedure) as body;
SQL
cat supabase/migrations/0033_planli_konular.sql
cat <<'SQL'
do $$ begin
 assert (select body from old_home) = pg_get_functiondef('public.student_home(text)'::regprocedure), 'student_home değişti';
 assert has_function_privilege('anon','public.next_assignment_open(text)','execute');
 assert not has_function_privilege('authenticated','public.next_assignment_open(text)','execute');
 assert not exists (select from pg_proc p, aclexplode(p.proacl) g where p.oid='public.next_assignment_open(text)'::regprocedure and g.grantee=0), 'public açık';
 assert (select provolatile='s' and prosecdef and proconfig=array['search_path=pg_catalog'] and prorettype='timestamptz'::regtype
   from pg_proc where oid='public.next_assignment_open(text)'::regprocedure);
 assert (select body from old_schedule) = pg_get_functiondef('public.next_assignment_open(text)'::regprocedure), 'eski RPC değişti';
 assert has_function_privilege('anon','public.student_home_with_schedule(text)','execute');
 assert not has_function_privilege('authenticated','public.student_home_with_schedule(text)','execute');
 assert not exists (select from pg_proc p, aclexplode(p.proacl) g where p.oid='public.student_home_with_schedule(text)'::regprocedure and g.grantee=0), 'yeni RPC public açık';
 assert (select provolatile='s' and prosecdef and proconfig=array['search_path=pg_catalog'] and prorettype='jsonb'::regtype
   from pg_proc where oid='public.student_home_with_schedule(text)'::regprocedure);
 assert not has_table_privilege('anon','public.assignments','select');
end $$;
insert into auth.users values ('00000000-0000-0000-0000-000000000001');
insert into public.classes (name,code,teacher_id) select n,n,id from auth.users, unnest(array['K1','K2','K3']) n;
insert into public.students (class_id,display_name,animal,grade)
 select c.id, c.code||'-'||g, 'cat', g from public.classes c, unnest(array[3,4]) g;
insert into public.student_sessions (token,student_id) select display_name,id from public.students;
insert into public.student_sessions (token,student_id,created_at,expires_at) select 'eski',id,now()-interval '1 hour',now()-interval '1 minute' from public.students where display_name='K1-3';
-- K1-3: planlı (en yakın +2 gün), K1-4: açık ve planlı, K2-3: yalnız bitmiş, K2-4: hiç yok.
insert into public.assignments (class_id,grade,title,opens_at,closes_at,questions)
select c.id,v.g,'GİZLİ',date_trunc('day',now())+v.o,date_trunc('day',now())+v.o+v.len,
 '[{"id":"q","type":"tf","text":"GİZLİ","options":["Doğru","Yanlış"],"answer":0}]'
from (values ('K1',3,interval '9 days',interval '2 days'),('K1',3,interval '2 days',interval '2 days'),('K1',3,interval '-9 days',interval '2 days'),
 ('K1',4,interval '-1 day',interval '3 days'),('K1',4,interval '5 days',interval '2 days'),('K2',3,interval '-9 days',interval '2 days')) v(k,g,o,len)
join public.classes c on c.code=v.k;
create temporary table planli as select a.id from public.assignments a join public.classes c on c.id=a.class_id
 where c.code='K1' and a.grade=3 and a.opens_at=date_trunc('day',now())+interval '2 days';
grant select on planli to anon;
update public.assignments set title='Matematik ve Türkçe 18.12.26–19.12.26 Saat okuma / Büyük harflerin kullanımı'
 where id=(select id from planli);
insert into public.assignments (class_id,grade,title,opens_at,closes_at,questions)
select id, 3, 'Fen Bilimleri ve Türkçe 20.12.26–21.12.26 Öteki sınıf / Başka konu', now()+interval '1 day',
 now()+interval '3 days', (select questions from public.assignments where id=(select id from planli))
from public.classes where code='K3';
create temporary table sayim as select (select count(*) from public.assignments) a, (select count(*) from public.student_sessions) s;
set role anon;
do $$ declare t text; begin
 assert public.next_assignment_open('K1-3') = date_trunc('day',now())+interval '2 days', 'en yakın açılış';
 assert public.student_home('K1-3')->'assignment' = 'null'::jsonb;
 assert public.student_home('K1-3')::text not like '%GİZLİ%';
 begin perform public.submit_assignment('K1-3',(select id from planli),'{"q":0}'); raise exception 'açılmadan teslim geçti';
 exception when others then assert sqlerrm='SET_KAPALI',sqlerrm; end;
 assert public.next_assignment_open('K1-4') = date_trunc('day',now())+interval '5 days', 'kendi seviyesi';
 assert public.student_home('K1-4')->'assignment' <> 'null'::jsonb;
 assert public.next_assignment_open('K2-3') is null, 'başka sınıfın ödevi';
 assert public.next_assignment_open('K3-3') < public.next_assignment_open('K1-3'), 'başka sınıfın daha yakın ödevi';
 assert public.student_home_with_schedule('K1-3') = public.student_home('K1-3') || jsonb_build_object(
   'next_opens_at', public.next_assignment_open('K1-3'), 'next_topics', array['Saat okuma','Büyük harflerin kullanımı']);
 assert public.student_home_with_schedule('K1-3')::text not like '%GİZLİ%';
 assert public.student_home_with_schedule('K1-4') = public.student_home('K1-4');
 assert public.student_home_with_schedule('K3-3') = public.student_home('K3-3') || jsonb_build_object(
   'next_opens_at', public.next_assignment_open('K3-3'), 'next_topics', array['Öteki sınıf','Başka konu']);
 assert public.student_home_with_schedule('K2-3') = public.student_home('K2-3') || jsonb_build_object('next_opens_at', null);
 assert public.student_home_with_schedule('K2-4') = public.student_home('K2-4') || jsonb_build_object('next_opens_at', null);
 assert public.next_assignment_open('K2-4') is null;
 foreach t in array array['yok','','eski',null] loop
  begin perform public.next_assignment_open(t); raise exception 'oturumsuz geçti';
  exception when others then assert sqlerrm='OTURUM_YOK',sqlerrm; end;
  begin perform public.student_home_with_schedule(t); raise exception 'yeni RPC oturumsuz geçti';
  exception when others then assert sqlerrm='OTURUM_YOK',sqlerrm; end;
 end loop;
end $$;
reset role;
set role authenticated;
do $$ begin
 perform public.next_assignment_open('K1-3'); raise exception 'öğretmen rolü geçti';
exception when insufficient_privilege then null; end $$;
do $$ begin
 perform public.student_home_with_schedule('K1-3'); raise exception 'yeni RPC öğretmen rolü geçti';
exception when insufficient_privilege then null; end $$;
reset role;
do $$ declare t text; begin
 foreach t in array array[
  'GİZLİ / BAŞLIK',
  'Matematik ve Türkçe 18.12.26–19.12.26 Yalnız konu',
  'Matematik ve Türkçe 18.12.26–19.12.26 Konu / ',
  'Matematik ve Türkçe 18.12.26–19.12.26 Bir / İki / Üç',
  E'Matematik ve Türkçe 18.12.26–19.12.26 Bir / İki\nGİZLİ',
  'Matematik ve Türkçe 18.12.26–19.12.26 Bir / İki' || chr(10)
 ] loop
  update public.assignments set title=t where id=(select id from planli);
  assert public.student_home_with_schedule('K1-3') = public.student_home('K1-3')
   || jsonb_build_object('next_opens_at',public.next_assignment_open('K1-3')), t;
 end loop;
end $$;

-- Aynı istek sırasında duvar saati açılışı geçse bile iki okuma aynı zaman sınırında kalır.
begin;
update public.assignments set opens_at=transaction_timestamp()+interval '100 milliseconds'
 where id=(select id from planli);
select pg_sleep(.2);
set local role anon;
do $$ declare h jsonb := public.student_home_with_schedule('K1-3'); begin
 assert h->'assignment' = 'null'::jsonb;
 assert public.next_assignment_open('K1-3') = date_trunc('day',now())+interval '9 days';
 assert (h->>'next_opens_at')::timestamptz = transaction_timestamp()+interval '100 milliseconds';
end $$;
commit;
-- Yeni istekte açılmış olan ödev aynı yanıtta görünür; cevap anahtarı gizli kalır.
set role anon;
do $$ declare h jsonb := public.student_home_with_schedule('K1-3'); begin
 assert h = public.student_home('K1-3');
 assert h->'assignment'->>'id' = (select id::text from planli);
 assert not (h->'assignment'->'questions'->0 ? 'answer');
 assert not (h ? 'next_opens_at');
end $$;
reset role;
-- Açılış anına tam eşitlik de açık ödev sayılır.
begin;
update public.assignments set opens_at=transaction_timestamp() where id=(select id from planli);
set local role anon;
do $$ begin
 assert public.student_home_with_schedule('K1-3')->'assignment'->>'id' = (select id::text from planli);
end $$;
commit;
set role anon;
do $$ begin
 perform public.submit_assignment('K1-3',(select id from planli),'{"q":0}');
 begin perform public.submit_assignment('K1-3',(select id from planli),'{"q":1}'); raise exception 'ikinci teslim geçti';
 exception when others then assert sqlerrm='ZATEN_GONDERILDI',sqlerrm; end;
end $$;
reset role;
do $$ begin assert (select count(*)=1 and bool_and(answers='{"q":0}') from public.submissions where assignment_id=(select id from planli)), 'tek kayıt'; end $$;
-- Kapanış geçince kaydı değiştirmek veya yeniden teslim etmek mümkün değildir.
update public.assignments set opens_at=now()-interval '2 days', closes_at=now()-interval '1 day'
 where id=(select id from planli);
set role anon;
do $$ begin
 assert public.student_home('K1-3')->'assignment' = 'null'::jsonb;
 begin perform public.submit_assignment('K1-3',(select id from planli),'{"q":1}'); raise exception 'geç teslim geçti';
 exception when others then assert sqlerrm='SET_KAPALI',sqlerrm; end;
end $$;
reset role;
do $$ begin assert (select (a,s) from sayim) = ((select count(*) from public.assignments),(select count(*) from public.student_sessions)); end $$;
select '0030/0033 + konu gizliliği + oturum + sınıf + seviye + planlı/açık/yok + erken/ikinci teslim + yetki OK' as planli_odev;
SQL
} | podman exec -i "$ct" psql -h 127.0.0.1 -X -q -v ON_ERROR_STOP=1 -U postgres 2>&1
