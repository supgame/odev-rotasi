import type { Anchor } from './embroidery'

type Bounds = [left: number, top: number, right: number, bottom: number]
type Spot = [x: number, y: number, scale: number]
type Candidates = Record<string, Bounds[]>

function at([left, top, right, bottom]: Bounds, x: number, y: number, scale = 1): Bounds {
  return [x + left * scale, y + top * scale, x + right * scale, y + bottom * scale]
}

// Kontur ve tüm CSS dönüşleri bu kutuların içinde kalır.
const blossom: Bounds = [-21, -23, 21, 23]
const sprig: Bounds = [-18, -20, 20, 23]
const snow: Bounds = [-18, -17, 18, 24]
const spark = (x: number, y: number, r: number) => [at([-r, -r, r, r], x, y)]

export const dressBranches: { id: string; flower: Spot; petals: string; stem: string; stemBounds: Bounds[];
  sprig: Spot; leaf: Spot; compact: Spot[] }[] = [
  { id: 'left', flower: [99, 58, .69], petals: '#ffe29d', stem: 'M73 120q25-33 24-65',
    stemBounds: [[71, 53, 100, 122]],
    sprig: [85, 96, .75], leaf: [85, 103, .56],
    compact: [[99, 58, .69], [91.5, 50.5, .53], [89, 58.5, .6], [87.5, 58.5, .6],
      [84, 54.5, .53], [88.5, 55.5, .5], [85, 53.5, .47], [83, 52.5, .47], [87, 53.5, .43]] },
  { id: 'upper', flower: [196, 57, .85], petals: '#d4bafb', stem: 'M155 99q40-9 40-44',
    stemBounds: [[153, 53, 197, 101]],
    sprig: [181, 87, .74], leaf: [181, 91, .56], compact: [[196, 57, .85]] },
  { id: 'lower', flower: [191, 146, .7], petals: '#ffd099', stem: 'M140 106q22 31 52 38',
    stemBounds: [[138, 104, 194, 146]],
    sprig: [151, 92, .8], leaf: [171, 131, .56], compact: [[191, 146, .7]] },
]

const dress: Candidates = { central: [[123, 28, 154, 99]] }
for (const branch of dressBranches) {
  dress[branch.id + 'Full'] = [at(blossom, ...branch.flower), ...branch.stemBounds]
  dress[branch.id + 'Sprig'] = [at(sprig, ...branch.sprig)]
  dress[branch.id + 'Leaf'] = [at(sprig, ...branch.leaf)]
  branch.compact.forEach(([x, y, scale], i) => {
    dress[branch.id + i] = [at(blossom, x, y, scale), at([-3, 4, 19, 16], x, y, scale / branch.flower[2])]
  })
}

const candidates: Record<string, Candidates> = {
  clothes_dress: dress,
  clothes_blazer: { left: [[83, 73, 112, 95]], right: [[176, 73, 206, 95]] },
  clothes_hoodie: { left: spark(87, 43, 7), right: spark(213, 72, 6) },
  clothes_superhero: { left: [[64, 31, 100, 73]], right: [[187, 47, 222, 84]] },
  clothes_winter_coat: {
    left: [at(snow, 73, 52, .52)], leftShift: [at(snow, 65, 52, .52)],
    right: [at(snow, 198, 51, .58)], rightShift: [at(snow, 206, 51, .58)],
  },
  clothes_knit_sweater: { left: [at(sprig, 72, 73, .85)], right: [at(sprig, 201, 73, .85)] },
  clothes_princess: {
    left: [[79, 46, 103, 76]], leftShift: [[72, 46, 96, 76]],
    right: [[172, 46, 199, 77]], rightShift: [[179, 46, 206, 77]],
    star: spark(220, 71, 6),
  },
  clothes_pajama: {
    left: spark(96, 43, 6), middle: spark(176, 33, 9), right: spark(208, 64, 4),
    cloudLeft: [[72, 55, 115, 73]], cloudRight: [[168, 55, 211, 73]],
  },
  clothes_plaid_shirt: { left: [at(sprig, 94, 67, .79)], right: [at(sprig, 186, 54, .67)] },
  clothes_football: { right: spark(204, 33, 6) },
  clothes_cosmos: { left: spark(77, 52, 6), right: spark(200, 72, 5) },
  clothes_daisy: { right: [at(blossom, 202, 67, .67)], rightShift: [at(blossom, 209, 67, .67)] },
}

const entries = Object.fromEntries(Object.entries(candidates).map(([id, marks]) => [id, Object.entries(marks)]))
// Aynı çizim dosyasını kullanan iki tasarımın sonuçları aynı anchor'da yer alır.
const alternate: Record<string, string> = { clothes_dress: 'clothes_daisy', clothes_hoodie: 'clothes_cosmos' }
const shared = new Set(Object.values(alternate))
const sharedOffset = 26
const bits = Object.fromEntries(Object.entries(entries).map(([id, marks]) =>
  [id, Object.fromEntries(marks.map(([name], i) => [name, 1 << (i + (shared.has(id) ? sharedOffset : 0))]))]))

function away([left, top, right, bottom]: Bounds, motif?: Anchor) {
  if (!motif || motif.w <= 0 || motif.h <= 0) return true
  const { x, y, w, h } = motif
  const gap = 3.5
  return right <= x - w / 2 - gap || left >= x + w / 2 + gap || bottom <= y - h / 2 - gap || top >= y + h / 2 + gap
}

function accentBits(id: string, motif: Anchor | undefined, onFabric: (box: Bounds) => boolean) {
  return (entries[id] ?? []).reduce((mask, [name, parts]) =>
    parts.every(part => away(part, motif) && onFabric(part)) ? mask | bits[id][name] : mask, 0)
}

export function accentFits(id: string, motif?: Anchor) {
  const mask = motif?.accents ?? accentBits(id, motif, () => true)
  return (name: string) => Boolean(mask & bits[id]?.[name])
}

const assetNames = Object.keys(candidates).map(id =>
  [id, new RegExp('(?:^|-)' + id.slice(8).replaceAll('_', '[-_]') + '(?:-|\\.)')] as const)

export function fabricAccentBits(garment: string, motif: Anchor, alpha: Uint8ClampedArray, n: number,
  [left, top, w, h]: number[], end: number, rows?: Int32Array) {
  const basename = garment.slice(garment.lastIndexOf('/') + 1)
  const id = assetNames.find(([, pattern]) => pattern.test(basename))?.[0]
  if (!id) return undefined
  const onFabric = ([l, t, r, b]: Bounds) => {
    // En yakın örneğin yanında doğrusal filtrelemenin değdiği komşuyu da ölç.
    const x0 = Math.floor(left + l * w / 280 - .5)
    const x1 = Math.ceil(left + r * w / 280 - .5)
    const y0 = Math.floor(top + t * h / 190 - .5)
    const y1 = Math.ceil(top + b * h / 190 - .5)
    if (x0 < 0 || x1 >= n || y0 < 0 || y1 >= end) return false
    for (let x = x0; x <= x1; x++) {
      if (rows && y1 >= rows[x]) return false
      for (let y = y0; y <= y1; y++) {
        if (alpha[(y * n + x) * 4 + 3] < 250) return false
      }
    }
    return true
  }
  const other = alternate[id]
  return accentBits(id, motif, onFabric) | (other ? accentBits(other, motif, onFabric) : 0)
}
