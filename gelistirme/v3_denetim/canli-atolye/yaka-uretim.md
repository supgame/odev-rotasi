# Elimde pozundaki üç yaka düzeltmesi

26 Aralık 2026. Üç kıyafet için yerleşik ImageGen ile ayrı düzenleme üretildi. Her düzenleme aynı kıyafetin Elimde pozunu kaynak aldı. Futbol formasının siyah, yelpaze biçimli ikinci yakası düz kumaş ve tek yuvarlak yaka birleşimiyle değişti. Yağmurlukta boynun altında gri astar, kışlık montta fermuara birleşen koyu polar iç yaka kullanıldı.

## Girdi ve istemler

Üç özgün gövde `public/av/held/{football,raincoat,winter_coat}-body.webp`. ImageGen girdileri `.check/necks/{football,raincoat,winter_coat}.png`. Her referans, 512×512 gövdenin `320x170+96+262` kırpımı. Kırpım ve kayıtlı girdi arasındaki ImageMagick AE üçünde de 0. Kontrol için özgün kırpımı `magick public/av/held/football-body.webp -crop 320x170+96+262 +repage .check/tailored/football-reference-input.png` ile yeniden çıkar. Diğer iki dosyada kıyafet adını değiştir.

Yerleşik ImageGen işinde her girdiye aşağıdaki ortak istemin başı ve sonu eklendi. Üç çağrı ayrı çıktı üretti.

> Use case: precise-object-edit. This is an edit target, a registered image patch for a 2D illustrated children's avatar outfit in a holding pose. Copy the exact framing and reference aspect ratio, scale and placement of the full image; no pan, no zoom, no cropping, no shifts.

- **Futbol forması**
  The exact black football jersey with white shoulder stripes. Replace the broad black radial fan-shaped bogus opening just below the peach neck with smoothly continuous charcoal athletic jersey knit, matching the midpoint gray values and soft illustrated cloth on the chest. Remove the lower arc of the fake double rim and the shredded radial pillars. The neck joins the shirt at one shallow natural crew neckline exactly at its existing skin boundary. Preserve the white shoulder stripes and the positions of every landmark.
- **Yağmurluk**
  The exact silvery gray raincoat with folded pointed lapels. Repaint the wedge between the peach neck and the overlapping gray outer collar as one continuous neutral gray raincoat lining with subtle soft shading. Remove its black gaps and vertical dark artifacts. The existing peach neck meets the gray lining at the current boundary; the pointed lapels and first buttons are fixed and must match the source.
- **Kışlık mont**
  The exact charcoal padded zipped winter coat. Replace the uneven nearly black cavity just below and to either side of the peach neck as a shallow dark charcoal fleece inner stand collar, with a softly shaded, continuous natural edge following the existing neck, meeting neatly and centrally at the visible zipper. Keep the zipper, zipper pull, outer raised rolled collar, and coat construction completely in place.

> Preserve the complete existing skin shape and skin color and the outside outlines. Do not add face, head, arms, new clothing, outlines, decorations, strand patterns, scenery or text. Match the original image exactly except the tiny fabric patch under the neck, preserving the illustrated mid-detail costume-rendering style. Leave the current dark flat surround alone.

## Dönüşümü tekrarlama

Çalışma ağacının kökünde, aynı ImageGen PNG'leriyle çalıştır. Şekli korumak için ImageGen çıktısına tek oranlı küçültme uygulandı. Üçünde aynı `+96+261` yerleşimi kullanıldı. Kırpımdaki özgün `y=262` konumundan bir piksel yukarı taşımak, üretimin açık renkli ten piksellerini kumaş tarafının dışında tuttu. Çizilen çokgenler yalnız birleştirme maskeleri. Yaka görüntüsü ImageGen PNG'sinden geliyor. Özgün ten maskesinin pozitif değerleri, dış kontur ve futbol formasının açık omuz çizgileri birleştirmeye kapalı. Özgün alfa geri kopyalanıyor.

Forma kumaş boyası maskesi yamada %95 griye, mont maskesi iç polar parça için %50 griye yumuşak geçiyor. Yağmurluk özgün kumaş maskesini kullanıyor. Maskeler gri RGB olarak saklanıyor. Boyama, gri R kanalını okuyor.

```bash
mkdir -p .check/tailored
input_dir=$HOME/.codex/generated_images/01a2b391-6e37-7401-ac26-0c36296b98f7
cp "$input_dir/exec-07bac8f2-aef7-428b-869e-5e5ff9527109.png" .check/tailored/football-imagegen.png
cp "$input_dir/exec-c5e49d55-f41c-4022-94d9-0eda4337b4b6.png" .check/tailored/raincoat-imagegen.png
cp "$input_dir/exec-a8517381-b0d5-4529-8f2a-69072d3cb29e.png" .check/tailored/winter_coat-imagegen.png

sha256sum -c <<'SHA'
790b9a785b8e41c095e7814370ad8dfd362fa52dfed1e9e2dfd011a17d518dc9  .check/tailored/football-imagegen.png
c1efd1723208b350fe398630f99a2e56dc1fc81bea53b43ad76fd14354f61ecd  .check/tailored/raincoat-imagegen.png
663bfaeac98b4f8f76f2e07c618bb7d691e30c31583da2db05194d41db8c523c  .check/tailored/winter_coat-imagegen.png
SHA
```

Aşağıdaki betiği `.check/tailored/render.sh` konumuna kaydet ve `bash .check/tailored/render.sh` ile çalıştır.

```bash
#!/usr/bin/env bash
set -euo pipefail

base=public/av/held
scratch=.check/tailored
dest=$base/tailored
mkdir -p "$scratch" "$dest"

for name in football raincoat winter_coat; do
  case $name in
    football)
      polygon='97,40 121,22 186,22 213,38 215,54 209,63 203,70 199,81 190,91 179,100 164,104 147,104 130,100 119,94 111,84 104,75 100,66 97,57'
      feather='3x2'
      dye='95%'
      ;;
    raincoat)
      polygon='105,46 113,32 126,25 182,25 198,32 209,46 204,55 188,60 174,66 161,67 155,66 147,68 135,65 116,58 105,55'
      feather='2x1.3'
      dye=''
      ;;
    winter_coat)
      polygon='107,37 125,27 186,26 205,38 205,50 193,59 180,64 166,69 161,75 151,75 146,70 129,64 115,56 105,49'
      feather='2x1.2'
      dye='50%'
      ;;
  esac
  src="$base/$name-body.webp"
  skin="$base/$name-skin-mask.webp"
  cloth="$base/$name-cloth-mask.webp"
  patch="$scratch/$name-registered.png"
  mask="$scratch/$name-compose.png"
  alpha="$scratch/$name-alpha.png"
  skin_protect="$scratch/$name-skin-protect.png"
  edge_protect="$scratch/$name-edge-protect.png"
  out="$dest/$name-body-v1.webp"

  magick "$scratch/$name-imagegen.png" -filter Lanczos -resize 320 "$patch"
  magick "$src" -alpha extract "$alpha"
  magick "$alpha" -threshold 98% -morphology Erode Diamond:1 "$edge_protect"
  magick "$skin" -channel R -separate +channel -threshold 0 -negate "$skin_protect"
  magick -size 320x170 xc:black -fill white -draw "polygon $polygon" -blur "$feather" \
    -gravity NorthWest -background black -splice 96x262+0+0 -extent 512x512 \
    "$edge_protect" -compose Multiply -composite "$skin_protect" -composite -depth 8 "$mask"

  if [[ $name == football ]]; then
    magick "$src" -alpha off -colorspace Gray -fx "(i < 212 || i > 299) && u > 0.29 ? 1 : 0" \
      -morphology Dilate Diamond:1 -negate "$scratch/$name-stripe-protect.png"
    magick "$mask" "$scratch/$name-stripe-protect.png" -compose Multiply -composite -depth 8 "$mask"
  fi

  magick "$patch" -gravity NorthWest -background black -splice 96x261+0+0 -extent 512x512 "$scratch/$name-layer.png"
  magick "$scratch/$name-layer.png" "$mask" -alpha off -compose CopyOpacity -composite "$scratch/$name-layer.png"
  magick "$src" -alpha off "$scratch/$name-layer.png" -compose Over -composite \
    "$alpha" -alpha off -compose CopyOpacity -composite \
    -define webp:lossless=true -define webp:exact=true "$out"

  if [[ -n $dye ]]; then
    magick -size 512x512 "xc:gray($dye)" "$mask" -alpha off -compose CopyOpacity -composite "$scratch/$name-dye.png"
    magick "$cloth" "$scratch/$name-dye.png" -compose Over -composite \
      -define webp:lossless=true -define webp:exact=true "$dest/$name-cloth-mask-v1.webp"
  fi
done
```

## Dosyalar ve piksel doğrulaması

| Kıyafet | Gövde | Kumaş boyası maskesi | Değişen gövde pikseli | Değişen maske pikseli |
| --- | --- | --- | ---: | ---: |
| Futbol | `football-body-v1.webp` | `football-cloth-mask-v1.webp` | 5.313 | 5.669 |
| Yağmurluk | `raincoat-body-v1.webp` | Özgün `raincoat-cloth-mask.webp` | 1.734 | 0 |
| Kışlık mont | `winter_coat-body-v1.webp` | `winter_coat-cloth-mask-v1.webp` | 1.761 | 1.899 |

Sürümlü dosyalar `public/av/held/tailored/` altında. WebP'ler 512×512. Alfa farkı, birleştirme maskesi dışı RGB farkı, ten ve kontur değişikliği, gri olmayan kumaş maskesi pikseli ve formadaki açık çizgi farkı her kontrolde 0. Üretici taslak kontrolünde 4× yaka kırpımları ve `.check/tailored/before-after.png` içindeki üç gövde karşılaştırıldı. Oyuncu görünümü ve bağımsız görsel inceleme ayrı doğrulanır.

Aşağıdaki denetimi `.check/tailored/check.mjs` konumuna kaydet ve `node .check/tailored/check.mjs` ile çalıştır.

```js
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import assert from 'node:assert/strict'

const held = 'public/av/held'
const tailored = held + '/tailored'
const scratch = '.check/tailored'

function rgba(file) {
  const dimensions = execFileSync('magick', ['identify', '-format', '%wx%h', file], { encoding: 'utf8' })
  assert.equal(dimensions, '512x512')
  const bytes = execFileSync('magick', [file, '-depth', '8', 'rgba:-'], { maxBuffer: 2 ** 22 })
  assert.equal(bytes.length, 512 * 512 * 4)
  return bytes
}

for (const name of ['football', 'raincoat', 'winter_coat']) {
  const body = rgba(held + '/' + name + '-body.webp')
  const newBody = rgba(tailored + '/' + name + '-body-v1.webp')
  const skin = rgba(held + '/' + name + '-skin-mask.webp')
  const patch = rgba(scratch + '/' + name + '-compose.png')
  const edge = rgba(scratch + '/' + name + '-edge-protect.png')
  const cloth = rgba(held + '/' + name + '-cloth-mask.webp')
  const clothPath = tailored + '/' + name + '-cloth-mask-v1.webp'
  const newCloth = existsSync(clothPath) ? rgba(clothPath) : cloth
  const result = { body: 0, cloth: 0, alpha: 0, bodyOutside: 0, clothOutside: 0, skin: 0, edge: 0, clothGray: 0, stripe: 0, box: [512, 512, 0, 0] }

  for (let i = 0; i < body.length; i += 4) {
    const bodyDiff = body[i] !== newBody[i] || body[i + 1] !== newBody[i + 1] || body[i + 2] !== newBody[i + 2]
    const clothDiff = cloth[i] !== newCloth[i] || cloth[i + 1] !== newCloth[i + 1] || cloth[i + 2] !== newCloth[i + 2]
    if (body[i + 3] !== newBody[i + 3]) result.alpha++
    if (bodyDiff) {
      if (!patch[i]) result.bodyOutside++
      result.body++
      const x = i / 4 % 512
      const y = Math.floor(i / 4 / 512)
      result.box = [Math.min(result.box[0], x), Math.min(result.box[1], y), Math.max(result.box[2], x), Math.max(result.box[3], y)]
    }
    if (clothDiff) {
      if (!patch[i]) result.clothOutside++
      result.cloth++
    }
    if ((bodyDiff || clothDiff) && skin[i]) result.skin++
    if ((bodyDiff || clothDiff) && !edge[i]) result.edge++
    if (name === "football" && (bodyDiff || clothDiff) && Math.min(body[i], body[i + 1], body[i + 2]) > 128) result.stripe++;
    if (newCloth[i] !== newCloth[i + 1] || newCloth[i] !== newCloth[i + 2] || newCloth[i + 3] !== 255) result.clothGray++
  }

  console.log(name, JSON.stringify(result))
  for (const key of ['alpha', 'bodyOutside', 'clothOutside', 'skin', 'edge', 'clothGray', 'stripe']) {
    assert.equal(result[key], 0, name + ': ' + key)
  }
  assert.ok(result.body, name + ': patch')
}
```
