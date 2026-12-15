#!/usr/bin/env bash
# Yerel ve geçici PostgreSQL 15. Proje .env dosyasını veya dışarıdaki bir veritabanını kullanmaz.
# Temel şema, öğrenci oturumu ve ürünler yeterli. pg_cron isteyen medya kurulumu ayrı.
set -eu -o pipefail
cd "$(dirname "$0")/.."
ct="rota-vitrin-test-$$"
podman run --rm --detach --network none --name "$ct" -e POSTGRES_HOST_AUTH_METHOD=trust docker.io/library/postgres:15-alpine >/dev/null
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
cat supabase/migrations/0028_vitrin.sql supabase/migrations/0029_birlikte_tak.sql supabase/migrations/0032_poz_kiyafet.sql
cat supabase/migrations/0036_vlahovic.sql
cat supabase/migrations/0036_vlahovic.sql # Tekrar çalıştırılabilir.
cat supabase/migrations/0038_hayvansiz_baslangic.sql
cat <<'SQL'
insert into auth.users values ('00000000-0000-0000-0000-000000000001');
SQL
cat supabase/tests/vlahovic.sql
cat <<'SQL'
insert into public.classes (name,code,teacher_id) select 'Deneme','TEST',id from auth.users;
insert into students(class_id,display_name,animal,grade,stars_bonus,equipped) select id,'A','dog',3,2000,'{"pet":"pet_dog","pose":"pose_hug","clothes":"clothes_jersey_icardi"}'::jsonb from public.classes;
insert into students(class_id,display_name,animal,grade,stars_bonus) select id,'B','cat',4,2000 from public.classes;
insert into student_sessions(token,student_id) select display_name,id from students;
insert into purchases(student_id,item_id) select s.id, i.id from students s cross join shop_items i where s.display_name='A' and i.id in ('pet_dog','held_kite','held_book','clothes_jersey_icardi','clothes_jersey_vlahovic','clothes_hoodie','pose_hug','pose_goal_icardi','pose_shoulder');
do $$ begin
 assert has_function_privilege('anon','equip_together(text,text,text,text[],jsonb)','execute');
 assert not has_function_privilege('authenticated','equip_together(text,text,text,text[],jsonb)','execute');
 assert not has_table_privilege('anon','students','update');
end $$;
set role anon;
select count(*) as visible_catalog from shop_items;
do $$ begin assert (select count(*) from shop_items)>=371; end $$;
do $$
declare e jsonb := '{"pet":"pet_dog","pose":"pose_hug","clothes":"clothes_jersey_icardi"}';
begin
 begin perform public.equip_together('A','held','held_camera',array['clothes','pose'],e); raise exception 'accepted unowned'; exception when others then assert sqlerrm='ESYA_TAKILAMAZ',sqlerrm; end;
 begin perform public.equip_together('A','held','held_book',array['pose'],e); raise exception 'incomplete'; exception when others then assert sqlerrm='BIRLIKTE_GECERSIZ',sqlerrm; end;
 begin perform public.equip_together('bad','held','held_book',array['pose','clothes'],e); raise exception 'accepted invalid'; exception when others then assert sqlerrm='OTURUM_YOK',sqlerrm; end;
 begin perform public.equip_together('B','held','held_book',array['pose','clothes'],e); raise exception 'cross session'; exception when others then assert sqlerrm='GORUNUM_DEGISTI',sqlerrm; end;
 assert (public.student_home('A')->'me'->'equipped')=e;
 perform public.equip_together('A','held','held_book',array['pose','clothes'],e);
 begin perform public.equip_together('A','held','held_kite',array['pose','clothes'],e); raise exception 'stale'; exception when others then assert sqlerrm='GORUNUM_DEGISTI',sqlerrm; end;
end $$;
reset role;
do $$ begin
 assert (select equipped from students where display_name='A')='{"pet":"pet_dog","held":"held_book"}'::jsonb;
 assert (select equipped from students where display_name='B')='{}'::jsonb;
end $$;
select 'rollback + ownership + sessions + stale + success OK' as integrity;
create temporary table cases(animal text, eq jsonb, slot text, item text, clears text[], expected jsonb);
SQL
node --input-type=module <<'JS'
import { build } from 'vite'
const [bundle] = await build({
  configFile: false, envFile: false, mode: 'test', logLevel: 'error',
  plugins: [{
    name: 'cases',
    resolveId(id) { if (id.endsWith('cases')) return 'cases' },
    load(id) { if (id === 'cases') return "export * from '/src/student/shopTrial.ts'; export { ACTIVE_PETS, SPECIES } from '/src/avatar/catalog.ts'" },
  }],
  build: { write: false, lib: { entry: 'cases', formats: ['es'] }, rolldownOptions: { output: { codeSplitting: false } } },
})
const js = bundle.output.find(o => o.type === 'chunk').code
const A = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'))
const on = ['clothes_jersey_icardi','clothes_jersey_vlahovic','clothes_hoodie','pose_hug','pose_shoulder','pose_goal_icardi','held_book']
const set = new Set()
const vlahovicConflicts = new Set()
const quoted = x => "'" + x.replaceAll("'", "''") + "'"
for (const species of A.SPECIES) {
  if (!A.ACTIVE_PETS.includes(species.id)) continue
  for (const [animal,pet] of [[species.id,undefined],[species.emoji,undefined],['none','pet_'+species.id],[species.id,'pet_'+species.id],[species.emoji,'pet_'+species.id]])
  for (const clothes of [undefined,'clothes_hoodie','clothes_jersey_icardi','clothes_jersey_vlahovic'])
  for (const pose of [undefined,'pose_hug','pose_shoulder','pose_side','pose_goal_icardi'])
  for (const held of [undefined,'held_kite'])
  for (const item of on) {
    const slot = item.split('_')[0]
    const eq = JSON.parse(JSON.stringify({pet,clothes,pose,held}))
    if (eq[slot] === item || (slot === 'pose' && !A.canUsePetPose(animal,eq,item))) continue
    const clear = A.equipConflicts(animal,eq,slot,item)
    if (!clear.length) continue
    if (item === 'clothes_jersey_vlahovic' && clear.includes('held')) vlahovicConflicts.add('clothes')
    if (item === 'held_book' && clothes === 'clothes_jersey_vlahovic' && clear.includes('clothes')) vlahovicConflicts.add('held')
    const saved = {...eq,[slot]:item}
    for (const s of clear) delete saved[s]
    const values = [animal,JSON.stringify(eq),slot,item,'{'+clear.join(',')+'}',JSON.stringify(saved)]
    set.add('(' + values.map(quoted).join(',') + ')')
  }
}
if (vlahovicConflicts.size !== 2) {
  throw Error('Vlahović ve eldeki eşya iki yönde çakışmalı')
}
if (set.size < 1824) throw Error('Beklenenden az çakışma senaryosu')
console.log("insert into cases values\n"+[...set].join(',\n')+";")
JS
cat <<'SQL'
do $$ declare c record; n int:=0; begin
 for c in select * from cases loop
   update students set equipped=c.eq,animal=c.animal where display_name='A';
   begin
     perform public.equip_together('A',c.slot,c.item,c.clears,c.eq);
     assert (select equipped from students where display_name='A') = c.expected;
   exception when others then
     n:=n+1; if n<5 then raise notice 'mismatch % % % % % %',c.animal,c.eq,c.slot,c.item,c.clears,sqlerrm; end if;
   end;
 end loop;
 raise notice 'mismatches %',n; assert n=0;
end $$;
select count(*) as matching_cases from cases;
-- Gol pozlarını ve kıyafetleri iki yönde birden kaydet. Yalnız hata çıkmaması yetmez.
insert into public.purchases(student_id,item_id)
 select s.id, i.id from public.students s cross join public.shop_items i
 where s.display_name='A' and (i.slot='clothes' or i.id like 'pose_goal_%')
 on conflict do nothing;
do $$ declare c record; n int:=0; expected jsonb; begin
 for c in select g.id goal, k.id garment from public.shop_items g cross join public.shop_items k
          where g.slot='pose' and g.id like 'pose_goal_%' and k.slot='clothes' loop
   expected := jsonb_build_object('clothes',c.garment,'pose',c.goal);
   update students set equipped='{}' where display_name='A';
   perform public.equip_item('A','pose',c.goal);
   perform public.equip_item('A','clothes',c.garment);
   assert (public.student_home('A')->'me'->'equipped')=expected, 'önce poz';
   update students set equipped='{}' where display_name='A';
   perform public.equip_item('A','clothes',c.garment);
   perform public.equip_item('A','pose',c.goal);
   assert (public.student_home('A')->'me'->'equipped')=expected, 'önce kıyafet';
   begin
     perform public.equip_together('A','clothes',c.garment,array['pose'],expected);
     raise exception 'pozun kaldırılmasına izin verildi';
   exception when others then assert sqlerrm='BIRLIKTE_GECERSIZ',sqlerrm; end;
   n:=n+1;
 end loop;
 raise notice 'goal and outfit pairs %, both orders, obsolete clear rejected',n;
 assert n>=148;
end $$;
SQL
} | podman exec -i "$ct" psql -h 127.0.0.1 -X -q -v ON_ERROR_STOP=1 -U postgres 2>&1
