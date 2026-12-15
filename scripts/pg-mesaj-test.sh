#!/usr/bin/env bash
# 0031 için yerel, ağsız ve geçici PostgreSQL 15. Proje .env dosyasını veya dışarıdaki bir veritabanını kullanmaz.
# pg_cron bu imajda yok: yalnız zamanlama kaydını tutan sahte bir eklenti konur, böylece tek kurulum dosyası baştan sona çalışır.
set -eu -o pipefail
cd "$(dirname "$0")/.."
ct="rota-mesaj-test-$$"
podman run --rm --detach --network none --name "$ct" -e POSTGRES_HOST_AUTH_METHOD=trust docker.io/library/postgres:15-alpine >/dev/null
trap 'podman stop --time 1 "$ct" >/dev/null' EXIT
for i in $(seq 1 40); do podman exec "$ct" pg_isready -h 127.0.0.1 -U postgres -q && break; sleep .5; done
sql() { podman exec -i "$ct" psql -h 127.0.0.1 -X -q -v ON_ERROR_STOP=1 -U postgres -d "$1" 2>&1; }
roles() { cat <<'SQL'
create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
insert into auth.users values ('00000000-0000-0000-0000-000000000001');
SQL
}
echo 'create role anon; create role authenticated;' | sql postgres

# 1) pg_cron olmadan, kurulu bir veritabanına sonradan ekleme
echo 'create database yukselt' | sql postgres
{ roles; sed -e '/^-- Gerçek sınıf kaydı/,$d' -e '/^-- 0031:/,/^commit;/d' supabase/KURULUM_TEK_SEFER.sql
  echo "do \$\$ begin assert to_regclass('odev_private.classmate_messages') is null; end \$\$;"
  cat supabase/migrations/0031_sinif_mesajlari.sql; } | sql yukselt

# 2) Tek kurulum dosyasının tamamı
podman exec -i "$ct" sh -c 'd=$(pg_config --sharedir 2>/dev/null || echo /usr/local/share/postgresql)/extension
printf "comment = %s\ndefault_version = %s\nrelocatable = false\nschema = pg_catalog\n" "'"'sahte'"'" "'"'1'"'" > "$d/pg_cron.control"
cat > "$d/pg_cron--1.sql"' <<'SQL'
create schema cron;
create table cron.job (jobname text primary key, schedule text, command text);
create function cron.schedule(text, text, text) returns bigint language sql as $$ insert into cron.job values ($1, $2, $3) returning 1::bigint $$;
SQL
{ roles; sed '/^-- 0035:/,$d' supabase/KURULUM_TEK_SEFER.sql
cat <<'SQL'
insert into auth.users values ('00000000-0000-0000-0000-000000000002');
do $$ begin
 assert (select goal_reward = '' from public.classes where code = 'DOGANLI'), 'yeni sınıfta ödül boş';
 assert (select schedule = '17 * * * *' from cron.job where jobname = 'odev-rotasi-expired-messages'), 'zamanlama';
end $$;
insert into public.classes (name, code, teacher_id) values ('K1','K1','00000000-0000-0000-0000-000000000001'), ('K2','K2','00000000-0000-0000-0000-000000000002');
insert into public.students (class_id, display_name, animal, grade) select c.id, n, 'cat', g
 from (values ('K1','A',3),('K1','B',4),('K1','C',3),('K2','X',3)) v(k,n,g) join public.classes c on c.code = v.k;
update public.students set pin = '1234' where display_name in ('A','B','C','X');
insert into public.student_sessions (token, student_id) select 't' || display_name, id from public.students;
insert into public.student_sessions (token, student_id, created_at, expires_at) select 'eski', id, now() - interval '1 hour', now() - interval '1 minute' from public.students where display_name = 'A';
-- Test yardımcıları: kısa ad ve beklenen hata.
create function public.s(text) returns uuid language sql security definer set search_path = public as $$ select id from students where display_name = $1 $$;
create function public.hata(cmd text, beklenen text) returns void language plpgsql as $$
begin
  execute cmd;
  raise exception 'geçmemeliydi: %', cmd;
exception when others then
  if sqlerrm <> beklenen then raise exception 'beklenen %, gelen: % (%)', beklenen, sqlerrm, cmd; end if;
end $$;
create function public.yolla(t text, kime text, n text, y text) returns jsonb language sql as $$ select public.student_send_message(t, public.s(kime), gen_random_uuid(), n, y) $$;

-- İlk girişi bekleyen alıcıya açık veya onay bekleyen içerik önceden bırakılamaz.
insert into public.students (class_id,display_name,animal,grade) select id,'Yeni','cat',3 from public.classes where code='K1';
do $$ begin
 perform public.hata($q$select public.yolla('tA','Yeni','merhaba',null)$q$, 'ARKADAS_HAZIR_DEGIL');
 perform public.hata($q$select public.yolla('tA','Yeni',null,'yazı')$q$, 'ARKADAS_HAZIR_DEGIL');
 perform public.hata($q$select public.student_messages('tA', public.s('Yeni'))$q$, 'ARKADAS_HAZIR_DEGIL');
 assert not exists (select from odev_private.classmate_messages);
end $$;

-- Yetkiler: tablo kapalı, öğrenci yolları yalnız anon, öğretmen yolları yalnız authenticated.
do $$ declare f regprocedure; r text; begin
 assert (select relrowsecurity from pg_class where oid = 'odev_private.classmate_messages'::regclass);
 foreach r in array array['anon','authenticated'] loop
  assert not has_table_privilege(r, 'odev_private.classmate_messages', 'select,insert,update,delete'), r;
  assert not has_function_privilege(r, 'odev_private.purge_messages()', 'execute'), r;
 end loop;
 for f in select oid::regprocedure from pg_proc where pronamespace = 'public'::regnamespace and proname ~ '^(student|teacher)_.*message' loop
  assert (select prosecdef and proconfig = array['search_path=pg_catalog'] from pg_proc where oid = f), f::text;
  assert not exists (select from pg_proc p, aclexplode(p.proacl) g where p.oid = f and g.grantee = 0), 'herkese açık: ' || f;
  assert has_function_privilege('anon', f, 'execute') = (f::text ~ 'student_'), f::text;
  assert has_function_privilege('authenticated', f, 'execute') = (f::text ~ 'teacher_'), f::text;
 end loop;
 assert (select count(*) = 6 from pg_proc where pronamespace = 'public'::regnamespace and proname ~ '^(student|teacher)_.*message');
end $$;

set role anon;
do $$ declare m jsonb; m2 jsonb; k uuid := gen_random_uuid(); t text; begin
 -- Hazır not doğrudan gider; gönderen okundu bilgisi görmez.
 m := public.student_send_message('tA', public.s('B'), k, 'merhaba', null);
 assert m->>'status' = 'sent' and (m->>'mine')::boolean and m->>'note' = 'merhaba' and m->'text' = 'null';
 assert public.student_send_message('tA', public.s('B'), k, 'merhaba', null) = m, 'aynı gönderim tek kayıt';
 perform public.hata(format('select public.student_send_message(%L, public.s(%L), %L, %L, null)', 'tA', 'B', k, 'tebrik'), 'MESAJ_GECERSIZ');
 perform public.hata($q$select public.yolla('tA','B','merhaba',null)$q$, 'MESAJ_TEKRAR');
 assert public.student_message_counts('tB') = jsonb_build_object(public.s('A'), 1);
 assert public.student_message_counts('tA') = '{}' and public.student_message_counts('tC') = '{}';
 m2 := public.student_messages('tB', public.s('A'));
 assert jsonb_array_length(m2) = 1 and (m2->0->>'unread')::boolean and not (m2->0->>'mine')::boolean;
 assert (select array_agg(x order by x) from jsonb_object_keys(m2->0) x) = array['at','id','mine','note','status','text','unread'], 'fazla alan';
 assert public.student_messages('tC', public.s('A')) = '[]' and public.student_messages('tC', public.s('B')) = '[]';
 -- Yalnız alıcı okundu yapabilir.
 perform public.student_read_messages('tC', public.s('A'), array[(m->>'id')::uuid]);
 perform public.student_read_messages('tA', public.s('B'), array[(m->>'id')::uuid]);
 perform public.student_read_messages('tB', public.s('C'), array[(m->>'id')::uuid]);
 assert public.student_message_counts('tB') = jsonb_build_object(public.s('A'), 1);
 perform public.student_read_messages('tB', public.s('A'), array[(m->>'id')::uuid]);
 assert public.student_message_counts('tB') = '{}';
 assert public.student_messages('tA', public.s('B')) = jsonb_build_array(m), 'okundu bilgisi gönderene sızmaz';
 -- Kendi yazdığı: yalnız gönderen görür, boşluklar sadeleşir.
 m := public.yolla('tA', 'B', null, E'  Yarın \n top getir  ');
 assert m->>'status' = 'pending' and m->>'text' = 'Yarın top getir' and m->'note' = 'null';
 assert jsonb_array_length(public.student_messages('tB', public.s('A'))) = 1 and public.student_message_counts('tB') = '{}';
 assert public.student_messages('tA', public.s('B'))->1->>'status' = 'pending';
 perform public.student_read_messages('tB', public.s('A'), array[(m->>'id')::uuid]);
 perform public.hata($q$select public.yolla('tA','B',null,'Yarın top getir')$q$, 'MESAJ_TEKRAR');
 -- Kendine, başka sınıfa, olmayana yok.
 foreach t in array array['A','X','yok'] loop
  perform public.hata(format('select public.yolla(%L,%L,%L,null)', 'tA', t, 'merhaba'), 'ARKADAS_YOK');
  perform public.hata(format('select public.student_messages(%L,public.s(%L))', 'tA', t), 'ARKADAS_YOK');
 end loop;
 foreach t in array array[$q$'bilinmeyen',null$q$, $q$null,null$q$, $q$'merhaba','iki'$q$, $q$null,''$q$, $q$null,'   '$q$, $q$null,repeat('a',141)$q$, $q$null,E'a\x01b'$q$] loop
  perform public.hata('select public.yolla(''tA'',''C'',' || t || ')', 'MESAJ_GECERSIZ');
 end loop;
 perform public.hata($q$select public.student_send_message('tA',public.s('C'),null,'merhaba',null)$q$, 'MESAJ_GECERSIZ');
 perform public.hata($q$select public.student_read_messages('tA',public.s('B'),array_fill(gen_random_uuid(),array[51]))$q$, 'MESAJ_GECERSIZ');
 -- Oturum yok / dolmuş.
 foreach t in array array['yok','','eski',null] loop
  perform public.hata(format('select public.student_message_counts(%L)', t), 'OTURUM_YOK');
  perform public.hata(format('select public.student_messages(%L,public.s(''B''))', t), 'OTURUM_YOK');
  perform public.hata(format('select public.student_read_messages(%L,public.s(''B''),''{}'')', t), 'OTURUM_YOK');
  perform public.hata(format('select public.yolla(%L,''B'',''merhaba'',null)', t), 'OTURUM_YOK');
 end loop;
 perform public.hata('select * from odev_private.classmate_messages', 'permission denied for schema odev_private');
 perform public.hata('select public.teacher_pending_messages(null)', 'permission denied for function teacher_pending_messages');
end $$;
reset role;

-- Öğretmen yalnız kendi sınıfına bakar ve karar verir.
create temporary table bekleyen as select id from odev_private.classmate_messages where status = 'pending';
grant select on bekleyen to authenticated;
create function pg_temp.sinif(text) returns uuid language sql security definer as $$ select id from public.classes where code = $1 $$;
-- Beklerken sınıf değiştiren öğrenciye eski sınıftan mesaj onaylanamaz.
do $$ declare b uuid := (select id from bekleyen); k uuid := gen_random_uuid(); m uuid; begin
 perform set_config('test.uid', '00000000-0000-0000-0000-000000000001', true);
 m := (public.student_send_message('tB', public.s('A'), k, 'olur', null)->>'id')::uuid;
 delete from public.student_sessions where student_id = public.s('B');
 update public.students set class_id = pg_temp.sinif('K2') where id = public.s('B');
 perform public.hata(format('select public.teacher_review_message(%L,true)', b), 'MESAJ_YOK');
 perform public.student_read_messages('tA', public.s('B'), array[m]);
 assert (select read_at is null from odev_private.classmate_messages where id = m);
 update public.students set class_id = pg_temp.sinif('K1') where id = public.s('B');
 insert into public.student_sessions(token,student_id) values ('tB',public.s('B'));
 update odev_private.classmate_messages set expires_at=now() where id = m;
 perform public.hata(format('select public.student_send_message(%L,public.s(%L),%L,%L,null)', 'tB', 'A', k, 'olur'), 'MESAJ_GECERSIZ');
 perform odev_private.purge_messages();
end $$;
set role authenticated;
do $$ declare l jsonb; b uuid := (select id from bekleyen); begin
 perform public.hata('select * from odev_private.classmate_messages', 'permission denied for table classmate_messages');
 perform public.hata($q$select public.student_message_counts('tA')$q$, 'permission denied for function student_message_counts');
 perform public.hata(format('select public.teacher_review_message(%L,true)', b), 'MESAJ_YOK'); -- giriş yok
 perform set_config('test.uid', '00000000-0000-0000-0000-000000000002', false);
 assert public.teacher_pending_messages(pg_temp.sinif('K1')) = '[]' and public.teacher_pending_messages(pg_temp.sinif('K2')) = '[]';
 perform public.hata(format('select public.teacher_review_message(%L,true)', b), 'MESAJ_YOK');
 perform set_config('test.uid', '00000000-0000-0000-0000-000000000001', false);
 l := public.teacher_pending_messages(pg_temp.sinif('K1'));
 assert jsonb_array_length(l) = 1 and l->0->>'sender' = 'A' and l->0->>'recipient' = 'B' and l->0->>'text' = 'Yarın top getir';
 perform public.hata(format('select public.teacher_review_message(%L,null)', b), 'MESAJ_GECERSIZ');
 perform public.teacher_review_message(b, true);
 perform public.hata(format('select public.teacher_review_message(%L,false)', b), 'MESAJ_YOK'); -- ikinci karar geçmez
 assert public.teacher_pending_messages(pg_temp.sinif('K1')) = '[]';
end $$;
set role anon;
do $$ begin
 assert public.student_message_counts('tB') = jsonb_build_object(public.s('A'), 1), 'onaylanan ulaşır, önceden okunmuş sayılmaz';
 assert public.student_messages('tB', public.s('A'))->1->>'text' = 'Yarın top getir';
 assert public.student_messages('tA', public.s('B'))->1->>'status' = 'sent';
 perform public.yolla('tB', 'A', null, 'Tamam getiririm');
end $$;
reset role;
set role authenticated;
do $$ begin perform public.teacher_review_message((public.teacher_pending_messages(pg_temp.sinif('K1'))->0->>'id')::uuid, false); end $$;
set role anon;
do $$ begin
 assert public.student_messages('tB', public.s('A'))->2->>'status' = 'rejected';
 assert jsonb_array_length(public.student_messages('tA', public.s('B'))) = 2 and public.student_message_counts('tA') = '{}', 'reddedilen alıcıya görünmez';
end $$;
reset role;

-- Mesajlar için sınıf ve oturum koruması şifre sıfırlamasında da sürmeli.
do $$ declare yeni text; begin
 assert (select bool_and(expires_at - created_at = interval '30 days') from odev_private.classmate_messages), 'karar süreyi uzatmaz';
 update public.students set pin = '1234' where id in (public.s('A'),public.s('C'));
 perform public.hata($q$select public.teacher_reset_pin(public.s('X'))$q$, 'YETKISIZ');
 perform public.teacher_reset_pin(public.s('A'));
 select pin into yeni from public.students where id=public.s('A');
 assert yeni is not null and yeni <> '1234' and yeni ~ '^[0-9]{4}$', 'mesaj geçmişiyle hesap boş kalamaz';
 assert not exists (select from public.student_sessions where student_id=public.s('A'));
 assert public.student_login('K1',public.s('A'),'1234')->>'code' = 'PIN_HATALI';
 perform public.teacher_reset_pin(public.s('C'));
 assert (select pin is null from public.students where id=public.s('C')), 'geçmiş yoksa önceki kural';
 update public.students set pin='4321' where id=public.s('C');
 insert into public.student_sessions(token,student_id) select 't'||display_name,id from public.students where display_name in ('A','C');
end $$;

-- Sınırlar: bekleyen 5, dakikada 5, günde 30.
truncate odev_private.classmate_messages;
do $$ begin
 for i in 1..5 loop perform public.yolla('tA', 'B', null, 'yazı ' || i); end loop;
 perform public.hata($q$select public.yolla('tA','C','merhaba',null)$q$, 'MESAJ_HIZLI');
 update odev_private.classmate_messages set created_at = created_at - interval '2 minutes';
 perform public.hata($q$select public.yolla('tA','B',null,'yazı 6')$q$, 'MESAJ_BEKLEYEN');
 perform public.yolla('tA', 'C', 'merhaba', null);
 insert into odev_private.classmate_messages (client_id, class_id, sender_id, recipient_id, note, status, created_at, delivered_at, expires_at)
  select gen_random_uuid(), class_id, id, public.s('B'), 'olur', 'approved', now() - interval '3 hours', now() - interval '3 hours', now() + interval '1 day'
  from public.students, generate_series(1, 24) where display_name = 'A';
 perform public.hata($q$select public.yolla('tA','C','tebrik',null)$q$, 'MESAJ_GUNLUK');
 perform public.yolla('tB', 'A', 'merhaba', null); -- sınır kişiye özel
end $$;

-- Okunmamış mesaj 50 sınırının dışında kalmaz.
truncate odev_private.classmate_messages;
insert into odev_private.classmate_messages (client_id, class_id, sender_id, recipient_id, note, status, created_at, delivered_at, read_at, expires_at)
 select gen_random_uuid(), class_id, id, public.s('B'), 'olur', 'approved', now() - i * interval '1 hour', now() - i * interval '1 hour', case when i < 60 then now() end, now() + interval '1 day'
 from public.students, generate_series(1, 60) i where display_name = 'A';
do $$ declare l jsonb := public.student_messages('tB', public.s('A')); begin
 assert jsonb_array_length(l) = 50 and (l->0->>'unread')::boolean, 'eski okunmamış';
end $$;

-- Süre: dolan hiçbir yerde görünmez, temizlik yalnız onu siler.
truncate odev_private.classmate_messages;
do $$ begin
 perform public.yolla('tA', 'B', 'merhaba', null); perform public.yolla('tA', 'B', null, 'eski yazı'); perform public.yolla('tC', 'B', 'merhaba', null);
 assert (select bool_and(expires_at - created_at = interval '30 days') from odev_private.classmate_messages);
 update odev_private.classmate_messages set expires_at = now() where sender_id = public.s('A');
 assert public.student_messages('tA', public.s('B')) = '[]' and public.student_message_counts('tB') = jsonb_build_object(public.s('C'), 1);
 assert public.teacher_pending_messages(pg_temp.sinif('K1')) = '[]';
 perform public.hata(format('select public.teacher_review_message(%L,true)', (select id from odev_private.classmate_messages where status = 'pending')), 'MESAJ_YOK');
 execute (select command from cron.job where jobname = 'odev-rotasi-expired-messages');
 assert (select count(*) = 1 and bool_and(sender_id = public.s('C')) from odev_private.classmate_messages), 'temizlik';
 -- Öğrenci silinince ona ait ve ona gelen mesajlar da gider.
 delete from public.students where display_name = 'C';
 assert not exists (select from odev_private.classmate_messages);
end $$;
select 'yetki + gizlilik + onay + sınır + oturum + süre OK' as sinif_mesajlari;
SQL
} | sql postgres

# 3) Aynı anda karşılıklı yazma: kilitlenme yok, aynı kimlikli eş zamanlı gönderim tek kayıt
echo 'truncate odev_private.classmate_messages' | sql postgres
pair() { for i in $(seq 1 60); do echo "do \$\$ begin perform public.student_send_message('t$1', public.s('$2'), md5('$1$((i % 4))')::uuid, 'merhaba', null); exception when raise_exception then null; end \$\$;"; done; }
pids=()
for who in 'A B' 'B A' 'A B' 'B A'; do pair $who | sql postgres & pids+=($!); done
for p in "${pids[@]}"; do wait "$p"; done
echo "do \$\$ begin assert (select count(*) = 2 and count(distinct sender_id) = 2 from odev_private.classmate_messages), 'eş zamanlı tek kayıt'; end \$\$; select 'eş zamanlı karşılıklı gönderim OK' as yaris;" | sql postgres
