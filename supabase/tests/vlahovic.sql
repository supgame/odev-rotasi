-- 0036 satın alma ve takma kuralları. Öğretmen kullanıcısı bulunan geçici veritabanında çalıştırılır.
begin;

insert into public.classes (name, code, teacher_id)
  select 'Vlahović Testi', 'TEST_VLAHOVIC', id from auth.users order by id limit 1;
insert into public.students (class_id, display_name, animal, grade, stars_bonus)
  select id, 'Forma Testi', 'dog', 3, 100 from public.classes where code = 'TEST_VLAHOVIC';
insert into public.student_sessions (token, student_id)
  select 'test-vlahovic', s.id from public.students s join public.classes c on c.id = s.class_id
  where c.code = 'TEST_VLAHOVIC';
insert into public.purchases (student_id, item_id)
  select student_id, 'held_book' from public.student_sessions where token = 'test-vlahovic';

set local role anon;
do $$
declare
  token constant text := 'test-vlahovic';
  forma constant text := 'clothes_jersey_vlahovic';
  tutulan constant jsonb := '{"held":"held_book"}';
  kiyafet constant jsonb := jsonb_build_object('clothes', forma);
  fis jsonb;
  bakiye bigint;
begin
  assert (select (slot, name, price) = ('clothes', 'VLAHOVIĆ 9 · Juventus 24/25', 35)
          from public.shop_items where id = forma);
  perform public.equip_item(token, 'held', 'held_book');
  begin
    perform public.equip_together(token, 'clothes', forma, array['held'], tutulan);
    raise exception 'Satın alınmamış forma takıldı';
  exception when raise_exception then assert sqlerrm = 'ESYA_TAKILAMAZ', sqlerrm;
  end;
  assert (public.student_home(token)->'me'->'equipped') = tutulan;

  bakiye := (public.student_home(token)->'me'->>'stars')::bigint;
  fis := public.buy_item(token, forma);
  assert (fis->>'stars')::bigint = bakiye - 35;
  assert (fis->'owned') ? forma;
  assert public.buy_item(token, forma) = fis;

  perform public.equip_together(token, 'clothes', forma, array['held'], tutulan);
  assert (public.student_home(token)->'me'->'equipped') = kiyafet;
  perform public.equip_together(token, 'held', 'held_book', array['clothes'], kiyafet);
  assert (public.student_home(token)->'me'->'equipped') = tutulan;
end $$;

rollback;
select 'Vlahović catalog, purchase and held-item conflicts OK' as vlahovic_test;
