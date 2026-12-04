# Avatar kataloğu

## Faz 1 · Ten ve saç

Pilotun ham kel portresi ve hizalama işlevi temel alındı. Kısa düz saç ve at kuyruğu pilotun yerleşik ImageGen çizimlerinden, diğer stiller bu fazdaki ImageGen düzenlemelerinden geliyor. Yeni ham PNG'ler `kaynak/imagegen/` altında. Ana kopyalar ve maskeleri 1024 × 1024, katalog katmanları ve maskeleri 512 × 512. Katalogdaki beş doğal ten ücretsiz. Saç paletindeki ilk altı renk ücretsiz.

### Katman ve şapka uyumu

- Yeni portre düzenlemeleri iki göz ve ağızdan hizalandı. Saç ve kumaşı turkuaz çizdirmek portreye dokunmadan ayıklamayı sağladı. Kod yalnız görüntüdeki mevcut pikselleri hizalar, ayıklar ve griye çevirir. İlk ayıklamadaki alt sınır uzun saçları ve örgüleri kestiği için kaldırıldı. Kumaş ve saçta kullanılan mavi tonları, tişörtün nötr piksellerinden renk farkıyla ayrılıyor.
- Ten maskesinde gözler, tişört ve koyu çizgiler korunur. Saç ve kumaş maskelerinde en koyu çizgilere daha az boya uygulanır. `ref` her WebP katmanının kodlama sonrasındaki parlaklığından, yayımlanan maske ile ağırlıklandırılarak hesaplanır.
- Ortak şapka referansı pilotun önden beyzbol şapkasıdır. 1024 px kanvasta kapladığı kutu `x=285–738, y=95–370`, orta eksen `x=512`. Faz 2'de yeni şapkaların oturuşunu bu referansın alın ve şakak temasına göre hizala. Maskede siperin alt çizgisinden yukarı doğru 9 px bindirme payı vardır. Hacimli saçların ve başörtüsünün üst bölümü şapkanın altında daralır, alt bölümleri şapkanın altında görünür kalır. At kuyruğu her iki durumda başın arkasında aynı konumu korur.
- Önizleme yayımlanan WebP katmanlarından ve uyum kontrolü için pilotun mevcut şapka ve gözlüğünden oluşturulur. On dört stil açık ve koyu tende şapkalı ve şapkasız, gözlüklü ve gözlüksüz olarak 112 bileşimde gösterilir. Bileşimlerin 96 px satırları da bulunur.

### Yeniden üretim

Depo kökünden ve mevcut pilot kaynaklarıyla çalıştırın. Yalnız WebP'leri yenilemek için ikinci komut yeterlidir. İlk komut, mevcut ham ImageGen PNG'lerini ayıklayıp hizalanmış ana kopyaları yeniden üretir. Son komut Noto Sans yazı tipini kullanır.

```sh
gelistirme/.venv/bin/python -B gelistirme/avatar_uretim/katmanlari_hazirla.py
gelistirme/.venv/bin/python -B gelistirme/avatar_uretim/paketle.py
gelistirme/.venv/bin/python -B gelistirme/avatar_uretim/onizle_faz1.py
```

### ImageGen istemleri

Yerleşik ImageGen ile her yeni stil için bir düzenleme istendi. `transparent_background=true`. İlk görsel pilotun `kaynak/imagegen/base.png` portresi, ikinci görsel stil referansı `kaynak/pet_fox_imagegen.png`. Yeniden üretim için aşağıdaki kalıpta `{style}` alanına ilgili satırı yerleştirin. Pilot portresi, kısa düz saç ve at kuyruğunun üretim istemleri `../pilot_avatar/NOTLAR.md` içinde.

> Use case: precise-object-edit. Make a layered paper-doll source 2D sprite. Image 1 is the edit target. Image 2 fox is a line/shading style reference only. Change ONLY the hairstyle, adding {style}. Absolutely keep the child's facial anatomy, forehead width, eyes, ears, placement, skin, shirt, size, straight-on angle and framing pixel-matched to Image 1. Keep the same square composition. Match clean tapered contours and broad warm cel-painted highlights. For extraction use distinctive saturated cool BLUE-TEAL (deep petrol blue, cyan-teal highlights, and dark saturated navy outline) for EVERY hair pixel including shadows and edges. Keep eyebrows and both eyes clear. Cover the bald crown all the way from temple to temple with hair. Background truly transparent, no objects, logos or text.

| PNG | `{style}` |
| --- | --- |
| curly.png | a low rounded short haircut with six clearly defined soft ringlet locks across the crown and subtle short sideburns |
| afro.png | a broad rounded full afro with clustered textured curls, a clearly defined close forehead hairline and overhang at the sides, the ears substantially visible |
| straight_long.png | center-parted long silky straight hair, with two continuous obvious wide locks coming forward along both sides of the face and over the shirt below the shoulders, clean vertical strands and blunt ends |
| bob.png | a straight blunt shoulder-length bob with a soft side part, clearly visible ends at the shoulders, curving inward |
| bun.png | a smooth brushed-back hairstyle with a distinguishable compact round high bun centered at the top; the front hair must form a smooth clean arc across the entire forehead |
| braids.png | two thick clearly braided sections hanging down in front over the shoulders with three to five readable interweaves, neat center part, and small blue-teal ties |
| space_buns.png | two small distinct round high side buns at the upper corners with a smooth center-parted front underneath, mirror balanced |
| wavy_long.png | center-parted long hair with distinct broad loose S-shaped waves on both sides, both locks hanging forward beyond the shoulders |
| bangs_long.png | long hair reaching the shoulders at both sides with a clear broad gently rounded horizontal fringe of bangs across the upper forehead and fully above the eyebrows |
| spiky.png | short low spiky hair, with six or seven sharp lifted pointed tips above the crown and close sides, clearly distinct airy spikes, covering the scalp |
| side_part.png | a classic trim neat side-parted school hairstyle, smooth wide slicked-over locks and a thin distinct part above the forehead, tidy tapered sideburns |
| headscarf.png | one fitted modest soft fabric headscarf wrapped over the crown and covering both ears, all hair and neck, with clearly visible modest folds, an oval opening that preserves the whole face and eyebrows, and a short neat wrap ending on the upper shoulders; the entire cloth must use the specified saturated cool BLUE-TEAL colors |

İlk başörtüsünün dış kenarı pilotun kulaklarını örtecek genişlikte değildi. Bu nedenle tek ek ImageGen çağrısıyla `headscarf_v2.png` üretildi ve katalogda bu görsel kullanıldı. İkinci düzenlemenin kumaş kenarı, kulak hizasında gerek duyulan yerlerde mevcut pikseller yeniden örneklenerek alnı ve yüz açıklığını koruyacak biçimde ayarlandı.

> Use case: precise-object-edit. Image 1 is the precise edit target; image 2 fox provides line and painted shading style only. Add ONLY a cobalt/teal blue soft modest headscarf, worn over the whole head and over the ears and neck. Keep the original exact pixel-matched size, head, face landmarks, shirt, body, frontal angle and square framing. It is essential that the scarf is generously draped like a slightly padded fabric layer directly IN FRONT OF both original ears, and EXTENDS AT LEAST 20 PX BEYOND THE ENTIRE OUTER SILHOUETTE OF BOTH EARS on all sides. On the 1254 square the existing ears reach x=315 and x=939 from y=550 to y=715, so scarf fabric completely wraps this whole area and reaches at least x=288 on the left and x=966 on the right at ear height. Do not erase or tuck the reference ears back behind a narrow scarf, physically put wide cloth over them. Preserve the oval cheek opening, eyebrows and full eyes at the original placement. Wrap softly across the neck, ending on the upper shoulders. For extraction use saturated cool BLUE-TEAL including dark navy outline for every cloth pixel, distinct from the warm skin and neutral purple shirt. Match tapered ink and painted cel shading of references. Transparent RGBA background, no words, logos or extra items.

## Faz 2 · Şapkalar ve gözlükler

Faz 2, 11 şapka ve 7 gözlük çiziminden 30 şapka ve 16 gözlük seçeneği ekler. Beyzbol şapkası ve yuvarlak gözlük için pilotun hizalanmış ImageGen çizimleri kullanıldı. Yeni ham PNG'ler `kaynak/imagegen/faz2/` altında. Şapka ve gözlüklerin ortak 1024 px ana kopyaları sırasıyla `kaynak/hat/` ve `kaynak/glasses/` altında.

- Şapkaların alın kenarı pilot siperine, gözlükler pilot çerçevesinin göz açıklığına göre hizalandı. Sihirbaz şapkası, korsan şapkası, altın taç ve ayı kulaklı taç, kenarlarından saçlı deri görünmeyecek biçimde yüksekliğine ölçeklendi. Pilot başlığının gözlüğü alnında kalır, ayrı gözlük katmanı göz hizasına oturur.
- Aynı eşyanın renk seçenekleri tek WebP katmanı, kayıpsız maske ve parlaklık referansını paylaşır. Koyu konturlara düşük maske verildi. Sihirbaz şapkasının yıldızları, kovboy şapkasının kemeri, gözlük menteşeleri ve güneş gözlüğünün camları kaynak rengini korur. Korsan şapkası, altın taç, pilot başlığı ve korsan bandı sabit renklidir.
- Kontakt kağıdında açık ve koyu ten, kısa saç ve başörtüsüyle denenir. Şapkalar gözlüklü ve gözlüksüz, gözlükler şapkalı ve şapkasız gösterilir. Her çizimin 96 px örnekleri renk seçeneklerini de gösterir.

### Yeniden üretim

Depo kökünden çalıştırın. Ham çizimlerin hizasını yeniden almak için ilk komutu çalıştırın. İkinci komut yalnız Faz 2 WebP'lerini paketler ve manifestteki `hat` ile `glasses` bölümlerini günceller. Faz belirtmeden paketleme, mevcut Faz 1 ve Faz 2 ana kopyalarını birlikte kullanır.

```sh
gelistirme/.venv/bin/python -B gelistirme/avatar_uretim/faz2_katmanlari_hazirla.py
gelistirme/.venv/bin/python -B gelistirme/avatar_uretim/paketle.py --phase 2
gelistirme/.venv/bin/python -B gelistirme/avatar_uretim/onizle_faz2.py
```

### ImageGen istemleri

Yeni çizimler yerleşik ImageGen ile, `transparent_background=true` kullanılarak tek tek istendi. İlk referans pilotun `kaynak/base_skin1.png` portresi, ikinci referans şapka için `hat_cap.png` ve gözlük için `glasses_round.png`, üçüncü referans `pet_fox_imagegen.png`. Yeniden üretim kalıbında `{kind}` yerine `headwear` veya `eyewear`, `{subject}` yerine tablodaki eşya, `{fit}` yerine ilgili hizalama cümlesi kullanılır. Pilotun iki özgün istemi `../pilot_avatar/NOTLAR.md` içinde.

> Use case: stylized-concept. Create a single isolated {kind} accessory layer for the supplied original child avatar. Subject: {subject}. Image 1 is the avatar geometry reference; Image 2 is the accessory viewpoint and scale reference; Image 3 is the contour and cel-painted style reference. Deliver only the requested accessory on genuine transparent RGBA, like a removed paper-doll wardrobe layer. No child, head, hair, skin, face, hands, display stand, ground, drop shadow, background, writing or logos. Strict straight-on front-facing orthographic view, level and centered, meant to be worn by the child in image 1. Clean rich tapered outlines, broad painted 2D cel shading and smooth well-defined silhouette matching image 3. Leave generous fully transparent margins. {fit}

- `headwear` için `{fit}` cümlesi
  > The lower main front edge must be low enough to cover the upper scalp down to the pilot cap line in image 2, with a smooth broad brow contact approximately as wide as the cap. Leave the eyebrow area and face opening entirely clear.
- `eyewear` için `{fit}` cümlesi
  > Scale both lens centers to roughly 46% of frame width apart like the sample, bridge on center line, and no perspective.

| PNG | `{subject}` |
| --- | --- |
| pom.png | a cozy knitted beanie with a single fluffy pom-pom, broad folded ribbed cuff; use blue and teal fabric throughout |
| earflap.png | a winter trapper beanie with subtle knitted ribbing and soft rounded matching blue ear flaps on each side of the face opening, flaps short and broad with no dangling cords; all deep blue and teal |
| cat.png | a cat-ear beanie with two distinct soft triangular fabric peaks, smooth close-knit blue fabric and a wide folded cuff; blue and teal fabric throughout |
| bucket.png | a soft bucket hat with a low domed crown and continuous wide downward sloping brim, clearly readable as a bucket hat in a direct front view; blue teal canvas throughout |
| cowboy.png | a Western cowboy hat with a broad curved upturned brim, pinched crown, and simple unlettered dark contrasting band; hat fabric petrol-blue teal |
| wizard.png | a whimsical tall softly bent pointed wizard hat, with a wide rounded brim, teal blue fabric with several crisp warm gold five-point stars and dark trim, no other symbols |
| pirate.png | a dark charcoal-brown pirate tricorn, a broad deep curved central brow line, pointed side corners, aged warm gold stitching and one tiny centered white skull emblem, no lettering |
| crown.png | a gleaming warm gold royal crown with five readable peaks, golden lower brow band and three small ruby and jade cabochons, solid gold plate and scalloped peaks, no floating detail |
| pilot.png | a vintage warm brown leather aviator helmet with goggles resting high on the forehead above the brows, amber lightly reflective lenses and small rounded ear flaps along the sides; entirely open face, mature design for a cute kids avatar |
| bear.png | a broad curved soft blue teddy bear ear headband with two blue round teddy ears attached, one at each upper corner; a substantial arched padded blue fabric band follows the full upper half of the head and a lower cuff covers the brow area, leaves face and eyebrows clear |
| square.png | thick soft-cornered square eyeglass frames, deep blue and turquoise plastic, completely empty see-through lens openings with genuine transparent alpha |
| aviator.png | thin oval teardrop aviator eyeglass frames with delicate double bridge, blue-teal metal and a small fixed warm brass hinge detail, empty see-through lens openings with genuine transparent alpha |
| sunglasses.png | sporty softly rounded rectangular sunglasses, teal blue frame with opaque dark charcoal neutral lenses and restrained painted lens gleam |
| heart.png | a mirror-balanced pair of distinct heart-shaped eyeglass frames joined by a short blue bridge, deep blue teal plastic, completely empty transparent lens openings |
| star.png | a mirror-balanced pair of distinctly five-pointed star-shaped eyeglass frames joined by a short bridge, deep blue teal plastic, completely empty transparent lens openings |
| eyepatch.png | a single charcoal leather eyepatch with a soft oval cup and a thin upper strap extended both sides, a full wearable continuous diagonal strap that subtly rises toward the viewer's right, dark warm brown hand-painted leather, no marks. Cup centered approximately a quarter of the way from left edge, right half has only the thin strap passing ABOVE uncovered eye level. No second cup or lenses |

İlk korsan bandı gözün kenarlarını açık bıraktı. Bandın gözü tamamen kapatması için bir ek ImageGen düzenlemesi yapıldı. Katalogda `eyepatch_v2.png` kullanılır. Faz boyunca toplam 17 ImageGen çağrısı yapıldı.

> Use case: precise-object-edit. Image 1 is the isolated transparent leather pirate eyepatch to edit. Image 2 is the face alignment reference only. Keep the same hand-painted dark brown leather and sparse antique brass rivets. Enlarge the single cup horizontally so it covers the ENTIRE left eye from outer lash to nasal corner on the child, with no whites or lashes showing. The cup should be a wide soft oval, roughly 36 to 40 percent of the total strap-and-cup width from end to end, centered at 27 percent of the total width from the viewer's left. Its minimum vertical coverage allows the entire left eye to be covered too. Keep the left end of the strap short. On the right side the plain thin strap rises far enough to sit between eyebrow and eyelashes of the open right eye. Preserve the full right eye opening, no second lens or cup. Deliver ONLY the eyepatch layer as a single sprite, genuine transparent alpha, no face or display stand, no writing, no other objects. Straight-on orthographic front view.

## Faz 3 · Kıyafetler ve yüz ifadeleri

- Yerleşik ImageGen ile 12 kıyafet düzenlemesi ve 8 ifade düzenlemesi yapıldı. Ham çıktılar `kaynak/imagegen/faz3_clothes_*.png` ve `kaynak/imagegen/faz3_face_*.png` altında. Düz tişört ImageGen temel portresindeki kumaştan, kapüşonlu pilotun ImageGen katmanından alındı. Gülümseme temel portrede kalıyor.
- Kıyafetler temel tişörtün üstüne, yüz ifadeleri tenin üstüne yerleşir. Kıyafetlerde kol ve omuz çizgileri tabana göre hizalandı. Futbol formasının beyaz şeritleri, pelerinin bordo kumaşı, kazak ve ceketin gömlekleri kendi renginde kalır. Dinozorun kapüşonu omuzda durur ve şapka katmanı için başı açık bırakır.
- Yüz kırpımları hem temel yüzdeki hem de düzenlemedeki çizgilerin çevresini kapsıyor. Geçişler yumuşatıldı. Ten maskesi göz akını, irisi, dişi, dil ve ağız içini, kalp ve yıldızları dışarıda bırakır. Referans parlaklık her maskenin yayımlanan 512 px katmanından hesaplanır.
- Renkler depodaki mevcut 16 kıyafet tonunu ve altını kullanır. Kontakt kağıdında 14 kıyafet ve 9 ifadenin açık ve koyu tende, şapka ve gözlük seçeneklerinin dört birleşimiyle ayrıntı ve 96 px örnekleri bulunur. Altta 17 renk düz tişörtte gösterilir.

### Yeniden üretim

Depo kökünden:

```sh
gelistirme/.venv/bin/python -B gelistirme/avatar_uretim/faz3_katmanlari_hazirla.py
gelistirme/.venv/bin/python -B gelistirme/avatar_uretim/paketle.py --phase 3
gelistirme/.venv/bin/python -B gelistirme/avatar_uretim/onizle_faz3.py
```

### Yerleşik ImageGen istemleri

Tüm çağrılarda `transparent_background=true` kullanıldı. Düzenleme hedefi `gelistirme/pilot_avatar/kaynak/imagegen/base.png` idi. Aşağıdaki ortak başlangıç, eşya veya ifade cümlesi ve ortak bitiş birleştirilerek çağrı başına bir istem oluşturuldu.

**Kıyafetler**

> Use case: precise-object-edit. Image 1 is the edit target for an original 2D paper-doll avatar. Replace ONLY its T-shirt and bare arms below the sleeve if appropriate, with this garment:

- `tracksuit` — A cobalt blue zip-up tracksuit jacket with white piped seams and a dark navy zipper.
- `collared_sweater` — A teal knitted V-neck sweater over a cream shirt with a crisp pointed collar.
- `blazer` — An eggplant purple tailored blazer over a pale cream button-up shirt.
- `overalls` — Classic medium blue denim bib overalls with brass fasteners over a warm yellow crew-neck shirt.
- `striped_tee` — A short-sleeved cream T-shirt with wide alternating pine green horizontal stripes.
- `football` — A cobalt blue short-sleeved soccer jersey with white sleeve trim and small plain white shoulder panels. Completely unbranded, blank front, no number.
- `astronaut` — A white retro astronaut suit with sky-blue edging and a simple colorful control panel made of plain geometric buttons. The head and neck remain completely visible, no helmet.
- `knight` — A friendly toy-like medieval knight's steel chest armor with layered round silver pauldrons, dark navy cloth underneath and gold rivets. No weapon, helmet or emblem.
- `superhero` — A cheerful original cobalt superhero suit with a small golden diamond clasp and rich burgundy cape draped outside both shoulders. No insignia on the chest, head remains bare.
- `doctor` — An ivory doctor's lab coat over a sky-blue shirt, with a dark stethoscope lying flat across the chest, plain pockets.
- `dinosaur` — A bright leafy green dinosaur hoodie with dark green plate-like soft spikes and a light green belly panel. Hood down and bunched behind neck, three soft green spikes on the folded hood below the chin, no costume pieces over the head.
- `winter_coat` — A warm cobalt blue quilted puffer coat with rounded padded channels, a dipped stand collar ending below the chin and rich navy zip trim.

> Preserve the exact bald head, ears, jaw, chin, neck, expression, horizontally centered pose, square canvas, and size and position of the full bust. Original warm hand drawn game ink and soft cel shading. Keep the avatar body extending through the very bottom edge with no hem visible. Match or slightly expand the original torso outline so this garment can be cut out and composited over the same child. Keep the garment's collar opening at the original neck opening and maintain the same square framing and available transparent space. No hands, brand, logo, lettering, extra accessory or backdrop. Real transparent RGBA.

**Yüzler**

> Use case: precise-object-edit. Image 1 is the edit target. Edit ONLY the eye, eyebrow and mouth regions of this exact original school avatar to show:

- `big_grin` — A very big happy open grin with an upper row of white teeth, dark mouth interior, visible pink tongue, and cheerful slightly raised cheeks. Keep the eyes open.
- `wink` — Close the viewer-left eye in a playful unmistakable wink with a gently curved dark eyelid. Right eye stays open. Keep the friendly little smile.
- `tongue` — A cheeky small open smile with a pink tongue sticking out over the lower lip. Both eyes open.
- `surprised` — Raised brows and big round wide-open eyes with a small round dark O-shaped mouth, innocent surprise.
- `heart_eyes` — Replace both dark irises with bright raspberry red heart shapes with small highlights inside the existing cream eye openings and eyelid contours. Keep both pink hearts perfectly clear. Small delighted open smile.
- `star_eyes` — Replace both dark irises with large five-pointed golden yellow stars with thin dark brown edges and a little highlight, within the existing eye openings. Both golden stars clearly visible, delighted small smile.
- `smirk` — A confidently cool, gentle asymmetrical closed half-smile, one corner raised, with one arched eyebrow and both eyes open.
- `happy_closed` — Both eyes closed in upward little crescents, a contented bright smile showing a little white teeth, joyful eyebrows.

> Keep skin hue, placement, dimensions, outline, jaw, ears, nose, posture, shirt, and upper-forehead highlights exactly the same. Keep both eyes and mouth as close as possible to the exact original positions, matching warm brown line style. Use the same whole square bust framing and transparent background. No extra shapes outside the face, text or objects.


## Faz 4 — Hayvan arkadaşları

`SPECIES` sırasındaki 89 arkadaş, yerleşik ImageGen ile 10 levhada üretildi. Her levhada pilot tilki `gelistirme/pilot_avatar/kaynak/pet_fox_imagegen.png` stil referansı olarak kullanıldı ve `transparent_background=true` istendi. Ham levhalar `kaynak/imagegen/faz4/`, kesim eşlemesi `kesimler.json`, 512×512 RGBA ana kopyalar `kaynak/pet/` altında. Yayın dosyaları `public/av/pet/` altında 256×256, kalite 90 WebP olarak paketlendi.

Altıncı levhanın arka planında yarı saydam bir mat kaldı. Levhaya özel alfa eşiği ile temizlendi ve balinanın su damlaları korundu. Önizlemede her arkadaş 128 ve 96 pikselde, ayrıca açık ve koyu tende, şapka ve gözlük seçeneklerinin sekiz kombinasyonunda yer alıyor.

### Yeniden paketleme

Depo kökünden aşağıdaki komutları çalıştır. İlk komut ham levhalardan ana PNG'leri çıkarır. Yalnız WebP ve manifest güncellemesi gerekiyorsa ikinci komut yeterli.

```sh
gelistirme/.venv/bin/python -B gelistirme/avatar_uretim/faz4_katmanlari_hazirla.py
gelistirme/.venv/bin/python -B gelistirme/avatar_uretim/paketle.py --phase 4
gelistirme/.venv/bin/python -B gelistirme/avatar_uretim/onizle_faz4.py
```

### Yerleşik ImageGen istemleri

Her çağrı aşağıdaki ortak metinle başladı. `10.png` için `exactly nine` ifadesi `exactly eight` olarak değiştirildi.

> Use case: illustration-story. Create one square sprite sheet for a children's avatar app. Input 1 is a STYLE REFERENCE ONLY: match the pilot fox's polished 2D cel shaded cartoon, warm dark fine contours, bold shapes, expressive illustrated eyes, friendly smile and big head. Draw exactly nine full-body individual companion sprites, positioned on an exact equally spaced 3 by 3 grid, each centered within its cell at x/y centers 16.7%, 50%, 83.3%. Each sprite is small enough for generous blank gutters around all four edges of its own cell; nothing crosses cell borders. Seated in relaxed three-quarter view where anatomically possible; birds perch without a branch, marine animals float without water. Natural distinct colors or character-appropriate colors. Entire silhouette including ears, tail, feet visible with consistent relative scale. True transparent background, no cast shadows, no props, no grid lines, no text. Precisely the following row-major positions, one per cell:

- `01.png` — Row 1: orange red fox, orange tabby house cat, golden floppy-eared puppy. Row 2: brown bear cub, white rabbit, black-and-white giant panda. Row 3: green frog, golden lion cub with a small mane, yellow baby chick.
- `02.png` — Row 1: pink domestic piglet, orange striped tiger cub, brown monkey with curling tail. Row 2: gray mouse with long thin tail, golden hamster with cheek pouches and stubby tail, black-and-white cow calf. Row 3: brown owl with large amber eyes, black-and-white penguin, reddish brown domestic hen with small comb.
- `03.png` — Row 1: mallard duck with green head and yellow bill, gray koala, gray wolf. Row 2: gray raccoon with mask and ringed tail, chestnut horse foal, black-and-white zebra foal. Row 3: polar bear cub, dark bristly wild boar with small tusks, charcoal black housecat with green eyes.
- `04.png` — Row 1: white curly-haired poodle, brown hedgehog with spiny back, striped reddish-brown chipmunk with a fluffy upright tail. Row 2: green land turtle with brown shell, tan snail with spiral orange shell, golden honeybee with black stripes. Row 3: red ladybug with black spots, orange monarch butterfly with open wings, yellow-and-blue tropical tang fish.
- `05.png` — Row 1: golden round pufferfish with soft spikes, red crab with two claws, white mountain goat with small horns and beard. Row 2: white fluffy lamb with dark legs, red-combed colorful male rooster, vivid scarlet macaw parrot. Row 3: pink flamingo naturally standing on one leg, small white dove with pink feet, elegant white swan with orange beak and curved neck.
- `06.png` — Row 1: bald eagle with white head and brown body, pink octopus with eight curling arms, blue bottlenose dolphin with long beak. Row 2: dark blue round spouting whale with short white spout integrated close above head, gray harbor seal with spotted body, brown sea otter upright with round furry face and small paws. Row 3: brown beaver with broad flat crosshatched tail, black skunk with white stripe and fluffy raised tail, short gray European badger with distinct black-and-white longitudinal face stripes.
- `07.png` — Row 1: light brown sloth with dark eye marks and long arms, rust brown kangaroo with long sturdy tail, fluffy white llama with tall banana ears. Row 2: golden Bactrian camel showing two humps seated folded legs, fawn-colored spotted deer with narrow branching antlers, dark brown moose with broad flat antlers and large muzzle. Row 3: purple-gray bat with spread wings, golden spotted giraffe calf seated with long neck, gray elephant calf with trunk and big ears.
- `08.png` — Row 1: slate-gray hippo with broad muzzle, gray rhinoceros with one large nasal horn, charcoal black gorilla sitting on haunches. Row 2: orange orangutan with long arm fur, golden leopard with black rosettes and visible long tail, brown American bison with shaggy hump and small horns. Row 3: olive green crocodile with long toothy snout, bright green lizard with slender legs and long tail, gray-blue shark with triangular fins and tail.
- `09.png` — Row 1: blue and green peacock with a fanned tail, lavender jellyfish with flowing tentacles, plump gray dodo with huge hooked beak. Row 2: woolly brown mammoth with curving ivory tusks, green T-Rex with little arms and sturdy legs, long-necked turquoise sauropod with tiny head and long tail. Row 3: white unicorn with pastel mane and gold horn, seated teal dragon with bat-like wings and long tail, red-gold phoenix bird with flowing flame-colored feathers.
- `10.png` — Row 1: cute rounded metal robot with two eyes and little legs, lime green classic alien with a large head and long oval eyes and small limbs, fluffy purple space monster with three eyes and little limbs. Row 2: cute white floating ghost with scalloped wavy bottom, orange jack-o'-lantern pumpkin with expressive carved face, white snowman with carrot nose and scarf. Row 3: bright yellow round sun with face and rays, silver full moon disk with subtle craters and a friendly face, LEAVE THIS LAST CELL EMPTY.


## Faz 5 · Yüz çeşitleri, poz, animasyon (27 Kas 2026)

Yeni çizim yok; `yuz_varyant.py` orijinal tabandan (kaynak/base_orijinal/) 4 yüz şekli (oval, yuvarlak, ince, köşeli) x 3 kulak (küçük, orta, kepçe) taban üretir. Yanak-çene yalnız y>=246'da ve merkezden 44 px dışında oynar, ifade katmanları kaymaz. Ayrıca boyanabilir iris (göz rengi), yanak katmanları (allık, çil) ve göz kırpma katmanı (mutlu kapalı gözlerin üst yarısı). Manifest `variants` bölümüne yazar. Yüz şekli, kulak, göz rengi, yanak ve arkadaşın pozu ilk gün öğrenciye seed'den rastgele dağılır. Nefes ve göz kırpma yalnız 100 px üstü avatarlarda (GPT istişaresi: listede 20 animasyon telefonu yorar).


## Faz 6 · Yüz şekilleri ve kucakta tutan eller

Yerleşik ImageGen, pilotun `../pilot_avatar/kaynak/imagegen/base.png` portresini referans alarak beş yüzü ve iki eli gösteren tek katmanı ayrı çağrılarda çizdi. Altı ham PNG `kaynak/imagegen/faz6/` klasöründe. Yüz katmanları `public/av/base/shape_<id>.webp`, el katmanı `public/av/pose/hands.webp` yolunda. Katmanlar 512 × 512 RGBA, WebP kalite 92. Eşleşen `_mask.webp` dosyaları kayıpsız.

- Yüzler iki göz ve ağızdan hizalandı. Alın, yüz çizgileri, boyun ve tişört `kaynak/base_orijinal/` içindeki 512 px tabandan geri kopyalandı. Geçişler yaklaşık 7 px. Göz kutusunun kulaklara taşan yan kenarlarında eski kulakların izini engellemek için geçiş yeni kulak ve yanak konturunu izliyor. Piksel kopyası WebP kodlamasından önce alındı.
- Katalog tabanının `skinRef` değeri **163.7334**. Kodlanmış yüzler ve ten maskelerinden ölçülen referanslar `round` 164.5132, `long` 165.1164, `square` 164.1902, `heart` 163.7820 ve `wide` 162.7327. Beş yüz ortak `skinRef` ile boyanabilir. El katmanının kendi `ref` değeri **157.0464**.
- `kaynak/onizleme_faz6.png` orijinal tabanı ve beş yeni yüzü açık ve koyu tende, kısa saç ve at kuyruğuyla, 256 ve 96 px olarak gösterir. Kedi göğüste, eller kedinin önünde birleştirildi.
- At kuyruğunun arka katmanının kökü küçük kulakların altında görünür hâle geldiği için önizlemede arka katman şu miktarlarda sola alındı. 512 px kanvasta yatay kaydırma miktarları `round` 5 px, `long` 13 px, `square` 7 px, `heart` 10 px, `wide` 5 px. Ön saç katmanı aynı koordinatlarda kullanılır.

### ImageGen istemleri

Altı çağrıda da `transparent_background=true` kullanıldı. Beş yüz istemi aşağıdaki ortak metin ile ilgili şekil paragrafının birleşimidir.

**Ortak yüz istemi**

> Use case: precise-object-edit. Input image: the existing transparent 2D avatar portrait is the edit target. Produce a tightly registered replacement portrait on the same square canvas, genuine transparent alpha, same framing, cel illustration, line weight, warm orange skin and light direction. Lock the forehead and scalp above y=190, eyes and eyebrows, nose and mouth coordinates and dimensions, shirt, neck position and shoulder framing. Pixel coordinates refer to the inherited image on a 512x512 grid. Edit ONLY cheeks, jawline, chin and ears. Both ears should be small natural ears tucked close to the face, around y=223–262 (much smaller and less protruding than the input). Make the lower-face outline read unmistakably at 96x96. The upper forehead remains the exact original silhouette, with a smooth natural transition into the new cheeks below the outer eye corners. Short jaw shapes need natural continuous neck skin behind the jaw, matching the original neck from y=318 down. Keep the mouth on the face with room underneath. No hair, accessories, text, sex/gender cues, new clothing or marks.

**`round.png`**

> Shape ROUND: distinctly baby-faced pillowy full round cheeks, strongly bowed out below eyes, rounded jaw with a curved generous chin, contour visibly fuller than reference and widest at y=255–273. Chin low point y=310–315 and width at y=295 around 165px; strongly circular lower shape.

**`long.png`**

> Shape LONG: notably slender and vertically elongated lower face, like a tall oval, long tapering sides and a slim elongated softly rounded chin reaching toward y=324. Cheeks are narrow and relatively straight below the eyes. Lower face is visibly slim, especially around y=284–312. Keep enough space next to eyes and mouth so contours do not overlap them.

**`square.png`**

> Shape SQUARE: distinctly broad squared jaw with visually clear rounded angular corners around y=288 and a broad nearly horizontal bottom of chin at y=311–315, straight broad side cheeks. An obvious blocky jaw compared to the input, while still a cute child.

**`heart.png`**

> Shape HEART: strong wide cheekbone shoulders next to and just below the eyes, then dramatically diagonal tapered lower cheeks leading to a small sharply pointed but softly finished chin at y=316–320. The narrow point is obvious and visually distinct. Avoid squaring off the chin.

**`wide.png`**

> Shape WIDE: very broad squat face contour, width emphasized low on either side of the mouth, shallow broadly rounded chin and dramatically short height below the mouth. Chin bottom y=292–296, wide at y=281, curves rapidly into a low gently rounded horizontal arc, almost flat bottom without any square angles. Narrow neck skin becomes visible directly below this short jaw.

**`hands.png`**

> Use case: illustration-story, transparent compositing asset for a 2D layered avatar. The input avatar is only a style, scale and positioning reference. Draw precisely two small chubby children's hands with a little wrist each, in the same softly shaded semi-gloss 2D cartoon illustration and dark thin warm brown outlines. Draw the two hands in warm tawny orange skin matching the reference; these will be converted to grayscale skin. Front view. Both hands cup the sides and bottom of the same invisible small upright animal held against the chest. Empty transparent canvas everywhere else including all space at the top. The imaginary animal occupies x=181 to 331, is about 150px tall, centered at x=256 on a virtual 512x512 square canvas, with its feet around y=455. Each hand wraps partly inward in front of its invisible lower sides, with curved rounded separated fingertips. Outer hand boundaries around x=149 and x=363, highest fingertips around y=361–380. Palms curve under the animal at about y=431–467. Wrists point down and continue to the lower canvas edge, about x=165–205 and x=307–347. Preserve the central transparent gap between the two hands. Show two natural gripping hands, genuine alpha, no person, animal, sleeves, arms, shirt, scene, text or placement guides.

### Faz 6 bağlama (Claude, 27 Kas 2026)

Codex'in yüzleri `kaynak/shape/` altına taşındı; `yuz_varyant.py` oval (orijinal) + 5 yüzden 3'er kulak boyu (taşma 8/13/19 px) üretir. `goz_katmani.py` gözü hareketli yapar: göz açıklığı maskesi (`base/eye_open.webp`), açıklık içi kayan katman (`base/iris_full.webp`, göz akı + iris birlikte kayar, halka izi kalmaz), altta göz akı yaması (`base/eyes_empty.webp`). Kendi gözünü çizen ifadelerde (manifest `variants.eyes.ownEyes`) göz kaymaz. `sac_dolgu.py` her saç için yüzün arkasına koyu saç dolgusu üretir (dar yüzde arka plan görünmesin). Sırayla: yuz_varyant → goz_katmani → sac_dolgu, sonra manifest'e `hands` ve `hairBackDx` (Codex'in at kuyruğu kaydırmaları) elle.


## Faz 7 · Yumuşak yüz şekilleri

Beş yüz, yerleşik ImageGen ile pilotun `../pilot_avatar/kaynak/imagegen/base.png` tabanı düzenlenerek üretildi. Ham seçimler `kaynak/imagegen/faz7/` altında. 512 × 512 RGBA yüzler WebP kalite 92, ten maskeleri kayıpsız WebP olarak `kaynak/shape/` altına yazıldı. Önceki on dosyanın birebir kopyası `kaynak/shape/faz6_yedek/` altında.

Yüzler iki göz ve ağızdan hizalandı. Alın ve tepe, kaşlar ve gözler, burun ve ağız, boyun ve tişört orijinal 512 px tabandan alındı. Göz ve ağız çevresindeki geçişler iki portrenin konturundan içeri alınarak kulak kenarları korundu. Uzun yüzde, tek çene çizgisini korumak için boyun geçişi birkaç piksel aşağı taşındı. Seçimlerin yanak ve çene konturuna küçük, kademeli düzeltmeler uygulandı. Uzun yüzün merkezindeki çene çizgisi orijinalin yaklaşık 9 px altında, geniş yüzünki yaklaşık 4 px üstünde.

| Yüz | Aday ve seçim nedeni | Ölçülen `skinRef` |
| --- | --- | ---: |
| `round` | İkinci adayın dengeli alt yüzü seçildi. Dolgunluk çene köşelerine doğru yayılmadan üst yanağa taşındı. | 164.1649 |
| `long` | İkinci adayın yuvarlak çene yayı seçildi. Alt oval biraz uzatıldı ve yanaklar hafif daraltıldı. | 165.0364 |
| `square` | İlk aday seçildi. Çenenin alt yanlarındaki genişlik artırılıp yanaktan çene dibine geçiş yumuşatıldı. | 164.2578 |
| `heart` | İkinci adayın küçük, yuvarlak çenesi seçildi. Elmacık çevresine hafif dolgunluk verildi. | 164.2800 |
| `wide` | İlk adayın geniş yanakları seçildi. Çene yayı biraz yukarı alındı. | 163.5961 |

Katalogdaki ortak `skinRef` 163.7334. Kodlanmış tüm yüzler ±8 aralığında. `kaynak/onizleme_faz7.png` oval referansı ve beş yüzü açık ve orta tende gösteriyor. Saçsız satırlar 256 px, kısa saç ve at kuyruğu satırları 128 px. Konturlar, kulak birleşimleri ve saç katmanları altı satırda görsel olarak kontrol edildi. At kuyruğu için mevcut katalogdaki arka katman konumları kullanıldı.

### Yerleşik ImageGen istemleri

Sekiz düzenlemenin tamamında pilot taban düzenleme hedefi olarak verildi ve `transparent_background=true` kullanıldı. Her çağrıda ortak isteme ilgili şeklin aşağıdaki İngilizce metni eklendi.

> Use case: precise-object-edit. Image 1 is the edit target. Edit the cheeks, jaw, chin and ears only. Keep this exact friendly bald child, square bust framing, upper forehead and scalp, identical eyes, eyebrows, nose and small smile in the same positions, same neck and dark T-shirt. Match the warm thin brown ink and soft orange cel shading. Draw both ears small, natural and close to the head, around y=205–262 on the inherited 512px grid. The outline from temple past cheeks to chin should flow in continuously rounded curves, with a smooth jaw-to-neck join. Keep all proportions natural and cute, and the requested variation subtle. Avoid straight edge segments, corners, points, V-shaped tips and flat spots at the base of the chin. Transparent square canvas, no hair, text, accessories or props.

- `round`, ilk aday — Give the child softly full, round cheeks and a gently rounded lower face. Let the cheek curve flow into a balanced circular chin arc.
- `round`, seçilen aday — Use a fuller curved cheek silhouette between the lower eyelids and the corners of the smile. The cheeks extend only a few pixels farther outward on each side. Below the smile they flow into a compact, plush, circular lower face. Keep the chin a gently rounded arc. Keep the ears tucked close to the head.
- `long`, ilk aday — Give the child a softly elongated slim oval with slightly narrower cheeks and jaw. On the 512px reference grid the rounded chin reaches about 8–10 pixels below the input chin. Keep a cute childlike ratio between width and height, with softly curved cheek sides.
- `long`, seçilen aday — Keep the cheek curve gently oval and a little narrower than the edit target, with a broad rounded turn at the very bottom of the chin. Add a small amount of vertical space below the mouth, about 9 pixels on the inherited 512-pixel grid or 3 percent of head height. The chin is a rounded arc with no tip. Keep the soft cheek volume of a child.
- `square` — Give the child a slightly wider jaw that stays rounded all the way down. Let the jaw carry some width to visible soft lower cheeks before it sweeps into one broad, continuously rounded chin arc. Use a modest change that looks like a healthy cute child.
- `heart`, ilk aday — Give the child slightly fuller cheekbones and cheeks that gently narrow toward a modest small round chin. Keep the very bottom rounded, like a small U-shaped arc with a soft transition from each side.
- `heart`, seçilen aday — Keep the child's cheeks softly full alongside the outer corners of the eyes. Give the lower jaw gently tapered upper sides that curve into a small, smooth oval chin with the bottom fully rounded. The base of the chin should follow a smooth bowl-shaped arc, with no tip and no corners. Preserve natural room around the smile.
- `wide` — Give the child a slightly wider and shorter lower face with full cheeks. Use one visible, broad convex arc curving gently down at the center of the chin and smoothly up into the cheeks. Keep the compact shape subtle, cute and natural.

## Kucak pozunda uzun kol ve küçük kıyafet kartları

Tavşan, kedi ve köpek pozlarında manşet çizgileri 640 px poz tuvalinde. Kısa kollular mevcut kol katmanını kullanır. Uzun kollularda omuz ve gövde seçilen giysiden, bileğe kadar olan kumaş da aynı giysinin opak kol bölgesinden gelir. Kış montunun kapitone kumaşı ayrı bir ImageGen katmanından alınır ve mont rengiyle boyanır. Ortak kucak pozunda manşet bilek parçasının alt ucuna eklenir.

Kep, balıkçı, kovboy, korsan ve sihirbaz şapkalarıyla Afro, kıvırcık, topuz, çift topuz ve dikenli saçların yanları tam saç katmanından geliyor. Üstteki saç hattı saç modeline göre şapkanın içine doğru ayarlanır. Afro için kep genişletilir.

### Yerleşik ImageGen

Şeffaf çıktı için mevcut WebP'ler referans verildi. Kıyafet kartları alfa sınırına kırpılıp 512 px kareye ortalandı. Pelerin kartındaki doygun kırmızı ve altın maske dışında kalır. Mont kumaşının yalnız opak ortası 256 px WebP olarak paketlendi.

- `clothes/winter-coat-sleeve.webp` için `clothes/winter_coat.webp` çizgi ve kumaş referansı, `pose/dog-cradle.webp` boyama stili referansı. İstem, kol sınırına kırpılabilecek orta gri yumuşak kapitone kumaş, üç-dört geniş kavisli dikiş kanalı, kapama ve fermuar içermeyen opak orta bölge.
- `clothes/dinosaur-card.webp` için `clothes/dinosaur.webp` düzenleme hedefi, `clothes/superhero.webp` stil referansı. İstem, 75 px kartta omuzlara inik kapüşonun dışına taşan iri koyu yeşil plakalar ve gövdeden daha güçlü ayrılan kapüşon. Önden görünüm ve açık yeşil karın paneli korunur.
- `clothes/superhero-card.webp` için `clothes/superhero.webp` düzenleme hedefi, `clothes/dinosaur.webp` stil referansı. İstem, 75 px kartta kolların yanına doğru açılan geniş bordo pelerin panelleri ve büyük, basit altın baklava toka. Kömür gri gövde ve önden açık yaka korunur.

## Hayvan duruşları ve papağan teması

Yerleşik ImageGen'de her hayvanın mevcut `public/av/pet/` WebP'si düzenleme hedefi, köpek WebP'si çizgi ve boyama referansı olarak verildi. Tam gövde, şeffaf alfa, sıcak ince kontur ve küçük boyda okunur siluet istendi.

- **Aslan** güçlü yuvarlak yelesiyle dört pati üzerinde dik durur ve ağzı kapalı gülümser.
- **Kaplan** ön patilerini uzatarak öne çömelir, iri çizgili kuyruğunu kaldırır ve ağzı açık gülümser.
- **Leopar** ön patileri çapraz uzanır, yana bakar ve kuyruğunu kanca biçiminde kıvırır. Halkalı benekleri büyütüldü.
- **Kurt** oturur, gözlerini kapatır ve başını yana ve yukarı kaldırarak ulur.
- **Kara kedi** yeşil gözlerini korur, ayağa kalkıp bir ön patisini ileri uzatır ve kuyruğunu dik tutar. Tekir WebP'si oturan siluet için karşılaştırma referansıydı.
- **Kaniş** sekerek bir ön patisini yukarı kaldırır. Uzun sarkık kulakları, ayak bileğindeki bukleler ve yuvarlak kuyruk ucu silueti belirler. Kuzu ve köpek WebP'leri karşılaştırma referansıydı.

Bu çizimlerin 512 px ana kopyaları `kaynak/pet_poz/` altında. Mevcut faz 4 kırpma yordamıyla en uzun kenar 460 px, taban çizgisi y=486 olacak şekilde hizalandı. `paketle.py --phase 4`, varsa bu ana kopyaları seçer ve mevcut katalog yollarına 256 px WebP yazar.

Papağan `pet/parrot.webp` ve `pose/dog-cradle.webp` referanslarından ayrı çizildi. İstemde soldaki tünek ucuna bakan kırmızı mavi papağanın iki ayağının da sola uzatılan işaret parmağına sarılması, elin soğuk gri, ayakların sıcak kahverengi çizilmesi istendi. Birlikte çizildikleri için pençe ve parmak birbirini doğru sırada örtüyor. Birleşik çizim alfa sınırına kırpıldı ve 210 px enle 512 px tuvalde x=242'ye, bilek alt kenarda bitişecek biçimde yerleştirildi. Sağ alttaki nötr gri el piksellerinden ten maskesi çıkarıldı. Paketleme `pose/parrot-grip.webp` ve maskesini üretir, kodlanmış görselden boyama referansını hesaplar. Tünek yalnız kucak pozunda kullanılır. Omuz temas noktaları 256 px hayvan tuvalinde pati veya pençenin kumaşa değdiği yere göre belirlenir.

## Faz 8 · Kulak, saç ve şapka

Altı yüzün her birinde Faz 7 çiziminin kendi çene hattı kullanılır. `kulak_katmani.py` kulaksız yüzü ve üç kulak boyunu orijinal ImageGen çizimlerinden ayırır. PNG ana katmanlar `kaynak/faz8_yuz_kulak/` altındadır. `sac_kulak_onar.py` kulak yerinde boşluk kalan beş saç modelinin iki yanındaki telleri aynı çizimin üst ve alt kesitlerinden tamamlar. Şapkanın altına yalnız saçın tepesi sığdırılır. Bu bölüm mevcut çizimleri işler.

## Faz 8 · Göz, kaş ve burun

Yerleşik ImageGen, `kaynak/imagegen/faz8/features_atlas.png` sayfasını üretti. `faz8_yuz_ozellikleri.py` açık ve kapalı gözleri, kaşları ve burunları 512 px yüz tuvaline hizaladı. Büyük aynada parıltı irisle beraber hareket eder. Boyama maskesi göz akını, kirpikleri ve beyaz parıltıyı korur. Kırpma her göz biçiminin kendi kapalı çizimini kullanır. Önceki eşya kimlikleri geçerlidir.

> Use case: illustration-story. Production sprite atlas for a Turkish schoolchildren's 2D dress-up game, matching the attached avatar's warm dark brown line and gently painted cartoon style. A rigid 3-column by 5-row grid, all 15 equal cells, with generous transparent padding between cells, no frame, labels, head or face skin, no drop shadow. Each cell shows exactly ONE matching bilateral pair of isolated front-view children's eye sprites on the same horizontal baseline, whole whites, rich medium warm-brown irises with deep pupils, small white catchlights and expressive tapered upper lashes. Column 1: open eye pair. Column 2: the corresponding closed blink, only two dark eyelid arcs with a little outer lash. Column 3: a pair of brows for rows 1-3 (soft curved, straight medium, thick rounded), and ONLY a single little nose for rows 4-5 (button, short straight). Row 1 open eyes are circular, row 2 wide tapered almond eyes, row 3 gently smiling lower lids, row 4 larger round sparkling eyes, row 5 slightly upturned ends and narrower aperture. Emphasize distinct outer silhouettes readable at small sizes. Noses light warm tan with gentle underside contour. Equal cell centers, clean alpha, illustrated high resolution sprite sheet, nothing touches neighboring cells.

## Faz 8 · Arkadaş seçimi ve temas

İlk rafı kedi, köpek, civciv ve tavşanla sınırladım. Kedi ve köpek gündelik karşılaşmalardan tanıdık. Civciv ve tavşan bahçe ve avlu deneyimine bağlanıyor. Dört tür dört farklı davranış sunuyor. Kedi avuca başını sürtüyor, köpek pati veriyor, civciv avuca konuyor, tavşan parmağı kokluyor. Bu seçimler ölçülmüş popülerlik sıralaması yerine çocukların tanıyacağı davranışlar üzerine tasarım kararıdır.

Kedi, köpek ve tavşanın mevcut kucak çizimlerini korudum. Civcivin kucak çiziminde pati ve kanat örtüşmesi ile iki el kullanılır. Yanımda çizimlerinin hayvan, kol ve kumaş katmanları aynı temas çiziminden ayrılır. Pati veya el değişince bütün temas noktası birlikte hareket eder. Dokunma anında çocuk gülümser. Kedi küçük bir sürtünme, köpek iki kısa pati hareketi, civciv öne doğru kabarma, tavşan burnuyla kısa koklama hareketi yapar. Önceden alınmış ve öğretmen tarafından atanmış türler raflarda erişilebilir.

### Yanımda çizim istemi

> Use case: illustration-story. Carefully art-directed asset sheet for a hand-painted 2D school-age children's layered avatar. Exactly four isolated, generous, transparent tiles in a 2 by 2 grid; strict order below. Small natural animal proportions, grounded poses and distinct personalities. Warm charcoal-brown crisp thin contours, soft warm painted shading, visible silhouettes, children's picture book style. Do not stylize all animals alike. No enormous doll eyes, no eyelashes or sparkles on animals. Illustrate the points of contact and little painted skin and fur shadows. Human skin must be saturated teal/cyan only for extraction, sleeves rich magenta only for extraction. No child head, other body, captions, scenery, margins touching, logos, text.
> TOP LEFT: slender ginger tabby with narrow content half-open eyes, long body stretching and leaning its forehead to the left into a low outstretched open child's hand. All natural cat proportions, clearly seen soles planted beneath, tail curling up to the right. Show child's arm coming from the left at low-mid height, visible short magenta sleeve. Fingers bend over the cat's forehead, the cheek touches palm; the arm only fills leftmost quarter.
> TOP RIGHT: floppy-eared cream and caramel small rural village dog, real puppy muzzle and big paws. Leaning with head down and eyes happy, shakes paws with the child's handling arm extended FROM THE LEFT at below chest height. Dog sits to the right, with front leg diagonally reaching left into the open turquoise palm. Clearly painted overlap where turquoise fingers wrap the furry paw. Magenta cuff at left edge. Keep dog hindquarters grounded. Tail curved on floor.
> BOTTOM LEFT: tiny speckled golden farm chick with alert black bead eyes and small real beak standing on a child's open turquoise palm coming FROM THE LEFT, three little orange toes resting with shadows on the palm. A few strands of head feathers, chick turns left and tilts head, with wings tucked naturally. One open hand, visible short magenta sleeve continuing left. Chick's body pear-shaped.
> BOTTOM RIGHT: realistic small gray and cream rabbit in three-quarter profile facing left, long upright uneven ears and compact haunches resting down. It stretches its nose into a child's turquoise finger offered FROM THE LEFT, other fingers lightly curled, handshake-scale hand. The finger in front touches the nose. Child has short magenta sleeve at left edge. Sweet, recognizable real species anatomy.
> Each illustration with 8% genuinely transparent padding, one scene per cell, no overlapping between cells. Strict 2 by 2, no tile backgrounds.

### Civciv kucak çizimi

Yerleşik ImageGen kucak temas çalışmasında ilk hücreyi şöyle çizdi. `civciv_kucak.png` seçilen kaynak hücredir.

> A yellow baby chick cuddled against a child's invisible chest, face to viewer's left. Folded paws and wings, tucked inside two small raised forearms. Fingers clearly cover its lower flank and one foot presses on an arm. Human hands and forearms are turquoise, sleeves magenta, chick is naturally golden, with warm brown outlines and softly painted contact shadows. No head, torso or background.

`faz8_temas.py`, kaynaklardan her malzemeyi aynı tuvale ayırır. Raf ve poz seçimleri veri tabanındaki önceki satın alımları silmez. Yenilenmiş tutuş çizimi bulunmayan tür, Yanımda görünümüne düşer.

## Faz 8 · Elimde

İlk rafta beş eşya var. Futbol topu, okul bahçesindeki takım oyunundan yola çıkar ve avuçta iki kez seker. Hikâye kitabı, sınıftaki okuma saatini hatırlatır. Sağ yaprak menteşe çizgisinden döner. Tahta araba oyun sırasında avucun üzerinde kısa bir mesafe ilerler. Papatya demeti bahçeden toplanmış bir hediye gibi öne uzatılır. Uçurtma açık alanda oynamayı çağrıştırır. İpi, çocuk makarayı sıkarken onun çevresinde yön değiştirir.

Bu Faz 8 kaydı 1e68c51 sürümündeki üretimi anlatır. Güncel üretim için [Elimde v2](#elimde-v2-3-ara) bölümüne bakın. `elde_esya.png` yerleşik ImageGen kaynak sayfasıdır. `faz8_elimde.py` tutuşu, kumaşı ve eşyayı ayrı WebP katmanlarına ayırır. Topun avuçtan ayrıldığı karelerde, çizim sayfasındaki ayrı top kullanılır. Her normal görünümde el eşyanın önünde kalır. Eşyanın aktif olduğu sırada çocuğun gülümsemesi değişir. Kucaktaki arkadaş iki eli kullandığı için eşya o görünümde saklanır ve aynada kısa bir açıklama gösterilir. Hareketi azaltma tercihinde eşya sabit kalır.

### Yerleşik ImageGen istemi

> Use case: illustration-story. A transparent game-sprite atlas for a hand-painted Turkish schoolchild's avatar. Exactly six independent centered illustrations in strict 2-column by 3-row grid, generous clear gutters. Each cell has at least 8% padding to fully include each isolated subject. Warm dark brown outlines, naturally expressive softly painted colors and clear readable silhouettes at thumb size. Do not draw any complete person, face, scenery, text, logos, watermarks or brand. For extraction ALL human hands and forearms must be bright saturated CYAN teal, with inked fingers. ALL visible sleeve cuffs are deep saturated cool MAGENTA and end as a real straight/angled sleeve seam. Objects contain NO cyan or magenta. Real, child-sized natural hands. Different gestures across cells, hands visibly in front when relevant.
> Top-left: a white hex-panel and warm black pentagon football held in a small child's two outstretched cupped hands from the bottom left and bottom right, front fingers just overlapping the very bottom of the ball, ball shown round, slightly scuffed, no words. Short cuff on each forearm. Lower left: (third row left, see below).
> Top-right: an open sky-warm cream illustrated book, terracotta cover, pale cream pages with a delicate tiny painted green leaf and hills on opposite pages, no lettering. A child's left and right thumbs rest visibly on the front lower corners, fingers beneath the book, both wrists exit at bottom edges. Show the hinged center gutter clearly.
> Middle-left: a small sunny red and golden yellow traditional diamond kite, with a short orange fabric bow tail and a visible thin dark brown string going downward to the fingers. Below it, a child's ONE turquoise hand gently grips a wooden thread spool from the lower left, forefinger and thumb in front of the spool, as if paying out line. Keep kite clearly separate from hand and spool, some empty space between kite and hand.
> Middle-right: warm cherry-red wooden toy car, round black-brown wheels and pale wood axles, chunky tactile carved forms, resting on a child's OPEN turquoise left palm entering from bottom left. Curled holding fingertips cover just part of a wheel, most of car visible, thumb separate from fingers.
> Bottom-left: a humble little spring bunch of yellow daisies and short stems with one cream white bloom, no ribbon. ONE right fist encloses stems near bottom as if offering them to a friend. Fingers cover stems at the grip. Wrist and short garment cuff angle down right.
> Bottom-right: alternate football action accessory, exactly TWO disconnected parts in this tile only, spaced with 20% vertical gap. At top a separate clean football, same design as first tile, perfectly whole with all edges. Below, a foreshortened bent athletic leg, short plain navy warm fabric and neutral light socks, plain red-orange lace-up sneaker without logo. The knee points up diagonally toward the ball and foot angles opposite direction in a playful keepie-uppie kick. Single leg and sneaker only, naturally shaded, clear silhouette.
> All six tiles transparent with well separated outlines. Keep everything inside its own tile.

## Avatar v2 · 2. gün pilotu (28 Kas 2026)

Hibrit poz şablonunun iki pozu: **avuç** (civciv, `chick` + `pose_side`) ve **kucak** (tavşan, `rabbit` + `pose_hug`). Brief: `BRIEF_v2_gun2.md`. Yalnız tişört ve kapüşonluda yeni çizim; diğer kıyafetler eski görünümde. Kimlikler ve satın alımlar aynı, migration yok.

- GPT Astra (Codex) yerleşik ImageGen ile 6 çizim üretti (`kaynak/v2/`): `palm-tshirt`, `palm-hoodie`, `cradle-tshirt`, `cradle-hoodie` (başsız gövde, kollar omuzdan parmağa tek çizim) ve `chick`, `rabbit` (çocuk portresiyle aynı çizgi). Referanslar `kaynak/v2/referans/`. Altısı ~5 dakikada, görünürde ilk denemede kabul edildi (log: `codex_v2_gun2.log`); ölçüm kaba, tek oturum.
- `v2_hayvan.py` hayvanı sabit gövde + oynayan baş/burun (`detail`) diye ayırır. `v2_poz.py` gövdeyi 512 tuvale yerleştirir, ten/kumaş maskelerini çıkarır, öndeki parmak/önkolu aynı çizimden `front` katmanı olarak ayırır, avuca ağırlık gölgesi koyar ve `public/av/pose/v2/manifest.json` yazar. `v2_cene.py` yüz şekline göre çene kırpma yolu (`src/avatar/poseV2Jaw.ts`).
- Kod: `src/avatar/poseV2.ts` manifesti okur; `Avatar.tsx` uygun tür+poz+kıyafette yeni sahneyi çizer (gövde → baş → saç önü → hayvan → oynayan parça → ön el). Dokununca civciv başını eğer, tavşan burnunu oynatır; ayaklar/eller yerinde kalır. Galeride "V2 pilotu" bölümü eskiyle yan yana.
- Astra'nın kotası 14:02'de bitti (özet ve kontrol görüntüleri yazılmadı). Claude devraldı: ilk yerleşimde hayvanlar küçüktü, `v2_poz.py` LAYOUT'ta civciv kutusu 81×107 → 108×143, tavşan 159×211 → 192×234 büyütüldü ve yeniden paketlendi. Kontrol görüntüleri: `../v2_gun2_kontrol/`.

## Hayvan partisi 1 (2 Ara)

Yerleşik ImageGen ile beş çağrı yapıldı. Kullanılan dört yeni ana PNG ve civciv/tavşanın pilot asılları `kaynak/v2/` altında. Çağrı başlangıcı ile PNG’nin yazılması arasında toplam yaklaşık 4 dakika 18 saniye geçti. İlk ve son çıktı dosyalarının yazılma saatleri arasındaki 7 dakika 17 saniye kodlama ve görsel incelemeyi de içeriyor.

| Çizim | Deneme | Süre ve çıktı saati (TSİ) |
|---|---:|---|
| Kedi | 1 | 49,6 sn · 19.22.45 |
| Panda | 1 | 53,0 sn · 19.23.47 |
| Kapibara | 2 | 49,9 sn · 19.24.46 ve 44,6 sn · 19.25.52 |
| Eski kedi kucak katmanı | 1 | 60,6 sn · 19.30.03 |
| Civciv, tavşan | 0 | — |

Bütün istemlerde sıcak koyu kahverengi kontur, yumuşak mat boyama ve şeffaf zemin istedim. Gerçekçi tüy, iri bebek gözü ve kirpik istemedim. İlk kapibara görselini kullanmadım. Kedi kucak çiziminin statik eski galeri sürümünde el pozunu koruyan bir ImageGen uyarlaması kullandım. Akış T el, kol, manşet, konum ve maske dosyaları kendi katmanlarıyla çalışıyor.

Yeniden paketleme komutu `python gelistirme/avatar_uretim/v2_hayvan_parti1.py` (Pillow, NumPy ve SciPy yüklü ortamla). Kıyafetler topluca üretilirse önce pilot ve kıyafet betiklerini, sonra parti betiğini çalıştır. Yayımlanan kucak dosyalarında özel hayvan katmanları paylaşılır. Türe göre yerleşim, dönme noktası, tepki metni ve ek katmanlar `public/av/pose/v2/manifest.json` içinde.

### ImageGen’e gönderilen istemler

**Kedi**

> Use case illustration-story. Draw one isolated full-body orange tabby kitten sprite with genuine transparent alpha, intended to be gently cradled by a child and also sit next to them. References 1 (rabbit) and 2 (child) establish line and shading style only. Match their dark warm chocolate-brown clean contours, softly painted layered matte colors and simple clear shapes. Facing LEFT, turned three-quarter toward the viewer. A sweet lean young cat, small relaxed almond eyes narrowed softly in contentment, pale warm cream muzzle, chest and front paws, simple broad amber stripes, upright triangular ears. Head nestled to the upper left, chest projecting left, forepaws tucked close at lower left, rump supported at lower right with all feet visible, short curled tail low to the right. A compact generally vertical sitting silhouette, neither tall nor flat, neutral expression, no eyelashes, no oversize baby eyes, no photoreal/furry texture, no props or shadows. Fill frame with generous clear margins; show the whole cat. One sprite only.

**Panda**

> Use case illustration-story. One isolated full-body giant panda cub sprite on genuine transparent alpha, meant to be held in a child's arms and sit next to them. References 1 (rabbit) and 2 (child portrait) establish illustration style only. Same thick dark warm brown outlines and softly painted matte volume, no realistic fur, no eyelashes or giant sparkle baby eyes. Round, chunky body, softly seated with rump to the right, facing LEFT three-quarter toward viewer, face tilted a little toward child at upper left. Small calm almond eyes within charcoal patches, clean cream face, rounded black ears separated from head silhouette and easy to isolate, charcoal paws resting close against lower front belly, feet supported across the bottom. Use very gentle charcoal and cream gradients, very simple markings. Keep it readable as a small icon. All paws visible, no props (reaction will wiggle ear), no cast shadow, no people, margins around entire centered sprite.

**Kapibara · ilk deneme**

> Use case illustration-story. Draw one isolated full-body seated capybara sprite with genuine transparent alpha, designed to sit next to a child or be cradled in their arms. References 1 (rabbit) and 2 (child) are style references only. Clean dark warm brown outlines and softly painted broad matte color planes, warm golden tan with a darker blunt long rectangular muzzle. True capybara proportions: chunky barrel body and rump to the right, short rounded ears, blunt broad nose, short paws, no tail showing. Looking LEFT in a three-quarter seated pose, tiny relaxed half-closed eyes, peaceful, small feet tucked under its wide rounded body. A single small orange fruit with one leaf on top of the crown. Orange's round silhouette must be separated from the ears and easy to isolate at its tangent contact with the crown. All body and paws visible within margins. No realistic fur, no oversized eyes or eyelashes, no added props, no ground, no shadows, no text, no people. Same warm children's book style as references.

**Kapibara · göz düzeltmesi**

> Use case precise-object-edit; preserve this same full-body warm illustrated golden-tan capybara character, shape, paws, plain transparent alpha and single orange exactly. Change only the near eye: slightly open the currently fully closed eyelid, showing a thin serene dark warm brown iris/pupil in a small half-open almond, with the upper lid heavy. Keep the eye unobtrusive and sleepy, no eyelashes, no prominent white, no sparkle except a subtle little tint. Keep the near eye at the same location and keep the small far facial details. Keep body framing and transparency.

**Eski kedi kucak çizimi**

> Use case precise-object-edit. The first reference is a game sprite and the sole target. Keep its square composition, real transparent alpha, child portrait, arm positions and visible fingers, dark brown warm outline, fill, linework, palette, scale and position pixel-aligned as closely as possible. Change only cat from first image to the character from second reference: same cream muzzle, cream chest and paws, relaxed narrow amber eyes and broad warm orange tabby stripes, no eyelashes. The cat is held reclining snuggly against chest, chin tucked toward child's cheek, with rump and curled tail at viewer left and head at viewer right, matching the first reference's exact cat silhouette and contour, especially along where it touches the child's hands. Preserve all original visible child art. No extra person, props, text or cast shadow. This is a transparent legacy layer asset.

## Hayvan partisi 2 (2 Ara)

Yerleşik ImageGen ile dört çağrı yapıldı. Çıktı sürelerinin toplamı 3 dakika 8 saniye. Dört ana PNG `kaynak/v2/` altında. Kucak için yapılan ilk yerel montajda göğüs ve önkol sınırında kesikler görüldü. Onun yerine kanonik köpeğin ImageGen kucak uyarlaması kullanıldı. V2 kucak için bu uyarlamadan yalnız hayvan ayrıldı.

| Çizim | ImageGen denemesi | Süre |
|---|---:|---:|
| Köpek | 1 | 53,7 sn |
| Fil | 1 | 31,3 sn |
| Papağan | 1 | 47,1 sn |
| Köpeğin kucak uyarlaması | 1 | 55,7 sn |

`PYTHONDONTWRITEBYTECODE=1 python gelistirme/avatar_uretim/v2_hayvan_parti2.py` kartları, poz görsellerini ve tepki karelerini PNG kaynaklarından üretir. Akış T köpek kolu ve eline ait dosyalar fil temasıyla da paylaşılır. Fil büyütüldükten sonra panonun sol kenarı için çocuk kutusu yeniden hizalandı. Papağanın kanat kareleri kendi çizimindeki kanattan alındı.

### ImageGen istemleri

**Köpek** · Tavşan çizimi stil referansı.

> Illustration sprite for the same children's avatar, use rabbit only as style reference: dark warm chocolate contour, softly painted matte volume, clean shapes, natural small brown eyes, no eyelashes, no realistic fur. ONE isolated full body young golden-caramel dog, cream muzzle/chest and lifted paw, with floppy rust-brown ears, sitting and facing LEFT in 3/4 view. The raised near front paw stretches diagonally toward viewer's LEFT with rounded toes pointing left, at middle of body height, supported by no object, to meet a child's hand just beyond the left edge of the silhouette. Other paws planted on bottom. Rump right. Tail sticks diagonally to upper RIGHT with clear gap from silhouette except where attaches at lower rump. Well defined clean curved edge between head and chest for animation. Entire dog within generous margins, single isolated sprite, true transparent alpha, no extra object, stroke, shadow, child or text.

**Fil** · Tavşan çizimi stil referansı.

> Illustration sprite for the same children's avatar. Use rabbit only for dark warm chocolate contour, softly painted matte volume, clean shapes, natural small brown eyes, no eyelashes, no realism. ONE isolated full body baby elephant in soft slate-blue gray, warm rose ear interiors, no tusks. Standing on all four feet, broad body extending to the viewer's RIGHT, facing LEFT in 3/4 view. Its short trunk reaches far to the LEFT, nearly horizontal with tip curving gently upwards at the height of its mouth, well separated against transparent space from all other anatomy beyond the trunk base, to touch a child's hand just beyond the left edge. Keep contour shape of nose readable at 80 px. Feet all flat; character feels calm and soft. Tight low compact horizontal silhouette; fill frame with adequate padding, true transparent alpha, no extra object, stroke, shadow, child or text.

**Papağan** · Tavşan çizimi stil referansı.

> Illustration sprite for same children's avatar. Match reference rabbit's dark warm chocolate contours, soft matte color volume, simple natural small brown eyes, no eyelashes or realistic feather texture. One isolated full body compact young green parrot with yellow-green face, ochre-orange hooked beak, bottle-blue accents on a single broad visible folded wing and short tail, turned LEFT in three-quarter profile. Approximately upright, long tail angled down RIGHT away from the feet. Both dark warm muted orange feet visibly grasp an invisible shoulder: feet curled at center-bottom, each toe legible against transparency, no perch or any other object. Near folded wing has a continuous visible warm-brown edge separating it from chest and clear silhouette to right, broad feather shapes. Small calm dark eye. Single sprite in frame with generous padding, true transparent background, no ground, no shadow, no child, no text.

**Köpek · kucak uyarlaması** · Eski kucak ve kanonik köpek referansları.

> Precise local sprite edit. First image is the source of the exact 640x640 child pose; keep its complete same framing, same child silhouette, face, clothing, hand placement and color, transparent background. The SECOND image is the canonical golden dog design to fit into the EXACT dog silhouette and compact tucked-in kucak pose occupied by the dog in the first image. Replace just that dog with the second dog's cream muzzle, warm chest, floppy dark rusty brown ears, golden caramel shape, dark chocolate outline and small gently smiling eyes. Dog's head is above the hands, its rump resting in the lower hand with forepaws tucked down and supported by the crossing front arm. Keep the front arm and both hands in front of the dog at the same position and size. Match all coordinates of the child and held dog relative to the first square frame. Nothing else changes. One illustration square with real transparent alpha, no props, no words, no cast shadow.

## Hayvan partisi 3 (3 Ara)

Yerleşik ImageGen ile beş ayrı istek yapıldı. Çağrı süreleri toplamı yaklaşık 3 dakika 54 saniye. Stil referansı onaylı tavşan PNG’si; kaynaklar `kaynak/v2/` altında. Böylece dükkân, Yanımda ve birincil poz aynı çizimi kullanıyor.

| Çizim | Deneme | ImageGen süresi |
|---|---:|---:|
| Aslan | 1 | 48,1 sn |
| At | 1 | 34,9 sn |
| Unicorn | 1 | 56,1 sn |
| T-Rex | 1 | 57,1 sn |
| Kuromi | 1 | 38,1 sn |

`PYTHONDONTWRITEBYTECODE=1 python gelistirme/avatar_uretim/v2_hayvan_parti3.py` WebP’leri kaynak PNG’lerden üretir. Aslanın ağız katmanı aynı çizimden türetildi. At, unicorn, T-Rex ve Kuromi’nin tepki kareleri de başlangıç çizimlerinden üretildi.

### ImageGen istemleri

Her çağrının ortak başlangıcı:

> Illustration sprite for the same children's avatar. Use the rabbit image only as STYLE reference: dark warm chocolate contours, softly painted matte volume, clean rounded forms, small natural brown eyes, no eyelashes, no realistic fur or scale texture. One full isolated character, genuinely transparent alpha background, generous uncropped padding, no floor, shadow, props, text or child.

**Aslan**

> A young golden lion cub sitting upright with its hindquarters tucked below, 3/4 profile looking slightly to viewer's left. Tiny plush warm terracotta mane that softly surrounds its head, child-friendly rounded ears and muzzle, resting smile with closed mouth, small tucked front paws placed in front of chest, short curved tail tucked alongside its feet. Compact vertical silhouette with a readable head and muzzle. This cub will nest in a child's crossed forearms.

**At**

> A chestnut baby horse foal with four hooves, facing LEFT in 3/4 profile. At the LEFT of the silhouette its cream muzzle points left, with its neck inclined down just enough for the lower muzzle to touch an invisible hand at about the middle of the animal's full height (ears much higher than nose, hooves at bottom). Four short sturdy legs beneath it and rump extending to viewer's right. Short soft russet mane and tail, simple blaze on forehead, clean silhouette. Keep the muzzle distinctly left of all other anatomy.

**Unicorn**

> A pale warm ivory baby unicorn foal with four hooves, facing LEFT in 3/4 profile, separate original character. Its muzzle points left and down to nuzzle an invisible hand at about the middle of its full height (ears and horn distinctly higher than muzzle, hooves at bottom). Little short golden spiral horn, flowing but compact pastel lavender/rose/celadon mane and tail, warm outline. Four short sturdy legs beneath it and rump extending right. Muzzle sticks left of all other anatomy.

**T-Rex**

> A friendly young sage-green Tyrannosaurus rex, full body biped facing LEFT in 3/4 profile. Head and gently rounded big nose at upper left, relaxed closed mouth with no visible teeth, subtle muted terracotta back accents. One tiny front arm sticks out dramatically LEFT below the chin at about 68% of the height from top to bottom, with very small rounded claw tips on a forepaw leveled to high five an invisible child just beyond the silhouette. Other arm small near chest. Thick tail sweeps to viewer's right, separate silhouette around tail tip. Two planted feet.

**Kuromi**

> Original non-official Kuromi fan illustration in a soft children's portrait style, a small upright white creature with short charcoal-black hood, two short pointed ears, little pink skull emblem, soft charcoal bat wings and a visible short pointed tail on the RIGHT. Facing left in 3/4 view, simple little face with visible separated eyes and a quietly mischievous closed smile. One white hand stretches toward viewer's LEFT at about 65% of full height for holding an invisible child's hand; the other arm near body. Tiny legs planted, tail free. Original fresh proportions and drawing, hand readable against transparency.
## Uzanma pozu (3 Ara)

Yerleşik ImageGen kullanıldı. İki poz için referans `cradle-tshirt-body.webp` ile `cradle-tshirt-front.webp` birleşimi ve ayrı ön kol katmanıydı. İki pozda da ilk çıktı kullanıldı. Fil hortumu için aynı filin dinlenme çizimi referans alındı. Ham görseller `gelistirme/kol_duzelt/kontrol/imagegen_ham/` altında.

### Reach-low

> Create a single isolated production sprite for children's storybook avatar compositing. Images are the existing grayscale shirt torso with its separate front arm layer, both style and exact shirt/neck reference. Keep the existing child's short neck stump and its flat cut at the top, front-facing child-sized chest, rounded shoulders, and simple charcoal-gray crew-neck T-shirt with a thin double seam on the collar, softly shaded cloth, medium warm dark coffee contour line around the avatar and thin warm brown inner linework. Gray neutral shirt and muted grayscale skin, soft matte painting in the same style. Draw only the headless upper torso from the flat cut at the top of the neck down through the waist. The previous arms seen in reference are a cradle pose and should be reposed. Viewer-left arm drops down and stays near the torso. Viewer-right arm reaches outward toward the right with a naturally rounded shoulder integrated with the chest, a short loose tee sleeve following the upper arm slanting down and out from the shoulder, a soft bent elbow, a naturally thick forearm angled outward, and a relaxed open hand with fingers extending to the right, gently curved together, palm turned slightly up, visibly open and ready to meet a small pet's paw. The upper arm should be longer than the short sleeve, with some visible skin before the elbow. Show the wrist connection and all fingers naturally. No square external block at the shoulder, no detached limbs, claws, hooked hand, flexed-bicep gesture, cropping of fingertips, pets, props, head, face, text, or environment. True transparent alpha all around the sprite. A square canvas with the sprite centered, all body and hand outlines safely inside; a straight bottom edge crop at waist. Childlike proportions closely match reference, particularly a compact neck and natural thickness of the arms. LOW REACH. The hand sits between the lower chest and waist. The forearm stays close to horizontal, carrying the palm out at the lower chest as if about to receive a dog paw. Keep hand lower than the viewer-right sleeve opening. The neck and center of the T-shirt remain aligned vertically.

### Reach-mid

> Create a single isolated production sprite for children's storybook avatar compositing. Images are the existing grayscale shirt torso with its separate front arm layer, both style and exact shirt/neck reference. Keep the existing child's short neck stump and its flat cut at the top, front-facing child-sized chest, rounded shoulders, and simple charcoal-gray crew-neck T-shirt with a thin double seam on the collar, softly shaded cloth, medium warm dark coffee contour line around the avatar and thin warm brown inner linework. Gray neutral shirt and muted grayscale skin, soft matte painting in the same style. Draw only the headless upper torso from the flat cut at the top of the neck down through the waist. The previous arms seen in reference are a cradle pose and should be reposed. Viewer-left arm drops down and stays near the torso. Viewer-right arm reaches outward toward the right with a naturally rounded shoulder integrated with the chest, a short loose tee sleeve following the upper arm slanting down and out from the shoulder, a soft bent elbow, a naturally thick forearm angled outward, and a relaxed open hand with fingers extending to the right, gently curved together, palm turned slightly up, visibly open and ready to meet a small pet's paw. The upper arm should be longer than the short sleeve, with some visible skin before the elbow. Show the wrist connection and all fingers naturally. No square external block at the shoulder, no detached limbs, claws, hooked hand, flexed-bicep gesture, cropping of fingertips, pets, props, head, face, text, or environment. True transparent alpha all around the sprite. A square canvas with the sprite centered, all body and hand outlines safely inside; a straight bottom edge crop at waist. Childlike proportions closely match reference, particularly a compact neck and natural thickness of the arms. MID REACH. The hand is held out at upper chest height, about level with the top half of the viewer-right sleeve and visibly below the shoulder's top edge. The upper arm still angles down and out, preserve natural shoulder slope. Forearm reaches mostly out to the side with only a shallow rise toward the hand as if greeting a pet. The hand remains far enough from the shoulder to clearly read as a reach, and the elbow below the palm. The neck and center of the T-shirt remain aligned vertically.

### Filin hortumu

> Precisely edit this isolated baby elephant sprite used in a children's storybook interface. Preserve the exact ears, face, eye expression, face direction, body, paws, tail, dimensions, registration, soft matte paint, colors and linework. Only change the blue trunk. Replace the long trunk silhouette that protrudes far to the left with the SAME elephant's trunk gently curling toward the viewer and then back to the right, lying across the lower cheek underneath the eyes. Its tip ends pointing to the RIGHT toward a child's hand which will be composited there. Put the small opening at the right-side tip at approximately 57% of the width and 57% of the height of the reference canvas, near the lower inside edge of its large pink ear. The trunk should be fully anatomically connected to the nose, with slight shading and folds like the old trunk. Do not cover the eyes or ears. No hand or human parts, no props, no other changes. Preserve all original placements and proportions for the unedited parts. True transparent background, wide landscape azimuth.

## Elimde v2 (3 Ara)

Yerleşik ImageGen ile saydam arka plan istendi. Gövde için sırayla `cradle-tshirt-body.webp`, `cradle-tshirt-front.webp` ve `reach-low-tshirt-body.webp` kullanıldı. Eşyaların stil referansı `cradle-tshirt-body.webp`. Gövde ve her eşya için ilk üretim kullanıldı. Ham PNG'ler [imagegen_ham](../elimde_v2/kontrol/imagegen_ham/) dizininde.

**İki el önde gövde**

```text
Production sprite for same children's storybook avatar as references. First shows neckline and sleeve / shoulder contour and texture of this exact child's front-facing charcoal crewneck tee torso, second is its forearm overlay reference only, third is another pose style reference. Draw one complete headless upper-body sprite front-facing, same neckline cut flat at very top of neck for separate head sprite and flat crop at lower waist, exact reference proportions and rounded shoulders, short sleeves stop before elbows. New pose: BOTH bent elbows point slightly down and out at sides, both forearms reach in front of belly toward the center, holding an IMAGINARY soccer ball. Orient both open hands inward with palms cupped around the sides of that invisible ball, four gently curved fingers on each hand aimed diagonally inward and up, fingers clearly silhouette as a single group with short ink separators, leaving a clear empty space about ONE HAND WIDTH between the two sets of fingertips, symmetric hand height just above waist (no crossing and no touching). Entire torso and both hands clearly visible. Consistent dark warm brown contour, softly matte painted flat colors, neutral charcoal solid T-shirt with soft folds and warm pale peach skin. Shaft of forearm naturally flows from upper arm and uninterrupted wrist. Flat transparent background, no head, NO object or ball, no labels, no separate arms. Fill frame with torso, no large outer margins.
```

**Eşya istemlerinin ortak başlangıcı**

```text
Use case: illustration-story. One isolated inventory sprite for a 2D children's storybook avatar. Use the attached image only as a style reference: rounded confident dark warm coffee brown ink outlines, clean near-flat matte fills with minimal smooth shading, no environmental lighting. Fill frame with the object while keeping a narrow transparent margin. No person, skin, hands, props, shadow beyond silhouette, texture grain, realism, text, checkerboard, or lettering. Real transparent background.
```

**football**

```text
A perfectly round classic black-and-off-white soccer ball with clean rounded pentagonal panels, almost straight on, smooth solid charcoal black and ivory with one very subtle soft shadow on bottom. One single drawn ball, not an emoji or product photo.
```

**book**

```text
A small open children's picture book as seen by the viewer in a child's hands, spread horizontally, pages facing forward and slightly up but readable as pictures. Cream flat pages, a dark teal cover with thin tan stacked page edges, central gutter, only simple colorful pictures: a tiny golden sun and hills on left, red roof house and tree on right. No marks that resemble writing.
```

**toycar**

```text
A small chunky hand-made wooden toy car, clear side view facing viewer's right, mostly honey colored smooth wooden body with a single red rounded low roof, two visible wooden wheels dark coffee brown tires with pale centers. One cohesive compact side silhouette, no extra details.
```

**flower**

```text
A small cheerful hand-tied daisy bouquet, five white daisies with warm golden centers, simple green stems and leaves, no paper wrapping, no vase. Compact flower heads spread above and all slim stems converge down to a diagonal bundle pointing bottom-left. The bottom quarter shows plainly visible tied green stems so that fingers can overlap them.
```

**kite**

```text
A small classic diamond paper kite flying in the air, four sections of red, golden yellow, turquoise and warm cream, canvas tilted slightly clockwise, with short trailing burnt-orange tail and two little bows. The kite control string and reel will be separate production layers, so draw only the kite and short tail, no long flight string.
```

**reel**

```text
A simple compact wooden kite string spool, wide and horizontal, a short cylinder flanked by flat round reddish wood end discs, wound golden cream string prominent in the center, side view with little depth. Draw only the spool, the string does not extend outside the silhouette.
```

## Saç partisi 2

Dokuz saç, yerleşik ImageGen ile ayrı ayrı düzenlendi ve her stil için ilk çıktı kullanıldı. `transparent_background=true` istendi. Düzenleme hedefi pilotun `../pilot_avatar/kaynak/imagegen/base.png` portresi, çizgi ve gölge referansı `../pilot_avatar/kaynak/pet_fox_imagegen.png` idi. Ham PNG’ler `kaynak/imagegen/` altında. Aşağıdaki ortak istemde `{style}` yerine tablodaki metin kullanıldı.

> Use case: precise-object-edit. Make a layered paper-doll source 2D sprite. Image 1 is the edit target. Image 2 fox is a line/shading style reference only. Change ONLY the hairstyle, adding {style}. Absolutely keep the child's facial anatomy, forehead width, eyes, ears, placement, skin, shirt, size, straight-on angle and framing pixel-matched to Image 1. Keep the same square composition. Match clean tapered contours and broad warm cel-painted highlights. For extraction use distinctive saturated cool BLUE-TEAL (deep petrol blue, cyan-teal highlights, and dark saturated navy outline) for EVERY hair pixel including shadows and edges. Keep eyebrows and both eyes clear. Cover the bald crown all the way from temple to temple with hair. Background truly transparent, no objects, logos or text. Keep the face landmarks and crown precisely in the original positions. No changes to poses or scale.

| Ham PNG | `{style}` |
| --- | --- |
| `buzz.png` | an ultra-short military buzz cut, with visible fine blue-teal stubble, close-fitting scalp silhouette and a neat defined natural hairline high on the forehead; both ears completely uncovered |
| `fringe.png` | a short neat haircut with a straight blunt horizontal fringe ending just above the eyebrows, compact crown, tight short sides ending above both completely exposed ears |
| `quiff.png` | a short hairstyle with a strong lifted front quiff brushed upward and backward in two broad readable sculpted locks, tight cropped sides, ears clear |
| `mohawk.png` | a narrow raised front-to-back mohawk strip centered on top of the scalp, recognizable straight from the front, cropped very short blue-teal hair stubble covering the entire scalp on both sides, ears clear |
| `messy.png` | a short windswept tousled haircut with several small overlapping softly bent locks pointing in differing directions, slightly asymmetrical, tight at the sides with visible ears; not a spiked crew cut |
| `wavy_medium.png` | medium-length loose broad S-shaped waves, ending at the level of both earlobes, with front locks partly covering both ears while leaving the cheeks and eyebrows open |
| `pigtails.png` | two matching low side ponytails hanging down forward onto the shoulders, one on each side, smooth center-parted crown, small teal hair ties near the bottom of each ear, full separate tails with visible ends, no braids or buns; leave both ears open above the ties |
| `half_up.png` | straight long silky hair along both sides of the face down over the shoulders and a small centered top bun made from only the upper half of the hair, distinct compact bun, front locks framing the cheeks and covering the ears |
| `curly_long.png` | long abundant defined soft round ringlet curls with broad painted highlights and clean lobed contour, framing both sides of the face and covering the ears, curling forward and extending below both shoulders; clear forehead and eyebrows |

- Yüz işaretleriyle hizalanan mavi-turkuaz saç piksellerinden 1024 px gri ana katmanlar ve maskeler çıkarıldı. 512 px WebP’ler `public/av/hair/` altında.
- Şapka altı ana kopyadan siperlikli ve başı saran bütün şapkaların ortak kestiği tepe alanı çıkarıldı. Her şapkanın kendi oturma maskesi görünür kenarı belirliyor. Kabarık perçem, ibik ve yarım topuz kapalı şapkaların içine giriyor. Açık taç tam saç katmanının üzerinde duruyor.
- Dalgalı orta boyda kulak katmanı ön dalgaların arkasına alındı. Yarım topuz ve uzun kıvırcıkta saç kulağı örttüğü için kulak çizimi gizleniyor. Kapalı kulak boşluğu denetimi, şapka varyantı ve boya referansı çıkarılmadan önce ana kopyada çalışıyor. Yan tutamların arasındaki koyu dolgu mevcut yöntemle başın arkasına eklendi.
- Erkek başlangıç havuzu asker tıraşı, kâküllü kısa ve dağınık kısayı içeriyor. Dağınık kısa, başlangıç görünümünde çıkabiliyor ve dükkânda 10 yıldız. Dalgalı orta boy iki öneri listesinde de yer alıyor. Denetim saç listesini katalogdan alıyor. Supabase dükkân satırları `0018_sac_partisi_2.sql` dosyasına eklendi.

Depo kökünden yeniden üretim sırası:

```sh
gelistirme/.venv/bin/python -B gelistirme/avatar_uretim/katmanlari_hazirla.py --sac2
gelistirme/.venv/bin/python -B gelistirme/avatar_uretim/paketle.py --sac2
gelistirme/.venv/bin/python -B gelistirme/avatar_uretim/sac_dolgu.py --sac2
gelistirme/.venv/bin/python -B gelistirme/avatar_uretim/bas/uret.py --sac2
gelistirme/.venv/bin/python -B gelistirme/avatar_uretim/onizle_sac2.py
```

`kaynak/onizleme_sac2.png` dosyasında oval ve geniş yüzlerle 180 adet 128 px birleşim ve dört saç rengiyle 36 adet 96 px portre incelendi. Tarayıcısız kontrol, gerçek sahne katmanlarından 135 portre, v2 tavşan kucak ve file uzanma birleşiminde saçın yüzle aynı dönüşümü aldığını doğruladı. Kucak ve uzanma örnekleri katmanlardan birleştirilerek gözle de incelendi. 911 mevcut grafik dosyasının SHA-256 özeti ve mevcut 14 saç dahil önceki manifest kayıtları aynı kaldı. `npm run build` geçti. `npm run lint` sıfır hata verdi ve 25 mevcut uyarı başlangıçla birebir aynıydı. SQL satırları üretilen katalogla eşleşti, veritabanına uygulanmadı.

## Şapka partisi 2

On iki çizim için ayrı yerleşik ImageGen çağrısı yapıldı. Faz 2'deki üç pilot referansı aynı sırayla kullanıldı: `base_skin1.png` baş geometrisi, `hat_cap.png` görünüş ve ölçek, `pet_fox_imagegen.png` kontur ve boyama. Çağrılarda `transparent_background=true` seçildi. Ham PNG'ler `kaynak/imagegen/sapka2/`, 1024 px ana kopyalar ve boya maskeleri `kaynak/hat/` altında.

### ImageGen istemleri

> Use case: stylized-concept. Create a single isolated headwear accessory layer for the supplied original child avatar. Subject: {subject}. Image 1 is the avatar geometry reference; Image 2 is the accessory viewpoint and scale reference; Image 3 is the contour and cel-painted style reference. Deliver only the requested accessory on genuine transparent RGBA, like a removed paper-doll wardrobe layer. No child, head, hair, skin, face, hands, display stand, ground, drop shadow, background, writing or logos. Straight-on front-facing orthographic view. Clean rich tapered outlines, broad painted 2D cel shading and smooth well-defined silhouette matching Image 3. Leave generous fully transparent margins. {fit}

- Fiyonklu bant, çiçek taç ve parti külahı için `{fit}`, “This is hair decoration with an open crown.”
- Diğer çizimler için `{fit}`, “The lower main front edge must cover the upper scalp down to the pilot cap line, with a smooth broad brow contact. Leave eyebrow area and face opening entirely clear.”

| PNG | `{subject}` |
| --- | --- |
| `beret.png` | a soft slanted French beret, overhang tilted to viewer right, visorless with a gently curved broad brow hem, entire fabric saturated petrol blue and teal |
| `straw.png` | a wide-brimmed woven honey-gold straw sunhat, straw in strictly warm yellow brown tones, with a broad saturated blue-teal ribbon around the crown; use no blue outside the ribbon |
| `bow_band.png` | an open, thin curved blue-teal fabric hairband with a large matching tied bow on viewer right, all blue-teal; curve over a broad round hair silhouette like an inverted U, with genuine transparency everywhere below the thin arc and no filled crown |
| `flower_crown.png` | an open curved flower wreath hairband with white daisies, pink roses, tiny green leaves, inverted U shaped narrow connected garland with clear transparent opening below, full arrangement curves from temple to temple over a broad hair silhouette |
| `party.png` | a small blue-teal party cone tilted gently to viewer right, with warm ivory polka dots and a little matching blue-teal pompom at the tip; this tiny perch accessory sits on the hair, narrow cone base, no straps |
| `chef.png` | a white puffy chef toque with broad rounded gathered crown, readable warm off-white shading, deep fitted white brow band and a gentle arch to the lower edge |
| `fire.png` | a glossy red firefighter helmet, wide broad curved brim with longer rear lip subtly visible at the sides from the front, a single plain gold shield emblem without lettering at the front; ends above ears |
| `grad.png` | a saturated deep petrol blue mortarboard graduation cap with a broad square top, visible shallow diamond top surface above a rounded fitted skull cap, warm gold tassel drapes from the right edge and stays to the side of the temple, entirely blue-teal cloth |
| `viking.png` | a whimsical polished gray-silver Viking helmet with two curved small creamy ivory horns, soft rounded dome and gently curved brow band, ends above ears, no nose guard |
| `bunny.png` | a fitted blue-teal soft fabric bunny-ear beanie with two upright long rabbit ears, wide folded cuff, blue-teal wool and warm ivory inner ear inserts, like a beanie with clearly readable rabbit ears |
| `bike.png` | a rounded sporty bicycle helmet with blue-teal hard shell, charcoal vents and a broad curved lower helmet edge, two fine dark strap ends at the outermost sides kept short and close to the shell, clear temple and eye zone |
| `sailor.png` | a round white sailor cap with a softly puffed white crown, wide distinct navy blue brow band with gently curved lower edge and no emblem, writing, or visor |

### Oturuş ve yeniden üretim

Fiyonklu bant ve çiçek taç tam saçın üstüne oturur. Küçük külah da saçı kesmeden başa oturur. Külahın alt ortası ile saçın o noktadaki tepe kesiti arasındaki fark her saç için yerleşim kaydırması olarak ölçülür. Kapalı başlıklar kendi oturma çizgisine göre tam ön saçtan kesilir. Hacimli saç mevcut sıkıştırma kuralıyla şapkanın iki yanına çıkar. Başörtüsü görünümünü korur. Renk maskesi turkuaz kumaştan çıkarılır. Hasır, puantiyeler, mezuniyet püskülü ve tavşan kulağının içi kaynak rengini korur.

Depo kökünden sırasıyla çalıştırın.

```sh
gelistirme/.venv/bin/python -B gelistirme/avatar_uretim/faz2_katmanlari_hazirla.py --sapka2
gelistirme/.venv/bin/python -B gelistirme/avatar_uretim/paketle.py --sapka2
gelistirme/.venv/bin/python -B gelistirme/avatar_uretim/bas/uret.py --sapka2
gelistirme/.venv/bin/python -B gelistirme/avatar_uretim/onizle_sapka2.py
```

Hazırlama betiği yalnız yeni ana kopyaları yazar. Paketleme betiği bunlardan WebP, boya maskesi ve katalog rengini üretir. Baş betiği yeni şapkaların kesme maskelerini ve oturuşunu ekler. Saç partisi 2'nin ortak kesimi kendi önceki şapka setinden hesaplanır. Yeni fiyatlar manifestten okunur. Yerel SQL geçişi `0019_sapka_partisi_2.sql` aynı katalog satırlarını kullanır.

Bere, hasır ve tavşan başlıklarının yerleşimi, tepe çizgisinin üstündeki ince ten açıklığını kapatacak biçimde yükseltildi. Bere, hasır, mezuniyet kepi ve tavşan beresi başörtüsünde biraz daha yukarı oturur. İtfaiyeci kaskı ve boynuzlu miğfer hiçbir yüz ve kulak boyutunda opak kulak alanına girmedi. Bisiklet kaskının ince kayış ucu kulağın üst kenarına oturur. Kulaklar mevcut kuralla çizilir.

`kaynak/onizleme_sapka2.png` içinde 384 adet 128 px portre ve altta 25 eşyalık tek renk sırası incelendi. Gerçek `sceneParts` çıktısından sekiz saç ve on iki şapka için kucak, köpekle temas, file uzanma ve Elimde sahnelerinde 384 dönüşüm karşılaştırıldı. Eşyanın kendi oturuşu çıkarıldığında yüzle şapkanın ölçeği ve konumu eşleşti. Önceki manifest kayıtları ve 1.038 dosyanın SHA-256 özeti aynı kaldı. `npm run build` geçti. `npm run lint` sıfır hata verdi ve 25 mevcut uyarı değişmedi. SQL kayıtları çalışma zamanı kataloğuyla eşleşti. Geçiş veritabanına uygulanmadı.

## Kıyafet partisi 2

Yerleşik ImageGen’de her kıyafet için ayrı çağrı yapıldı. 12 ham RGBA kaynağı `kaynak/imagegen/kiyafet2/` altında. Düzenleme hedefi `../pilot_avatar/kaynak/imagegen/base.png`, stil referansı `kaynak/imagegen/faz3_clothes_collared_sweater.png`. Her çağrıda `transparent_background=true` seçildi.

### ImageGen istemleri

Ortak başlangıç, kıyafet cümlesi ve ortak bitiş birleştirildi.

> Use case: precise-object-edit. Image 1 is the edit target for an original 2D paper-doll avatar. Image 2 is a style reference only for garment outlines and painting. Replace ONLY the T-shirt and bare arms below the sleeve if appropriate, with this garment:

- `knit_sweater` — Chunky saturated teal cable-knit sweater, ribbed round neck and cuffs, a single ivory snowflake on the high chest.
- `denim_jacket` — Medium denim blue button-front jacket with two distinct buttoned flap chest pockets, open just enough at the top to show a white tee.
- `plaid_shirt` — Buttoned lumberjack shirt in saturated teal and darker teal buffalo check, elbow-length sleeves, neutral buttons and neatly folded collar. All plaids and their shading are shades of teal.
- `pajama` — Soft saturated teal pajama top with little golden yellow stars, long sleeves and an ivory piped collar.
- `raincoat` — Shiny saturated teal raincoat with chunky charcoal buttons and an empty hood folded down behind the neck, clear below chin.
- `dress` — A short ruffled sleeve dress bodice in saturated teal, with an ivory white round Peter Pan collar. Short sleeves above elbow; bare skin below.
- `vest` — Buttoned saturated teal fitted vest over a plain white long-sleeved collared shirt, no bow tie. White sleeves, buttons and collar are fixed-color.
- `basketball` — A sleeveless saturated teal basketball jersey with an ivory star on the high chest and simple white piping. Bare exposed shoulders and upper arms below the jersey armholes.
- `firefighter` — Dark ochre yellow firefighter turnout jacket with wide yellow and gray reflective bands across chest and sleeves, no helmet.
- `chef` — Plain white double-breasted chef coat with two rows of charcoal buttons and a small red tied neckerchief, no hat.
- `pirate` — Open-front warm brown pirate frock coat over a burgundy and ivory horizontal striped shirt, with a plain dark belt and a brass clasp high enough to fit the portrait crop. No weapon or hat.
- `princess` — A saturated teal princess dress bodice with puffy short sleeves, a small gold-and-pink jewel ornament on the high chest and a few subtle ivory glints. Bare skin below the short sleeves, no crown.

> Preserve the exact bald head, ears, jaw, chin, neck, expression, horizontally centered pose, square canvas, and size and position of the full bust. Original warm hand drawn game ink and soft cel shading. Keep the avatar body extending through the very bottom edge with no hem visible. Match or slightly expand the original torso outline so this garment can be cut out and composited over the same child; keep the torso center, neck opening and framing. Sleeve anatomy should follow the original shoulders. For teal fabric use distinct cyan-teal hues even in highlights and shadows for pixel-based recoloring. No hands, brand, logo, lettering, extra accessory or backdrop. True transparent RGBA.

### Katmanlar ve yeniden üretim

- Baş ve bel hizaları ayrı referanslarla sabitlendi. Böylece yüz hizalamasındaki küçük farklar en alttaki kol çizgisini dışa açmıyor. Turkuaz kumaş piksel maskesiyle boyanıyor. Kar tanesi, yıldız, beyaz parçalar, taş ve fermuar/düğme ayrıntıları kendi renklerini koruyor. Ayakta kısa kollu parçalarda açık kol için ayrı ten maskesi var. İtfaiyeci ve korsan yakalarında renk seçimi yerine ImageGen’deki yaka hattı izlendi. Korsanın açık yakasındaki ten ayrı maskelendi.
- Dükkan kartları aynı ImageGen çiziminden kırpıldı. Kucak ve avuç için `v2_kiyafet/uyarla.py`, temas için `temas_kolu/uyarla.py`, uzanma ve Elimde için ilgili `uret.py` kullanıldı. Kedi ve köpek kucağı ortak kucak gövdesini kendi hayvan katmanıyla kullanıyor.
- Katalog fiyatları ana manifestte. Denetim listesi manifestten türetiliyor. `0020_kiyafet_partisi_2.sql` kabul edilen 11 kaydı içeriyor.

Depo kökünden çalıştır:

```sh
OPENBLAS_NUM_THREADS=1 gelistirme/.venv/bin/python -B gelistirme/avatar_uretim/kiyafet2_uret.py
gelistirme/.venv/bin/python -B gelistirme/avatar_uretim/onizle_kiyafet2.py
```

Her iki betik de kıyafet kısa adlarıyla seçili çalıştırılabilir. Önizleme açık ve koyu tende, boyanabilir parçalarda mavi, kırmızı ve yeşille 128 px örnekler içerir. Yağmurluk uzun dalgalı saçla, dört takım kendi şapkasıyla gösterilir.

- Basketbol formasında ayakta omuz ve kollar ayrı ten maskesiyle doğru boyandı. Ancak kucakta ve Elimde’de kısa kollu poz tabanının kol dikişi iki uyarlama sonrasında da seçiliyordu. Bu yüzden formanın ham çizimi ve renkli kontrol örnekleri saklandı. Forma mağaza manifesti, poz manifestleri ve SQL dışında bırakıldı. Kontakt kâğıdının son kısmı bu 12. çizimin kontrollere giren son halini gösterir.
- Önceden var olan 947 varlık dosyası SHA-256 ile bayt bayt doğrulandı. Mevcut manifest girdileri aynı değerleri koruyor. `held/poses.json` dahil poz manifestlerine yalnız yeni kıyafet girdileri eklendi.

## Erkeksi yüz

Dükkânın **Görünüşüm → Yüz** bölümüne 13 ücretsiz parça eklendi. Erkek başlangıç havuzları ve önerileri güncellendi. Kız başlangıç havuzu ile kayıtlı eşya kimlikleri korundu. `0021_erkeksi_yuz.sql` dükkân satırlarını ekler. Migration çalışma sırasında Supabase’e uygulanmadı.

Yerleşik ImageGen ile on kaynak PNG üretildi. Çizimler `kaynak/imagegen/erkeksi_yuz/` altında. Yeniden paketlemek ve 128 px önizlemeyi üretmek için depo kökünden şu iki komutu çalıştırın.

```bash
gelistirme/.venv/bin/python -B gelistirme/avatar_uretim/erkeksi_yuz_uret.py
gelistirme/.venv/bin/python -B gelistirme/avatar_uretim/onizle_erkeksi_yuz.py
```

- Üç yeni göz ve üç kirpiği kırpılmış göz, 512 px açık, kapalı, boş ve hareketli iris katmanları ile açıklık ve renk maskelerine sahip. Renk referansları `public/av/features/refs.json` içinde. Yeni gözlerin ten geçişi, tabandaki ve yeni katmanlardaki gözlerin kapladığı alanın çevresinde yumuşatıldı. Sade gözler `kirpiksiz_goz.py` ile mevcut yumuşak, iri parlak ve çekik gözden türetildi.
- İki ağız çizimi saydam katman olarak bağlandı. Taban gülümsemesinin üstüne, komşu ten piksellerinden hazırlanmış ve seçili tene göre boyanan bir katman gelir. Yara bandı ve toz kendi renklerinde kalır ve gözlükten önce birleşir.
- `kaynak/onizleme_erkeksi_yuz.png` 234 portrede altı yüz şekli, açık ve koyu ten ile üç gözlük durumunu gösterir. Son sırada altı yeni gözün kırpma, sola ve sağa bakma kareleri yer alır. Üretim katman seçimleri ayrıca beş ten, dokuz ifade ve portre, kucak, temas, uzanma, Elimde sahnelerinde denetlendi.

### Yerleşik ImageGen istemleri

Her çağrıda gerçek alfa istendi. Stil ve ölçek referansı olarak pilot `gelistirme/pilot_avatar/kaynak/imagegen/base.png`, yerleşim referansı olarak Faz 8 `features_atlas.png` verildi. Ortak istem, Türkçe okul oyunu için önden görülen, sıcak kahverengi mürekkepli ve hafif gölgeli 2B sprite’lar istedi. Kare tuvalde yalnız parça çizildi. Cilt, yüz, arka plan, gölge, yazı ve ızgara çizgileri çıkarıldı.

| Kaynak | İstemin parça tarifi |
| --- | --- |
| `sharp.png` | Üstte iki açık, altta karşılık gelen iki kapalı göz. Keskin ve düz üst kapak, hafif alçak iç uçlar, krem göz akı, merkezde kahverengi iris. |
| `bold.png` | Üstte iki açık, altta karşılık gelen iki kapalı göz. Gevşek ve biraz kısık açıklık, kalın ve neredeyse düz üst kapak. |
| `small.png` | Üstte iki açık, altta karşılık gelen iki kapalı göz. Küçük yuvarlak göz, hafifçe yükselen alt kapak, gülerek kapanan iki yay. |
| `angled.png` | Kalın, köşeli, iç uçları hafif alçalan iki kararlı kaş. |
| `thick_flat.png` | Üstü ve altı neredeyse yatay, dışa doğru hafif incelen iki gür kaş. |
| `scar.png` | İki kalın düz kaş. Sağdakinde gerçek alfaya açılan küçük çapraz çentik. |
| `grin.png` | Sağ ucu yükselen küçük yamuk sırıtış, ince kahverengi kontur ve az miktarda krem diş. |
| `confident.png` | Sağ köşesi hafif yukarı kalkan, tek çizgiden oluşan küçük kapalı gülümseme. |
| `bandaid.png` | Sağa doğru yaklaşık 25 derece yükselen küçük bej yara bandı, yuvarlak uçlar ve ortada bez ped. |
| `dirt.png` | Kompakt, düzensiz, yarı saydam kuru toprak lekesi, kahverengi benekler ve kesik kenarlar. |

Açık gözlerde kirpik, eyeliner, kapak çizgisi, ten ve süs kullanılmadı. Her iriste bir küçük parıltı istendi.

## Erkeksi hayvanlar

Yerleşik ImageGen ile üç ana çizim ve aslanın ağız tepki çizimi üretildi. Türlerin önceki kanonik çizimleri poz ve kadraj, onaylı tavşan çizimi ise kontur ve mat boyama için referans alındı. Yeni saydam PNG'ler `kaynak/v2/` altında. Önceki hamlar ve dükkân kartları `kaynak/imagegen/erkeksi_hayvan/eski/` altında.

- Aslanın altın gövdesi, koyu kızıl kenarlı gür yelesi ve belirgin kaşları var. Ön patileri göğüs hizasında, oturuşu dik ve gülümsemesi kapalı. Tepki istemi aynı çizimin yalnızca ağzını, koyu ağız içi ve küçük bir dille, yumuşak bir kükremeye açtı.
- Atın koyu kestane gövdesi, siyaha yakın dalgalı yelesi ve kuyruğu, beyaz akıtması, uzun bacakları ve boynu var. Sola bakan burun mevcut ele oturacak şekilde yerleştirildi. Baş ve yele tepkisi burun temasını koruyor.
- T‑Rex'in orman yeşili gövdesi, koyu yeşil-lacivert sırt şeritleri, açık yeşil karnı, küçük beyaz dişleri ve kalın bacakları var. Sola uzanan ön pati çak yapıyor ve ikinci tepki karesinde hayvan sıçrıyor.

Dükkân ve Yanımda aynı kartı kullanıyor. Kucak ve uzanma ana çizimden paketlendi. Elimde, bu sahnelerin tepki karelerini kendi yerleşim sınırlarıyla kullanıyor.

```sh
PYTHONDONTWRITEBYTECODE=1 python gelistirme/avatar_uretim/v2_hayvan_parti3.py --animals lion horse trex
PYTHONDONTWRITEBYTECODE=1 python gelistirme/avatar_uretim/onizle_erkeksi_hayvan.py
```

[kaynak/onizleme_erkeksi_hayvan.png](kaynak/onizleme_erkeksi_hayvan.png) eski ve yeni dükkân kartlarını ve 126 sahnenin 336 karesini 160 pikselde gösteriyor. Kucak, uzanma, Yanımda ve beş Elimde eşyası tişört, tulum ve formayla, açık ve koyu tende incelendi. Uzanma karesinde burun ve pati teması alfa örtüşmesiyle de doğrulandı.

Üretim derlemesi ve `git diff --check` geçti. Lint başarılı çıktı ve başlangıçtaki 26 uyarı değişmedi. SHA‑256 karşılaştırmasında `public/av` altındaki 1.282 dosya aynı kaldı. Yalnızca üç türe ait 14 WebP ve iki manifestin ilgili kayıtları güncellendi.
