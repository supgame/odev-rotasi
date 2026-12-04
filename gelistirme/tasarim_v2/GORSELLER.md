# Baskı atlası görselleri

16 görsel, yerleşik ImageGen’de ayrı çağrılarla üretildi. Ham PNG’ler `ham/`, işlenmiş WebP’ler `public/ui/` dizininde. [Kontakt sayfası](kontakt.png) her görseli 64 ve 144 pikselde gösterir.

Şeffaf görsellerde düşük opaklıklı kenar parazitleri temizlendi ve alfa sınırının çevresinde 8 kaynak pikseli bırakılarak kırpıldı. WebP kalite değeri 88. Kâğıt dokusu 512 × 512 piksel, kalite 82. Kenarlar yumuşatıldı ve 2 × 2 tekrarda birleşimler görsel olarak kontrol edildi.

## Dosyalar ve istemler

| Dosya adı | WebP boyutu (px) | Ortak isteme eklenen konu |
| --- | ---: | --- |
| `star` | 256 × 233 | Ayrı istem aşağıda. |
| `chest` | 256 × 205 | A closed small wooden treasure chest, tomato-red wood, sunflower-yellow metal bands, and a dark keyhole. Compact rounded lid and front with slight perspective. |
| `chest_open` | 230 × 256 | Ayrı istem aşağıda. |
| `bag` | 212 × 256 | A pink shopping tote bag with a little star tag. |
| `lock` | 209 × 256 | A chunky padlock with a sunflower-yellow body and a teal shackle. |
| `flag` | 193 × 256 | One small triangular tomato-red flag on a pole planted in a tiny teal grassy mound. The grass is part of the cutout. |
| `trophy` | 256 × 235 | One small sunflower-yellow trophy cup with a pink ribbon. |
| `map` | 256 × 159 | One folded paper map in teal and sunflower yellow, with a dotted route and a tomato-red X marking the destination. The X is a simple map symbol, the only marking besides the route. |
| `pencil` | 256 × 71 | One sunflower-yellow school pencil with a pink eraser, tilted slightly diagonally. |
| `compass` | 308 × 320 | Ayrı istem aşağıda. |
| `mountain` | 320 × 162 | Ayrı istem aşağıda. |
| `tree` | 231 × 320 | One round lollipop-shaped tree with a teal crown and a sunflower-yellow ochre trunk. |
| `school` | 320 × 274 | One tiny village schoolhouse with a tomato-red roof and one little flag on its roof. |
| `bridge` | 320 × 174 | One small arched stone bridge over a short visible blue-teal stream. The stream is a tightly bounded part of the cutout. |
| `blob` | 512 × 415 | One pale sunflower-yellow organic blob for an avatar backdrop, a softly rounded irregular puddle silhouette, roughly circular and a little wider than tall. No outline or internal drawing. Fine riso grain inside the shape. |
| `paper` | 512 × 512 | Ayrı istem aşağıda. |

### Ortak istem

> Use case: illustration-story. Create one isolated UI illustration for a children's atlas, a warm, quirky indie picture book printed in risograph. Flat spot ink only, with visible fine riso grain and stippling inside the color fills and a slight 2–4 pixel color-layer misregistration. Confident, slightly wobbly medium-weight hand-drawn deep ink #23243A linework unless specified otherwise. Palette restricted to sunflower yellow #F4B41A, tomato red #EE5A3C, teal #17808A, fluorescent pink #F38DB5, deep ink #23243A, and paper white. Centered, front-ish view, generous padding, actual transparent RGBA background. No checkerboard, background color, drop shadow, gradients, 3D, glossy highlights, text, letters, numbers, logos, or ground plane unless specified.

### Ayrı istemler

#### `star`

> Create a single simple five-point reward star for a children's risograph atlas. Chubby silhouette, rounded tips, flat sunflower yellow #F4B41A fill with fine stipple, and a fluorescent pink #F38DB5 underprint visible as a slim misregistered sliver on the lower right. Medium slightly wobbly hand-drawn deep ink #23243A outline. Put one small deep-ink highlight dash inside the top tip. The rest of the interior is uninterrupted yellow grain. Strictly inanimate geometric star: absolutely no face, eyes, mouth, cheeks, character features, or interior ornaments. Make the star readable at 24 pixels. Isolate and center with generous clear padding around it, in actual transparent RGBA. No shadow, gradients, background, checkerboard, 3D, text, or other objects.

#### `chest_open`

> Using the attached closed treasure chest as the design reference, make its open state for this children's risograph atlas. Keep the same compact base, near-frontal three-quarter angle, tomato-red wood #EE5A3C, rounded sunflower-yellow #F4B41A metal bands, hardware and front keyhole. Show the lid raised on its rear hinge, with a few small yellow stars and sparkles popping out. Draw with the reference's slightly wobbly medium-weight deep ink #23243A, flat spot inks, fine riso stipple, and subtle misregistration. Center the complete asset with clear padding on all sides and true transparent RGBA around and between the floating stars. No ground plane, drop shadow, lettering, gradient, rendering gloss, or added objects.

Referans görsel olarak `ham/chest.png` kullanıldı.

#### `mountain`

> Create a single small two-peaked teal mountain pictogram for an indie children's atlas. One continuous silhouette with exactly two peaks, one slightly higher, and paper-white snow caps. Use flat teal #17808A spot ink with fine risograph stippling and a small offset, plus confident slightly wobbly medium-weight deep ink #23243A lines. A simple geographic feature, with no face, eyes, smile, cheeks, rays, accent marks, plants, sky, ground plane, or anything around it. Center the entire object with generous padding on true transparent RGBA. No shadow, checkerboard, letters, numbers, gradient, 3D, or glow.

#### `compass`

> Create a single decorative eight-point compass rose for an indie children's risograph atlas. Exactly eight points, four larger cardinal points alternating with four smaller diagonal points, in tomato red #EE5A3C and teal #17808A only, with slightly wobbly medium-weight deep ink #23243A outlines. Warm handcrafted atlas geometry, front-on, with fine stipple inside flat spot-ink fills and subtle misregistration at the contours. Use no yellow, pink, compass ring, lettering, other symbols, shadows, checkerboard, gradients, or 3D. Center the rose with generous padding on a true transparent RGBA background.

#### `paper`

> Generate an edge-to-edge opaque square repeating paper texture for a children's risograph atlas interface. Warm off-white paper #F3EADB with very subtle fine fibers and faint tiny riso speckles, uniformly low contrast for perfectly readable text on top. Seamless and tileable on all four edges with no visible seam. Flat and evenly lit. No borders, objects, folds, shadows, gradients, stains, or text.
