-- 0036: Vlahović forması ve forma takma kuralları.
begin;

insert into public.shop_items (id, slot, name, price) values
  ('clothes_jersey_vlahovic', 'clothes', 'VLAHOVIĆ 9 · Juventus 24/25', 35)
on conflict (id) do update set slot = excluded.slot, name = excluded.name, price = excluded.price;

create or replace function public.equip_together(
  p_token text, p_slot text, p_item_id text, p_clear text[], p_expected jsonb
) returns void language plpgsql security definer set search_path = pg_catalog as $$
declare
  v_student public.students;
  v_jerseys constant text[] := array[
    'clothes_jersey_icardi', 'clothes_jersey_yildiz', 'clothes_jersey_yamal', 'clothes_jersey_trossard',
    'clothes_jersey_messi', 'clothes_jersey_ronaldo', 'clothes_jersey_neymar', 'clothes_jersey_mbappe',
    'clothes_jersey_vlahovic'
  ];
  v_goals constant text[] := array['pose_goal_icardi', 'pose_goal_yildiz', 'pose_goal_yamal', 'pose_goal_trossard'];
  v_held_items constant text[] := array[
    'held_football', 'held_book', 'held_toycar', 'held_flower', 'held_kite',
    'held_camera', 'held_basketball', 'held_plant', 'held_gift', 'held_boat'
  ];
  v_jersey boolean;
  v_goal boolean;
  v_held boolean;
  v_pet text;
  v_pose text;
  v_busy_hands boolean := false;
  v_clear text[] := '{}';
  v_slot text;
begin
  v_student := odev_private.lock_student(p_token);
  if p_slot is null or p_slot not in ('clothes', 'pose', 'held') then
    raise exception 'YUVA_GECERSIZ';
  end if;
  if p_expected is distinct from v_student.equipped then
    raise exception 'GORUNUM_DEGISTI';
  end if;
  if p_item_id is null or p_item_id = '' then raise exception 'ESYA_TAKILAMAZ'; end if;
  if array_ndims(p_clear) is distinct from 1 or cardinality(p_clear) not between 1 and 2 then
    raise exception 'BIRLIKTE_GECERSIZ';
  end if;

  -- shopTrial.ts: denenen ürünü ekle, gizlenen parçaların çıkarılacak olanlarını bul.
  v_jersey := coalesce((case when p_slot = 'clothes' then p_item_id else v_student.equipped->>'clothes' end) = any(v_jerseys), false);
  v_pose := case when p_slot = 'pose' then p_item_id else v_student.equipped->>'pose' end;
  v_goal := coalesce(v_pose = any(v_goals), false);
  v_held := coalesce((case when p_slot = 'held' then p_item_id else v_student.equipped->>'held' end) = any(v_held_items), false);
  if p_slot in ('held', 'pose') and v_pose in ('pose_hug', 'pose_shoulder') then
    v_pet := regexp_replace(v_student.equipped->>'pet', '^pet_', '');
    if not exists (select from public.shop_items where slot = 'pet' and id = 'pet_' || v_pet) then
      -- companionOf/availablePoses: atanan kedi kendiliğinden gelmez. 🦫 Kunduz olarak eşleşir.
      v_pet := case v_student.animal
        when '🐶' then 'dog' when '🐰' then 'rabbit' when '🐼' then 'panda'
        when '🦁' then 'lion' when '🐥' then 'chick' when '🦜' then 'parrot'
        when 'cat' then null else v_student.animal end;
    end if;
    v_busy_hands := coalesce(
      (v_pose = 'pose_hug' and v_pet in ('cat', 'dog', 'rabbit', 'panda', 'lion', 'chick', 'capybara'))
      or (v_pose = 'pose_shoulder' and v_pet = 'parrot'), false);
  end if;

  if p_slot = 'held' and v_held then
    if v_jersey then v_clear := array_append(v_clear, 'clothes'); end if;
    if v_goal or v_busy_hands then v_clear := array_append(v_clear, 'pose'); end if;
  elsif p_slot = 'clothes' then
    if v_jersey and v_held then v_clear := array_append(v_clear, 'held'); end if;
  elsif p_slot = 'pose' then
    if v_busy_hands and v_jersey then v_clear := array_append(v_clear, 'clothes'); end if;
    if (v_goal or v_busy_hands) and v_held then v_clear := array_append(v_clear, 'held'); end if;
  end if;
  if v_clear <> array(select part from unnest(p_clear) as requested(part) order by part) then
    raise exception 'BIRLIKTE_GECERSIZ';
  end if;

  foreach v_slot in array v_clear loop
    perform public.equip_item(p_token, v_slot, null);
  end loop;
  perform public.equip_item(p_token, p_slot, p_item_id);
end;
$$;

revoke all on function public.equip_together(text, text, text, text[], jsonb) from public, anon, authenticated;
grant execute on function public.equip_together(text, text, text, text[], jsonb) to anon;

commit;
