// Katmanlı avatar çizici: ImageGen ile üretilmiş katmanları canvas'ta üst üste koyar, boyanabilir bölgeleri boyar.
// Boyama sözleşmesi (gelistirme/avatar_uretim/BRIEF.md ile birebir aynı):
//   lum = 0.2126R + 0.7152G + 0.0722B ; dyed = clamp(color * lum / ref) ; out = rgb*(1-m) + dyed*m   (m = maske/255)

import { printAt } from './prints'
import { paintTrim, surfaceLayer } from './motion/surface'

export type Box = [x: number, y: number, width: number, height: number]

export interface Part {
  src: string // public/av altına göre yol
  mask?: string
  ref?: number
  color?: string // 'rrggbb' veya 'rrggbb:baskı'
  dx?: number // yatay kaydırma, 512 px ölçeğinde
  dy?: number
  scale?: number
  scaleY?: number
  flipX?: boolean
  clip?: string | string[] // pozun 640 px tuvalinde kesim çizgilerinin ortak alanı
  clipId?: string // registered shared geometry keeps composition keys small
  fabric?: { crop: Box; center: [number, number]; width: number; length: number; angle: number }
  sourceRows?: [number, number] // 512 px kaynak tuvalinde görünen dikey aralık
  sourceColumns?: [number, number] // aynı tuvalde görünen yatay aralık
  /** 512 px kaynak tuvalinde kesim yolu; parçanın ölçek/kaydırmasıyla birlikte taşınır. */
  sourceClip?: string
  /** Kaynak kırpımıyla aynı koordinatlardaki ince kumaş kenarı. */
  sourceHem?: string
  /** Keeps an offset iris inside the original eye opening on the source canvas. */
  sourceWindow?: { mask: string; offset: [number, number] }
  /** Yalnız ilk parçada: bütün sahne alt-ortaya sabit bu oranla küçülür (şapka tepesi tuvalde kalsın). */
  stage?: number
  metallic?: boolean
  iris?: string
  stronger?: boolean
  /** Disjoint material masks on a single registered scene layer. */
  dyes?: { mask: string; ref?: number; color: string; metallic?: boolean }[]
  /** Silme maskeleri (alfa): parçanın 512 px kaynak tuvalinde, kendi ölçek/kaydırmasıyla yerleşir; parçayla birlikte taşınır.
   *  Şapka altında kalan saçı şapkanın oturma çizgisine göre siler (head.ts). */
  cut?: Cut[]
  /** Şapkanın altındaki saça ve başa düşen dar temas gölgesi (head.ts kurar). */
  shade?: Shade
}
/** Yerleşim, 512 px sahne biriminde: X = ax + sx * u, Y = ay + sy * v (u, v kaynak pikseli). */
export type Place = [ax: number, ay: number, sx: number, sy: number]
export interface Shade {
  /** Parçanın head.ts'teki yerleşimi; sahne dönüşümü (kucak, v2 poz) buna göre çözülür. */
  from: Place
  /** Gölgenin düşebileceği katmanlar (arka/ön saç, baş, kulak), aynı baş çerçevesinde. */
  on: { src: string; at: Place; cut?: Cut[] }[]
  /** Baş çerçevesinde gölgenin tamamen bittiği satır (göz çizgisinin üstü). */
  stop: number
}
export interface Cut {
  src: string
  scale?: number
  scaleY?: number
  dx?: number
  dy?: number
  /** Kesimden sonra kalan üst sınır (baş yerleşimi için). */
  top?: number
}

const BASE = `${import.meta.env?.BASE_URL ?? '/'}av/`
const imgs = new Map<string, Promise<HTMLImageElement>>()
const clips = new Map<string, string>()
export function registerClip(id: string, path: string) { if (!clips.has(id)) clips.set(id, path) }
function boundedSet<T>(map: Map<string, T>, key: string, value: T, limit: number) {
  map.delete(key)
  map.set(key, value)
  if (map.size > limit) map.delete(map.keys().next().value!)
}
function load(path: string): Promise<HTMLImageElement> {
  let p = imgs.get(path)
  if (!p) {
    p = new Promise((ok, no) => {
      const im = new Image()
      im.decoding = 'async'
      im.onload = () => ok(im)
      im.onerror = () => no(new Error('görsel yüklenemedi: ' + path))
      im.src = BASE + path
    })
    const retryable = p.catch((error) => {
      if (imgs.get(path) === retryable) imgs.delete(path)
      throw error
    })
    p = retryable
    boundedSet(imgs, path, p, 192)
  }
  return p
}

export { load as loadDrawing }

const hex = (h: string) => [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]

function tinted(im: CanvasImageSource, mask: HTMLImageElement | null, part: Part, n: number): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = c.height = n
  const x = c.getContext('2d', { willReadFrequently: true })!
  let m: Uint8ClampedArray | undefined
  if (mask) {
    x.drawImage(mask, 0, 0, n, n)
    m = x.getImageData(0, 0, n, n).data
    x.clearRect(0, 0, n, n)
  }
  const [color, print] = part.color!.split(':')
  let trim: Uint8ClampedArray | undefined
  if (print && paintTrim(x, part.src, n)) {
    trim = x.getImageData(0, 0, n, n).data
    x.clearRect(0, 0, n, n)
  }
  x.drawImage(im, 0, 0, n, n)
  const d = x.getImageData(0, 0, n, n)
  const p = d.data
  const dye = hex(color)
  const iris = part.iris ? hex(part.iris) : null
  const k = 1 / Math.max(part.ref ?? 128, 1)
  for (let i = 0; i < p.length; i += 4) {
    if (p[i + 3] === 0) continue
    const a = m ? m[i] / 255 : 1 // maske gri: R kanalı yeterli
    const row = Math.floor(i / 4 / n) / n
    const col = (i / 4 % n) / n
    if (iris && a < 0.08 && row > .36 && row < .49 && (col > .32 && col < .46 || col > .54 && col < .68)) {
      const [r, g, b] = [p[i], p[i + 1], p[i + 2]]
      // İrisin sıcak kahvesi; beyazları, siyah çizgiyi ve kalp/yıldız desenini koru.
      if (r > g * 1.25 && g > b * 1.17 && r > 44 && g < 154) {
        const light = Math.min(1.25, (r * .21 + g * .72 + b * .07) / 94)
        const mix = Math.min(1, (r - g) / 27)
        p[i] = r * (1 - mix) + iris[0] * light * mix
        p[i + 1] = g * (1 - mix) + iris[1] * light * mix
        p[i + 2] = b * (1 - mix) + iris[2] * light * mix
      }
    }
    if (a === 0) continue
    const shine = part.metallic ? Math.max(0, 1 - Math.abs(col + row * 0.45 - 0.83) * 15) : 0
    const l = (0.2126 * p[i] + 0.7152 * p[i + 1] + 0.0722 * p[i + 2]) * k
    const motif = (print && !(trim && trim[i + 3] > 64) && printAt(print, col * 512, row * 512)) || dye
    p[i] = p[i] * (1 - a) + Math.min(255, motif[0] * l) * a
    p[i + 1] = p[i + 1] * (1 - a) + Math.min(255, motif[1] * l) * a
    p[i + 2] = p[i + 2] * (1 - a) + Math.min(255, motif[2] * l) * a
    if (shine) {
      p[i] += (255 - p[i]) * shine * a * 0.8
      p[i + 1] += (246 - p[i + 1]) * shine * a * 0.8
      p[i + 2] += (192 - p[i + 2]) * shine * a * 0.8
    }
  }
  x.putImageData(d, 0, 0)
  return c
}

// Şapka temas gölgesi: şapkanın gerçek alfa konturundan aşağı kısa ve yumuşak düşer,
// yalnız altındaki saç/baş/kulak piksellerinde kalır (boşluğa ve göze taşmaz).
const SHADE_REACH = 6 // kenardan aşağı uzanım, 512 px baş biriminde (dar)
const SHADE_SOFT = 1 // yatay/dikey yumuşatma yarıçapı, aynı birimde
const SHADE_FADE = 10 // göz çizgisinden önce sönme payı
const SHADE_ALPHA = 0.34 // kenara değdiği yerdeki en koyu ton (denetimin şapka eşiği 100/255'in altında)
const SHADE_RGB = [46, 28, 20]

/** Saf hesap (test edilebilir): şapka ve alt katman alfa düzlemlerinden gölge alfası (0..255).
 *  step = 4 RGBA verisi (alfa 4. kanal), step = 1 düz alfa; unit = 512 px biriminin piksel karşılığı;
 *  stopY bu düzlemde gölgenin sıfırlandığı satır. */
export function shadeAlpha(hat: ArrayLike<number>, under: ArrayLike<number>, w: number, h: number, step: number, unit: number, stopY: number): Uint8ClampedArray {
  const A = (p: ArrayLike<number>, i: number) => p[i * step + step - 1] / 255
  const reach = Math.max(2, Math.round(SHADE_REACH * unit))
  const fall = Array.from({ length: reach + 1 }, (_, d) => (d ? Math.pow(1 - (d - 1) / reach, 1.6) : 0))
  const drop = new Float32Array(w * h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let v = 0
      for (let d = 1; d <= reach && d <= y; d++) v = Math.max(v, A(hat, (y - d) * w + x) * fall[d])
      drop[y * w + x] = v
    }
  }
  // Ayrılabilir kutu yumuşatma: sert piksel basamağı olmasın, yayılma dar kalsın.
  const r = Math.max(1, Math.round(SHADE_SOFT * unit))
  const blur = (src: Float32Array, horizontal: boolean) => {
    const out = new Float32Array(w * h)
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let s = 0, c = 0
        for (let k = -r; k <= r; k++) {
          const xx = horizontal ? x + k : x, yy = horizontal ? y : y + k
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue
          s += src[yy * w + xx]; c++
        }
        out[y * w + x] = s / c
      }
    }
    return out
  }
  const soft = blur(blur(drop, true), false)
  const fade = Math.max(1, SHADE_FADE * unit)
  const out = new Uint8ClampedArray(w * h)
  for (let y = 0; y < h; y++) {
    const f = Math.min(1, Math.max(0, (stopY - y) / fade))
    if (!f) continue
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      out[i] = 255 * SHADE_ALPHA * soft[i] * (1 - A(hat, i)) * A(under, i) * f
    }
  }
  return out
}

type CutIm = { cut: Cut; im: HTMLImageElement }
/** Kesim maskelerini parçanın kaynak tuvalinde (n × n) siler. */
function eraseCuts(o: CanvasRenderingContext2D, cuts: CutIm[], n: number) {
  o.globalCompositeOperation = 'destination-out'
  for (const { cut, im: cm } of cuts) {
    const cs = cut.scale ?? 1, csy = cut.scaleY ?? cs
    const u = (1 - cs) / 2 + (cut.dx ?? 0) / 512
    const v = (1 - csy) / 2 + (cut.dy ?? 0) / 512
    o.drawImage(cm, u * n, v * n, cs * n, csy * n)
  }
  o.globalCompositeOperation = 'source-over'
}

type ShadeOn = { at: Place; im: HTMLImageElement; cuts: CutIm[] }
/** Gölge katmanı (n × n, sahne koordinatında). box: şapkanın bu çizimdeki yeri. */
function shadeLayer(shade: Shade, hat: HTMLImageElement, on: ShadeOn[], [ox, oy, size, height]: number[], n: number) {
  const [ax, ay, sx] = shade.from
  const px = n / 512
  // Baş çerçevesinden bu sahneye dönüşüm (kucak/v2 pozda baş birlikte küçülüp kayar).
  const k = size / n / sx
  const tx = ox / px - k * ax, ty = oy / px - k * ay
  const unit = k * px
  const stopY = (ty + k * shade.stop) * px
  const y0 = Math.max(0, Math.floor(oy))
  const y1 = Math.min(n, Math.ceil(Math.min(oy + height, stopY) + SHADE_REACH * unit + 2))
  if (y1 - y0 < 2) return null
  const c = document.createElement('canvas')
  c.width = c.height = n
  const g = c.getContext('2d', { willReadFrequently: true })!
  g.imageSmoothingQuality = 'high'
  let tmp: CanvasRenderingContext2D | undefined
  for (const { at: [bx, by, bsx, bsy], im, cuts } of on) {
    const X = (tx + k * bx) * px, Y = (ty + k * by) * px, W = k * bsx * n, H = k * bsy * n
    if (!cuts.length) { g.drawImage(im, X, Y, W, H); continue }
    if (!tmp) {
      const t = document.createElement('canvas')
      t.width = t.height = n
      tmp = t.getContext('2d')!
      tmp.imageSmoothingQuality = 'high'
    }
    tmp.clearRect(0, 0, n, n)
    tmp.drawImage(im, 0, 0, n, n)
    eraseCuts(tmp, cuts, n)
    g.drawImage(tmp.canvas, X, Y, W, H)
  }
  const rows = y1 - y0
  const under = g.getImageData(0, y0, n, rows).data
  g.clearRect(0, 0, n, n)
  g.drawImage(hat, ox, oy, size, height)
  const hatA = g.getImageData(0, y0, n, rows).data
  const a = shadeAlpha(hatA, under, n, rows, 4, unit, stopY - y0)
  const img = g.createImageData(n, rows)
  const d = img.data
  for (let i = 0; i < a.length; i++) {
    if (!a[i]) continue
    d[i * 4] = SHADE_RGB[0]; d[i * 4 + 1] = SHADE_RGB[1]; d[i * 4 + 2] = SHADE_RGB[2]; d[i * 4 + 3] = a[i]
  }
  g.clearRect(0, 0, n, n)
  g.putImageData(img, 0, y0)
  return c
}

const done = new Map<string, string>()
const pending = new Map<string, Promise<string>>()

function hemLayer(layer: CanvasImageSource, width: number, height: number, hem: string): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  ctx.scale(width / 512, height / 512)
  ctx.strokeStyle = 'rgba(19, 15, 17, .66)'
  ctx.lineWidth = 3.5
  ctx.lineCap = 'round'
  ctx.stroke(new Path2D(hem))
  ctx.resetTransform()
  ctx.globalCompositeOperation = 'destination-in'
  ctx.drawImage(layer, 0, 0)
  return canvas
}

/** Katmanları sırayla birleştirip data URI döndürür (n = piksel kenar). Aynı istek tek kez çizilir. */
export function compose(parts: Part[], n: number): Promise<string> {
  const key = n + '|' + JSON.stringify(parts)
  const hit = done.get(key)
  if (hit) return Promise.resolve(hit)
  let p = pending.get(key)
  if (!p) {
    p = draw(parts, n).then((c) => {
      // Lossless composition keeps the registered cheeks identical when only a hat changes.
      const uri = c.toDataURL('image/png')
      boundedSet(done, key, uri, 96)
      return uri
    }).finally(() => { pending.delete(key) })
    pending.set(key, p)
  }
  return p
}

/** Katmanları bir tuvale çizer (denetim sayfası pikselleri buradan okur). */
export async function draw(parts: Part[], n: number, pass?: 'surfaces'): Promise<HTMLCanvasElement> {
  const loaded = await Promise.all(parts.map(async (pt) => ({
    pt, im: await load(pt.src), mk: pt.mask && (pt.color || pass) ? await load(pt.mask) : null,
    dyes: await Promise.all((pt.dyes ?? []).map(async (dye) => ({ dye, mask: await load(dye.mask) }))),
    cuts: await Promise.all((pt.cut ?? []).map(async (cut) => ({ cut, im: await load(cut.src) }))),
    windowMask: pt.sourceWindow ? await load(pt.sourceWindow.mask) : null,
    // Gölge süs: alt katmanlardan biri yüklenemezse şapka gölgesiz çizilir, avatar bozulmaz.
    shadeOn: pt.shade ? await Promise.all(pt.shade.on.map(async ({ src, at, cut }) => ({
      at, im: await load(src), cuts: await Promise.all((cut ?? []).map(async (c) => ({ cut: c, im: await load(c.src) }))),
    }))).catch(() => null) : null,
  })))
  const c = document.createElement('canvas')
  c.width = c.height = n
  const x = c.getContext('2d')!
  x.imageSmoothingQuality = 'high'
  const stage = parts[0]?.stage
  if (stage && stage !== 1) x.setTransform(stage, 0, 0, stage, n * (1 - stage) / 2, n * (1 - stage))
  const dyes = new Map<string, HTMLCanvasElement>()
  let cutCanvas: HTMLCanvasElement | undefined
  for (const { pt, im, mk, dyes: materialDyes, cuts, windowMask, shadeOn } of loaded) {
    const size = n * (pt.scale ?? 1)
    const height = pt.scaleY === undefined ? size : n * pt.scaleY
    const ox = (n - size) / 2 + ((pt.dx ?? 0) * n) / 512
    const oy = (n - height) / 2 + ((pt.dy ?? 0) * n) / 512
    if (pt.shade && shadeOn) {
      const s = shadeLayer(pt.shade, im, shadeOn, [ox, oy, size, height], n)
      if (s) x.drawImage(s, 0, 0, n, n)
    }
    let layer: CanvasImageSource = im
    if (pass === 'surfaces') {
      layer = surfaceLayer(im, mk, pt, n)
    } else if (pt.color || materialDyes.length) {
      const dyeKey = JSON.stringify([pt.src, pt.mask, pt.ref, pt.color, pt.metallic, pt.iris, pt.dyes])
      let dyed = dyes.get(dyeKey)
      if (!dyed) {
        dyed = pt.color ? tinted(im, mk, pt, n) : undefined
        for (const { dye, mask } of materialDyes) dyed = tinted(dyed ?? im, mask, { src: pt.src, ...dye }, n)
      }
      // The branch is entered only when at least one dye is present.
      if (!dyed) continue
      dyes.set(dyeKey, dyed)
      layer = dyed
    }
    const hem = pt.sourceHem && !pass ? pt.sourceHem : undefined
    const local = pt.clip || pt.clipId || pt.sourceRows || pt.sourceColumns || pt.fabric || pt.sourceClip || pt.flipX || hem
    if (local) x.save()
    const curves = typeof pt.clip === 'string' ? [pt.clip] : pt.clip ?? []
    const sharedClip = pt.clipId && clips.get(pt.clipId)
    if (pt.clipId && !sharedClip) throw new Error('unknown clip: ' + pt.clipId)
    for (const curve of [...curves, ...(sharedClip ? [sharedClip] : [])]) {
      const path = new Path2D()
      path.addPath(new Path2D(curve), new DOMMatrix().scale(n / 640))
      x.clip(path)
    }
    if (pt.flipX) {
      x.translate(2 * ox + size, 0)
      x.scale(-1, 1)
    }
    if (pt.sourceClip) {
      const path = new Path2D()
      path.addPath(new Path2D(pt.sourceClip), new DOMMatrix().translate(ox, oy).scale(size / 512, height / 512))
      x.clip(path)
    }
    if (pt.sourceRows || pt.sourceColumns) {
      const [top, bottom] = pt.sourceRows ?? [0, 512]
      const [left, right] = pt.sourceColumns ?? [0, 512]
      x.beginPath()
      x.rect(ox + left * size / 512, oy + top * height / 512, (right - left) * size / 512, (bottom - top) * height / 512)
      x.clip()
    }
    if (pt.fabric) {
      const { crop: [left, top, w, h], center: [cx, cy], width, length, angle } = pt.fabric
      const sourcePixel = (pass || pt.color || materialDyes.length ? n : im.naturalWidth) / 512
      x.scale(n / 640, n / 640)
      x.translate(cx, cy)
      x.rotate(angle * Math.PI / 180)
      x.drawImage(layer, left * sourcePixel, top * sourcePixel, w * sourcePixel, h * sourcePixel,
        -width / 2, -length / 2, width, length)
    } else if (cuts.length || windowMask) {
      if (!cutCanvas) {
        cutCanvas = document.createElement('canvas')
        cutCanvas.width = cutCanvas.height = n
      }
      const o = cutCanvas.getContext('2d')!
      o.imageSmoothingQuality = 'high'
      o.clearRect(0, 0, n, n)
      o.globalCompositeOperation = 'source-over'
      const [dx, dy] = pt.sourceWindow?.offset ?? [0, 0]
      o.drawImage(layer, dx * n / 512, dy * n / 512, n, n)
      if (windowMask) {
        o.globalCompositeOperation = 'destination-in'
        o.drawImage(windowMask, 0, 0, n, n)
      }
      eraseCuts(o, cuts, n)
      x.drawImage(cutCanvas, ox, oy, size, height)
      if (pt.stronger) x.drawImage(cutCanvas, ox, oy, size, height)
    } else {
      x.drawImage(layer, ox, oy, size, height)
      if (pt.stronger) x.drawImage(layer, ox, oy, size, height)
      if (hem) {
        // Kesim çizginin dış yarısını alır. Dikiş yalnız kumaşın üstüne düşer ve sahnenin alfası değişmez.
        const edge = hemLayer(layer, layer === im ? im.naturalWidth : n, layer === im ? im.naturalHeight : n, hem)
        x.globalCompositeOperation = 'source-atop'
        x.drawImage(edge, ox, oy, size, height)
      }
    }
    if (local) x.restore()
  }
  return c
}

/** Hazırsa hemen döndürür (ilk çizimde titreme olmasın). */
export const composed = (parts: Part[], n: number) => done.get(n + '|' + JSON.stringify(parts))
