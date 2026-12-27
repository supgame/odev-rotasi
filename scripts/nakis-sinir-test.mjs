import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { createElement } from 'react'
import { createCanvas, DOMMatrix, Path2D, StrokeCap, StrokeJoin } from '@napi-rs/canvas'
import { runInNewContext } from 'node:vm'
import { setFlagsFromString } from 'node:v8'
import { transformWithOxc } from 'vite'

// Canvas Path2D'leri yerel bellekte birikir. Aynı Node sürecinde
// koleksiyonu küçük kümelerde tetikle ve olası bellek büyümesini sınırla.
setFlagsFromString('--expose-gc')
const collect = runInNewContext('gc')
setFlagsFromString('--no-expose-gc')

const source = new URL('../src/avatar/motion/', import.meta.url)
const output = new URL('../.check/nakis-sinir/', import.meta.url)
const inputFiles = ['FabricMotif.tsx', 'FabricArt.tsx', 'fabric.css', 'accents.ts']
const inputs = await Promise.all(inputFiles.map(name => readFile(new URL(name, source), 'utf8')))
const [motifSource, artSource, css, accents] = inputs

async function jsxModule(code) {
  const result = await transformWithOxc(code, 'nakis.tsx', { jsx: { runtime: 'automatic' } })
  const js = result.code.replace(/(["'])react\/jsx-runtime\1/g, JSON.stringify(import.meta.resolve('react/jsx-runtime')))
  return 'data:text/javascript;base64,' + Buffer.from(js).toString('base64')
}

const motifModule = await jsxModule(motifSource)
const { FabricArt } = await import(await jsxModule(artSource
  .replace("'./FabricMotif'", JSON.stringify(motifModule))
  .replace("'./accents'", JSON.stringify(await jsxModule(accents)))
  .replace("import './fabric.css'", '')))
const ids = [...artSource.matchAll(/^  (clothes_\w+):/gm)].map(match => match[1])

const noTransform = () => new DOMMatrix()
assert.match(css, /\.fabric-art \[class\^="fa-"\]\s*\{\s*transform-box:\s*fill-box;\s*transform-origin:\s*center;/)
assert.match(css, /\.fabric-art \.fabric-motif\s*\{\s*overflow:\s*hidden;/)
const edges = ['sol', 'üst', 'sağ', 'alt']
const emptyBounds = () => [Infinity, Infinity, -Infinity, -Infinity]
const centerOf = ([x0, y0, x1, y1], origin) => [
  origin === 'left' ? x0 : origin === 'right' ? x1 : (x0 + x1) / 2,
  origin === 'top' ? y0 : origin === 'bottom' ? y1 : (y0 + y1) / 2,
]

function mergeBounds(bounds, [x0, y0, x1, y1]) {
  bounds[0] = Math.min(bounds[0], x0)
  bounds[1] = Math.min(bounds[1], y0)
  bounds[2] = Math.max(bounds[2], x1)
  bounds[3] = Math.max(bounds[3], y1)
}

function transforms(text = '') {
  const tokens = [...text.matchAll(/(\w+)\(([^()]*)\)/g)]
  assert.equal(text.replace(/\w+\([^()]*\)/g, '').trim(), '', text)
  return tokens.map(([, name, args]) => {
    const values = args.split(/[\s,]+/).map(value => {
      assert.match(value, /^-?(?:\d+\.?\d*|\.\d+)(?:px|deg)?$/)
      return parseFloat(value)
    })
    if (name === 'scale' && values.length === 1) values.push(values[0])
    if (name === 'translate' && values.length === 1) values.push(0)
    return { name, values }
  })
}

function matrix(tokens) {
  const t = noTransform()
  for (const { name, values: [a, b, c] } of tokens) {
    switch (name) {
      case 'translate': t.translateSelf(a, b); break
      case 'translateX': t.translateSelf(a, 0); break
      case 'translateY': t.translateSelf(0, a); break
      case 'scale': t.scaleSelf(a, b); break
      case 'scaleX': t.scaleSelf(a, 1); break
      case 'scaleY': t.scaleSelf(1, a); break
      case 'rotate': t.translateSelf(b ?? 0, c ?? 0).rotateSelf(a).translateSelf(-(b ?? 0), -(c ?? 0)); break
      case 'skewX': t.skewXSelf(a); break
      case 'skewY': t.skewYSelf(a); break
      default: assert.fail('Desteklenmeyen dönüşüm: ' + name)
    }
  }
  return t
}

function declaration(block, key) {
  return block.match(new RegExp('(?:^|;)\\s*' + key + ':\\s*([^;]+)'))?.[1].trim()
}

const animations = new Map([...css.matchAll(/\.fabric-art \.(fa-[\w-]+)\s*\{([^{}]*)\}/g)]
  .filter(([, , body]) => declaration(body, 'animation'))
  .map(([, name, body]) => {
    const [key, duration, ease, repeat] = declaration(body, 'animation').split(/\s+/)
    assert.equal(key, name)
    assert.match(duration, /^(?:\d+\.?\d*|\.\d+)s$/)
    assert(['ease-in-out', 'ease-out', 'linear'].includes(ease), ease)
    assert([undefined, 'infinite'].includes(repeat), repeat)
    return [name, { duration: parseFloat(duration) * 1000, ease, repeat,
      origin: declaration(body, 'transform-origin') ?? 'center' }]
  }))

for (const [, key, frames] of css.matchAll(/@keyframes\s+(fa-[\w-]+)\s*\{((?:[^{}]|\{[^{}]*\})*)\}/g)) {
  const animation = animations.get(key)
  assert(animation, key)
  const track = new Map([[0, []], [1, []]])
  for (const [, pos, body] of frames.matchAll(/([\d.]+%|from|to)\s*\{([^{}]*)\}/g)) {
    const transform = declaration(body, 'transform')
    if (transform) track.set(pos === 'from' ? 0 : pos === 'to' ? 1 : parseFloat(pos) / 100, transforms(transform))
    const opacity = declaration(body, 'opacity')
    if (opacity) assert(Number(opacity) > 0, 'Sıfıra inen opaklık için dinamik boya gerekir')
  }
  animation.track = [...track].sort(([a], [b]) => a - b)
}

function progress(ease, q) {
  if (q <= 0 || q >= 1 || ease === 'linear') return q
  const [a, b] = ease === 'ease-in-out' ? [.42, .58] : [0, .58]
  const bezier = (u, v, t) => 3 * (1 - t) ** 2 * t * u + 3 * (1 - t) * t ** 2 * v + t ** 3
  let l = 0, r = 1
  for (let j = 0; j < 22; j++) {
    const t = (l + r) / 2
    if (bezier(a, b, t) < q) l = t
    else r = t
  }
  return bezier(0, 1, (l + r) / 2)
}

function animationMatrix({ ease, track }, phase) {
  const right = track.findIndex(([offset]) => offset >= phase)
  if (right === 0) return matrix(track[0][1])
  const [u, before] = track[right - 1]
  const [v, after] = track[right]
  const p = progress(ease, (phase - u) / (v - u))
  const schema = before.length ? before : after
  if (before.length && after.length) {
    assert.deepEqual(before.map(token => token.name), after.map(token => token.name),
      'Farklı CSS dönüşüm dizileri matris ayrıştırması gerektirir')
  }
  return matrix(schema.map(({ name, values }, i) => ({
    name, values: values.map((_, j) => {
      const identity = name.startsWith('scale') ? 1 : 0
      const a = before[i]?.values[j] ?? identity, b = after[i]?.values[j] ?? identity
      return a + p * (b - a)
    }),
  })))
}

function childrenOf(children) {
  return (Array.isArray(children) ? children.flat(Infinity) : [children]).filter(Boolean)
}

function elements(element) {
  if (!element) return []
  if (typeof element.type === 'function') return elements(element.type(element.props))
  if (typeof element.type === 'symbol') return childrenOf(element.props.children).flatMap(elements)
  return [{ type: element.type, props: element.props, children: childrenOf(element.props.children).flatMap(elements) }]
}

const styleKeys = ['fill', 'fillRule', 'stroke', 'strokeWidth', 'strokeLinecap', 'strokeLinejoin', 'strokeMiterlimit']
const defaultStyle = { fill: 'black', fillRule: 'nonzero', stroke: 'none', strokeWidth: 1,
  strokeLinecap: 'butt', strokeLinejoin: 'miter', strokeMiterlimit: 4 }
const cap = { butt: StrokeCap.Butt, round: StrokeCap.Round, square: StrokeCap.Square }
const join = { miter: StrokeJoin.Miter, round: StrokeJoin.Round, bevel: StrokeJoin.Bevel }

function shapeOf(type, props) {
  if (type === 'path') return new Path2D(props.d)
  if (type === 'circle') {
    const p = new Path2D()
    p.arc(Number(props.cx ?? 0), Number(props.cy ?? 0), Number(props.r), 0, 2 * Math.PI)
    p.closePath()
    return p
  }
  assert.fail('Desteklenmeyen SVG öğesi: ' + type)
}

function compile({ type, props, children }, inherited = defaultStyle) {
  const style = { ...inherited }
  for (const key of styleKeys) if (props[key] !== undefined) style[key] = props[key]
  for (const key of Object.keys(props)) {
    assert([...styleKeys, 'children', 'className', 'transform', 'd', 'cx', 'cy', 'r', 'opacity'].includes(key),
      'Desteklenmeyen SVG niteliği: ' + key)
  }
  if (props.opacity !== undefined) assert(Number(props.opacity) > 0, 'Sıfır opaklık için dinamik boya gerekir')
  const shape = type === 'g' ? null : shapeOf(type, props)
  const stroke = shape && style.stroke !== 'none' && Number(style.strokeWidth) > 0
    ? new Path2D(shape).stroke({ width: Number(style.strokeWidth),
      cap: cap[style.strokeLinecap], join: join[style.strokeLinejoin], miterLimit: Number(style.strokeMiterlimit) })
    : null
  const animation = props.className ? animations.get(props.className) : undefined
  if (props.className) {
    assert(animation?.track, 'Tanımsız hareket: ' + props.className)
    assert(!props.transform, 'CSS ile SVG dönüşümünün aynı öğede önceliği tanımlanmalı')
  }
  return { shape, stroke, shapeBounds: shape?.computeTightBounds(), strokeBounds: stroke?.computeTightBounds(), style, animation, name: props.className, transform: matrix(transforms(props.transform)),
    children: children.map(child => compile(child, style)) }
}

// [0,1] arasındaki eğri parametresine göre üst sınırlar.
function motionOperator(name, a, b) {
  const change = a.map((value, i) => b[i] - value)
  if (name.startsWith('translate')) {
    return { n: 1, identityDiff: 0, translation: Math.max(Math.hypot(...a), Math.hypot(...b)),
      nRate: 0, translationRate: Math.hypot(...change) }
  }
  if (name.startsWith('scale')) {
    return { n: Math.max(1, ...a.map(Math.abs), ...b.map(Math.abs)),
      identityDiff: Math.max(...a.map(v => Math.abs(v - 1)), ...b.map(v => Math.abs(v - 1))),
      translation: 0, nRate: Math.max(...change.map(Math.abs)), translationRate: 0 }
  }
  assert.equal(a.length, 1, name)
  const angle = Math.max(Math.abs(a[0]), Math.abs(b[0])) * Math.PI / 180
  const rate = Math.abs(change[0]) * Math.PI / 180
  if (name === 'rotate') {
    return { n: 1, identityDiff: Math.min(2, angle), translation: 0, nRate: rate, translationRate: 0 }
  }
  assert(['skewX', 'skewY'].includes(name) && angle < Math.PI / 2, name)
  return { n: 1 + Math.tan(angle), identityDiff: Math.tan(angle), translation: 0,
    nRate: rate / Math.cos(angle) ** 2, translationRate: 0 }
}

function multiplyProfiles(a, b) {
  return {
    n: a.n * b.n,
    identityDiff: a.identityDiff * b.n + b.identityDiff,
    translation: a.n * b.translation + a.translation,
    nRate: a.nRate * b.n + a.n * b.nRate,
    translationRate: a.nRate * b.translation + a.n * b.translationRate + a.translationRate,
  }
}

function segmentProfile(before, after) {
  const schema = before.length ? before : after
  return schema.reduce((acc, { name, values }, i) => {
    const neutral = values.map(() => name.startsWith('scale') ? 1 : 0)
    return multiplyProfiles(acc, motionOperator(name, before[i]?.values ?? neutral, after[i]?.values ?? neutral))
  }, { n: 1, identityDiff: 0, translation: 0, nRate: 0, translationRate: 0 })
}

// Her gerçek geometri ve kontur noktasının iki zaman arasındaki en yüksek
// hareketini sınırlar. Çocuk geometrisinin değişen fill-box merkezi de
// bu hesabın içinde. Kutu yalnız hız hesabına girer, piksel kaybını belirlemez.
function motionBound(node) {
  let radius = 0, speed = 0
  for (const box of [node.shapeBounds, node.strokeBounds].filter(Boolean)) {
    radius = Math.max(radius, Math.hypot(
      Math.max(Math.abs(box[0] - 40), Math.abs(box[2] - 40)),
      Math.max(Math.abs(box[1] - 40), Math.abs(box[3] - 40)),
    ))
  }
  for (const child of node.children) {
    const bound = motionBound(child)
    radius = Math.max(radius, bound.radius)
    speed = Math.max(speed, bound.speed)
  }
  const { animation, transform: t } = node
  if (animation) {
    const { track, ease, duration } = animation
    // Bir koordinatın min/max değerleri de noktalarla aynı Lipschitz
    // sabitine sahiptir. Merkezin iki koordinatı için Öklid normu kullan.
    const distanceToOrigin = (1 + Math.SQRT2) * radius
    let outputRadius = radius, outputSpeed = speed
    for (let i = 1; i < track.length; i++) {
      const [from, before] = track[i - 1], [to, after] = track[i]
      const p = segmentProfile(before, after)
      // Kullanılan CSS bezier eğrilerinin dy/dx oranı 2'den küçüktür.
      const curveRate = (ease === 'linear' ? 1 : 2) / ((to - from) * duration)
      outputRadius = Math.max(outputRadius, radius + p.identityDiff * distanceToOrigin + p.translation)
      outputSpeed = Math.max(outputSpeed, p.n * speed + p.identityDiff * Math.SQRT2 * speed +
        (p.nRate * distanceToOrigin + p.translationRate) * curveRate)
    }
    return { radius: outputRadius, speed: outputSpeed }
  }
  const u = t.a ** 2 + t.b ** 2, v = t.c ** 2 + t.d ** 2
  const norm = Math.sqrt((u + v + Math.hypot(u - v, 2 * (t.a * t.c + t.b * t.d))) / 2)
  const displacement = Math.hypot(40 * (t.a + t.c - 1) + t.e, 40 * (t.b + t.d - 1) + t.f)
  return { radius: norm * radius + displacement, speed: norm * speed }
}

function boundsOf(path, t, resting) {
  if (t.isIdentity) return resting
  return new Path2D(path).transform(t).computeTightBounds()
}

function geometryBounds(marks) {
  const box = emptyBounds()
  for (const { shape, t, shapeBounds } of marks) mergeBounds(box, boundsOf(shape, t, shapeBounds))
  return box
}

function visit(node, phases) {
  const marks = node.shape
    ? [{ shape: node.shape, stroke: node.stroke, shapeBounds: node.shapeBounds, strokeBounds: node.strokeBounds, style: node.style, t: noTransform() }]
    : node.children.flatMap(child => visit(child, phases))
  let t = node.transform
  if (node.animation && phases.has(node.name)) {
    const [x, y] = centerOf(geometryBounds(marks), node.animation.origin)
    t = noTransform().translateSelf(x, y)
      .multiplySelf(animationMatrix(node.animation, phases.get(node.name))).translateSelf(-x, -y)
  }
  for (const mark of marks) mark.t.preMultiplySelf(t)
  return marks
}

function boxAfter([l, t, r, b], m) {
  const box = emptyBounds()
  for (const [x, y] of [[l, t], [l, b], [r, t], [r, b]]) {
    const u = m.a * x + m.c * y + m.e, v = m.b * x + m.d * y + m.f
    mergeBounds(box, [u, v, u, v])
  }
  return box
}

function bounds(markList, includeGeometry = false) {
  const ink = emptyBounds()
  const geometry = emptyBounds()
  for (const { shape, stroke, shapeBounds, strokeBounds, style, t } of markList) {
    if (style.fill !== 'none') {
      const box = boundsOf(shape, t, shapeBounds)
      mergeBounds(ink, box)
      if (includeGeometry) mergeBounds(geometry, box)
    } else if (includeGeometry) {
      // Boyalı kontur ölçümü aşağıda tam eğri üzerinde. Buradaki
      // ihtiyatlı kutu yalnız dokunma ölçeğinin merkezi için gerekir.
      mergeBounds(geometry, boxAfter(shapeBounds, t))
    }
    if (stroke) mergeBounds(ink, boundsOf(stroke, t, strokeBounds))
  }
  return { ink, geometry }
}

function motionNames(node) {
  return [...new Set([node.name, ...node.children.flatMap(motionNames)].filter(Boolean))]
}

function gcd(a, b) {
  return b ? gcd(b, a % b) : a
}

function ambientTimes(names, stepMs) {
  const period = names.reduce((lcm, name) => {
    const duration = animations.get(name).duration
    assert(Number.isInteger(duration))
    return lcm / gcd(lcm, duration) * duration
  }, 1)
  const times = new Set([period])
  for (let ms = 0; ms < period; ms += stepMs) times.add(ms)
  for (const name of names) {
    const { duration, track } = animations.get(name)
    for (let cycle = 0; cycle < period; cycle += duration) {
      for (const [offset] of track) times.add(cycle + offset * duration)
    }
  }
  return [...times].sort((a, b) => a - b)
}

const phasesAt = (names, time) => new Map(names.map(name => {
  const { duration } = animations.get(name)
  return [name, time % duration / duration]
}))

function margins([left, top, right, bottom]) {
  return [left, top, 80 - right, 80 - bottom]
}

function inwardTap(name) {
  const { track, origin } = animations.get(name)
  return origin === 'center' && track.every(([, ops]) => !ops.length ||
    (ops.length === 1 && ops[0].name === 'scale' && ops[0].values[0] === ops[0].values[1] &&
      ops[0].values[0] > 0 && ops[0].values[0] <= 1))
}

const density = 16
const alphaThreshold = 16
const pad = 16
const side = (80 + 2 * pad) * density
const canvas = createCanvas(side, side)
const ctx = canvas.getContext('2d')

function raster(marks, edge, outlineMargin) {
  ctx.resetTransform()
  ctx.clearRect(0, 0, side, side)
  for (const { t, shape, style } of marks) {
    ctx.setTransform(t.a * density, t.b * density, t.c * density, t.d * density,
      (pad + t.e) * density, (pad + t.f) * density)
    if (style.fill !== 'none') {
      ctx.fillStyle = style.fill
      ctx.fill(shape, style.fillRule)
    }
    if (style.stroke !== 'none') {
      ctx.strokeStyle = style.stroke
      ctx.lineWidth = Number(style.strokeWidth)
      ctx.lineCap = style.strokeLinecap
      ctx.lineJoin = style.strokeLinejoin
      ctx.miterLimit = Number(style.strokeMiterlimit)
      ctx.stroke(shape)
    }
  }
  const axis = edge % 2
  const startSide = edge < 2
  const estimated = (pad + (startSide ? outlineMargin : 80 - outlineMargin)) * density
  const cut = (pad + (startSide ? 0 : 80)) * density
  const low = Math.min(Math.floor(estimated) - density, startSide ? side : cut)
  const high = Math.max(Math.ceil(estimated) + density, startSide ? cut : 0)
  assert(low >= 0 && high <= side, 'Ölçüm tuvalinin tamponu yetersiz')
  const [l, t, w, h] = axis === 0 ? [low, 0, high - low, side] : [0, low, side, high - low]
  const bytes = ctx.getImageData(l, t, w, h).data
  let boundary = startSide ? Infinity : -Infinity
  let lostPixels = 0
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (bytes[(y * w + x) * 4 + 3] < alphaThreshold) continue
      const coordinate = axis === 0 ? x + l : y + t
      boundary = startSide ? Math.min(boundary, coordinate) : Math.max(boundary, coordinate + 1)
      if (startSide ? coordinate < cut : coordinate >= cut) lostPixels++
    }
  }
  assert(boundary > low && boundary < high, 'Boya sınırı doğrulama şeridinde bulunamadı')
  return { margin: (startSide ? boundary - cut : cut - boundary) / density, lostPixels }

}

// Bir kontrol noktası dışarıda olan eğri ve yalnız konturu taşan
// çizgi ayrımı, kutu ve boya ölçümünün karıştırılmasını yakalar.
const probe = (d, style) => visit(compile({ type: 'path', props: { d, ...style }, children: [] }), new Map())
for (const { marks, shouldClip } of [
  { marks: probe('M5 10 C-1 10 5 20 5 40 L10 40 L10 10Z'), shouldClip: false },
  { marks: probe('M.5 10V40', { stroke: '#000', strokeWidth: 2, fill: 'none' }), shouldClip: true },
]) {
  const left = bounds(marks).ink[0]
  assert.equal(raster(marks, 0, left).lostPixels > 0, shouldClip)
}

const variants = ['fa-tap-odd', 'fa-tap-even']
const inward = variants.every(inwardTap)
const recorded = []
let frameCount = 0
await mkdir(output, { recursive: true })

for (const id of ids) {
  const draw = pulse => elements(createElement(FabricArt, { id, pulse }))[0]?.children
    .find(node => node.props.className === 'fabric-motif')
  const nested = draw(0)
  if (!nested) continue
  assert.equal(nested.props.viewBox, '0 0 80 80')
  assert.equal(nested.children.length, 1)
  const root = compile(nested.children[0])
  const names = motionNames(root)
  const { speed } = motionBound(root)
  let stepMs = 20
  let times = ambientTimes(names, stepMs)
  const best = []
  let geometryClearance = Infinity
  function observe(model, phases, time, tap) {
    if (++frameCount % 256 === 0) collect()
    const { ink, geometry } = bounds(visit(model, phases), !tap)
    if (!tap) geometryClearance = Math.min(geometryClearance, ...margins(geometry))
    const values = margins(ink)
    for (let edge = 0; edge < values.length; edge++) {
      if (!best[edge] || values[edge] < best[edge].value) {
        best[edge] = { value: values[edge], time, tap, model, phases }
      }
    }
  }
  observe(root, new Map(), 0)
  for (const time of times) observe(root, phasesAt(names, time), time)
  const clearance = () => Math.min(geometryClearance, ...best.map(edge => edge.value))
  // Yalnız payı belirsiz ürünleri daha sık ölç. Kesilmeyi en kötü
  // gerçek karedeki boyayla doğrula, hız sınırıyla kusur oluşturma.
  while (clearance() > 0 && clearance() <= speed * stepMs / 2 && stepMs > 2.5) {
    const earlier = new Set(times)
    stepMs /= 2
    times = ambientTimes(names, stepMs)
    for (const time of times) if (!earlier.has(time)) observe(root, phasesAt(names, time), time)
  }
  const continuousClearance = clearance() - speed * stepMs / 2
  for (const [i, name] of variants.entries()) {
    const withTap = draw(i + 1)
    assert.equal(withTap.children[0].props.className, name)
    const model = compile(withTap.children[0])
    const track = animations.get(name).track
    // İçe doğru ölçekleme, merkezi kare içindeki dolgu kutusunda kalınca
    // durağan ve hareketli tüm boya noktalarını kare içinde tutar.
    // Bu koşula uymayan bir CSS değişikliğinde ayrıca somut kayıp ara.
    const tapPhases = inward ? track.map(([phase]) => phase) :
      [...new Set([...track.map(([phase]) => phase), ...Array.from({ length: 21 }, (_, step) => step / 20)])]
    for (const time of inward ? [0] : times.filter((_, step) => step % Math.max(1, Math.ceil(times.length / 100)) === 0)) {
      for (const phase of tapPhases) {
        const phases = phasesAt(names, time)
        phases.set(name, phase)
        observe(model, phases, time, { name, phase })
      }
    }
  }
  const measured = []
  for (const [edge, { model, phases, time, tap, value }] of best.entries()) {
    const { margin, lostPixels } = raster(visit(model, phases), edge, value)
    const png = lostPixels ? id + '-' + edge + '.png' : undefined
    if (png) await writeFile(new URL(png, output), canvas.toBuffer('image/png'))
    measured.push({ edge: edges[edge], margin, outlineMargin: +value.toFixed(4),
      lostPixels, timeMs: +time.toFixed(3), tap: tap ?? null, png })
  }
  recorded.push({ id, ambientSamples: times.length, stepMs, continuousClearance: +continuousClearance.toFixed(4), measured })
  const details = measured.map(result => result.edge + '=' + result.margin.toFixed(3) +
    (result.lostPixels ? ' (' + result.lostPixels + ' piksel)' : '')).join(' ')
  console.log(id, details, 'sürekli alt sınır=' + continuousClearance.toFixed(3))
}

assert.equal(recorded.length, 16, '16 ayrı nakış ölçülmeli')
const lost = recorded.filter(row => row.measured.some(edge => edge.lostPixels > 0))
const files = Object.fromEntries(inputFiles.map((name, i) => [name, createHash('sha256').update(inputs[i]).digest('hex')]))
await writeFile(new URL('rapor.json', output),
  JSON.stringify({ files, density, alphaThreshold, frameCount, inward, recorded }, null, 2) + '\n')
console.log(frameCount + ' hareket durumu, ' + recorded.length + ' nakış; taşan: ' + lost.map(row => row.id).join(', '))
assert.equal(lost.length, 0, 'Nakışın dolgu veya kontur boyası 80×80 görünüm kutusundan taşıyor')
assert(inward, 'Dokunma dönüşümü her iki sırada da merkezden dışarı büyümemeli veya ötelenmemeli')
assert(recorded.every(row => row.continuousClearance > 0),
  'Piksel kaybı görülmedi fakat hareket aralıklarının tamamı doğrulanamadı')
