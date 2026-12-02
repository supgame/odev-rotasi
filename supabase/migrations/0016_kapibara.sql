-- scripts/shop-sql.ts çıktısından yalnız yeni Kapibara satırı.
insert into public.shop_items (id, slot, name, price) values
  ('pet_capybara', 'pet', 'Kapibara', 80)
on conflict (id) do nothing;
