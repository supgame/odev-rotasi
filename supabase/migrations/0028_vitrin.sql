-- 0028: Yeni vitrin ürünleri. Kayıtlı fiyatları ve alımları korur.
insert into public.shop_items (id, slot, name, price) values
  ('held_camera', 'held', 'Fotoğraf makinesi', 25),
  ('held_basketball', 'held', 'Basketbol topu', 15),
  ('held_plant', 'held', 'Minik filiz', 18),
  ('held_gift', 'held', 'Sürpriz kutu', 20),
  ('held_boat', 'held', 'Yelkenli', 22),
  ('hat_frog', 'hat', 'Kurbağa şapkası', 30),
  ('hat_tophat', 'hat', 'Sihirbaz silindiri', 35),
  ('hat_dino', 'hat', 'Dinozor şapkası', 35),
  ('hat_propeller', 'hat', 'Pervaneli şapka', 30),
  ('hat_unicorn', 'hat', 'Tek boynuzlu at tacı', 35),
  ('glasses_amber_hex', 'glasses', 'Bal rengi altıgen gözlük', 20),
  ('glasses_reef_sport', 'glasses', 'Turkuaz spor gözlüğü', 25),
  ('glasses_berry_wing', 'glasses', 'Böğürtlen kanat gözlük', 25),
  ('clothes_rally', 'clothes', 'Ralli ceketi', 15),
  ('clothes_daisy', 'clothes', 'Papatyalı elbise', 15),
  ('clothes_cosmos', 'clothes', 'Gezegen kapüşonlusu', 20)
on conflict (id) do nothing;
