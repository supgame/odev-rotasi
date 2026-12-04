# Ödev Rotası yeni arayüz görselleri ("Baskı atlası")

Site yeni bir görsel kimliğe geçiyor: sıcak kâğıt zemin üstünde, iki-üç renk risograf baskısıyla basılmış bir çocuk atlası/rota defteri. Senden yalnız arayüz görselleri istiyorum; koda (src/) DOKUNMA. Tarayıcı açma, commit atma.

## Ortak stil (hepsinde aynı olsun, set tutarlı dursun)
Risograph print illustration for a children's atlas. Flat spot-ink colors only, no gradients, no 3D, no glossy highlights. Visible fine riso grain / stipple texture inside the color fills, slight misregistration (a color layer shifted 2-4 px from the ink line so a sliver of paper or the other color peeks out). Linework: confident, slightly wobbly hand-drawn deep ink line (#23243A), medium weight, not a thick cartoon outline. Inks limited to: sunflower yellow #F4B41A, tomato red #EE5A3C, teal #17808A, fluorescent pink #F38DB5, plus ink #23243A and paper white. Warm, charming, a bit quirky; like an indie picture book, not a mobile game, not clipart, not vector-stock. Single object, centered, front-ish view, generous padding. Transparent background (true alpha), no text, no letters, no numbers, no logos, no drop shadow, no ground plane unless stated.

## Liste (her biri ayrı built-in image_gen çağrısı)
| dosya | ne |
|---|---|
| star | chubby five-point star with rounded tips, yellow fill, pink layer misregistered peeking out at lower right, small ink highlight dash. Ana ödül ikonu, 24-60 px'de de okunmalı: sade. |
| chest | closed small wooden treasure chest, tomato red wood with yellow metal bands and a keyhole |
| chest_open | the same chest open, a few yellow stars and sparkles popping out |
| bag | a pink shopping tote bag with a little star tag (dükkân ikonu) |
| lock | a chunky padlock, yellow body teal shackle |
| flag | small triangular tomato flag on a pole stuck in a tiny teal grassy mound (rota başlangıcı) |
| trophy | small yellow trophy cup with pink ribbon |
| map | folded paper map with dotted route line and a red X, teal and yellow |
| pencil | yellow school pencil, pink eraser, slight diagonal |
| compass | decorative compass rose, teal and tomato, 8 points (atlas köşe süsü) |
| mountain | a small two-peaked mountain with snow cap, teal (rota kenar süsü) |
| tree | a round lollipop tree, teal crown, yellow-brown trunk |
| school | a tiny village school house with a little flag on roof, tomato roof |
| bridge | a small arched stone bridge over a blue stream |
| blob | an organic soft blob shape (rounded irregular puddle shape, roughly circular, wider than tall) printed in pale sunflower yellow with riso grain, no line, as an avatar backdrop |
| paper | SEAMLESS tileable texture (not transparent): warm off-white paper #F3EADB with very subtle fiber and faint riso speckles, low contrast so text on top stays perfectly readable. Must tile without visible seams. |

## Çıktı
- Ham PNG'ler: `gelistirme/tasarim_v2/ham/<dosya>.png`
- İşlenmiş: `public/ui/<dosya>.webp`. Şeffaf olanları alfa sınırına kırp (8 px pay bırak), uzun kenarı 256 px'e ölçekle (mountain, tree, school, bridge, compass: 320 px; blob: 512 px), WebP kalite 88, alfa korunsun. paper: 512x512 tile, kenar dikişini kontrol et (gerekirse offset ile ortadan düzelt), WebP kalite 82.
- Python için `gelistirme/.venv/bin/python` (Pillow var).
- Arka plan gerçekten şeffaf değilse (beyaz/dama tahtası gelmişse) temizle; temizleyemiyorsan tekrar üret.
- Bitince `gelistirme/tasarim_v2/kontakt.png` (hepsini kâğıt renginde zemin üstünde yan yana, 64 px ve büyük boy) ve kısa `gelistirme/tasarim_v2/GORSELLER.md` (dosya, boyut, kullanılan istem) yaz, sonra `gelistirme/tasarim_v2/gorseller.bitti` dosyasını oluştur.
