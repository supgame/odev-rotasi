import assert from 'node:assert/strict'
import { basename, relative, resolve } from 'node:path'
import { writeFileSync } from 'node:fs'
import { A, createCanvas } from '../../../../../scripts/canli-piksel-node.mjs'
import { scene, sceneSelection } from '../../../../../scripts/canli-piksel-sahne.mjs'

export async function sinamayiYap({ source, output, root }) {
  const art = resolve(root, 'public/av')
  const dirParts = (parts, dir, names) => parts.map(part => {
    if (!names.has(basename(part.src))) return part
    const move = p => relative(art, resolve(dir, basename(p)))
    return { ...part, src: move(part.src),
      ...(part.dyes && { dyes: part.dyes.map(dye => names.has(basename(dye.mask)) ? { ...dye, mask: move(dye.mask) } : dye) }),
    }
  })
  const n = 260
  const sheet = createCanvas(4 * n, 4 * n)
  const ctx = sheet.getContext('2d')
  ctx.fillStyle = '#d6e0dc'
  ctx.fillRect(0, 0, sheet.width, sheet.height)
  let tests = 0
  for (const [column, [pose, pet]] of [['low', 'dog'], ['mid', 'elephant']].entries()) {
    for (const [row, config] of [
      { clothes: 'clothes_football', ccolor: 'ccolor_mint', skin: 'skin_tan' },
      { clothes: 'clothes_football', ccolor: 'ccolor_gold', skin: 'skin_dark' },
      { clothes: 'clothes_striped_tee', skin: 'skin_tan' },
      { clothes: 'clothes_striped_tee', skin: 'skin_dark' },
    ].entries()) {
      const eq = { ...config, pet: 'pet_' + pet, pose: pose === 'low' ? 'pose_side' : 'pose_reach', hair: 'hair_short' }
      const content = scene(eq, sceneSelection(eq)).content
      const garment = 'reach-' + pose + '-' + eq.clothes.slice(8)
      const body = content.find(p => p.src === 'pose/reach/' + garment + '-body.webp')
      assert.ok(body, garment + ' kaynak seçimi')
      assert.ok(body.dyes.some(d => d.mask === 'pose/reach/' + garment + '-skin-mask.webp'), garment + ' ten bağı')
      const names = new Set([garment + '-body.webp'])
      if (eq.ccolor) {
        const mask = garment + '-cloth-mask.webp'
        assert.ok(body.dyes.some(d => d.mask === 'pose/reach/' + mask), garment + ' etkin boya bağı')
        names.add(mask)
      }
      const before = await A.draw(dirParts(content, source, names), n)
      const after = await A.draw(dirParts(content, output, names), n)
      const p = before.getContext('2d').getImageData(0, 0, n, n).data
      const q = after.getContext('2d').getImageData(0, 0, n, n).data
      let changed = 0
      for (let i = 0; i < p.length; i += 4) {
        assert.equal(p[i + 3], q[i + 3], garment + ' bileşik alfa')
        if (p[i] !== q[i] || p[i + 1] !== q[i + 1] || p[i + 2] !== q[i + 2]) changed++
      }
      assert.ok(changed > 200, garment + ' yama gerçek sahnede kullanılır')
      ctx.drawImage(before, 2 * column * n, row * n)
      ctx.drawImage(after, (2 * column + 1) * n, row * n)
      tests++
    }
  }
  writeFileSync(resolve(output, 'sahne-once-sonra.png'), sheet.toBuffer('image/png'))
  console.log('Üretim çizicisinde alfa ve boya bağı karşılaştırması', tests)
}
