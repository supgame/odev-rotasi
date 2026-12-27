// Kırmızı şapka, yeşil kumaş, mavi ise dikiştir. Diğer katmanlar özgün
// alfalarıyla yüzeyi örter. Çizim, kesim ve sahne dönüşümleri render.ts'dedir.
import type { Part } from '../render'
import { blazerTrim } from './blazerTrim.ts'
import { collarTrim } from './collarTrim.ts'
import { hoodieTrim } from './hoodieTrim.ts'
import { plaidTrim } from './plaidTrim.ts'
import { rainTrim } from './rainTrim.ts'
import { tracksuitTrim } from './tracksuitTrim.ts'
import { vestTrim } from './vestTrim.ts'
import { winterTrim } from './winterTrim.ts'
import { coatSeams } from './coatSeams.ts'
import { dressSeams } from './dressSeams.ts'
import { shirtSeams } from './shirtSeams.ts'
import { sweaterSeams } from './sweaterSeams.ts'

const seams: Readonly<Record<string, string>> = {
  ...coatSeams, ...dressSeams, ...shirtSeams, ...sweaterSeams,
}

// Kordon, düğme ve fermuarları aynı çizimin tüm renk ve baskılarında koru.
// Konturlar boyayı sınırlar. Özgün katman ve altındaki gölge değişmez.
const closures: Readonly<Record<string, string>> = {
  ...blazerTrim, ...collarTrim, ...hoodieTrim, ...plaidTrim,
  ...rainTrim, ...tracksuitTrim, ...vestTrim, ...winterTrim,
}

// Düz kumaş rengi kordonda kalsın, tekrarlı baskı ve hareketli nakış
// aynı yerde bitsin. Davranış değişmediğinde fazladan tuval okuma yok.
export function paintTrim(g: CanvasRenderingContext2D, src: string, n: number) {
  const trim = closures[src]
  if (!trim) return false
  g.save()
  g.scale(n / 512, n / 512)
  g.fillStyle = '#000'
  g.fill(new Path2D(trim))
  g.restore()
  return true
}

export function clothMask(part: Part) {
  if (part.src.startsWith('clothes/') || part.src.startsWith('goal/')) return part.mask
  return part.dyes?.find(dye => /-cloth-mask(?:-v\d+)?\.webp$/.test(dye.mask))?.mask
}

export const isHat = (part: Part) => part.src.startsWith('hat/')

export function surfaceParts(parts: Part[], hat: boolean, cloth: boolean) {
  const start = parts.findIndex(p => (hat && isHat(p)) || (cloth && clothMask(p)))
  if (start < 0) return []
  return parts.slice(start).map((p, i): Part => {
    // Renk, ifade ve gölge boyanabilir bölgeyi değiştirmez.
    const { src, dx, dy, scale, scaleY, flipX, cut, clip, clipId, sourceClip, sourceRows,
      sourceColumns, sourceWindow, fabric, stronger } = p
    const mask = cloth ? clothMask(p) : undefined
    return { src, dx, dy, scale, scaleY, flipX, cut, clip, clipId, sourceClip, sourceRows,
      sourceColumns, sourceWindow, fabric, stronger, mask, stage: i === 0 ? parts[0]?.stage : undefined }
  })
}

export function surfaceLayer(im: HTMLImageElement, mk: HTMLImageElement | null, pt: Part, n: number) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = n
  const g = canvas.getContext('2d', { willReadFrequently: !!mk })!
  g.imageSmoothingQuality = 'high'
  if (mk) {
    g.drawImage(mk, 0, 0, n, n)
    const image = g.getImageData(0, 0, n, n)
    const p = image.data
    for (let i = 0; i < p.length; i += 4) {
      p[i + 1] = p[i] * p[i + 3] / 255
      p[i] = p[i + 2] = 0
      p[i + 3] = 255
    }
    g.putImageData(image, 0, 0)
    paintTrim(g, pt.src, n)
    const seam = seams[pt.src]
    if (seam) {
      g.save()
      g.scale(n / 512, n / 512)
      // Mavi kanal gövde ve kolları ayırır. Yeşil ve alfa olduğu gibi
      // kalır, böylece kumaşın yaygın deseninde yapay bir aralık açılmaz.
      g.globalCompositeOperation = 'lighter'
      g.lineWidth = 3.5
      g.lineCap = 'round'
      g.strokeStyle = '#00f'
      g.stroke(new Path2D(seam))
      g.restore()
    }
  } else {
    g.fillStyle = isHat(pt) ? '#f00' : '#000'
    g.fillRect(0, 0, n, n)
  }
  g.globalCompositeOperation = 'destination-in'
  g.drawImage(im, 0, 0, n, n)
  return canvas
}

export const rotor = 'hat/propeller.webp'
export function rotorBase(parts: Part[], spinning: boolean) {
  return spinning ? parts.map((p): Part => p.src === rotor ? { ...p, sourceRows: [76, 512] } : p) : parts
}
