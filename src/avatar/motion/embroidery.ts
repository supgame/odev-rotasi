// Dış çizgiyi, manşeti veya yüzü değiştirmeden o pozda en okunur kalan
// göğüs / omuz alanını bulur. X ve Y aynı fiziksel uzunluk birimindedir.
export type Anchor = { x: number; y: number; w: number; h: number; accents?: number }
export type RoundedFrame = {
  x: number; y: number; size: number
  edge: 'portrait' | 'ordinary' | 'encounter' | 'outer'
  motion: 'free' | 'stage' | 'lean' | 'still'
}

// CSS inset ve overflow köşelerinin alt elipsi. d, dikey orta eksene uzaklık.
function roundedEnd(d: number, edge: number, rx: number, ry: number, base: number) {
  const u = Math.max(0, 1 - (.5 - d - edge) / rx)
  return u >= 1 ? 0 : base - ry + ry * Math.sqrt(1 - u * u)
}

function frameEnd(edge: RoundedFrame['edge'], d: number) {
  if (edge === 'portrait') {
    // Tekli portrenin elipsi %98'den sonra saydamlaşır.
    return Math.max(.58, .46 + .54 * Math.sqrt(Math.max(0, .98 ** 2 - (d / .49) ** 2)))
  }
  // Arkadaşlı sahne, %50 / %99 noktasından %90 boyuta küçülür.
  const outer = (roundedEnd(.9 * d, .02, .21, .16, .99) - .099) / .9
  // Temas anında iç kavis yoktur. Elimde'de ikinci bir inset vardır.
  if (edge === 'outer') return outer
  const inner = roundedEnd(d, 0, .26, .14, 1)
  return Math.min(inner, outer, edge === 'encounter' ? roundedEnd(d, .02, .22, .15, .99) : 1)
}

export function visibleRows(box: RoundedFrame | undefined, n: number, garment: string) {
  if (!box && !garment.startsWith('pose/v2/')) return
  const limit = new Int32Array(n)
  if (!box) {
    // Avucumda ve Kucağımda çizimleri kendi 512'lik sahnesini doldurur.
    // poseV2.css'teki alt kesim, yuvarlak panelin içinde de geçerlidir.
    for (let i = 0; i < n; i++) {
      const d = Math.abs((i + .5) / n - .5)
      const bottom = Math.min(roundedEnd(d, 0, .23, .15, .99), frameEnd('outer', d))
      limit[i] = Math.floor(bottom * n) - 2
    }
    return limit
  }
  // Kâğıt uçağın tüm hareketi 80 birimin ilk 72'sinde kalır.
  // Yanımda pozunda bu saydam alt payı ikinci kez kırpmak uzun saçın
  // yanındaki uçağı okunamayacak kadar küçültür.
  const plane = box.edge === 'ordinary' && box.motion === 'free' && garment === 'clothes/tshirt.webp'
  for (let i = 0; i < n; i++) {
    const x = box.x + (i + .5) * box.size / n
    const d = Math.abs(x - .5)
    let bottom = frameEnd(box.edge, d)
    if (box.motion === 'lean') {
      // Kurda ve kaplana yaslanma, %35 / %100 merkezinden 4° dönüş ve
      // %2,5 aşağı öteleme. Alt %42'de yatay kayma en çok %3,2.
      const drop = .025 + Math.max(0, x - .35) * .07 + .0011
      bottom = Math.min(bottom, frameEnd(box.edge, d + .032) - drop)
    } else if (box.motion !== 'still') {
      // Gövde %50 / %100 noktasında, bütün sahne ise %50 / %50'de
      // sıçrar. Yalnız serbest gövdede başın bakışı da kumaşı oynatır.
      const free = box.motion === 'free'
      const pivot = free ? 1 : .5
      const radius = d + (free ? .015 : 0)
      const gaze = free ? d * .028 + .0002 : 0
      const jump = pivot + (frameEnd(box.edge, 1.04 * radius) - pivot) / .94
      // Dönüş eğrisi cubic-bezier(.3,1.5,.5,1) %108'e ulaşır.
      const land = pivot + (frameEnd(box.edge, 1.0024 * radius) - .0072 - pivot) / .9968
      bottom = Math.min(bottom, jump, land) - gaze
    }
    // Diğer nakışlarda tuval yuvarlaması için iki piksel daha bırak.
    const row = (bottom - box.y) * n / box.size
    limit[i] = plane ? Math.ceil(row) : Math.floor(row) - 2
  }
  return limit
}

// Orta örgü, düğme sırası, el veya ip göğsü daraltıyorsa dış cep ya da
// omuz daha geniştir. Tercih yine gerçek, boş kumaşın boyutuna bağlıdır.
const widePocket = new Set([
  'clothes/knit_sweater-card.webp', 'held/princess-body.webp',
  'pose/reach/reach-mid-pajama-body.webp', 'goal/yamal/clothes/pajama.webp',
  'goal/yamal/clothes/blazer.webp',
])

export function embroidery(alpha: Uint8ClampedArray, n: number, bounds: number[], bottom: number, card: boolean, garment = '', roundedFrame?: RoundedFrame): Anchor {
  const [left, top, width, height] = bounds
  const end = Math.min(n - 1, Math.floor(bottom * n), top + height - 1)
  const target = Math.min(n * (card ? .108 : .075), width * .193, height * .293)
  const field = new Float32Array(n * n)
  const rows = visibleRows(roundedFrame, n, garment)
  // Kumaş üzerindeki her noktanın en yakın dış kenara, yaka deliğine,
  // düğme şeridine veya öndeki saydam olmayan parçaya uzaklığı.
  for (let y = Math.max(1, top); y < end; y++) for (let x = Math.max(1, left); x < Math.min(n - 1, left + width); x++) {
    const i = y * n + x
    if (alpha[i * 4 + 3] < 127 || (rows && y >= rows[x])) continue
    field[i] = Math.min(1 + field[i - 1], 1 + field[i - n],
      1.414 + field[i - n - 1], 1.414 + field[i - n + 1])
  }

  // Fotoğrafta üst gövde, ürün kartında tüm çizim görünür. Tercih edilen
  // yer düğmelerin, fermuarın ve bağcıkların iki yanındadır.
  const compass = garment === 'goal/yamal/clothes/vest.webp' || garment === 'clothes/vest.webp' ||
    garment === 'pose/v2/palm-vest-body.webp'
  const palm = garment.startsWith('pose/v2/palm-')
  // Montun kabartılı gözleri arası dar. Uzatılan kolda bu boşluk
  // genişliyor. Cekette iğnenin sığacağı iki yaka kanadını karşılaştır.
  const locationWeight = garment === 'pose/v2/palm-winter-coat-body.webp' ? .2 :
    garment === 'clothes/blazer.webp' && roundedFrame?.edge === 'portrait' ? .4 : 1
  // Ceketin önü daraldığında kitap için dirsekte geniş bir kumaş kalır.
  const sleevePenalty = garment === 'pose/v2/palm-blazer-body.webp' ? .14 : .28
  // Bebek yakasının altı açıkken nakış ortada kalır. Arkadaşın yanında
  // gövde büyüyüp bu alan daralırsa omuzdaki geniş kumaşı da değerlendir.
  const centeredDress = garment === 'clothes/dress.webp' && bottom >= .84
  const row = centeredDress ? .8 : garment === 'clothes/dress-card.webp' ? .65 : card ? .56 : .52
  const y0 = top + (end - top) * row
  const center = left + width * (palm ? .39 : .5)
  const offset = width * (widePocket.has(garment) ? .205 : centeredDress ? .06 : .13)
  let best = -Infinity, x0 = 0, y1 = 0, size = 0
  for (let y = end - 1; y >= Math.max(1, top); y--) for (let x = Math.min(n - 2, left + width - 1); x >= Math.max(1, left); x--) {
    const i = y * n + x
    if (!field[i]) continue
    const d = field[i] = Math.min(field[i], field[i + 1] + 1, field[i + n] + 1,
      field[i + n - 1] + 1.414, field[i + n + 1] + 1.414)
    const delta = Math.abs(Math.abs(x - center) - offset)
    // Göğsü saç veya arkadaş kapattığında görünür bir kolu, göğüste
    // küçücük kalacak bir işarete tercih et.
    // Avuçtaki arkadaşa uzatılan kol ölçülen kumaşın sağını genişletir.
    const forearm = palm ? Math.max(0, x - center - width * .21) * sleevePenalty : 0
    const score = Math.min(target, d) - locationWeight * .087 * delta - locationWeight * .11 * Math.abs(y - y0)
      + (x < center ? locationWeight * .06 * target : 0) - locationWeight * forearm
    if (score > best) {
      best = score
      x0 = x
      y1 = y
      // Pusula yuvarlaktır. Çapraz kolda düğmenin yanındaki dar cepte
      // çizimin 80 birimlik karesinin boş köşeleri için pay ayırma.
      size = Math.min(target * 2, d * (compass ? 2.08 : 1.93))
    }
  }
  // Önünde el veya arkadaş varsa nakış kumaşın görünen tarafında kalır.
  // Her iki ekseni aynı piksel uzunluğundan hesapla, yuvarlak arması basık olmasın.
  if (!size) return { x: 0, y: 0, w: 0, h: 0 }
  return { x: (x0 - left + .5) * 280 / width, y: (y1 - top + .5) * 190 / height,
    w: size * 280 / width, h: size * 190 / height }
}
