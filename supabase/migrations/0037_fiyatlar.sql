-- 0037: Dükkân fiyatları, alışverişte onaylanan fiyat ve geçmiş yıldız kesintileri.
begin;

-- Alışveriş RPC'si önce öğrenci satırını kilitler. Geçiş boyunca yeni yazmaları beklet.
lock table public.students in exclusive mode;

alter table public.purchases add column price_paid integer check (price_paid >= 0);
alter table public.shop_items add column legacy_price integer check (legacy_price >= 0);

-- Eski bakiyenin hesabında kullanılan fiyatı katalog değişmeden önce sabitle.
update public.purchases p set price_paid = i.price
from public.shop_items i where p.item_id = i.id;
update public.shop_items set legacy_price = price;

-- Ücretsizken kaydedilmiş, ancak sahiplik satırı bulunmayan takılı eşyaları koru.
-- Bu kayıtlar alışveriş geçmişine yeni bir hareket olarak girmez.
alter table public.purchases disable trigger purchases_activity;
with repriced as (
  update public.shop_items i set price = new_price.price
  from (values
    ('hair_short', 5),
    ('hair_ponytail', 8),
    ('hair_curly', 8),
    ('hair_afro', 8),
    ('hair_straight_long', 8),
    ('hair_bob', 8),
    ('hair_bun', 8),
    ('hair_braids', 8),
    ('hair_side_part', 8),
    ('hair_headscarf', 5),
    ('hair_buzz', 5),
    ('hair_fringe', 8),
    ('hcolor_black', 5),
    ('hcolor_brown', 5),
    ('hcolor_auburn', 5),
    ('hcolor_blonde', 5),
    ('hcolor_golden_blonde', 5),
    ('clothes_hoodie', 10),
    ('ccolor_red', 5),
    ('ccolor_gray', 5),
    ('ccolor_navy', 5),
    ('ccolor_white', 5),
    ('ccolor_black', 5),
    ('fshape_round', 5),
    ('fshape_long', 5),
    ('fshape_square', 5),
    ('fshape_heart', 5),
    ('fshape_wide', 5),
    ('ears_medium', 5),
    ('ears_big', 5),
    ('eyes_dark', 5),
    ('eyes_hazel', 5),
    ('eyes_green', 5),
    ('eyes_blue', 5),
    ('eyes_gray', 5),
    ('cheek_blush', 5),
    ('cheek_freckles', 5),
    ('cheek_both', 5),
    ('cheek_bandaid', 5),
    ('cheek_dirt', 5),
    ('mouth_smile', 5),
    ('mouth_bigsmile', 5),
    ('mouth_smirk', 5),
    ('mouth_surprised', 5),
    ('mouth_tongue', 5),
    ('mouth_grin', 5),
    ('mouth_confident', 5),
    ('nose_button', 5),
    ('nose_wide', 5),
    ('nose_straight', 5),
    ('brow_soft', 5),
    ('brow_straight', 5),
    ('brow_bold', 5),
    ('brow_angled', 5),
    ('brow_thick_flat', 5),
    ('brow_scar', 5),
    ('eshape_round', 5),
    ('eshape_almond', 5),
    ('eshape_gentle', 5),
    ('eshape_sparkle', 5),
    ('eshape_upturned', 5),
    ('eshape_plain', 5),
    ('eshape_plain_almond', 5),
    ('eshape_sharp', 5),
    ('eshape_bold', 5),
    ('eshape_small', 5),
    ('eshape_plain_gentle', 5),
    ('eshape_plain_sparkle', 5),
    ('eshape_plain_upturned', 5),
    ('pose_shoulder', 10),
    ('pose_hug', 10),
    ('pose_peek', 10),
    ('pet_fox', 10),
    ('pet_cat', 10),
    ('pet_dog', 10),
    ('pet_bear', 10),
    ('pet_rabbit', 10),
    ('pet_panda', 10),
    ('pet_frog', 10),
    ('pet_lion', 10),
    ('pet_chick', 10),
    ('pet_pig', 10)
  ) as new_price(item_id, price)
  where i.id = new_price.item_id
  returning i.id, i.slot, i.legacy_price
)
insert into public.purchases (student_id, item_id, price_paid)
select s.id, i.id, 0
from repriced i
join public.students s on s.equipped->>i.slot = i.id
where i.legacy_price = 0
on conflict (student_id, item_id) do nothing;
alter table public.purchases enable trigger purchases_activity;

alter table public.purchases alter column price_paid set not null;

create function odev_private.snapshot_purchase_price()
returns trigger language plpgsql security definer set search_path = pg_catalog as $$
declare
  v_legacy integer;
  v_price integer;
begin
  -- SQL ile eklenen kayıtlar da alışveriş RPC'sinin öğrenci kilidiyle çakışmadan sıralanır.
  perform from public.students s where s.id = new.student_id for key share;
  select i.price, i.legacy_price into v_price, v_legacy from public.shop_items i where i.id = new.item_id for share;
  -- Geçiş kilidini bekleyen eski RPC gövdesi fiyat iletmeden çalışmaya devam edebilir.
  -- Değişen üründe kilit açıldıktan sonra da bu alımı reddet.
  if new.price_paid is null and v_legacy is distinct from v_price then
    raise exception 'FIYAT_DEGISTI';
  end if;
  new.price_paid := v_price;
  return new;
end;
$$;
create trigger purchases_price before insert on public.purchases
for each row execute function odev_private.snapshot_purchase_price();

create or replace function odev_private.balance(p_student_id uuid)
returns bigint language sql stable security definer set search_path = pg_catalog as $$
  select coalesce((select sum(s.stars_earned) from public.submissions s where s.student_id = p_student_id), 0)
       + coalesce((select s.stars_bonus::bigint from public.students s where s.id = p_student_id), 0)
       - coalesce((select sum(p.price_paid) from public.purchases p where p.student_id = p_student_id), 0);
$$;

create function public.buy_item(p_token text, p_item_id text, p_expected_price integer)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare
  v_student public.students;
  v_price integer;
  v_stars bigint;
begin
  v_student := odev_private.lock_student(p_token);
  select i.price into v_price from public.shop_items i where i.id = p_item_id for share;
  if not found then raise exception 'ESYA_YOK'; end if;
  v_stars := odev_private.balance(v_student.id);
  if not exists (select from public.purchases p where p.student_id = v_student.id and p.item_id = p_item_id) then
    if p_expected_price is distinct from v_price then raise exception 'FIYAT_DEGISTI'; end if;
    if v_stars < v_price then raise exception 'YETERSIZ_YILDIZ'; end if;
    insert into public.purchases (student_id, item_id, price_paid) values (v_student.id, p_item_id, v_price);
    v_stars := v_stars - v_price;
  end if;
  return jsonb_build_object('stars', v_stars, 'owned', odev_private.owned(v_student.id));
end;
$$;

-- Eski istemciler eski fiyatla çalışır. Eskiden ücretsiz görünen bir ürünü otomatik alırken yıldız harcayamazlar.
create or replace function public.buy_item(p_token text, p_item_id text)
returns jsonb language sql security definer set search_path = pg_catalog as $$
  select public.buy_item(p_token, p_item_id, (select i.legacy_price from public.shop_items i where i.id = p_item_id));
$$;

revoke all on function odev_private.snapshot_purchase_price(), public.buy_item(text, text, integer),
  public.buy_item(text, text) from public, anon, authenticated;
grant execute on function public.buy_item(text, text, integer), public.buy_item(text, text) to anon;

notify pgrst, 'reload schema';

commit;
