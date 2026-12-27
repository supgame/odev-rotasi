import { draw, type Part } from '../render'
import { isHat, surfaceParts } from './surface'
import { embroidery, visibleRows, type Anchor, type RoundedFrame } from './embroidery'
import { fabricAccentBits } from './accents'
import { foreground, type Cover } from './foreground'

export type Region = {
  image: string
  anchor?: Anchor
  x: number
  y: number
  w: number
  h: number
}
export type Regions = { cloth?: Region; hat?: Region }
const ready = new Map<string, Regions>()
const pending = new Map<string, Promise<Regions>>()

// Bir maskenin rengi alfasından bağımsızdır. Kenar piksellerinde orijinal
// örtücülüğü yeniden hesaba kat, saydam boşluklarda baskı kalmasın.
function isolate(source: Uint8ClampedArray, n: number, channel: 0 | 1, bottomLimit = 1, cover?: Uint8ClampedArray, garment?: string, roundedFrame?: RoundedFrame): Region | undefined {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = n
  const ctx = canvas.getContext('2d')!
  const matte = ctx.createImageData(n, n)
  const edge = 64 * 255
  let left = n, right = 0, top = n, bottom = 0
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = 4 * (y * n + x)
    const opacity = source[i + channel] * source[i + 3] / 255
    if (opacity <= 160) continue
    // 320 ve 512 örneklemede yarı saydam kenar aynı piksele düşmeyebilir.
    // Dört yönde de kaynak içinde kalan pikselleri kullan. Çizimi daraltma,
    // yalnız yeni nakış ve ışığa yaklaşık tek piksellik güvenli iç pay ver.
    if (x && y && x < n - 1 && y < n - 1 &&
      (source[i - 4 + channel] * source[i - 1] < edge ||
       source[i + 4 + channel] * source[i + 7] < edge ||
       source[i - n * 4 + channel] * source[i - n * 4 + 3] < edge ||
       source[i + n * 4 + channel] * source[i + n * 4 + 3] < edge)) continue
    matte.data[i + 3] = (opacity - 160) * 3.2
    left = Math.min(left, x)
    right = Math.max(right, x)
    top = Math.min(top, y)
    bottom = Math.max(bottom, y)
  }
  if (left >= right || top >= bottom) return
  ctx.putImageData(matte, 0, 0)
  // Dikişler ve elde tutulan nesneler büyük armaya sınırdır. Tuvale
  // yazılan asıl baskı maskesi korunur.
  if (channel === 1) for (let i = 3; i < matte.data.length; i += 4) {
    if (source[i - 1] > 64 || (cover && cover[i] > 80)) matte.data[i] = 0
  }
  const bounds = [left, top, right - left + 1, bottom - top + 1]
  const anchor = channel === 1 ? embroidery(matte.data, n, bounds, bottomLimit, n === 192, garment, roundedFrame) : undefined
  if (anchor && garment) {
    const end = Math.min(bottom + 1, Math.floor(bottomLimit * n))
    const rows = visibleRows(roundedFrame, n, garment)
    const accents = fabricAccentBits(garment, anchor, matte.data, n, bounds, end, rows)
    if (accents !== undefined) anchor.accents = accents
  }
  return { image: canvas.toDataURL(), anchor, x: left / n, y: top / n, w: (right - left + 1) / n, h: (bottom - top + 1) / n }
}

// Şapka efektleri kaynak tuvalin koordinatlarında çizilir. Önce şapkayı,
// ardından hem başı hem şapkayı taşıyan sahneyi alt ortadan yerleştir.
export function hatBox(part: Part, stage = 1) {
  const w = (part.scale ?? 1) * stage
  const h = (part.scaleY ?? part.scale ?? 1) * stage
  return {
    x: (1 - w) / 2 + (part.dx ?? 0) * stage / 512,
    y: 1 - (stage + h) / 2 + (part.dy ?? 0) * stage / 512,
    w, h,
  }
}

const pinned = new Set(['clothes/winter_coat.webp', 'clothes/vest.webp', 'clothes/blazer.webp'])

export function regionKey(parts: Part[], hat: boolean, cloth: boolean, n: number, bottom = 1, cover?: Cover, roundedFrame?: RoundedFrame) {
  const layers = surfaceParts(parts, hat, cloth)
  // Uzun saçlar ve yaka omzu örtünce, ortada elipsin altına kadar
  // kullanılabilir kumaş kalır. visibleRows her sütunun gerçek hareket
  // payını ayrıca çıkarır. Özel kesimleri ve eldeki nesneleri koru.
  if (cloth && roundedFrame?.edge === 'portrait' && roundedFrame.motion === 'free' &&
    Math.abs(roundedFrame.y + bottom * roundedFrame.size - .945) < 1e-6 && layers.some(p => pinned.has(p.src))) {
    bottom = Math.min(1, (.98 - roundedFrame.y) / roundedFrame.size)
  }
  // Kollar çaprazken yeleğin ve kapüşonlunun en geniş görünen bölümü
  // dirseklerin altında kalır. Bu pozun alt ortasında portre soldurması
  // yok. Arkadaşı yanına gelince baskının yeri de değişmesin.
  if (cloth && bottom < .98 && layers.some(p => p.src.startsWith('goal/yamal/clothes/'))) bottom = .98
  // Diğer giysilerde sahnenin gerçek alt sınırını koru. Aynı elbise
  // omuzda ve yanda farklı ölçekte görünür, aynı nakış yerini paylaşamaz.
  return layers.length ? JSON.stringify({ layers, hat, cloth, n, bottom, cover, roundedFrame: cloth ? roundedFrame : undefined }) : ''
}

export const cachedRegions = (key: string) => ready.get(key)

async function build(key: string) {
  const { layers, hat, cloth, n, bottom, cover, roundedFrame }: { layers: Part[]; hat: boolean; cloth: boolean; n: number; bottom: number; cover?: Cover; roundedFrame?: RoundedFrame } = JSON.parse(key)
  const [canvas, avoid] = await Promise.all([
    draw(layers, n, 'surfaces'),
    cloth && cover ? foreground(cover, n).catch(() => undefined) : undefined,
  ])
  const pixels = canvas.getContext('2d')!.getImageData(0, 0, n, n).data
  const part = hat ? layers.find(isHat) : undefined
  const mask = part && isolate(pixels, n, 0)
  const garment = cloth ? layers.find(p => p.mask)?.src : undefined
  const result = {
    hat: mask && part ? { ...mask, ...hatBox(part, layers[0].stage) } : undefined,
    cloth: cloth ? isolate(pixels, n, 1, bottom, avoid, garment, roundedFrame) : undefined,
  }
  ready.set(key, result)
  if (ready.size > 84) ready.delete(ready.keys().next().value!)
  return result
}

export function getRegions(key: string): Promise<Regions> {
  const old = ready.get(key)
  if (old) return Promise.resolve(old)
  let run = pending.get(key)
  if (!run) {
    run = build(key).finally(() => pending.delete(key))
    pending.set(key, run)
  }
  return run
}
