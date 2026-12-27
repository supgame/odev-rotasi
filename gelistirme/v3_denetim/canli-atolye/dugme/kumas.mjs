// Uygulamanın gerçek renk ve baskı işlemi. Her satırda ilk sütun kaynak.
import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { A, createCanvas, clearAllCache } from '../../../../scripts/canli-piksel-node.mjs'
const manifest = JSON.parse(await readFile(new URL('../../../../public/av/pose/v2/manifest.json', import.meta.url)))
const template = manifest.poses.find(pose => pose.pose === 'side' && pose.animal === 'chick')
const colors = ['', '4486db', 'e7da66', '38296c:rally', '9e4972:cosmos', '146461:daisy']
const garments = ['raincoat', 'vest', 'pajama', 'blazer', 'plaid_shirt']
const sheet = createCanvas(colors.length * 266, garments.length * 226)
const g = sheet.getContext('2d')
g.fillStyle = '#fff8ed'
g.fillRect(0, 0, sheet.width, sheet.height)
for (const [row, name] of garments.entries()) {
  const { body, clothRef, clothMask } = template.garments['clothes_' + name]
  assert(body.startsWith('pose/v2/palm-'))
  for (const [col, color] of colors.entries()) {
    const dyes = color ? [{ mask: clothMask, color, ref: clothRef }] : []
    const canvas = await A.draw([{ src: body, dyes }], 512)
    g.drawImage(canvas, 64, 293, 260, 219, col * 266, row * 226, 260, 219)
  }
  clearAllCache()
}
await writeFile(new URL('kumas.png', import.meta.url), sheet.toBuffer('image/png'))
