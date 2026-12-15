-- Yalnız deneme veritabanı. Yeni ve eski simgeyle, alıştan sonraki her adımda evi tekrar oku.
begin;
insert into public.students (class_id, display_name, animal, grade, stars_bonus)
select c.id, t.name, t.icon, 3, 60
from (select id from public.classes limit 1) c
cross join (values ('pet-yeni', 'none'), ('pet-emoji', '🦁'), ('pet-id', 'lion')) t(name, icon);
insert into public.student_sessions (token, student_id)
select display_name, id from public.students where display_name in ('pet-yeni', 'pet-emoji', 'pet-id');

set local role anon;
do $$
declare
  tok text;
  home jsonb;
begin
  foreach tok in array array['pet-yeni', 'pet-emoji', 'pet-id'] loop
    home := public.student_home(tok);
    assert home->'me'->'equipped' = '{}'::jsonb;
    assert not (home->'owned' ? 'pet_lion');
    begin
      perform public.equip_item(tok, 'pet', 'pet_lion');
      raise exception 'Satın almadan aslan takıldı';
    exception when raise_exception then
      if sqlerrm <> 'ESYA_TAKILAMAZ' then raise; end if;
    end;
    perform public.buy_item(tok, 'pet_lion', 10);
    home := public.student_home(tok);
    assert home->'owned' ? 'pet_lion';
    assert home->'me'->'equipped' = '{}'::jsonb;
    assert (home->'me'->>'stars')::integer = 50;
    perform public.equip_item(tok, 'pet', 'pet_lion');
    assert public.student_home(tok)->'me'->'equipped' = '{"pet":"pet_lion"}'::jsonb;
    perform public.equip_item(tok, 'pet', null);
    home := public.student_home(tok);
    assert home->'me'->'equipped' = '{}'::jsonb;
    assert home->'owned' ? 'pet_lion';
    perform public.equip_item(tok, 'pet', 'pet_lion');
    home := public.student_home(tok);
    assert home->'me'->'equipped' = '{"pet":"pet_lion"}'::jsonb;
    assert (home->'me'->>'stars')::integer = 50;
  end loop;
end $$;
rollback;
