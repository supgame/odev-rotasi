-- 0023: Takım formaları (Kıyafet) ve gol sevinci pozları (Poz). Tekrar çalıştırılabilir.
-- Kaynak: src/avatar/goal.ts (ad ve fiyat gelistirme/gol-sevinci/formalar/uret.py F ile aynı; scripts/futbol-test.mjs denetler).
-- Yalnız ekler/günceller: başka eşyaya, alımlara ve takılı eşyalara dokunmaz. Yuvalar (clothes, pose) zaten geçerli.
insert into public.shop_items (id, slot, name, price) values
  ('clothes_jersey_icardi', 'clothes', 'ICARDI 9 · Galatasaray 23/24', 35),
  ('clothes_jersey_yildiz', 'clothes', 'YILDIZ 10 · Juventus 24/25', 35),
  ('clothes_jersey_yamal', 'clothes', 'LAMINE YAMAL 19 · Barcelona 24/25', 40),
  ('clothes_jersey_trossard', 'clothes', 'TROSSARD 19 · Arsenal 23/24', 30),
  ('clothes_jersey_messi', 'clothes', 'MESSI 10 · Barcelona 11/12', 45),
  ('clothes_jersey_ronaldo', 'clothes', 'RONALDO 7 · Real Madrid 16/17', 45),
  ('clothes_jersey_neymar', 'clothes', 'NEYMAR JR 11 · Barcelona 14/15', 40),
  ('clothes_jersey_mbappe', 'clothes', 'MBAPPÉ 7 · Paris Saint-Germain 20/21', 40),
  ('pose_goal_icardi', 'pose', 'Icardi gol sevinci', 10),
  ('pose_goal_yildiz', 'pose', 'Kenan Yıldız gol sevinci', 15),
  ('pose_goal_yamal', 'pose', 'Lamine Yamal gol sevinci', 15),
  ('pose_goal_trossard', 'pose', 'Trossard gol sevinci', 10)
on conflict (id) do update set slot = excluded.slot, name = excluded.name, price = excluded.price;
