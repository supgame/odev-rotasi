# Çapraz kol avuç çizimi

Solda çocuğun sol avucunun dış başparmağı işaret parmağına değerek sıfırı gösterir. Orta, yüzük ve serçe parmakları yukarıdadır. Sağda çocuğun sağ avucunda dört parmak yukarıdadır ve başparmak dış sağ kenardan avuç içine katlanır.

- `arms-asli.webp` değişiklik öncesi 512×512 saydam çapraz kol katmanı.
- `imagegen-kaynak.png` yerleşik ImageGen’in 1254×1254 saydam kaynak çizimi.
- `uret.py` yeni avuçları 512 tuvale eş oranla örnekler. Sol avucu tuvalde 7 piksel sağa yerleştirir ve bileğin ekindeki geçişi yumuşatır. Dirsekler, çapraz kollar ve manşetlerle birleşim y=354’ten itibaren özgün WebP ile RGBA düzeyinde eşleşir.

Pillow 12.3.0 ve libwebp 1.6.0 ile proje kökünden çalıştır.

```sh
python gelistirme/v3_denetim/canli-atolye/yaka/capraz-el/uret.py --out .check/avuclar/arms-aday.webp --onizleme
```

Komut 512 ve 260 piksel karşılaştırmaları da üretir. Kaynak tuval ölçüsünü, halka merkezinin tam saydamlığını ve ekin altındaki RGBA eşliğini denetler. Bu ortamda yeniden üretilen WebP’nin SHA-256 değeri `2efbfaff664c631063825ecdae24256531c473b20cc8df31b2460428d658428f` olarak doğrulandı.

## ImageGen istemi

> Edit the attached transparent 512x512 cartoon sprite. Only the two raised hands need redrawing. Garment-free neutral grayscale crossed arms layer of an original child avatar. No face, body, clothing, writing, or background fill. Preserve the existing exact X shape below the wrist, thickness, grayscale, and placement everywhere from y=350 downward. Preserve topmost finger height around y=236, wrist locations near x=154 and x=348 at y=352, and all transparent canvas padding. Screen LEFT is the child's anatomical LEFT palm seen from the front. Correct the current reversed anatomy: its thumb starts on the OUTER SCREEN-LEFT edge of the palm and folds inward to meet the index finger, forming a clearly open circular hole through thumb and index together, on the LEFT of the other fingers. Its middle/ring/pinky rise above/right of this circular hole, visibly three raised fingers. Screen RIGHT is the child's anatomical RIGHT palm seen from the front. Four fingers point upward, with the index finger on the far SCREEN-RIGHT side and the little finger on the screen-left side; thumb is rooted on the OUTER SCREEN-RIGHT edge of the palm, folded diagonally INWARD across the visible palm, making four extended fingers and clearly showing tucked thumb by an internal crease. Natural hand anatomy, 5 digits total per hand, strong clean readable silhouette, transparent pixel hole in the first hand, no nail beds on raised fingers. Match clean soft charcoal outline, light gray skin and understated existing 2D cel shading. Preserve wrist connections meticulously. Keep square format and the same absolute positions relative to the reference canvas. True transparent alpha including every gap between fingers.
