import assert from 'node:assert/strict'
import { basename, relative, resolve } from 'node:path'
import { A } from '../../../../../scripts/canli-piksel-node.mjs'
import { scene, sceneSelection } from '../../../../../scripts/canli-piksel-sahne.mjs'

const gear = { hair: 'hair_short', hcolor: 'hcolor_dark_brown', ccolor: 'ccolor_mint' }
const skins = ['skin_tan', 'skin_dark']
const sizes = [260, 512]
const scenes = [
  ['durgun', { pet: 'pet_fox', pose: 'pose_side' }, 'clothes/'],
  ['temas', { pet: 'pet_cat', pose: 'pose_side' }, 'pose/reach/'],
  ['uzanma', { pet: 'pet_horse', pose: 'pose_reach' }, 'pose/reach/'],
  ['uzanma-orta', { pet: 'pet_elephant', pose: 'pose_reach' }, 'pose/reach/'],
  ['avucumda', { pet: 'pet_chick', pose: 'pose_side' }, 'pose/v2/'],
  ['kucak', { pet: 'pet_rabbit', pose: 'pose_hug' }, 'pose/v2/'],
  ['elimde', { pet: 'pet_fox', held: 'held_football', pose: 'pose_side' }, 'held/'],
  ...['icardi', 'trossard', 'yamal', 'yildiz'].map(p => [p, { pose: 'pose_goal_' + p }, 'goal/' + p + '/clothes/']),
]

function openPixels(before, after, n) {
  const prev = before.getContext('2d').getImageData(0, 0, n, n).data
  const next = after.getContext('2d').getImageData(0, 0, n, n).data
  let reopened = 0
  for (let y = Math.round(n * .57); y < Math.round(n * .82); y++) {
    for (let x = Math.round(n * .38); x < Math.round(n * .63); x++) {
      const i = (y * n + x) * 4 + 3
      if (prev[i] > 235 && next[i] < 235) reopened++
    }
  }
  return reopened
}

export async function denetle({ root, source, dest, garments }) {
  const replace = new Set(['clothes/football_mask.webp', ...garments.map(name => 'clothes/' + name + '.webp')])
  const assets = resolve(root, 'public/av')
  const fileAt = (src, folder) => replace.has(src) ? relative(assets, resolve(folder, basename(src))) : src
  const partsAt = (parts, folder) => parts.map(p => ({
    ...p,
    src: fileAt(p.src, folder),
    ...(p.mask && { mask: fileAt(p.mask, folder) }),
  }))
  const faces = A.ITEMS.filter(item => item.slot === 'fshape').map(item => item.id)
  let portre = 0, poz = 0
  for (const name of garments) {
    const clothes = 'clothes_' + name
    const normal = A.layers({ ...gear, clothes }, 'ornek')
    assert.equal(normal.garment.src, 'clothes/' + name + '.webp')
    assert.ok(normal.all.some(part => part.src === normal.garment.src))
    poz++

    for (const skin of skins) {
      for (const fshape of faces) {
        const base = A.layers({ ...gear, fshape, skin, clothes }, 'ornek').all
        for (const n of sizes) {
          const before = await A.draw(partsAt(base, source), n)
          const after = await A.draw(partsAt(base, dest), n)
          assert.equal(openPixels(before, after, n), 0, [skin, fshape, name, n].join(' '))
          portre++
        }
      }
    }
    for (const [label, config, prefix] of scenes) {
      const eq = { ...gear, clothes, ...config }
      const { content } = scene(eq, sceneSelection(eq))
      const files = content.filter(p => p.src.startsWith(prefix) &&
        (p.src.includes(name) || p.src.includes(name.replace('_', '-'))))
      assert.ok(files.length, name + ': ' + label)
      if (prefix !== 'clothes/') assert.deepEqual(partsAt(content, dest), content, name + ': ' + label)
      poz++
    }
  }
  console.log({ ürün: garments.length, kapalıPortre: portre, pozGirdisi: poz })
}
