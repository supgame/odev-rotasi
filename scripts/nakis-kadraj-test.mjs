// UYUM_AUDIT_MEMORY=1 node --test scripts/nakis-kadraj-test.mjs
// NAKIS_KADRAJ_TAM=1 tüm saçları her yerleşimde 260/320 px'de dener.
// NAKIS_KADRAJ_GIYSI=clothes_daisy tek giysiyi seçer.
// NAKIS_KADRAJ_SERI=son raporları .check/nakis-kadraj/son altına koyar.
// NAKIS_KADRAJ_BOYLAR=128,160 küçük portreleri seçer.
// Yalnız tepki denetimi: node --test --test-name-pattern='tepki ön katmanları' scripts/nakis-kadraj-test.mjs
// NAKIS_KADRAJ_TEPKI_SAC=hair_bob yalnız tepki denetiminde tek saç seçer.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { test } from 'node:test'
import { setFlagsFromString } from 'node:v8'
import { runInNewContext } from 'node:vm'
import { cloneElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { paintReactionLayer, reactionLayers, reactionSamples, touchShadow } from './nakis-tepki.mjs'

process.env.UYUM_AUDIT_MEMORY ??= '1'
const { A, asset, createCanvas, loadImage, clearAllCache, DOMMatrix, Path2D, bundleHash } = await import('./canli-piksel-node.mjs')
const { drawFore, place, reactionFrames, scene, sceneClip, sceneSelection } = await import('./canli-piksel-sahne.mjs')
const { motif, overlay } = await import('./canli-piksel-raster.mjs')

const series = process.env.NAKIS_KADRAJ_SERI
assert(series === undefined || /^[a-z0-9-]+$/.test(series), series)
const outputPath = '.check/nakis-kadraj/' + (series ? series + '/' : '')
const output = new URL('../' + outputPath, import.meta.url)
const full = process.env.NAKIS_KADRAJ_TAM === '1'
const sizes = [...new Set(process.env.NAKIS_KADRAJ_BOYLAR?.split(',').map(Number) ?? (full ? [260, 320] : [260]))]
assert(sizes.length && sizes.every(size => [128, 160, 260, 320].includes(size)), 'Geçersiz portre boyu')
// Canvas yerel tamponlarını V8'in JS heap eşiğine bırakma.
setFlagsFromString('--expose-gc')
const collect = runInNewContext('gc')
setFlagsFromString('--no-expose-gc')
const ids = slot => A.ITEMS.filter(item => item.slot === slot).map(item => item.id)
const clothes = Object.keys(A.FABRICS)
const hairs = ids('hair')
const skins = ids('skin')
const allover = new Set(['clothes_raincoat', 'clothes_tracksuit'])
const parrot = { pet: 'pet_parrot', pose: 'pose_shoulder', hat: 'hat_flower_crown', hcolor: 'hcolor_golden_blonde' }
const lion = { pet: 'pet_lion', pose: 'pose_side', hat: 'hat_flower_crown', hcolor: 'hcolor_golden_blonde' }
const placements = [
  {},
  parrot, lion,
  { pet: 'pet_parrot', pose: 'pose_side' },
  { pet: 'pet_chick', pose: 'pose_hug' },
  { pet: 'pet_cat', pose: 'pose_hug' },
  { pet: 'pet_dog', pose: 'pose_hug' },
  { pet: 'pet_rabbit', pose: 'pose_hug' },
  { pet: 'pet_eagle', pose: 'pose_side' },
  { pet: 'pet_elephant', pose: 'pose_side' },
  { pet: 'pet_kuromi', pose: 'pose_side' },
  { pet: 'pet_fox', pose: 'pose_side' },
  { pet: 'pet_trex', pose: 'pose_side' },
  { pet: 'pet_tiger', pose: 'pose_side' },
  { pet: 'pet_horse', pose: 'pose_side' },
  ...ids('pose').filter(id => id.startsWith('pose_goal_')).flatMap(pose => [
    { pose }, { pose, pet: 'pet_fox' },
  ]),
  ...ids('held').map((held, i) => ({ held, pet: i % 2 ? 'pet_parrot' : 'pet_lion' })),
  { held: 'held_book' }, { held: 'held_kite' },
]
const variants = [
  ...placements,
  { ...parrot, hat: undefined }, { ...lion, hat: undefined },
  { ...parrot, hat: 'hat_propeller' }, { ...lion, hat: 'hat_propeller' },
  { hair: 'hair_headscarf', hat: 'hat_crown', skin: 'skin_tan' },
  { held: 'held_kite', hair: 'hair_braids', hat: 'hat_propeller', skin: 'skin_tan' },
  { pet: 'pet_chick', pose: 'pose_side' },
]
const primaryHair = 'hair_bob'
const idsBySlot = ['clothes', 'skin', 'hair', 'hcolor', 'hat', 'pose', 'pet', 'held']
const comfortHats = [undefined, 'hat_crown', 'hat_propeller']

function* outfits(garment) {
  if (full) {
    for (const [index, layout] of variants.entries()) {
      for (const [variation, hair] of hairs.entries()) {
        const hat = Object.hasOwn(layout, 'hat') ? layout.hat : comfortHats[(index + variation) % comfortHats.length]
        yield { ...layout, clothes: garment, hair, hat, skin: layout.skin ?? skins[(index + variation) % skins.length] }
      }
    }
    return
  }
  for (const [index, layout] of variants.entries()) {
    const hair = layout.hair ?? (index === 1 || index === 2 ? primaryHair : hairs[index % hairs.length])
    yield { ...layout, clothes: garment, hair, skin: layout.skin ?? skins[index % skins.length] }
  }
  if (garment === 'clothes_collared_sweater') {
    yield { held: 'held_kite', hair: 'hair_straight_long', hat: 'hat_propeller', skin: 'skin_tan', clothes: garment }
  }
  // Her motif bütün gerçek saç silüetleriyle karşılaşır. En aşağı
  // inen iki yerleşim iki tarafta da ayrıca farklı saçla denenir.
  for (const [index, hair] of hairs.entries()) {
    const layout = garment === 'clothes_daisy' || garment === 'clothes_dress' ? [parrot, lion][index % 2] : placements[index % placements.length]
    yield { ...layout, clothes: garment, hair, hat: comfortHats[index % comfortHats.length], skin: skins[index % skins.length] }
  }
}

const pad = 40
const garmentDrawSize = 320
const resting = { name: 'durgun' }
const breath = { name: 'nefes %50', x: 1.008, y: 1.016, pivot: [.5, 1] }
const jumpStart = { name: 'zıplama %0', x: 1.04, y: .94, pivot: [.5, 1] }
const jumpTop = { name: 'zıplama %40', x: .97, y: 1.04, dy: -.09, pivot: [.5, 1] }
// cubic-bezier(.3,1.5,.5,1) ikinci bölümde %51,84 zamanda
// %108 ilerlemeye ulaşır. Zıplamada bu, toplam sürenin %71,104'üdür.
const jumpOvershoot = { name: 'zıplama %71,104', x: 1.0024, y: .9968, dy: .0072, pivot: [.5, 1] }
const lean = { name: 'yaslanma %28', angle: 4, dy: .025, pivot: [.35, 1] }
const glances = [
  { name: 'sola bakış', dx: -.012, angle: -1.6, pivot: [.5, .8] },
  { name: 'sağa bakış', dx: .012, angle: 1.6, pivot: [.5, .8] },
]

function bodyFrames(s, choice) {
  const { p, pose, pilot, cradle, held, encounter, bond, contact, contactLayout } = choice
  if (pilot || cradle) return [resting]
  if (bond) return bond.gesture === 'lean' ? [resting, lean] : [resting]
  if (held || contact || contactLayout) return [resting]
  const stageGestures = ['head', 'hug', 'shoulder', 'peek'].includes(pose)
  const interactiveAction = p && (encounter || A.WILD[p.id])
  if (stageGestures) {
    if (interactiveAction) return [resting]
    // .av-stage'in dönüşüm merkezi, .av-body'den farklıdır.
    return [resting, ...[jumpStart, jumpTop, jumpOvershoot].map(frame => ({ ...frame, pivot: [.5, .5], stage: true }))]
  }
  const ordinary = interactiveAction ? [resting, breath] : [resting, breath, jumpStart, jumpTop, jumpOvershoot]
  if (!full || choice.buddy || !(s.mode === 'solo' || s.mode === 'side')) return ordinary
  const glanceFrames = interactiveAction ? [resting, breath] : [resting, jumpStart, jumpOvershoot]
  return [...ordinary, ...glanceFrames.flatMap(frame => glances.map(head => ({
    ...frame, head, name: frame.name + ' + ' + head.name, boundaryOnly: true,
  })))]
}

function begin(ctx, s, size, frame) {
  const [left, top, scale] = s.outer
  ctx.setTransform(scale, 0, 0, scale, pad + left * size, pad + top * size)
  ctx.imageSmoothingQuality = 'high'
  transformFrame(ctx, size, frame)
  if (frame.head) transformFrame(ctx, size, frame.head)
}

function transformFrame(ctx, size, frame) {
  if (!frame.pivot) return
  const [x, y] = frame.pivot.map(value => value * size)
  ctx.translate(x, y)
  if (frame.dx) ctx.translate(frame.dx * size, 0)
  if (frame.angle) ctx.rotate(frame.angle * Math.PI / 180)
  if (frame.dy) ctx.translate(0, frame.dy * size)
  if (frame.x) ctx.scale(frame.x, frame.y)
  ctx.translate(-x, -y)
}

function plane(size) {
  return createCanvas(size + pad * 2, size + pad * 2)
}

const workingPlanes = new Map(sizes.map(size => [size, Array.from({ length: 3 }, () => plane(size))]))

function stencil(s, size) {
  const c = plane(size)
  const g = c.getContext('2d')
  g.drawImage(sceneClip(s, size), pad, pad)
  return g
}

function motifRect(g, [x, y, w, h], size) {
  const { a, b, c, d, e, f } = g.getTransform()
  const corners = [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]
  const xs = corners.map(([u, v]) => (a * u + c * v) * size + e)
  const ys = corners.map(([u, v]) => (b * u + d * v) * size + f)
  // Sayacı yalnız nakış alanında çalıştır. SVG'nin yeniden
  // örneklenmesinden gelen bir piksellik saçak da okunur.
  const l = Math.floor(Math.min(...xs)) - 2, t = Math.floor(Math.min(...ys)) - 2
  const r = Math.ceil(Math.max(...xs)) + 2, end = Math.ceil(Math.max(...ys)) + 2
  assert(l >= 0 && t >= 0 && r <= g.canvas.width && end <= g.canvas.height, 'Kadraj denetim tamponu yetersiz')
  return [l, t, r - l, end - t]
}

function physicalInk(raw, cloth, fore, frame, [left, top, stride]) {
  const result = { samples: 0, cropped: 0, erased: 0, fabricLoss: 0, coverLoss: 0, frameLoss: 0, rawMass: 0 }
  const bounds = [Infinity, Infinity, -Infinity, -Infinity]
  for (let i = 3; i < raw.length; i += 4) {
    const ink = raw[i]
    if (!ink) continue
    const fabric = ink * cloth[i] / 255
    const visible = fabric * (255 - fore[i]) / 255
    result.rawMass += ink
    result.fabricLoss += ink - fabric
    result.coverLoss += fabric - visible
    result.frameLoss += visible * (255 - frame[i]) / 255
    // Aşağıdaki karar, yarı piksellik çizim sınırının iki yanını
    // ayırır. İnce antialias saçağı veya alfa=1 gürültüsü sayılamaz.
    if (visible < 127.5) continue
    result.samples++
    if (frame[i] >= 128) continue
    result.cropped++
    if (!frame[i]) result.erased++
    const pixel = (i - 3) / 4
    const x = pixel % stride + left - pad, y = Math.floor(pixel / stride) + top - pad
    bounds[0] = Math.min(bounds[0], x)
    bounds[1] = Math.min(bounds[1], y)
    bounds[2] = Math.max(bounds[2], x)
    bounds[3] = Math.max(bounds[3], y)
  }
  const available = result.rawMass - result.fabricLoss - result.coverLoss
  result.lossPct = available > 0 ? Number((result.frameLoss * 100 / available).toFixed(2)) : 0
  if (result.cropped) result.bounds = bounds
  return result
}


const fabricSource = new URL('../src/avatar/motion/', import.meta.url)
const css = await readFile(new URL('fabric.css', fabricSource), 'utf8')

async function provenInkBounds() {
  const json = await readFile(new URL('../.check/nakis-sinir/rapor.json', import.meta.url), 'utf8').catch(error => {
    if (error.code === 'ENOENT') return undefined
    throw error
  })
  if (!json) return new Map()
  const proof = JSON.parse(json)
  const files = ['FabricMotif.tsx', 'FabricArt.tsx', 'fabric.css']
  const match = await Promise.all(files.map(async file => {
    const input = await readFile(new URL(file, fabricSource))
    return createHash('sha256').update(input).digest('hex') === proof.files?.[file]
  }))
  if (!match.every(Boolean) || !proof.inward) return new Map()
  const bounds = new Map()
  for (const row of proof.recorded) {
    const { continuousClearance, measured } = row
    if (!(continuousClearance > 0) || measured.some(edge => edge.lostPixels || edge.tap)) continue
    const edges = ['sol', 'üst', 'sağ', 'alt'].map(name => measured.find(edge => edge.edge === name)?.outlineMargin)
    if (!edges.every(Number.isFinite)) continue
    // SVGuçlarının örneklenen payı ile kanıtlanmış sürekli ortak pay
    // arasındaki fark, en büyük ara-kare yer değiştirmesinin üst sınırı.
    // Rapordaki dört ondalığa yuvarlamayı iki yönde dışa genişlet.
    const uncertainty = Math.min(...edges) - continuousClearance + .0002
    const [l, t, r, b] = edges.map(edge => Math.max(0, edge - uncertainty))
    bounds.set(row.id, [l / 80, t / 80, (80 - l - r) / 80, (80 - t - b) / 80])
  }
  return bounds
}

const inkBounds = await provenInkBounds()
const transforms = value => [...(value ?? '').matchAll(/(\w+)\(([^)]+)\)/g)].map(([, name, args]) =>
  [name, args.split(/[ ,]+/).map(Number.parseFloat)])
const declaration = (body, name) => body.match(new RegExp('(?:^|;)\\s*' + name + ':\\s*([^;]+)'))?.[1].trim()
const timelines = new Map()
for (const [, name, body] of css.matchAll(/\.fabric-art \.(fa-[\w-]+)\s*\{([^{}]*)\}/g)) {
  const rule = declaration(body, 'animation')
  if (!rule) continue
  const [key, time, ease] = rule.split(/\s+/)
  assert.equal(key, name)
  timelines.set(name, { duration: parseFloat(time) * 1000, ease, origin: declaration(body, 'transform-origin') ?? 'center',
    frames: new Map([[0, []], [1, []]]), opacity: new Map([[0, 1], [1, 1]]) })
}
for (const [, name, block] of css.matchAll(/@keyframes\s+(fa-[\w-]+)\s*\{((?:[^{}]|\{[^{}]*\})*)\}/g)) {
  const track = timelines.get(name)
  assert(track, name)
  for (const [, offset, body] of block.matchAll(/([\d.]+%|from|to)\s*\{([^{}]*)\}/g)) {
    const pos = offset === 'from' ? 0 : offset === 'to' ? 1 : parseFloat(offset) / 100
    if (declaration(body, 'transform')) track.frames.set(pos, transforms(declaration(body, 'transform')))
    if (declaration(body, 'opacity')) track.opacity.set(pos, Number(declaration(body, 'opacity')))
  }
}

function transformMatrix(operations) {
  const t = new DOMMatrix()
  for (const [name, [a, b]] of operations) {
    switch (name) {
      case 'translate': t.translateSelf(a, b ?? 0); break
      case 'translateX': t.translateSelf(a, 0); break
      case 'translateY': t.translateSelf(0, a); break
      case 'scale': t.scaleSelf(a, b ?? a); break
      case 'scaleX': t.scaleSelf(a, 1); break
      case 'scaleY': t.scaleSelf(1, a); break
      case 'rotate': t.rotateSelf(a); break
      case 'skewX': t.skewXSelf(a); break
      case 'skewY': t.skewYSelf(a); break
      default: assert.fail(name)
    }
  }
  return t
}

function easing(kind, q) {
  if (kind === 'linear' || q === 0 || q === 1) return q
  assert(['ease-in-out', 'ease-out'].includes(kind), kind)
  const cubic = (a, b, v) => 3 * (1 - v) ** 2 * v * a + 3 * (1 - v) * v ** 2 * b + v ** 3
  let lo = 0, hi = 1
  for (let i = 0; i < 20; i++) {
    const mid = (lo + hi) / 2
    if (cubic(kind === 'ease-in-out' ? .42 : 0, .58, mid) < q) lo = mid
    else hi = mid
  }
  return cubic(0, 1, (lo + hi) / 2)
}

function pair(entries, phase, ease) {
  const sorted = [...entries].sort(([a], [b]) => a - b)
  const step = Math.max(1, sorted.findIndex(([offset]) => offset >= phase))
  const [l, before] = sorted[step - 1], [r, after] = sorted[step]
  return [before, after, easing(ease, (phase - l) / (r - l))]
}

function animatedTransform(track, phase) {
  const [before, after, ratio] = pair(track.frames, phase, track.ease)
  if (before.length && after.length) assert.deepEqual(before.map(([key]) => key), after.map(([key]) => key))
  return transformMatrix((before.length ? before : after).map(([name, values], index) => [name,
    values.map((_, axis) => {
      const identity = name.startsWith('scale') ? 1 : 0
      const a = before[index]?.[1][axis] ?? identity
      const b = after[index]?.[1][axis] ?? identity
      return a + (b - a) * ratio
    })]))
}

function motifTree(element, tracks) {
  const { type, props } = element
  const kids = [props.children].flat(Infinity).filter(Boolean).map(child => motifTree(child, tracks))
  const shape = type === 'path' ? new Path2D(props.d) : new Path2D()
  if (type === 'circle') shape.arc(props.cx, props.cy, props.r, 0, Math.PI * 2)
  assert(['g', 'path', 'circle'].includes(type), type)
  const track = timelines.get(props.className)
  if (props.className) {
    assert(track && !props.transform, props.className)
    tracks.add(track)
  }
  return { element, kids, shape, track }
}

function motionTree(node, time) {
  const { element, kids, shape, track } = node
  const children = kids.map(child => motionTree(child, time))
  const geometry = new Path2D(shape)
  for (const child of children) geometry.addPath(child.geometry)
  let t = transformMatrix(transforms(element.props.transform))
  let opacity = element.props.opacity
  if (track) {
    const phase = time % track.duration / track.duration
    const [l, top, r, b] = geometry.computeTightBounds()
    const x = track.origin === 'left' ? l : track.origin === 'right' ? r : (l + r) / 2
    const y = track.origin === 'bottom' ? b : track.origin === 'top' ? top : (top + b) / 2
    t = new DOMMatrix().translateSelf(x, y).multiplySelf(animatedTransform(track, phase)).translateSelf(-x, -y)
    const [a, z, q] = pair(track.opacity, phase, track.ease)
    opacity = (opacity ?? 1) * (a + (z - a) * q)
  }
  const transform = t.isIdentity ? undefined : 'matrix(' + [t.a, t.b, t.c, t.d, t.e, t.f].join(' ') + ')'
  return {
    element: cloneElement(element, { transform, opacity }, ...children.map(child => child.element)),
    geometry: geometry.transform(t),
  }
}

function gcd(a, b) {
  return b ? gcd(b, a % b) : a
}

function fabricFrames(id) {
  const element = A.FabricMotif({ id, anchor: { x: 40, y: 40, w: 80, h: 80 } })
  if (!element) return { cycle: 0, span: 0, times: [] }
  const tracks = new Set()
  const tree = motifTree(element.props.children, tracks)
  const durations = [...tracks].map(track => track.duration)
  assert(durations.every(value => Number.isInteger(value) && value > 0), id)
  if (!durations.length) return { cycle: 0, span: 0, times: [], draw: async () => [] }
  const cycle = durations.reduce((lcm, duration) => lcm / gcd(lcm, duration) * duration, 1)
  const span = full ? cycle : Math.max(...durations)
  const keyframes = [...tracks].flatMap(track => {
    const keyTimes = new Set([...track.frames.keys(), ...track.opacity.keys()])
    return Array.from({ length: Math.ceil(span / track.duration) }, (_, order) =>
      [...keyTimes].map(pos => (order + pos) * track.duration)).flat().filter(time => time > 0 && time <= span)
  })
  const times = [...new Set(keyframes.map(time => Number(time.toFixed(3))))].sort((a, b) => a - b)
  if (full) times.push(...times.map((time, index) => (time + (times[index - 1] ?? 0)) / 2))
  const draw = async () => {
    const artwork = []
    for (const time of times) {
      const svg = cloneElement(element, { xmlns: 'http://www.w3.org/2000/svg', width: 160, height: 160 },
        motionTree(tree, time).element)
      const image = await loadImage(Buffer.from(renderToStaticMarkup(svg)))
      artwork.push({ name: 'nakış ' + Number(time.toFixed(3)) + ' ms', image })
    }
    return artwork
  }
  let ready
  return { cycle, span, times, draw: () => ready ??= draw() }
}

function withinBox([x, y, w, h], [l, t, width, height]) {
  return [x + l * w, y + t * h, width * w, height * h]
}

function insetMotif(area, motifBox) {
  const [x, y, w, h] = motifBox
  const mark = area.anchor
  return [x + (mark.x - mark.w / 2) * w / 280, y + (mark.y - mark.h / 2) * h / 190,
    mark.w * w / 280, mark.h * h / 190]
}

test('ölçüm çerçeve kaybını kumaş, ön katman ve kenar örneklerinden ayırır', () => {
  const alpha = (...entries) => new Uint8ClampedArray(entries.flatMap(value => [0, 0, 0, value]))
  const measured = physicalInk(alpha(255, 255, 255, 127, 255), alpha(255, 0, 255, 255, 255),
    alpha(0, 0, 255, 0, 0), alpha(0, 0, 0, 0, 255), [0, 0, 5, 1])
  assert.equal(measured.samples, 2)
  assert.equal(measured.cropped, 1)
  assert.equal(measured.erased, 1)
  assert.equal(measured.fabricLoss, 255)
  assert.equal(measured.coverLoss, 255)
  assert.deepEqual(measured.bounds, [-pad, -pad, -pad, -pad])
})

const actualScenes = new Map()
const cache = new Map()
function remember(key, build) {
  if (!cache.has(key)) {
    cache.set(key, build())
    if (cache.size > 32) cache.delete(cache.keys().next().value)
  }
  return cache.get(key)
}

async function inspect(eq, report, animated) {
  const choice = sceneSelection(eq)
  const s = scene(eq, choice)
  actualScenes.set(s.mode, 1 + (actualScenes.get(s.mode) ?? 0))
  const useSplit = !!s.splitBase
  const artParts = useSplit ? s.alternate : s.content
  if (eq.pet === 'pet_chick' && eq.pose === 'pose_side') {
    assert(artParts.some(p => p.src.startsWith('pose/v2/palm-') && p.src.endsWith('-body.webp')),
      'Avucumda gövdesi eksik ' + eq.clothes)
    report.palm++
  }
  const bottom = choice.pilot || choice.cradle ? 1 :
    Math.min(1, ((choice.p ? .98 : .945) - s.box[1]) / s.box[3])
  const key = A.regionKey(artParts, !!eq.hat, true, garmentDrawSize, bottom, s.occlusion, s.roundedFrame)
  const area = key && (await A.getRegions(key)).cloth
  assert(area, JSON.stringify({ eq, mode: s.mode, reason: 'kumaş maskesi bulunamadı' }))
  const sewn = await motif(area, eq.clothes)
  if (allover.has(eq.clothes)) {
    assert.equal(sewn, null, eq.clothes)
    assert(await overlay(area, eq.clothes, 'cloth'), eq.clothes)
    report.allover++
    return
  }
  assert(sewn, JSON.stringify({ eq, mode: s.mode, reason: 'ana motif yok' }))
  const clothShape = await remember(area.image, () => loadImage(area.image))
  const [x, y, w, h] = s.box
  const motifBox = [x + area.x * w, y + area.y * h, area.w * w, area.h * h]
  const inset = insetMotif(area, motifBox)
  const foregrounds = [s.fore]
  // Bunlar gerçek art arda yüklenen el, eşya ve hayvan çizimleridir.
  // Dinamik fore yalnız sabit kadrajda ayrı değerlendirilir.
  if (full) foregrounds.push(...reactionFrames(s))

  for (const size of sizes) {
    const mask = remember(JSON.stringify(['stencil', size, s.outer, s.clip, s.frameClip, s.softClip]), () => stencil(s, size))
    const [raw, surface, front] = workingPlanes.get(size)
    const rg = raw.getContext('2d'), sg = surface.getContext('2d'), fg = front.getContext('2d')
    const clear = g => {
      g.resetTransform()
      g.clearRect(0, 0, raw.width, raw.height)
    }
    for (const motion of bodyFrames(s, choice)) {
      clear(sg)
      clear(rg)
      begin(sg, s, size, motion)
      begin(rg, s, size, motion)
      place(sg, clothShape, s.box, size)
      const rect = motifRect(rg, inset, size)
      const sample = g => g.getImageData(...rect).data
      const surfacePixels = sample(sg)
      const maskPixels = sample(mask)
      const fits = (box, resampled = false) => {
        clear(rg)
        begin(rg, s, size, motion)
        const pixels = box.map(value => value * size)
        rg.fillRect(...pixels)
        if (resampled) {
          // Sürekli SVG sınırı boya geometrisini ölçer. Raster
          // yeniden örneklemesinin bir piksellik kenarını da kapsa.
          const { a, b, c, d } = rg.getTransform()
          rg.lineWidth = 2 / Math.min(Math.hypot(a, b), Math.hypot(c, d))
          rg.strokeRect(...pixels)
        }
        return !sample(rg).some((value, i) => i % 4 === 3 && value && maskPixels[i] < 128)
      }
      const fitsViewport = fits(inset)
      const envelope = inkBounds.get(eq.clothes)
      const fitsInk = !fitsViewport && envelope && fits(withinBox(inset, envelope), true)
      if (fitsViewport) report.safeViewports++
      if (fitsInk) report.safeInkBounds++
      const needsAnimation = !fitsViewport && !fitsInk
      if (motion.boundaryOnly && !needsAnimation) continue
      const artworks = [{ name: 'nakış durgun', image: sewn, box: motifBox },
        ...(needsAnimation ? (await animated.draw()).map(art => ({ ...art, box: inset })) : [])]
      for (const [index, layers] of foregrounds.entries()) {
        if (index && motion !== resting) continue
        clear(fg)
        begin(fg, s, size, motion.stage ? motion : resting)
        await drawFore(fg, layers, size)
        const frontPixels = sample(fg)
        for (const art of artworks) {
          clear(rg)
          begin(rg, s, size, motion)
          place(rg, art.image, art.box, size)
          const measured = physicalInk(sample(rg), surfacePixels, frontPixels, maskPixels, rect)
          assert(measured.rawMass > 0, JSON.stringify({ eq, mode: s.mode, reason: 'motif tuval dışında' }))
          report.frames++
          if (!measured.samples) report.naturallyHidden++
          if (art.name !== 'nakış durgun') report.animatedFrames++
          if (measured.cropped) {
            const issue = { eq, mode: s.mode, clip: s.clip, size, motion: motion.name, art: art.name, foreground: index, ...measured }
            report.failures++
            const group = JSON.stringify([eq.clothes, s.mode, motion.name])
            const failures = report.groups[group] ??= { count: 0, worst: issue }
            failures.count++
            if (issue.lossPct > failures.worst.lossPct) failures.worst = issue
            report.worst.push(issue)
            report.worst.sort((a, b) => b.lossPct - a.lossPct || b.cropped - a.cropped)
            if (report.worst.length > 40) report.worst.pop()
          }
        }
      }
    }
  }
}

test('doğal katmanları ayırdıktan sonra portre çerçevesi nakışın görünür boyasını kesmez', async () => {
  assert.equal(clothes.length, 18)
  assert.equal(hairs.length, 23)
  assert.equal(skins.length, 5)
  for (const layout of [parrot, lion]) {
    assert(ids('hat').includes(layout.hat), layout.hat)
  }
  const garment = process.env.NAKIS_KADRAJ_GIYSI
  assert(!garment || clothes.includes(garment), garment)
  const selectedClothes = garment ? [garment] : clothes
  const report = { full, selectedClothes, sizes, bundleHash, palm: 0, naturallyHidden: 0, frames: 0, animatedFrames: 0, safeViewports: 0, safeInkBounds: 0, allover: 0, failures: 0, groups: {}, worst: [], byClothes: {} }
  for (const id of selectedClothes) {
    const start = { frames: report.frames, failures: report.failures, allover: report.allover }
    const seenHair = new Set()
    const seenOutfit = new Set()
    const animated = fabricFrames(id)
    for (const eq of outfits(id)) {
      const identity = JSON.stringify(idsBySlot.map(slot => eq[slot]))
      if (seenOutfit.has(identity)) continue
      seenOutfit.add(identity)
      seenHair.add(eq.hair)
      await inspect(eq, report, animated)
      if (seenOutfit.size % 16 === 0) {
        if (seenOutfit.size % 64 === 0) clearAllCache()
        collect()
        // Yerel Canvas yüzeylerinin sonlandırıcıları olay döngüsünde çalışır.
        await new Promise(resolve => setImmediate(resolve))
      }
    }
    assert.equal(seenHair.size, hairs.length, id)
    report.byClothes[id] = {
      motion: { cycleMs: animated.cycle, spanMs: animated.span, sampleTimes: animated.times.length },
      frames: report.frames - start.frames, failures: report.failures - start.failures, allover: report.allover - start.allover,
    }
    clearAllCache()
    collect()
  }
  report.modes = Object.fromEntries(actualScenes)
  assert.equal(report.palm, selectedClothes.length * (full ? hairs.length : 1))
  report.maxRssKiB = process.resourceUsage().maxRSS
  assert.equal(report.allover > 0, selectedClothes.some(id => allover.has(id)))
  if (selectedClothes.some(id => !allover.has(id))) {
    for (const mode of ['solo', 'side', 'shoulder', 'pilot', 'reach', 'bond', 'held', 'goal']) {
      assert(actualScenes.has(mode), 'Yerleşim eksik: ' + mode)
    }
    assert(report.frames > report.naturallyHidden, 'Görünür nakış yok')
    assert(report.safeViewports || report.safeInkBounds || report.animatedFrames, 'Hareketli nakış kapsamı yok')
  }
  await mkdir(output, { recursive: true })
  const reportName = [full ? 'genis' : 'rapor', garment?.replace('clothes_', '')].filter(Boolean).join('-') + '.json'
  await writeFile(new URL(reportName, output), JSON.stringify(report, null, 2) + '\n')
  for (const issue of report.worst.slice(0, 8)) {
    console.log(JSON.stringify(issue))
  }
  console.log(JSON.stringify({ frames: report.frames, animatedFrames: report.animatedFrames, safeViewports: report.safeViewports, safeInkBounds: report.safeInkBounds, allover: report.allover, failures: report.failures, maxRssKiB: report.maxRssKiB, modes: report.modes }))
  assert.equal(report.failures, 0, 'Görünür nakışın kadrajda kaybolduğu kareler için ' + outputPath + reportName)
})

function paintMass(measured) {
  const { rawMass, fabricLoss, coverLoss, frameLoss, samples, cropped } = measured
  const available = rawMass - fabricLoss - coverLoss
  const toPixels = mass => Number((mass / 255).toFixed(5))
  return [rawMass, fabricLoss, coverLoss, available, available - frameLoss, frameLoss].map(toPixels)
    .concat(samples, cropped)
}

function prepareReactionLayers(layers, size) {
  // Avatar.useComp, çerçeveli portrede CSS boyunu cihaz yoğunluğuyla
  // çarpar. Denetimde dpr=2 ve aynı 64 px yuvarlaması kullanılır.
  const n = Math.min(512, Math.max(96, Math.ceil(1.6 * size * 2 / 64) * 64))
  return Promise.all(layers.map(async layer => {
    const source = layer.parts ? await remember(JSON.stringify(['tepki', n, layer.parts]), () => A.draw(layer.parts, n)) :
      await asset(layer.src)
    const image = layer.touch ? touchShadow(source, layer.touch, n, createCanvas) : source
    const restingImage = layer.rest && layer.rest.parts !== layer.parts ?
      await remember(JSON.stringify(['tepki', n, layer.rest.parts]), () => A.draw(layer.rest.parts, n)) : image
    return { layer, image, restingImage }
  }))
}

async function inspectReaction(eq, kind, size, buffers, probe) {
  const choice = sceneSelection(eq)
  const original = scene(eq, choice)
  const reacting = kind === 'book' ? scene({ ...eq, __mood: 'happy' }, choice) : original
  const layers = await prepareReactionLayers(reactionLayers(kind, reacting, choice), size)
  const [raw, surface, front] = buffers.map(canvas => canvas.getContext('2d'))
  const moving = layers.find(({ layer }) => layer.moves)
  const geometry = { pivot: moving.layer.pivot, box: moving.layer.box, outer: original.outer }
  if (kind === 'palm') geometry.stage = original.content[0].stage ?? 1
  const clear = g => {
    g.resetTransform()
    g.clearRect(0, 0, g.canvas.width, g.canvas.height)
  }
  const measurements = []
  if (probe) {
    // Yüklenen ön çizimin dönüşünü, boya alanına hiç değmediğinde
    // de piksel maskesiyle doğrula.
    const samples = reactionSamples[kind]
    const alphaAt = motion => {
      assert(motion, kind)
      clear(front)
      begin(front, reacting, size, resting)
      paintReactionLayer(front, moving.image, moving.layer, size, motion)
      const rgba = front.getImageData(0, 0, front.canvas.width, front.canvas.height).data
      let mass = 0
      const alpha = new Uint8Array(rgba.length / 4)
      for (let i = 0; i < alpha.length; i++) mass += alpha[i] = rgba[4 * i + 3]
      return { mass, hash: createHash('sha256').update(alpha).digest('hex') }
    }
    const start = alphaAt(samples[1])
    const end = alphaAt(samples.at(-2))
    const reduced = alphaAt(samples.at(-1))
    assert.deepEqual(end, start, kind)
    if (kind === 'palm') {
      const forward = alphaAt(samples.find(frame => frame.angle === -5))
      const back = alphaAt(samples.find(frame => frame.angle === 1))
      assert(start.mass && forward.mass && back.mass)
      assert.equal(new Set([start.hash, forward.hash, back.hash]).size, 3)
      assert.deepEqual(reduced, start)
    } else {
      const forward = alphaAt(samples.find(frame => frame.scaleX === .91 && frame.opacity === 1))
      const back = alphaAt(samples.find(frame => frame.scaleX === -.73 && frame.opacity === 1))
      const edge = alphaAt(samples.find(frame => frame.kind === 'yaprak kenarı'))
      assert.equal(start.mass, 0)
      assert.equal(edge.mass, 0)
      assert(forward.mass && back.mass && reduced.mass)
      assert.equal(new Set([forward.hash, back.hash, reduced.hash]).size, 3)
    }
  }
  const shape = remember(JSON.stringify(['stencil', size, original.outer, original.clip, original.frameClip, original.softClip]),
    () => stencil(original, size))
  // Mutlu yüz devreye girince üretim bileşeni de giysi yüzeyini
  // yeniden ister. Kaynak sahneye bağlı alanı her iki durumda da al.
  async function paintFor(s) {
    const bottom = kind === 'palm' ? 1 : Math.min(1, (.945 - s.box[1]) / s.box[3])
    const key = A.regionKey(s.content, !!eq.hat, true, garmentDrawSize, bottom, s.occlusion, s.roundedFrame)
    const area = key && (await A.getRegions(key)).cloth
    assert(area, JSON.stringify({ eq, kind, size, reason: 'tepki sırasında kumaş maskesi yok' }))
    const [x, y, w, h] = s.box
    const box = [x + area.x * w, y + area.y * h, area.w * w, area.h * h]
    const image = await overlay(area, eq.clothes, 'cloth')
    assert(image, JSON.stringify({ eq, kind, size, reason: 'tepki sırasında kumaş çizimi yok' }))
    const surfaceImage = await remember(area.image, () => loadImage(area.image))
    return { image, box, surfaceImage }
  }
  const originalPaint = await paintFor(original)
  const activePaint = kind === 'palm' ? originalPaint : await paintFor(reacting)
  let areaPixels
  for (const [index, motion] of reactionSamples[kind].entries()) {
    const s = index === 0 ? original : reacting
    if (index <= 1) {
      const paint = index === 0 ? originalPaint : activePaint
      clear(raw)
      clear(surface)
      begin(raw, s, size, resting)
      begin(surface, s, size, resting)
      place(raw, paint.image, paint.box, size)
      place(surface, paint.surfaceImage, s.box, size)
      const rect = motifRect(raw, paint.box, size)
      const sample = ctx => ctx.getImageData(...rect).data
      areaPixels = { rect, sample, raw: sample(raw), surface: sample(surface), mask: sample(shape) }
    }
    clear(front)
    begin(front, s, size, resting)
    for (const { layer, image, restingImage } of layers) {
      paintReactionLayer(front, index === 0 ? restingImage : image, layer, size, layer.moves ? motion : undefined)
    }
    const measured = physicalInk(areaPixels.raw, areaPixels.surface, areaPixels.sample(front), areaPixels.mask, areaPixels.rect)
    assert(measured.rawMass > 0, JSON.stringify({ eq, kind, size, reason: 'çizimin alfa kütlesi sıfır' }))
    measurements.push(paintMass(measured))
  }
  return { geometry, measurements }
}

test('Avucumda ve kitap tepki ön katmanları kumaş boyasını portre boylarına göre ölçer', async () => {
  const garment = process.env.NAKIS_KADRAJ_GIYSI
  const hair = process.env.NAKIS_KADRAJ_TEPKI_SAC
  assert(!garment || clothes.includes(garment), garment)
  assert(!hair || hairs.includes(hair), hair)
  const selectedClothes = garment ? [garment] : clothes
  const selectedHair = hair ? [hair] : hairs
  const reactionSizes = process.env.NAKIS_KADRAJ_BOYLAR ? sizes : [128, 160, 260, 320]
  const report = {
    bundleHash, dpr: 2, selectedClothes, selectedHair, sizes: reactionSizes, samples: reactionSamples,
    raster: 'Node ve @napi-rs/canvas',
    boyaBirimi: 'tam opak piksel eşdeğeri',
    boyaAlanlari: ['ham', 'kumaş maskesinde elenen', 'ön katmanın örttüğü', 'kadraj öncesi görünür', 'ekranda kalan', 'kadrajın kırptığı'],
    ornekAlanlari: ['kadraj öncesi alfa ≥ 127,5', 'bu örnekler içinde kadraj alfası < 128'],
    kapsam: [
      'Kumaş SVG’sinin durağan boyası gerçek dönüşüm zamanlarındaki ön katmanla karşılaştırılır.',
      'Ölçüm, ön katmanın anahtar zamanlarını ve seçili ara zamanlarını kapsar.',
      'Kitap tek başına elde tutulur. Saç başına bir ten ve bir şapka seçimi kullanılır.',
    ],
    rows: [],
    probes: [],
    totals: {},
  }
  for (const kind of ['palm', 'book']) {
    report.totals[kind] = Object.fromEntries(reactionSizes.map(size => [size, { rows: 0, frames: 0, clippedFrames: 0, worst: null }]))
  }
  const buffers = new Map(reactionSizes.map(size => [size, Array.from({ length: 3 }, () => plane(size))]))
  for (const id of selectedClothes) {
    for (const [index, chosenHair] of hairs.entries()) {
      if (!selectedHair.includes(chosenHair)) continue
      const wear = { clothes: id, hair: chosenHair, skin: skins[index % skins.length], hat: comfortHats[index % comfortHats.length] }
      for (const [kind, layout] of Object.entries({ palm: { pet: 'pet_chick', pose: 'pose_side' }, book: { held: 'held_book' } })) {
        const eq = { ...wear, ...layout }
        for (const size of reactionSizes) {
          const probe = id === selectedClothes[0] && chosenHair === selectedHair[0] && size === reactionSizes[0]
          const { geometry, measurements } = await inspectReaction(eq, kind, size, buffers.get(size), probe)
          report.rows.push({ kind, eq, size, geometry, measurements })
          if (probe) report.probes.push({ kind, eq, size })
          const total = report.totals[kind][size]
          total.rows++
          total.frames += measurements.length
          for (const [frame, masses] of measurements.entries()) {
            if (masses[7]) total.clippedFrames++
            if (!total.worst || masses[5] > total.worst.masses[5]) total.worst = { eq, frame, masses }
          }
        }
      }
      if (index % 4 === 0) collect()
    }
    clearAllCache()
    collect()
  }
  for (const [kind, totals] of Object.entries(report.totals)) {
    for (const { rows, frames } of Object.values(totals)) {
      assert.equal(rows, selectedClothes.length * selectedHair.length, kind)
      assert.equal(frames, rows * reactionSamples[kind].length, kind)
    }
  }
  assert.equal(report.probes.length, 2)
  report.maxRssKiB = process.resourceUsage().maxRSS
  await mkdir(output, { recursive: true })
  const reportName = ['tepki', garment?.replace('clothes_', ''), hair?.replace('hair_', '')].filter(Boolean).join('-') + '.json'
  await writeFile(new URL(reportName, output), JSON.stringify(report) + '\n')
  // Bir karede bile gözle seçilen boya kesilirse ayrıntı raporu yerinde kalsın.
  for (const [kind, totals] of Object.entries(report.totals)) {
    for (const [size, total] of Object.entries(totals)) {
      assert.equal(total.clippedFrames, 0, `${kind} · ${size}px · ${JSON.stringify(total.worst)}`)
    }
  }
  console.log(JSON.stringify({ report: outputPath + reportName, totals: report.totals, maxRssKiB: report.maxRssKiB }))
})
