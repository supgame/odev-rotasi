import { createRoot } from 'react-dom/client'
import '../src/index.css'
import { Avatar } from '../src/avatar/Avatar'
import { check, comboLayout, comboPixels, contactOverlap, makeCombo, SCENES, type Combo } from '../src/avatar/audit'

const size = 256
const hair = 'hair_curly_long'
const shirt = makeCombo('yan-normal', { hair, clothes: 'clothes_tshirt' }, 'Tilki · tişört')
const jersey = makeCombo('yan-normal', { hair, clothes: 'clothes_jersey_icardi' }, 'Tilki · forma')
const lightPoint = makeCombo('yan-iri', { hair, skin: 'skin_light' }, 'Ejderha · açık ten işaret eli')
const darkPoint = makeCombo('yan-iri', { hair, skin: 'skin_dark' }, 'Ejderha · koyu ten işaret eli')
const foxRotor = makeCombo('yan-normal', { hair, hat: 'hat_propeller' }, 'Tilki · pervane')
const dragonRotor = makeCombo('yan-iri', { hair, skin: 'skin_light', hat: 'hat_propeller' }, 'Ejderha · pervane')
const car = makeCombo('yan-normal', { hair, held: 'held_toycar' }, 'Tilki · döndürülmüş araba')
const flower = makeCombo('yan-normal', { hair, held: 'held_flower' }, 'Tilki · döndürülmüş çiçek')
const kite = makeCombo('yan-normal', { hair, held: 'held_kite' }, 'Tilki · iki katmanlı uçurtma ipi')
const cappedKite = makeCombo('yan-normal', { hair, hat: 'hat_pom_navy', held: 'held_kite' }, 'Tilki · şapkalı uçurtma ipi')
const mirrored = makeCombo('yan-iri', { hair, held: 'held_football' }, 'Ejderha · aynalı Elimde arkadaşı')
const order = new URLSearchParams(location.search).get('order') === 'jersey' ? 'jersey' : 'shirt'
const cases = [
  ...(order === 'shirt' ? [shirt, jersey, foxRotor] : [foxRotor, jersey, shirt]),
  makeCombo('temas-kopek', { hair }, 'Köpek · temas'),
  makeCombo('temas-kedi', { hair }, 'Kedi · temas'),
  makeCombo('temas-elephant', { hair }, 'Fil · uzanma'),
  makeCombo('temas-trex', { hair }, 'T-Rex · yeni temas'),
  makeCombo('avuc-civciv', { hair }, 'Civciv · v2'),
  makeCombo('yan-normal', { hair, held: 'held_football' }, 'Tilki · Elimde top'),
  car, flower, kite, cappedKite, mirrored,
  makeCombo('temas-horse', { hair }, 'At · elma'),
  makeCombo('temas-unicorn', { hair }, 'Tek boynuzlu · çiçek'),
  ...(order === 'shirt' ? [lightPoint, darkPoint, dragonRotor] : [dragonRotor, darkPoint, lightPoint]),
  makeCombo('pose_side-tiger', { hair }, 'Kaplan · sokulma'),
]
const gestureCases = new Set(['temas-trex', 'temas-horse', 'temas-unicorn', 'yan-iri'])
const paintedGestures = new Map<Combo, Uint8ClampedArray>()
const coveredCordPixels: number[] = []
const svgIds = new Set<string>()
const output = document.querySelector<HTMLElement>('#sonuc')!
const messages = [`Önbellek sırası: ${order}`]

function assert(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message)
}

function checkSyntheticContactOverlap() {
  const count = 100
  const mask = (on = 0) => new Uint8Array(count).fill(on)
  const kidSkin = mask(1), hair = mask(), sleeve = mask(), armHand = mask()
  const owner = new Int8Array(count).fill(3)
  const pointPixels = new Uint8ClampedArray(count * 4)
  const sample = { owner, kidIdx: 0, kidSkin, hair, sleeve, armHand }
  const layers = { armIdx: -1, animalIdx: 3, pointIdx: -1, animalInContact: null, faceBottom: 100 }
  assert(contactOverlap(sample, layers).overFace === count, '100 pikselde öndeki arkadaş yüzü örttü')
  owner.fill(0)
  assert(contactOverlap(sample, layers).overFace === 0, 'Görünmeyen arkadaş yüzü örtmüş sayıldı')
  owner.fill(-1)
  assert(contactOverlap(sample, layers).overFace === 0, 'Negatif sahiplik hayvan sayıldı')
  owner.fill(3)
  assert(contactOverlap({ ...sample, kidIdx: 4 }, layers).overFace === 0, 'Arkada duran arkadaş yüzü örtmüş sayıldı')

  hair.fill(1)
  sleeve.fill(1)
  owner.fill(0)
  const embedded = { ...layers, armIdx: 0 }
  assert(contactOverlap(sample, embedded).overHair === 0, 'Gömülü kol saçın üzerinde sayıldı')
  owner.fill(3)
  assert(contactOverlap(sample, embedded).overArm === 0, 'Saç arkasındaki kol doğrudan hayvan altında sayıldı')
  owner.fill(1)
  assert(contactOverlap(sample, { ...layers, armIdx: 1 }).overHair === count, 'Görünen ayrı kol saç üzerinde ölçülmedi')
  owner.fill(3)
  assert(contactOverlap(sample, { ...layers, armIdx: 1 }).overHair === 0, 'Örtülü kol saç üzerinde sayıldı')
  const mixed = { ...layers, armIdx: 3, animalInContact: mask(1) }
  assert(contactOverlap(sample, mixed).overFace === 0, 'Karışık katmandaki kol hayvan sayıldı')
  sleeve.fill(0)
  assert(contactOverlap(sample, mixed).overFace === count, 'Karışık katmandaki hayvan yüzü örttüğünde ölçülmedi')

  for (let q = 0; q < count; q++) pointPixels[q * 4 + 3] = 255
  const pointing = { ...layers, pointIdx: 2, pointPixels }
  assert(contactOverlap(sample, pointing).overArm === count, 'Hayvanın örttüğü işaret eli ölçülmedi')
  assert(contactOverlap(sample, pointing).overHair === 0, 'Hayvan arkasındaki işaret eli saç üzerinde sayıldı')
  owner.fill(2)
  assert(contactOverlap(sample, pointing).overHair === count, 'Görünen işaret eli saç üzerinde ölçülmedi')
  assert(contactOverlap(sample, pointing).overFace === 0, 'İşaret eli hayvan sayıldı')
}

async function picture(host: HTMLElement) {
  const end = performance.now() + 8000
  do {
    const avatar = host.querySelector<HTMLElement>('.avatar')
    const scene = avatar?.querySelector('.av-scene')
    const kid = scene?.querySelector<HTMLImageElement>('.av-kid, .av-v2 img, .av-illustration img')
    if (avatar && scene && kid?.naturalWidth && getComputedStyle(scene).visibility === 'visible'
      && [...scene.querySelectorAll('img')].every((img) => img.complete && img.naturalWidth)) return { avatar, kid }
    await new Promise((resolve) => setTimeout(resolve, 25))
  } while (performance.now() < end)
  throw new Error('Ürün çizimi tamamlanmadı')
}

async function compareEyes(avatar: HTMLElement, pixels: Uint8ClampedArray) {
  const eye = avatar.querySelector<HTMLImageElement>('.av-iris')
  const opening = eye?.parentElement
  const [lower, upper] = avatar.querySelectorAll<HTMLImageElement>('.av-kid:not(.av-blink)')
  assert(eye && opening && lower && upper, 'Durağan ejderha ayrı göz katmanlarını içermeli')
  const url = /^url\("(.*)"\)$/.exec(getComputedStyle(opening).maskImage)?.[1]
  assert(url, 'Göz açıklığı maskesi eksik')
  const mask = new Image()
  mask.src = url
  await Promise.all([lower.decode(), upper.decode(), eye.decode(), mask.decode()])
  const origin = avatar.getBoundingClientRect()
  const rectOf = (el: Element) => {
    const r = el.getBoundingClientRect()
    return [r.left - origin.left, r.top - origin.top, r.width, r.height] as const
  }
  const draw = (translated: boolean) => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = size
    const eyes = canvas.cloneNode() as HTMLCanvasElement
    const eyeInk = eyes.getContext('2d')!
    const openingRect = rectOf(opening)
    eyeInk.drawImage(eye, ...(translated ? rectOf(eye) : openingRect))
    eyeInk.globalCompositeOperation = 'destination-in'
    eyeInk.drawImage(mask, ...openingRect)
    const ink = canvas.getContext('2d')!
    ink.drawImage(lower, ...rectOf(lower))
    ink.drawImage(eyes, 0, 0)
    ink.drawImage(upper, ...rectOf(upper))
    return ink.getImageData(0, 0, size, size).data
  }
  const actual = draw(true)
  const centered = draw(false)
  let candidates = 0, match = 0
  for (let i = 0; i < actual.length; i += 4) {
    if (actual[i + 3] < 250) continue
    const delta = (data: Uint8ClampedArray) =>
      Math.abs(actual[i] - data[i]) + Math.abs(actual[i + 1] - data[i + 1]) + Math.abs(actual[i + 2] - data[i + 2])
    if (delta(centered) < 18) continue
    candidates++
    if (delta(pixels) < 12) match++
  }
  assert(candidates >= 16 && match >= candidates * .9, `Maskeli bakış pikselleri: ${match}/${candidates}`)
  return match
}

type AuditLayout = Awaited<ReturnType<typeof comboLayout>>

async function compareAffine(avatar: HTMLElement, img: HTMLImageElement, layout: AuditLayout, index: number) {
  const layer = layout.layers[index]
  const pixels = layout.statics.get(index)
  assert(layer && pixels, 'Dönüşen görsel denetim tuvalinde eksik')
  const css = getComputedStyle(img)
  const width = parseFloat(css.width), height = parseFloat(css.height)
  const ruler = document.createElement('div')
  for (const property of ['position', 'left', 'top', 'right', 'bottom', 'width', 'height',
    'transform', 'transform-origin', 'scale', 'rotate', 'translate']) {
    ruler.style.setProperty(property, css.getPropertyValue(property))
  }
  // Dönüşüm matrisini denetim kodundan alma. Üç köşeyi tarayıcı CSS ile taşısın.
  const pegs = [[0, 0], [100, 0], [0, 100]].map(([x, y]) => {
    const peg = document.createElement('span')
    peg.style.cssText = `position:absolute;left:${x}%;top:${y}%;width:0;height:0`
    ruler.append(peg)
    return peg
  })
  img.parentElement!.append(ruler)
  const [p0, px, py] = pegs.map((peg) => peg.getBoundingClientRect())
  ruler.remove()
  const origin = avatar.getBoundingClientRect()
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!
  ctx.imageSmoothingQuality = 'high'
  const rect = img.getBoundingClientRect()
  const fit = css.objectFit === 'contain' ? img.naturalWidth / img.naturalHeight : 0
  const w = fit ? Math.min(width, height * fit) : width
  const h = fit ? Math.min(height, width / fit) : height
  const ox = p0.left - origin.left, oy = p0.top - origin.top
  ctx.setTransform((px.left - p0.left) / width, (px.top - p0.top) / width,
    (py.left - p0.left) / height, (py.top - p0.top) / height, ox, oy)
  ctx.drawImage(img, (width - w) / 2, (height - h) / 2, w, h)
  const expected = ctx.getImageData(0, 0, size, size).data
  ctx.resetTransform()
  ctx.clearRect(0, 0, size, size)
  const flatW = fit ? Math.min(rect.width, rect.height * fit) : rect.width
  const flatH = fit ? Math.min(rect.height, rect.width / fit) : rect.height
  ctx.drawImage(img, rect.left - origin.left + (rect.width - flatW) / 2,
    rect.top - origin.top + (rect.height - flatH) / 2, flatW, flatH)
  const flat = ctx.getImageData(0, 0, size, size).data
  let candidates = 0, matches = 0
  for (let q = 0; q < layer.clip.length; q++) {
    if (!layer.clip[q]) continue
    const i = q * 4 + 3
    if (Math.abs(expected[i] - flat[i]) < 127) continue
    candidates++
    if (Math.abs(expected[i] - pixels[i]) < 37) matches++
  }
  assert(candidates >= 12 && matches >= candidates * .95, `Dönüşüm pikselleri: ${matches}/${candidates}`)
  return matches
}

function compareHeldOrder(avatar: HTMLElement, layout: AuditLayout) {
  const grip = layout.layers.findIndex((layer) => layer.kind === 'grip')
  const pet = layout.layers.findIndex((layer) => layer.pet)
  assert(grip >= 0 && pet > grip, 'Arkadaş bütün Elimde grubunun üstünde olmalı')
  const hand = avatar.querySelector<HTMLImageElement>('.av-held-front')
  const companion = avatar.querySelector<HTMLImageElement>('.av-held-companion, .av-held-pet-encounter img')
  assert(hand && companion, 'Üründeki Elimde sırasına bakılamadı')
  hand.style.pointerEvents = 'auto'
  companion.style.pointerEvents = 'auto'
  const [a, b] = [hand, companion].map((el) => el.getBoundingClientRect())
  const left = Math.max(a.left, b.left), top = Math.max(a.top, b.top)
  const right = Math.min(a.right, b.right), bottom = Math.min(a.bottom, b.bottom)
  let overlap = 0
  for (let y = top + .5; y < bottom; y += 4) {
    for (let x = left + .5; x < right; x += 4) {
      const hits = document.elementsFromPoint(x, y)
      if (hits.includes(hand) && hits.includes(companion)) {
        overlap++
        assert(hits.indexOf(companion) < hits.indexOf(hand), 'Tarayıcı Elimde sırasını farklı çiziyor')
      }
    }
  }
  hand.style.removeProperty('pointer-events')
  companion.style.removeProperty('pointer-events')
  assert(overlap > 0, 'Elimde katmanları isabet testinde kesişmedi')
  return overlap
}

async function compareCords(avatar: HTMLElement, layout: AuditLayout) {
  const indices = layout.layers.flatMap((layer, index) => layer.kind === 'cord' ? [index] : [])
  const [back, front] = indices
  const kid = layout.layers.findIndex((layer) => layer.kind === 'kid')
  const spool = layout.layers.findIndex((layer) => layer.item)
  const grip = layout.layers.findIndex((layer) => layer.kind === 'grip')
  assert(indices.length === 2 && back < kid && kid < spool && spool < front && front < grip, 'Uçurtma ipi sırası yanlış')
  const live = avatar.querySelectorAll<SVGSVGElement>('svg.av-held-string')
  assert(live.length === 2, 'Üründeki uçurtma ipleri eksik')
  for (const [i, index] of indices.entries()) {
    const layer = layout.layers[index]
    const pixels = layout.statics.get(index)
    assert(pixels && pixels.some((a, q) => q % 4 === 3 && a > 128), 'Uçurtma ipi tuvale çizilmedi')
    const source = new DOMParser().parseFromString(decodeURIComponent(layer.src.split(',')[1]), 'image/svg+xml')
    const path = source.querySelector('path')
    const css = getComputedStyle(live[i].querySelector('path')!)
    assert(path && path.style.getPropertyValue('fill') === 'none'
      && path.style.getPropertyValue('stroke-width') === css.strokeWidth
      && path.style.getPropertyValue('stroke') === css.stroke, 'Uçurtma ipinin çizgi biçimi farklı')
    const clip = /url\(#([^)]+)\)/.exec(path.getAttribute('clip-path') ?? '')?.[1]
    if (i === 0) {
      assert(!clip && !layer.subtractMask, 'Arka ipe ön ipin kesmesi uygulandı')
      continue
    }
    assert(clip && source.getElementById(clip), 'Ön ipin SVG kesmesi kayboldu')
    assert(layer.subtractMask && getComputedStyle(live[i]).maskImage.includes(layer.subtractMask), 'Ön ipin saç ve şapka maskesi eksik')
    const unmasked = new Image()
    unmasked.src = layer.src
    await unmasked.decode()
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = size
    const g = canvas.getContext('2d')!
    g.imageSmoothingQuality = 'high'
    g.drawImage(unmasked, layer.x, layer.y, layer.w, layer.h)
    const expected = g.getImageData(0, 0, size, size).data
    const removed = layer.clip.reduce((count, visible, q) =>
      count + Number(visible && expected[q * 4 + 3] - pixels[q * 4 + 3] > 100), 0)
    if (removed > 0) return removed
  }
  return 0
}

async function compare(combo: Combo) {
  const layout = await comboLayout(combo)
  const kidBox = layout.layers.find((part) => part.kind === 'kid')
  assert(kidBox, 'Çocuk katmanı eksik')
  assert(layout.layers.filter((part) => part.kind === 'kid').length === 1, 'Birleşik çocuk katmanı tek olmalı')
  const scene = SCENES.find((entry) => entry.id === combo.scene)!
  const host = document.createElement('div')
  host.style.cssText = `position:fixed;left:0;top:0;width:${size}px;height:${size}px;z-index:10000`
  document.body.append(host)
  const root = createRoot(host)
  root.render(<Avatar animal={scene.animal} equipped={combo.eq} seed="denetim" size={size} pet={scene.pet} alive={false}/>)
  try {
    const { avatar, kid } = await picture(host)
    for (const animation of host.getAnimations({ subtree: true })) {
      animation.pause()
      animation.currentTime = 0
    }
    const origin = avatar.getBoundingClientRect()
    const rect = kid.getBoundingClientRect()
    const measured = [kidBox.x, kidBox.y, kidBox.w, kidBox.h]
    const actual = [rect.left - origin.left, rect.top - origin.top, rect.width, rect.height]
    assert(measured.every((n, i) => Math.abs(n - actual[i]) < .1), `Çocuk kutusu farklı: ${measured} / ${actual}`)

    const gestureIndex = layout.layers.findIndex((part) => part.kind === 'gesture')
    const liveGesture = avatar.querySelector<SVGSVGElement>('svg.av-bond-gesture')
    let gestureEvidence = ''
    if (!combo.eq.held && gestureCases.has(combo.scene)) {
      assert(liveGesture && gestureIndex >= 0, 'Ürün veya denetim temas jesti eksik')
      const gesture = layout.layers[gestureIndex]
      const animal = layout.layers.findIndex((part) => part.pet)
      const child = layout.layers.indexOf(kidBox)
      assert(child < gestureIndex && gestureIndex < animal, 'Temas jesti çocukla arkadaş arasında olmalı')
      const box = liveGesture.getBoundingClientRect()
      assert([box.left - origin.left, box.top - origin.top, box.width, box.height].every(
        (value, index) => Math.abs(value - [gesture.x, gesture.y, gesture.w, gesture.h][index]) < .1,
      ), 'Temas jestinin kutusu ürünle uyuşmuyor')
      const painted = layout.statics.get(gestureIndex)
      assert(painted && painted.some((value, index) => index % 4 === 3 && value > 128), 'Temas jesti tuvale boyanmadı')
      assert(!painted.some((value, index) => index % 4 === 3 && value && !gesture.clip[index >> 2]), 'Temas jesti çerçeveden taştı')
      paintedGestures.set(combo, painted)
      const xml = decodeURIComponent(gesture.src.slice('data:image/svg+xml,'.length))
      const standalone = new DOMParser().parseFromString(xml, 'image/svg+xml')
      assert(standalone.documentElement.localName === 'svg', 'Temas jesti bağımsız bir SVG olarak okunmalı')
      for (const element of standalone.querySelectorAll('[id]')) {
        assert(!svgIds.has(element.id) && !liveGesture.querySelector(`[id="${element.id}"]`), 'Eşzamanlı SVG kimlikleri çakıştı')
        svgIds.add(element.id)
      }
      const refs = [...xml.matchAll(/url\(#([^)]*)\)/g)]
      const pointing = combo.scene === 'yan-iri'
      if (pointing || combo.scene === 'temas-trex') {
        assert(refs.length > 0, 'SVG gradyanı veya kırpma başvurusu eksik')
      }
      for (const [, id] of refs) assert(standalone.getElementById(id), `SVG başvurusu kayboldu: ${id}`)
      assert(!!gesture.pointHand === pointing && gesture.item !== pointing, 'Temas jestinin denetim rolü yanlış')
      if (pointing) {
        const scan = await comboPixels(combo)
        assert(scan, 'İşaret eli piksel taraması eksik')
        let hand = 0, skin = 0, onHair = 0
        for (let i = 0; i < scan.owner.length; i++) {
          if (scan.owner[i] !== gestureIndex) continue
          hand += scan.hand[i]
          skin += scan.skin[i]
          onHair += scan.hair[i]
          assert(scan.hand[i] === 1, 'Görünen işaret eli el maskesinden düştü')
        }
        assert(hand > 20 && skin >= 20, `İşaret eli maskeleri: el ${hand}, ten ${skin}`)
        const result = await check(combo, 'jest')
        assert(result.m?.overHair === onHair, 'Ejderhanın saçına taşan işaret eli yanlış sahiplikle sayıldı')
        gestureEvidence = ` · el ${hand}, ten ${skin}, bakış ${await compareEyes(avatar, scan.kid)} piksel`
      } else {
        const result = await check(combo, 'jest')
        const touching = result.m?.handNear ?? 0
        assert(touching >= 9 && !result.findings.some((f) => f.kind === 'havada-esya'), `Avuç teması: ${touching} piksel`)
        gestureEvidence = ` · avuç teması ${touching} piksel`
      }
    } else {
      assert(!liveGesture && gestureIndex < 0, 'Bu sahneye temas jesti eklenmemeli')
    }

    if (!combo.eq.held && (gestureCases.has(combo.scene) || combo.scene === 'pose_side-tiger')) {
      const scan = await comboPixels(combo)
      const animal = layout.layers.findIndex((layer) => layer.pet)
      const result = await check(combo, 'jest')
      const face = result.m?.overFace
      const arm = result.m?.overArm
      assert(scan && animal >= 0 && face !== undefined && arm !== undefined, 'Arkadaşın yüz/kol örtüşmesi ölçülmedi')
      let coveredSkin = 0
      for (let q = 0; q < scan.owner.length; q++) {
        if (scan.owner[q] === animal) coveredSkin += scan.kidSkin[q]
      }
      assert(face <= coveredSkin, 'Yüz örtüşmesi görünür hayvanın kapattığı teni aştı')
      if (animal < scan.kidIdx) assert(face === 0 && arm === 0, 'Arkada duran arkadaş yüzü veya kolu örtmüş sayıldı')
      if (combo === lightPoint) {
        const sample: number[] = []
        for (let q = 0; q < scan.owner.length && sample.length < 100; q++) {
          if (scan.owner[q] === scan.kidIdx && scan.kidSkin[q] && !scan.sleeve[q] && !scan.armHand[q]) sample.push(q)
        }
        assert(sample.length === 100, 'Gerçek ejderha sahnesinde 100 açık yüz pikseli bulunamadı')
        try {
          for (const q of sample) scan.owner[q] = animal
          const covered = await check(combo, 'jest')
          assert(covered.m?.overFace === face + 100 && covered.findings.some((f) => f.kind === 'hayvan-katman'),
            'Görünen ejderhanın örttüğü 100 yüz pikseli kullanıcı denetimine ulaşmadı')
          for (const q of sample) scan.owner[q] = -1
          const empty = await check(combo, 'jest')
          assert(empty.m?.overFace === face, 'Sahipsiz 100 yüz pikseli ejderhaya yazıldı')
        } finally {
          for (const q of sample) scan.owner[q] = scan.kidIdx
        }
        gestureEvidence += ' · +100 görünür / +0 sahipsiz yüz pikseli'
      }
      gestureEvidence += ` · yüz örtüşmesi ${face}, kol/el ${arm} piksel`
    }

    const rotors = layout.layers.filter((layer) => layer.kind === 'rotor')
    const liveRotor = avatar.querySelector('svg.av-rotor')
    if (combo.eq.hat === 'hat_propeller') {
      assert(liveRotor && rotors.length === 1, 'Pervane tam bir kez ölçülmeli')
      assert(!!avatar.querySelector('.av-iris') === (combo === dragonRotor), 'Pervanenin çocuk katmanı türü farklı')
      const rotor = rotors[0]
      const box = liveRotor.getBoundingClientRect()
      assert([box.left - origin.left, box.top - origin.top, box.width, box.height].every(
        (value, index) => Math.abs(value - [rotor.x, rotor.y, rotor.w, rotor.h][index]) < .1,
      ), 'Pervanenin kutusu ürünle uyuşmuyor')
      const scan = await comboPixels(combo)
      const layer = layout.layers.indexOf(rotor)
      const rgba = layout.statics.get(layer)
      assert(scan && rgba, 'Pervane taraması eksik')
      let solid = 0, replace = 0, hatBody = 0
      for (let q = 0; q < size * size; q++) {
        const o = q * 4
        if (scan.hat[q] && rgba[o + 3] < 100) hatBody++
        if (rgba[o + 3] < 128) continue
        solid++
        assert(rotor.clip[q] && scan.hat[q] && scan.owner[q] === layer, 'Pervane şapka maskesinde veya kompozitte eksik')
        if (scan.kid[o + 3] < 100) replace++
        if (rgba[o + 3] > 250) {
          assert([0, 1, 2].every((channel) => Math.abs(scan.rgba[o + channel] - rgba[o + channel]) < 8), 'Pervanenin kompozit rengi farklı')
        }
      }
      assert(solid >= 75 && replace > 20 && hatBody > 100, `Pervane ${solid}, yerini aldığı bitmap ${replace}, şapka gövdesi ${hatBody}`)
      gestureEvidence += ` · pervane ${solid}, ayrı şapka gövdesi ${hatBody} piksel`
    } else {
      assert(!liveRotor && rotors.length === 0, 'Şapkasız sahne pervane önbelleğini kullandı')
      if (combo === shirt || combo === lightPoint) {
        const scan = await comboPixels(combo)
        assert(scan && !scan.hat.some(Boolean), 'Şapkasız sahnenin şapka maskesi boş olmalı')
      }
    }

    if (combo.eq.held) gestureEvidence += ` · Elimde sırası ${compareHeldOrder(avatar, layout)} isabet`
    if (combo === kite || combo === cappedKite) {
      const covered = await compareCords(avatar, layout)
      coveredCordPixels.push(covered)
      gestureEvidence += ` · ön ipte ${covered} örtülü piksel`
    }
    if (combo === car || combo === flower || combo === mirrored) {
      const images = combo === mirrored ? avatar.querySelectorAll<HTMLImageElement>('.av-held-companion')
        : avatar.querySelectorAll<HTMLImageElement>('.av-held-object')
      assert(images.length === (combo === flower ? 2 : 1), 'Üründeki dönüşen görsel sayısı farklı')
      for (const img of images) {
        const index = layout.layers.findIndex((layer) => layer.src === img.src)
        gestureEvidence += ` · dönüşüm ${await compareAffine(avatar, img, layout, index)} piksel`
      }
    }

    if (combo === shirt) assert(avatar.querySelector('[data-av-side-head-clip]'), 'Yan baş klibi eksik')
    if (combo === jersey) assert(!avatar.querySelector('[data-av-side-head-clip]'), 'Formada yan baş klibi var')
    if (combo.scene === 'avuc-civciv') assert(kid.closest('.av-v2'), 'Civciv v2 açılmadı')
    if (combo.scene === 'temas-trex') {
      assert(avatar.querySelector('.av-bond') && !avatar.querySelector('.av-contact'), 'Yeni temas çizimi açılmadı')
      assert(layout.layers.some((part) => part.pet && part.src.includes('/bond/trex.webp')), 'Yeni temas arkadaşı ölçülmedi')
    }
    if (combo.scene === 'temas-kopek' || combo.scene === 'temas-elephant') {
      assert(kidBox.clip[150 * size + 11] === 1, 'İç sahnenin solundan görünen piksel kesildi')
      assert(kidBox.clip[254 * size + 61] === 0, 'Alt çerçevenin dışı görünür sayıldı')
    }

    // CSS kesmesini tarayıcının isabet testiyle denetle. Sınırdaki en yakın
    // 1 piksel, alt piksel yuvarlama farkı için karşılaştırma dışında kalır.
    const probe = document.createElement('div')
    probe.style.cssText = 'position:absolute;inset:-256px;z-index:10000;pointer-events:auto'
    const clip = kid.closest('.av-clip, .av-v2') ?? avatar.querySelector('.av-frame')!
    clip.append(probe)
    const mask = (x: number, y: number) => kidBox.clip[y * size + x]
    let count = 0
    for (let y = 1; y < size - 1; y += 2) {
      for (let x = 1; x < size - 1; x += 2) {
        const expected = mask(x, y)
        if ([mask(x - 1, y - 1), mask(x + 1, y - 1), mask(x - 1, y + 1), mask(x + 1, y + 1)].some((v) => v !== expected)) continue
        const hit = document.elementFromPoint(origin.left + x + .5, origin.top + y + .5) === probe
        assert(hit === Boolean(expected), `CSS kırpması farklı: (${x}, ${y}), denetim ${expected}, tarayıcı ${Number(hit)}`)
        count++
      }
    }
    probe.remove()
    return `${combo.label} · ${count} piksel · çocuk kutusu ${measured.map((n) => n.toFixed(2)).join(' / ')}${gestureEvidence}`
  } finally {
    root.unmount()
    host.remove()
  }
}

try {
  checkSyntheticContactOverlap()
  messages.push('Yapay örnek · 100 pikselde görünür ve örtülü katmanlar')
  for (const combo of cases) {
    messages.push(await compare(combo))
    output.textContent = messages.join('\n')
  }
  assert((await comboLayout(shirt)) !== (await comboLayout(jersey)), 'Tişört ve forma aynı yerleşimi kullanıyor')
  assert((await comboLayout(shirt)) !== (await comboLayout(foxRotor)), 'Tilkinin pervanesi ayrı yerleşim kullanmalı')
  assert((await comboLayout(lightPoint)) !== (await comboLayout(dragonRotor)), 'Ejderhanın pervanesi ayrı yerleşim kullanmalı')
  assert((await comboLayout(kite)) !== (await comboLayout(cappedKite)), 'Şapkalı uçurtma, şapkasız ipin maskesini kullandı')
  assert(coveredCordPixels.some(Boolean), 'Ön ipin ters maskesi örneklerde piksel gizlemedi')
  const light = paintedGestures.get(lightPoint)
  const dark = paintedGestures.get(darkPoint)
  assert(light && dark && light !== dark, 'İşaret elinin ten tonları aynı çizimden geliyor')
  let recolored = 0
  for (let i = 0; i < light.length; i += 4) {
    assert(light[i + 3] === dark[i + 3], 'Ten tonu değişince işaret eli şekli değişti')
    if (light[i + 3] > 200 && light[i] > dark[i] + 20) recolored++
  }
  assert(recolored >= 20, 'İşaret eli pikselleri takılı ten tonuna göre değişmedi')
  messages.push(`İşaret eli · ${recolored} farklı renkli piksel`)
  output.dataset.status = 'pass'
  output.textContent = [...messages, 'GEÇTİ'].join('\n')
} catch (error) {
  output.dataset.status = 'fail'
  output.textContent = [...messages, `BAŞARISIZ: ${String(error)}`].join('\n')
}
