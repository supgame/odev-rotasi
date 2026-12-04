insert into public.shop_items (id, slot, name, price) values
  ('clothes_knit_sweater', 'clothes', 'Örgü kazak', 20),
  ('clothes_denim_jacket', 'clothes', 'Kot ceket', 30),
  ('clothes_plaid_shirt', 'clothes', 'Kareli gömlek', 20),
  ('clothes_pajama', 'clothes', 'Yıldızlı pijama', 15),
  ('clothes_raincoat', 'clothes', 'Yağmurluk', 25),
  ('clothes_dress', 'clothes', 'Fırfır yakalı elbise', 25),
  ('clothes_vest', 'clothes', 'Yelek ve gömlek', 25),
  ('clothes_firefighter', 'clothes', 'İtfaiyeci ceketi', 50),
  ('clothes_chef', 'clothes', 'Aşçı ceketi', 40),
  ('clothes_pirate', 'clothes', 'Korsan kıyafeti', 45),
  ('clothes_princess', 'clothes', 'Prenses elbisesi', 55)
on conflict (id) do nothing;
