-- Erkeksi yüz seçeneklerini kataloğa ekle. Mevcut alımlar ve seçimler korunur.
insert into public.shop_items (id, slot, name, price) values
  ('eshape_sharp', 'eshape', 'Keskin göz', 0),
  ('eshape_bold', 'eshape', 'Cesur göz', 0),
  ('eshape_small', 'eshape', 'Küçük gülen göz', 0),
  ('eshape_plain_gentle', 'eshape', 'Sade yumuşak göz', 0),
  ('eshape_plain_sparkle', 'eshape', 'Sade iri göz', 0),
  ('eshape_plain_upturned', 'eshape', 'Sade çekik göz', 0),
  ('brow_angled', 'brow', 'Kararlı kaş', 0),
  ('brow_thick_flat', 'brow', 'Gür düz kaş', 0),
  ('brow_scar', 'brow', 'Çizikli kaş', 0),
  ('mouth_grin', 'mouth', 'Yan sırıtış', 0),
  ('mouth_confident', 'mouth', 'Kendinden emin', 0),
  ('cheek_bandaid', 'cheek', 'Yara bandı', 0),
  ('cheek_dirt', 'cheek', 'Toz lekesi', 0)
on conflict (id) do nothing;
