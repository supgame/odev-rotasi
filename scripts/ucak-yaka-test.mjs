// UCAK_PAFTA=1 tüm ara anları ve 260 piksel görsel paftaları üretir.
import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { surfaceLayer } from '../src/avatar/motion/surface.ts'
import { A, asset, clearAllCache, createCanvas, DOMMatrix, loadImage, Path2D } from './canli-piksel-node.mjs'
import { applyAlpha, composeScene, n, rgba } from './canli-piksel-raster.mjs'
import { drawFore, paintChild, place, projected, scene, sceneClip } from './canli-piksel-sahne.mjs'

const output = new URL('../.check/ucak/', import.meta.url)
const audit = process.env.UCAK_PAFTA === '1'
const baseline = audit && process.argv.includes('--once')
const mode = baseline ? 'once' : 'sonra'
const garment = 'clothes/tshirt.webp'
const cloth = 'clothes_tshirt'
const hairs = A.ITEMS.filter(item => item.slot === 'hair').map(item => item.id)
const css = await readFile(new URL('../src/avatar/motion/fabric.css', import.meta.url), 'utf8')
const timeline = /@keyframes fa-paper-plane\s*\{\s*28%\s*\{\s*transform: translate\((-?[\d.]+)px, (-?[\d.]+)px\) rotate\((-?[\d.]+)deg\);\s*\}\s*62%\s*\{\s*transform: translate\((-?[\d.]+)px, (-?[\d.]+)px\) rotate\((-?[\d.]+)deg\);\s*\}\s*\}/.exec(css)
assert(timeline, 'Kâğıt uçağın hareket eğrisini denetimle eşleştir')
assert.match(css, /\.fa-paper-plane \{ animation: fa-paper-plane 4\.8s ease-in-out infinite; \}/)
assert.match(css, /\[class\^="fa-"\]\s*\{\s*transform-box: fill-box;\s*transform-origin: center;/)
assert.match(css, /\.fabric-motif\s*\{\s*overflow: hidden;/)
assert.equal(hairs.length, 23)

const keyframes = new Map([
  [0, [0, 0, 0]], [28, timeline.slice(1, 4).map(Number)],
  [62, timeline.slice(4, 7).map(Number)], [100, [0, 0, 0]],
])
const intermediate = Array.from({ length: 19 }, (_, i) => (i + 1) * 5)
const phases = audit ? [...new Set([...keyframes.keys(), ...intermediate])].sort((a, b) => a - b) : [0, 62]

const tapFrames = new Map()
for (const parity of ['odd', 'even']) {
  const name = 'fa-tap-' + parity
  assert(css.includes(`.${name} { animation: ${name} .78s ease-out; }`))
  const block = css.split('@keyframes ' + name + ' {')[1]?.split('\n}')[0]
  const scales = /^\s*0%, 100%\s*\{\s*transform:\s*scale\(1\);\s*\}\s*28%\s*\{\s*transform:\s*scale\(([\d.]+)\);\s*\}\s*66%\s*\{\s*transform:\s*scale\(([\d.]+)\);\s*\}\s*$/.exec(block)
  assert(scales, `Dokunma yalnızca merkezden ölçeklenmeli: ${name}`)
  const [press, release] = scales.slice(1).map(Number)
  assert(press >= .82 && press < release && release <= 1)
  tapFrames.set(parity, new Map([[0, [1]], [28, [press]], [66, [release]], [100, [1]]]))
}
const shots = phases.map(at => ({ at }))
for (const parity of tapFrames.keys()) {
  for (const at of audit ? phases : [0, 62]) shots.push({ at, parity, touch: 28 })
  for (const touch of [0, 14, 47, 66, 83, 100]) shots.push({ at: 62, parity, touch })
}

const art = renderToStaticMarkup(createElement(A.FabricMotif, { id: cloth }))
const plane = /<g class="fa-paper-plane"([^>]*)>(.*?)<\/g>/.exec(art)
assert(plane && art.includes('viewBox="0 0 80 80"'))
assert.match(plane[1], /stroke-linejoin="round"/)
const strokeWidth = Number(/stroke-width="([\d.]+)"/.exec(plane[1])?.[1])
assert(strokeWidth > 0 && !plane[2].includes('stroke-width'))
const paths = [...plane[2].matchAll(/\sd="([^"]+)"/g)].map(([, d]) => new Path2D(d))
const bounds = paths.map(path => path.computeTightBounds())
const left = Math.min(...bounds.map(box => box[0]))
const top = Math.min(...bounds.map(box => box[1]))
const right = Math.max(...bounds.map(box => box[2]))
const bottom = Math.max(...bounds.map(box => box[3]))
const center = [(left + right) / 2, (top + bottom) / 2]

// CSS fill-box merkezinde dönüş. Üç öteleme/dönüş uç değerini ayrı
// hesaplamak, aynı aralıktaki bütün ara kareler için güvenli bir üst sınır verir.
const transforms = [...keyframes.values()]
const spread = Math.sin(Math.max(...transforms.map(value => Math.abs(value[2]))) * Math.PI / 180)
const padX = spread * (bottom - top) / 2 + strokeWidth / 2
const padY = spread * (right - left) / 2 + strokeWidth / 2
const viewport = [
  left + Math.min(...transforms.map(value => value[0])) - padX,
  top + Math.min(...transforms.map(value => value[1])) - padY,
  right + Math.max(...transforms.map(value => value[0])) + padX,
  bottom + Math.max(...transforms.map(value => value[1])) + padY,
]
if (!baseline) {
  assert(viewport.every(value => value >= 0 && value <= 80),
    `Uçak konturu 80 birimlik nakış alanını aştı: ${viewport.join(', ')}`)
  assert(viewport[3] <= 72, 'Kâğıt uçağın Yanımda pozunda kullandığı saydam alt pay daraldı')
}


function ease(progress, x1, x2) {
  let lo = 0, hi = 1
  for (let i = 0; i < 16; i++) {
    const t = (lo + hi) / 2
    const x = 3 * t * (1 - t) * (x1 * (1 - t) + x2 * t) + t ** 3
    if (x < progress) lo = t
    else hi = t
  }
  const t = (lo + hi) / 2
  return 3 * (1 - t) * t ** 2 + t ** 3
}
const leftStroke = [[200, 337], [202, 347], [204, 353], [208, 358], [212, 363], [216, 367], [220, 369], [224, 371], [228, 374], [232, 375], [236, 378], [240, 378], [244, 379], [248, 380], [252, 381], [256, 381]]
const rightStroke = [[260, 381], [264, 380], [268, 380], [272, 379], [276, 378], [280, 376], [284, 373], [288, 373], [292, 369], [296, 365], [300, 362], [304, 358], [308, 351], [312, 341]]
const collar = [...leftStroke, ...rightStroke]

function tween(frames, at, x1, x2) {
  if (frames.has(at)) return frames.get(at)
  const keys = [...frames.keys()]
  const finish = keys.findIndex(key => key > at)
  const progress = ease((at - keys[finish - 1]) / (keys[finish] - keys[finish - 1]), x1, x2)
  return frames.get(keys[finish - 1]).map((value, i) => value + (frames.get(keys[finish])[i] - value) * progress)
}

function shotGeometry(shot) {
  const [dx, dy, angle] = tween(keyframes, shot.at, .42, .58)
  const flight = `translate(${dx} ${dy}) rotate(${angle} ${center.join(' ')})`
  if (!shot.parity) return { flight, scale: 1 }

  const scale = tween(tapFrames.get(shot.parity), shot.touch, 0, .58)[0]
  assert(scale >= .82 && scale <= 1)
  // Dış grubun fill-box merkezi, dönüşmüş iç grubun çizim sınırlarından gelir.
  const rotate = new DOMMatrix().translate(dx, dy).translate(...center).rotate(angle)
    .translate(-center[0], -center[1])
  const boxes = paths.map(path => {
    const moved = new Path2D()
    moved.addPath(path, rotate)
    return moved.computeTightBounds()
  })
  const tapX = (Math.min(...boxes.map(box => box[0])) + Math.max(...boxes.map(box => box[2]))) / 2
  const tapY = (Math.min(...boxes.map(box => box[1])) + Math.max(...boxes.map(box => box[3]))) / 2
  // Merkez içeride kaldığı için bu küçülme, iç grubun kanıtlanmış 80
  // birimlik alanına sığan her pikseli yine aynı alan içinde tutar.
  assert(tapX >= viewport[0] && tapX <= viewport[2] && tapY >= viewport[1] && tapY <= viewport[3])
  return { flight, scale, tap: `translate(${tapX} ${tapY}) scale(${scale}) translate(${-tapX} ${-tapY})` }
}

for (const shot of shots) Object.assign(shot, shotGeometry(shot))

async function paperPlane(area, shot) {
  const tap = shot.parity && 'fa-tap-' + shot.parity
  let markup = renderToStaticMarkup(createElement('svg', {
    xmlns: 'http://www.w3.org/2000/svg', viewBox: '0 0 280 190',
    preserveAspectRatio: 'none', width: 560, height: 380,
  }, createElement(A.FabricMotif, { id: cloth, anchor: area.anchor, tap })))
  markup = markup.replace('class="fa-paper-plane"', `transform="${shot.flight}"`)
  if (tap) {
    assert(markup.includes(`class="${tap}"`))
    markup = markup.replace(`class="${tap}"`, `transform="${shot.tap}"`)
  }
  return loadImage(Buffer.from(markup))
}

// Gözle seçilen kaynak çizgisini ölç. Mavi kanalın yolu hedefin kendisi değildir.
function collarInScene(s, part) {
  const [x, y, w, h] = s.box
  const [ox, oy, scale] = s.outer
  return collar.map(([sx, sy]) => [
    n * (ox + scale * (x + w * (sx + (part.dx ?? 0)) / 512)),
    n * (oy + scale * (y + h * (sy + (part.dy ?? 0)) / 512)),
  ])
}

function segmentDistance(x, y, [ax, ay], [bx, by]) {
  const dx = bx - ax
  const dy = by - ay
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)))
  return Math.hypot(x - ax - t * dx, y - ay - t * dy)
}

function inspect(ink, mask, stencil, fore, edge) {
  const sources = [ink, mask, stencil, fore].map(rgba)
  let gap = Infinity, core = 0, maskLoss = 0, clipLoss = 0, foreLoss = 0
  let left = n, top = n, right = 0, bottom = 0
  for (let i = 3; i < sources[0].length; i += 4) {
    if (sources[0][i] < 180) continue
    const p = (i - 3) / 4
    const x = p % n + .5
    const y = Math.floor(p / n) + .5
    core++
    left = Math.min(left, x); top = Math.min(top, y)
    right = Math.max(right, x); bottom = Math.max(bottom, y)
    if (sources[1][i] < 220) maskLoss++
    if (sources[2][i] < 185) clipLoss++
    if (sources[3][i] > 32) foreLoss++
    for (let k = 1; k < edge.length; k++) gap = Math.min(gap, segmentDistance(x, y, edge[k - 1], edge[k]))
  }
  return { gap: Math.round(gap * 100) / 100, core, width: right - left + 1, height: bottom - top + 1, maskLoss, clipLoss, foreLoss }
}

function panel(g, image, x, y, fullSize) {
  if (fullSize) {
    g.fillStyle = '#e9f3ef'
    g.fillRect(x, y, 260, 260)
    g.drawImage(image, x, y, 260, 260)
  } else {
    g.fillStyle = '#e9f3ef'
    g.fillRect(x, y, 172, 77)
    g.drawImage(image, 52, 216, 216, 97, x, y, 172, 77)
  }
}

if (audit) await mkdir(output, { recursive: true })
if (!baseline) {
  const [image, mask] = await Promise.all([asset(garment), asset('clothes/tshirt_mask.webp')])
  const pixels = src => rgba(surfaceLayer(image, mask, { src }, n))
  const plain = pixels('referans'), lined = pixels(garment)
  for (let i = 0; i < plain.length; i += 4) {
    assert(plain[i] === lined[i] && plain[i + 1] === lined[i + 1] && plain[i + 3] === lined[i + 3],
      'Yaka dikişi kumaş boyası, kırmızı kanal veya saydamlığı değiştirdi')
  }
  for (const [x, y] of [[220, 369], [256, 381], [292, 369], [256, 389]]) {
    const i = (Math.floor(y * n / 512) * n + Math.floor(x * n / 512)) * 4
    assert(lined[i + 2] > 64, 'Yaka ve pay mavi kanalda izlenmeli')
  }
  const margin = (Math.floor(389 * n / 512) * n + Math.floor(n / 2)) * 4
  assert(lined[margin + 1] > 160, 'Nakış payında kumaş boyası korunmalı')
}
const results = []
const scenes = [[false, true], [true, true]]
if (audit) scenes.push([false, false], [true, false])
for (const [side, cap] of scenes) {
  const label = (side ? 'yanimda' : 'portre') + (cap ? '' : '-sapkasiz')
  const full = audit && createCanvas(5 * 266, 5 * 282)
  const near = audit && createCanvas(5 * 178, 5 * 336)
  const fullG = full && full.getContext('2d')
  const nearG = near && near.getContext('2d')
  for (const g of [fullG, nearG].filter(Boolean)) {
    g.fillStyle = '#fcfbf5'
    g.fillRect(0, 0, g.canvas.width, g.canvas.height)
    g.font = 'bold 13px sans-serif'
  }
  for (const [index, hair] of hairs.entries()) {
    const eq = {
      clothes: cloth, ccolor: 'ccolor_white', skin: 'skin_tan', hair,
      hcolor: 'hcolor_dark_brown', pose: 'pose_side',
      ...(cap ? { hat: 'hat_sailor' } : {}),
      ...(side ? { pet: 'pet_owl' } : {}),
    }
    const s = scene(eq, A.sceneOf('fox', eq, 'canli-piksel', undefined, true, side))
    const part = s.content.find(part => part.src === garment)
    assert(part && !part.scale && !part.flipX && !s.content[0].stage, `Tişört katmanı: ${label} ${hair}`)
    const bottom = Math.min(1, ((side ? .98 : .945) - s.box[1]) / s.box[3])
    const artParts = s.splitBase ? s.alternate : s.content
    const key = A.regionKey(artParts, cap, true, n, bottom, s.occlusion, s.roundedFrame)
    const { cloth: area } = await A.getRegions(key)
    assert(area?.anchor?.w > 0, `Nakış bölgesi: ${label} ${hair}`)
    const [back, bg] = projected(n, s.outer)
    if (audit) {
      await drawFore(bg, s.behind, n)
      await paintChild(bg, s, n, !!s.splitBase)
    }
    const [fore, fg] = projected(n, s.outer)
    await drawFore(fg, s.fore, n)
    const stencil = sceneClip(s, n)
    const [mask, mg] = projected(n, s.outer)
    place(mg, await loadImage(area.image), s.box, n)
    const [x, y, w, h] = s.box
    const box = [x + area.x * w, y + area.y * h, area.w * w, area.h * h]
    const edge = collarInScene(s, part)
    const col = index % 5, row = Math.floor(index / 5)
    if (audit) {
      fullG.fillStyle = nearG.fillStyle = '#153f39'
      fullG.fillText(hair, col * 266 + 5, row * 282 + 16)
      nearG.fillText(hair.replace('hair_', '') + ' · 0/28/62/T', col * 178 + 5, row * 336 + 16)
    }
    for (const shot of shots) {
      const [ink, ig] = projected(n, s.outer)
      place(ig, await paperPlane(area, shot), box, n)
      const metrics = inspect(ink, mask, stencil, fore, edge)
      const { at, parity, touch, scale } = shot
      results.push({ label, hair, at, parity, touch, scale, ...metrics })
      const pick = parity ? (parity === 'odd' && at === 62 && touch === 28 ? 3 : -1) : [0, 28, 62].indexOf(at)
      if (!audit || pick < 0) continue
      applyAlpha(ink, mask)
      const frame = composeScene(stencil, back, ink, fore)
      panel(nearG, frame, col * 178 + 3, row * 336 + 24 + pick * 77, false)
      if (pick === 2) panel(fullG, frame, col * 266 + 3, row * 282 + 19, true)
    }
    clearAllCache()
    global.gc?.()
  }
  if (audit) {
    await writeFile(new URL(`${mode}-${label}-260.png`, output), full.toBuffer('image/png'))
    await writeFile(new URL(`${mode}-${label}-yakin.png`, output), near.toBuffer('image/png'))
  }
}
if (audit) await writeFile(new URL(`${mode}.json`, output), JSON.stringify(results, null, 2))
console.log('Kontur sınırları:', viewport.map(value => value.toFixed(2)).join(', '))
const smallest = field => results.reduce((a, b) => a[field] <= b[field] ? a : b)
const largest = field => results.reduce((a, b) => a[field] >= b[field] ? a : b)
console.log(`${mode}: ${results.length} kare, en dar yaka aralığı ${JSON.stringify(smallest('gap'))}`)
console.log('En az belirgin uçak pikseli:', smallest('core').core,
  'En çok kısmi kesim (kumaş / portre / ön katman):', largest('maskLoss').maskLoss, largest('clipLoss').clipLoss, largest('foreLoss').foreLoss)
if (!baseline) {
  assert(smallest('gap').gap >= 2, 'Uçağın burnu yaka dikişine fazla yakın')
  const small = results.find(({ core, width, height, scale }) =>
    core < 95 * scale ** 2 || width < 13 * scale || height < 10 * scale)
  assert(!small, `Uçak okunamayacak kadar küçük: ${JSON.stringify(small)}`)
  assert.equal(largest('maskLoss').maskLoss, 0, 'Uçak kol dikişine veya kumaş sınırına taşıyor')
  assert.equal(largest('clipLoss').clipLoss, 0, 'Uçak portre alt sınırına taşıyor')
  assert.equal(largest('foreLoss').foreLoss, 0, 'Uçak ön katmanın altında kalıyor')
}
