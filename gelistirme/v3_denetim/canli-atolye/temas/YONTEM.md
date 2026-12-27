# Temas pozundaki tişört eteği

`orijinal.webp`, alçak el temas pozunun düzeltme öncesi gövde katmanıdır. `imagegen.png`, bu poza özel üretilen saydam 1254 × 1254 ImageGen çıktısıdır. Birleştirme, 512 × 512 kayıpsız WebP katmanı üretir.

Birleştirme aracı ImageMagick ile ham çıktıyı orantılı olarak 512 × 512 boyutuna getirir. Alt kumaş dokusunu tişört ve ten maskelerine göre karıştırır. Üst geçişi 438–478 satırlarına yedirir, kumaşın yan kenarlarını korumak için 2 piksellik tampon ve yumuşak geçiş kullanır. Kaynakla tonu eşlemek için yeni parçanın RGB kanallarına −5 düzeltmesi uygular ve kaynak alfayı kopyalar. WebP çıktısını çözerek tüm RGBA değerlerini doğrular.

Proje kökünde Node.js ve ImageMagick 7 ile aşağıdaki komutları çalıştırın. `cmp` 512 × 512 katmanın tüm RGBA baytlarını karşılaştırır. `--comparison` görsel karşılaştırmayı isteğe bağlı olarak üretir. Varsayılan maske dizini `public/av/pose/reach/` yoludur. Başka bir üretim dizini için `--mask-dir` kullanılabilir.

```sh
mkdir -p .check
scratch=$(mktemp -d .check/temas.XXXXXX)
body=public/av/pose/reach/reach-low-tshirt-body.webp
node gelistirme/v3_denetim/canli-atolye/temas/birlestir.mjs \
  --output "$scratch/alt.webp" --comparison "$scratch/once-sonra.png"
magick "$scratch/alt.webp" -depth 8 "rgba:$scratch/yeni.rgba"
magick "$body" -depth 8 "rgba:$scratch/teslim.rgba"
cmp "$scratch/yeni.rgba" "$scratch/teslim.rgba"
```

Normal üretimde `gelistirme/kol_duzelt/uret.py`, alçak temas tişörtünün ten ve kumaş maskelerini yazdıktan sonra bu aracı çağırır. Kaynak kopya ve ImageGen çıktısı bu dizinden okunur.

Düzeltme öncesine göre 9.767 iç kumaş pikselinin RGB değeri değişti. En yüksek kanal farkı 28/255. Alfa ve çalışma alanı dışındaki tüm kanallar aynıdır. 4112 numaralı denetim hücresinin 320 × 320 sahnesindeki ilk ölçümde 2.806 pikselin RGB değeri değişti. Fark x71–167 ve y281–316 içinde kaldı, alfa farkı sıfırdı.

## ImageGen istemi

```text
Use case: precise-object-edit. Repair the lower torso of this exact grayscale 2D cartoon T-shirt avatar sprite for the low-reaching pose. Image 1 is the edit target. Maintain square framing exactly, with the neckline about 58% down, left sleeve about x22%, extended right hand near x87%, and shirt continuing beyond the very bottom canvas edge. Match the original shading, cotton, linework, torso width, and silhouette. Change the fabric only in the bottom 14% of the canvas, inside the torso between x32% and x66%, where it contains an erroneous abrupt horizontal seam with smeared vertical lines underneath. Replace this defective lower area by continuing the natural broad soft diagonal curved shading and subtle gray cotton folds down to and beyond the bottom canvas edge. The torso across the final 5% of the image stays FULL WIDTH and continues off-canvas, including both vertical sides. No actual visible hem or waistband, no dark horizontal seam, no vertical smearing, no accents, no new artwork elsewhere. Preserve upper shirt, pose, neck, cropped left arm and extended right fingertips exactly. Transparent surrounding canvas.
```
