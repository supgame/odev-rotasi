-- scripts/shop-sql.ts çıktısından yalnız Kuromi satırı.
insert into public.shop_items (id, slot, name, price) values
  ('pet_kuromi', 'pet', 'Kuromi', 80)
on conflict (id) do nothing;
