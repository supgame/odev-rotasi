import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { A, createCanvas } from '../../../../../scripts/canli-piksel-node.mjs'
import { drawFore, paintChild, projected, scene, sceneSelection } from '../../../../../scripts/canli-piksel-sahne.mjs'

const record = new URL('.', import.meta.url)
const images = {
  before: '../../gelistirme/v3_denetim/canli-atolye/yaka/kucak-avuc/eski/',
  after: '../../.check/yaka-v2/candidate/',
}
const pixelResults = JSON.parse(readFileSync(new URL('piksel-kontrolu.json', record), 'utf8'))
const poses = [
  { name: 'Kucağımda', stem: 'cradle', outfit: { pet: 'pet_rabbit', pose: 'pose_hug' } },
  { name: 'Avucumda', stem: 'palm', outfit: { pet: 'pet_chick', pose: 'pose_side' } },
]
const colors = [
  { title: 'Açık ten · lacivert', skin: 'skin_light', ccolor: 'ccolor_navy', hair: 'hair_short' },
  { title: 'Buğday ten · beyaz', skin: 'skin_wheat', ccolor: 'ccolor_white', hair: 'hair_short' },
  { title: 'Koyu ten · mint', skin: 'skin_dark', ccolor: 'ccolor_mint', hair: 'hair_short' },
  { title: 'Esmer ten · kırmızı', skin: 'skin_brown', ccolor: 'ccolor_red', hair: 'hair_short' },
  { title: 'Koyu ten · sarı · civciv', skin: 'skin_dark', ccolor: 'ccolor_lemon', hair: 'hair_short', pet: 'pet_chick' },
]

function patched(parts, stem, version) {
  const pattern = new RegExp('^pose/v2/' + stem + '-football-(body|skin-mask|cloth-mask)\\.webp$')
  const route = src => pattern.test(src) ? images[version] + src.split('/').at(-1) : src
  return parts.map(part => ({
    ...part,
    src: route(part.src),
    ...(part.mask && { mask: route(part.mask) }),
    ...(part.dyes && { dyes: part.dyes.map(dye => ({ ...dye, mask: route(dye.mask) })) }),
  }))
}

async function render(selection, stem, size, version) {
  const [drawing, ctx] = projected(size, selection.outer)
  await paintChild(ctx, selection, size, false, parts =>
    A.draw(patched(parts, stem, version), 512))
  await drawFore(ctx, selection.fore, size)
  return drawing
}

function verifyRender(before, after, selection, stem, size) {
  const [a, b] = [before, after].map(image => image.getContext('2d')
    .getImageData(0, 0, size, size).data)
  const [left, top, right, bottom] = pixelResults[stem].bounds
  const [ox, oy, scale] = selection.outer
  let changed = 0
  for (let i = 0; i < a.length; i += 4) {
    if (a[i] === b[i] && a[i+1] === b[i+1] && a[i+2] === b[i+2] && a[i+3] === b[i+3]) continue
    const x = i / 4 % size
    const y = Math.floor(i / 4 / size)
    const sx = ((x / size - ox) / scale) * 512
    const sy = ((y / size - oy) / scale) * 512
    assert.ok(left - 6 <= sx && sx <= right + 6 && top - 6 <= sy && sy <= bottom + 6,
      stem + ' · yaka dışında değişen piksel: ' + [x, y])
    changed++
  }
  assert.ok(changed, stem + ' · görünümde değişim bulunamadı')
  return changed
}

const student = 260
const sheet = createCanvas(colors.length * 278 + 20, 4 * 295 + 26)
const g = sheet.getContext('2d')
g.fillStyle = '#f5f0e6'
g.fillRect(0, 0, sheet.width, sheet.height)
g.font = 'bold 16px sans-serif'

const detail = createCanvas(colors.length * 230 + 20, 4 * 138 + 24)
const d = detail.getContext('2d')
d.fillStyle = '#f5f0e6'
d.fillRect(0, 0, detail.width, detail.height)
d.font = 'bold 15px sans-serif'

const comparisons = []
for (const [poseIndex, { name, stem, outfit }] of poses.entries()) {
  for (const [column, { title, ...colorsForScene }] of colors.entries()) {
    const eq = { clothes: 'clothes_football', ...outfit, ...colorsForScene }
    const selected = scene(eq, sceneSelection(eq))
    const base = selected.content.find(part => part.src === 'pose/v2/' + stem + '-football-body.webp')
    assert.ok(base)
    assert.equal(base.dyes.length, 2)
    assert.ok(base.dyes.some(dye => dye.mask.endsWith('-skin-mask.webp')))
    assert.ok(base.dyes.some(dye => dye.mask.endsWith('-cloth-mask.webp')))
    const drawings = []
    for (const [versionIndex, version] of ['before', 'after'].entries()) {
      const row = poseIndex * 2 + versionIndex
      const label = name + ' · ' + (version === 'before' ? 'Önce' : 'Sonra')
      const shot = await render(selected, stem, student, version)
      const big = await render(selected, stem, 512, version)
      g.fillStyle = '#233630'
      g.fillText(label, column * 278 + 12, row * 295 + 17)
      g.fillText(title, column * 278 + 12, row * 295 + 34)
      g.fillStyle = '#dce8da'
      g.fillRect(column * 278 + 12, row * 295 + 39, student, student)
      g.drawImage(shot, column * 278 + 12, row * 295 + 39)

      const cx = column * 230 + 12
      const cy = row * 138 + 20
      d.fillStyle = '#233630'
      d.fillText(label, cx, cy)
      d.fillStyle = '#dce8da'
      d.fillRect(cx, cy + 5, 218, 124)
      const centerX = stem === 'cradle' ? 239 : 199
      d.drawImage(big, (centerX - 65) * selected.outer[2] + 512 * selected.outer[0],
        282 * selected.outer[2] + 512 * selected.outer[1], 130 * selected.outer[2],
        69 * selected.outer[2], cx, cy + 5, 218, 124)
      drawings.push(shot)
    }
    comparisons.push({ stem, title, changed: verifyRender(...drawings, selected, stem, student) })
  }
}
writeFileSync(new URL('once-sonra-260.png', record), sheet.toBuffer('image/png'))
writeFileSync(new URL('once-sonra-detay.png', record), detail.toBuffer('image/png'))
writeFileSync(new URL('pafta-kontrolu.json', record), JSON.stringify({ student, comparisons }, null, 2) + '\n')
console.log({ comparisons: comparisons.length, student })
