// Gerçek maske ve SVG'leri aynı fiziksel sahne düzlemine getirir.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { A, createCanvas, loadImage } from './canli-piksel-node.mjs'
import { stillArt } from './canli-piksel-stil.mjs'
import { drawFore, paintChild, place, projected, reactionFrames, scene, sceneClip, vector } from './canli-piksel-sahne.mjs'

export const n = 320
export const rgba = c => c.getContext('2d').getImageData(0, 0, n, n).data
const art = new Map()
function renderArt(key, build) {
  if (!art.has(key)) {
    art.set(key, build())
    if (art.size > (process.env.UYUM_AUDIT_MEMORY ? 32 : 90)) art.delete(art.keys().next().value)
  }
  return art.get(key)
}

export function overlay(area, id, kind) {
  return renderArt(JSON.stringify([kind, id, area.anchor]), async () => {
    const tap = kind === 'tap'
    const svg = renderToStaticMarkup(createElement(kind === 'cloth' ? A.FabricArt : A.HatArt,
      { id, pulse: Number(tap), anchor: area.anchor }))
    if (!svg) return null
    return loadImage(Buffer.from(stillArt(svg, tap).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ')))
  })
}

export function motif(area, id) {
  return renderArt(JSON.stringify(['motif', id, area.anchor]), async () => {
    if (!area.anchor) return null
    const svg = renderToStaticMarkup(createElement('svg', {
      xmlns: 'http://www.w3.org/2000/svg', viewBox: '0 0 280 190',
      preserveAspectRatio: 'none', width: 280, height: 190,
    }, createElement(A.FabricMotif, { id, anchor: area.anchor })))
    return svg.includes('<g') || svg.includes('<path') ? loadImage(Buffer.from(svg)) : null
  })
}

export function bounds(bytes) {
  let x0 = n, y0 = n, x1 = -1, y1 = -1
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (!bytes[(y * n + x) * 4 + 3]) continue
    x0 = Math.min(x0, x); y0 = Math.min(y0, y)
    x1 = Math.max(x1, x); y1 = Math.max(y1, y)
  }
  return [x0, y0, x1, y1]
}

export function intersects([x0, y0, x1, y1], [u0, v0, u1, v1]) {
  return x0 <= u1 && u0 <= x1 && y0 <= v1 && v0 <= y1
}

// Kalıbı yalnız mürekkebe uygulayıp yuvarlamak gerçek sahneyle aynı
// değildir. Çocuk ve mürekkep önce birleşir, kalıp en son uygulanır.
// Dolayısıyla iki girişin de pozitif olduğu her noktayı kapsa.
export function inkFootprint({ ink, stencil, previous }, kind) {
  const source = ink.data(), mask = stencil.data(), old = previous?.data()
  const indexes = []
  let x0 = n, y0 = n, x1 = -1, y1 = -1
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x
    const alpha = i * 4 + 3
    if (!mask[alpha] || (!source[alpha] && !old?.[alpha])) continue
    if (old && old[alpha] === source[alpha] && old[alpha - 1] === source[alpha - 1] &&
      old[alpha - 2] === source[alpha - 2] && old[alpha - 3] === source[alpha - 3]) continue
    indexes.push(i)
    x0 = Math.min(x0, x); y0 = Math.min(y0, y)
    x1 = Math.max(x1, x); y1 = Math.max(y1, y)
  }
  const rect = indexes.length ? withContext([x0, y0, x1 + 1 - x0, y1 + 1 - y0], kind) : [0, 0, 0, 0]
  return { rect, support: Uint32Array.from(indexes) }
}

export function applyAlpha(target, stencil) {
  const g = target.getContext('2d')
  g.resetTransform()
  g.globalCompositeOperation = 'destination-in'
  g.drawImage(stencil, 0, 0)
  g.globalCompositeOperation = 'source-over'
}

function clipped(image, stencil) {
  const copy = createCanvas(n, n)
  copy.getContext('2d').drawImage(image, 0, 0)
  applyAlpha(copy, stencil)
  return copy
}

export function composeScene(stencil, child, ink, fore, rect = [0, 0, n, n]) {
  const [x, y, w, h] = rect
  const frame = createCanvas(w, h)
  const g = frame.getContext('2d')
  for (const source of [child, ink, fore]) if (source) g.drawImage(source, x, y, w, h, 0, 0, w, h)
  g.globalCompositeOperation = 'destination-in'
  g.drawImage(stencil, x, y, w, h, 0, 0, w, h)
  g.globalCompositeOperation = 'source-over'
  return frame
}

export function changes(before, after, [x, y, w, h] = [0, 0, n, n]) {
  const a = before.getContext('2d').getImageData(0, 0, w, h).data
  const b = after.getContext('2d').getImageData(0, 0, w, h).data
  const result = Buffer.alloc(w * h * 12)
  let used = 0
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const p = (j * w + i) * 4
    if (a[p] === b[p] && a[p + 1] === b[p + 1] && a[p + 2] === b[p + 2] && a[p + 3] === b[p + 3]) continue
    result.writeUInt32LE((y + j) * n + x + i, used)
    result.set(a.subarray(p, p + 4), used + 4)
    result.set(b.subarray(p, p + 4), used + 8)
    used += 12
  }
  return result.subarray(0, used)
}

// Görsel sınıfın yer değiştirmiş bir kopyası bulunursa piksel değerleri
// değişmez. Gerçek konum, birincil mutlak sınıf içinde saklanır.
export function proofPrefix(kind, status) {
  return kind + '\0' + (status?.length ? status.join(',') + '\0' : '')
}

export function changedBounds(bytes) {
  let left = n, top = n, right = -1, bottom = -1
  for (let i = 0; i < bytes.length; i += 12) {
    const p = bytes.readUInt32LE(i)
    const x = p % n, y = Math.floor(p / n)
    left = Math.min(left, x); top = Math.min(top, y)
    right = Math.max(right, x); bottom = Math.max(bottom, y)
  }
  return [left, top, right + 1 - left, bottom + 1 - top]
}

// Aynı efekt farklı bir saç çizgisi veya yaka üstünde görünebilir. Bu
// yüzden farkın yanına inceleyicinin göreceği 1:1 alanı da birebir koy.
// Değişmeyen pikseller iki görünümde aynı, değişenlerin eski ve yeni
// değerleri zaten fark kaydında. Bu ikisi önceki kareyi de kayıpsız verir.
export function withContext([x, y, w, h], kind) {
  // Dikişin çevresi ve yakanın üstü, şapkada saç çizgisine kadar olan
  // bölüm. Dikdörtgenin sadece değişen noktaları değil tümü kanıta girer.
  const left = Math.max(0, x - (kind === 'cloth' ? 12 : 18))
  const top = Math.max(0, y - (kind === 'cloth' ? 18 : 14))
  const right = Math.min(n, x + w + (kind === 'cloth' ? 12 : 18))
  const bottom = Math.min(n, y + h + (kind === 'hat' ? 44 : 10))
  return [left, top, right - left, bottom - top]
}

export function encodeProof(delta, image, kind, [x, y] = [0, 0]) {
  if (!delta.length) return delta
  const [left, top, w, h] = withContext(changedBounds(delta), kind)
  if (left < x || top < y || left + w > x + image.width || top + h > y + image.height) {
    throw Error('Bağlam pikselleri karşılaştırma alanının dışında.')
  }
  const rgba = image.getContext('2d').getImageData(left - x, top - y, w, h).data
  const proof = Buffer.allocUnsafe(4 + delta.length + rgba.length)
  proof.writeUInt32LE(delta.length, 0)
  proof.set(delta, 4)
  proof.set(rgba, 4 + delta.length)
  return proof
}

export function decodeDelta(proof) {
  if (!proof.length) return proof
  const size = proof.readUInt32LE(0)
  if (!size || size % 12 || size + 4 >= proof.length) throw Error('Geçersiz görsel kanıt.')
  return proof.subarray(4, size + 4)
}

export function relativePixels(bytes) {
  const box = changedBounds(bytes)
  const [left, top] = box
  const patch = Buffer.from(bytes)
  for (let i = 0; i < patch.length; i += 12) {
    patch.writeUInt32LE(patch.readUInt32LE(i) - top * n - left, i)
  }
  return { patch, box }
}

export async function placement(s, area, name, kind, stationary) {
  const img = await overlay(area, name, kind)
  const shape = await renderArt(area.image, () => loadImage(area.image))
  const [mask, mg] = projected(n, s.outer)
  place(mg, shape, s.box, n)
  const stencil = sceneClip(s, n)
  const [x, y, w, h] = s.box
  const box = [x + area.x * w, y + area.y * h, area.w * w, area.h * h]
  const [ink, g] = projected(n, s.outer)
  if (img) {
    place(g, img, box, n)
    applyAlpha(ink, mask)
  }
  const pixelMask = rgba(clipped(mask, stencil))
  const decoration = rgba(clipped(ink, stencil))
  let rotorPixels
  if (kind !== 'cloth' && name === 'hat_propeller') {
    const [rotor, gr] = projected(n, s.outer)
    place(gr, await vector('Propeller', { active: false, pulse: Number(kind === 'tap') }), box, n)
    rotorPixels = rgba(clipped(rotor, stencil))
    g.resetTransform()
    g.drawImage(rotor, 0, 0)
  }
  const maskBounds = bounds(pixelMask)
  const rotorBounds = rotorPixels && bounds(rotorPixels)
  const rect = !rotorBounds || rotorBounds[0] > rotorBounds[2] ? maskBounds :
    [Math.min(maskBounds[0], rotorBounds[0]), Math.min(maskBounds[1], rotorBounds[1]),
      Math.max(maskBounds[2], rotorBounds[2]), Math.max(maskBounds[3], rotorBounds[3])]
  let motifLoss = 0
  let motifRaw = 0
  let motifClipped = 0
  let motifFrameLoss = 0
  let motifPixels
  const sewn = kind === 'cloth' && await motif(area, name)
  if (sewn) {
    const [raw, rawG] = projected(n, s.outer)
    place(rawG, sewn, box, n)
    const beforeClip = rgba(raw)
    const rawPixels = rgba(clipped(raw, stencil))
    applyAlpha(raw, mask)
    motifPixels = rgba(clipped(raw, stencil))
    for (let at = 3; at < rawPixels.length; at += 4) {
      if (beforeClip[at]) motifRaw++
      if (rawPixels[at] < beforeClip[at]) motifClipped++
      // Kenar yumuşatma ile belirgin silinmeyi ayrı izle. Tuval dışı ve
      // hareketli kareler, dolgulu nakis-kadraj-test.mjs ile de sınanır.
      if (beforeClip[at] >= 128 && rawPixels[at] * 2 < beforeClip[at]) motifFrameLoss++
      if (motifPixels[at] < rawPixels[at]) motifLoss++
    }
  }
  // Dokunma kanalı normal şapka ile görünür parıltı arasındaki farktır.
  // Pervanenin hava izi de kendi üst katmanında aynı karşılaştırmaya girer.
  const previous = kind === 'tap' ? (stationary ?? await placement(s, area, name, 'hat')).ink : undefined
  return { ink, previous, stencil, pixelMask, pixelInk: rotorPixels ? rgba(clipped(ink, stencil)) : decoration, decoration, rotorPixels, motifPixels, motifLoss, motifRaw, motifClipped, motifFrameLoss, rect, hasInk: !!img }
}


export async function renderProof({ eq, kind, name, branch, split }) {
  const s = scene(eq)
  const selected = split ? s.alternate : s.content
  const bottom = s.mode === 'pilot' || s.mode === 'cradle' ? 1 :
    Math.min(1, ((eq.pet ? .98 : .945) - s.box[1]) / s.box[3])
  const key = A.regionKey(selected, !!eq.hat, Object.hasOwn(A.FABRICS, eq.clothes), n, bottom, s.occlusion, s.roundedFrame)
  const area = (await A.getRegions(key))[kind === 'tap' ? 'hat' : kind]
  const { ink, stencil, previous } = await placement(s, area, name, kind)
  const [back, bg] = projected(n, s.outer)
  await drawFore(bg, s.behind, n)
  await paintChild(bg, s, n, split)
  const frames = [s.fore, ...reactionFrames(s)]
  const [fore, fg] = projected(n, s.outer)
  await drawFore(fg, frames[branch], n)
  const before = composeScene(stencil, back, previous, fore)
  const after = composeScene(stencil, back, ink, fore)
  const delta = changes(before, after)
  return { after, bytes: encodeProof(delta, after, kind), delta, mode: s.mode }
}
