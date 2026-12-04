insert into public.shop_items (id, slot, name, price) values
  ('hair_buzz', 'hair', 'Asker tıraşı', 0),
  ('hair_fringe', 'hair', 'Kâküllü kısa', 0),
  ('hair_quiff', 'hair', 'Kabarık perçem', 10),
  ('hair_mohawk', 'hair', 'İbik', 15),
  ('hair_messy', 'hair', 'Dağınık kısa', 10),
  ('hair_wavy_medium', 'hair', 'Dalgalı orta boy', 10),
  ('hair_pigtails', 'hair', 'İki yandan kuyruk', 10),
  ('hair_half_up', 'hair', 'Yarım topuz', 10),
  ('hair_curly_long', 'hair', 'Uzun kıvırcık', 10)
on conflict (id) do nothing;
