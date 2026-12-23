// node scripts/aslan-pafta.mjs • arkadas-elde-test.mjs ile aynı UYUM_CANVAS kurulumu.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { build } from 'vite'

const root = fileURLToPath(new URL('..', import.meta.url))
const { createCanvas, loadImage, DOMMatrix, Path2D, Image } = (
  await import(
    process.env.UYUM_CANVAS ??
      '/tmp/odev-uyum/node_modules/@napi-rs/canvas/index.js'
  )
).default
globalThis.document = { createElement: () => createCanvas(1, 1) }
Object.assign(globalThis, { DOMMatrix, Path2D })
globalThis.Image = class extends Image {
  set src(src) {
    readFile(join(root, 'public', src)).then(
      (bytes) => {
        super.src = bytes
      },
      () => this.onerror(),
    )
  }
}
const [bundle] = await build({
  root,
  configFile: false,
  envFile: false,
  mode: 'test',
  logLevel: 'error',
  plugins: [
    react(),
    {
      name: 'arkadas-entry',
      resolveId(id) {
        if (id.endsWith('.css')) return '\0bos'
        if (id.endsWith('arkadas-entry')) return '\0arkadas-entry'
      },
      load(id) {
        if (id === '\0bos') return ''
        if (id === '\0arkadas-entry')
          return [
            "export { Avatar, sceneOf, sceneParts } from '/src/avatar/Avatar.tsx'",
            "export { bondFor, buddyFor } from '/src/avatar/bond.ts'",
            "export { heldPetPlacement, heldStringPoints } from '/src/avatar/held.ts'",
            "export { ITEMS, SPECIES } from '/src/avatar/catalog.ts'",
            "export { draw } from '/src/avatar/render.ts'",
          ].join('\n')
      },
    },
  ],
  build: {
    write: false,
    minify: false,
    lib: { entry: 'arkadas-entry', formats: ['es'] },
    rolldownOptions: {
      external: /^react(?:\/|$)/,
      output: { codeSplitting: false, paths: (id) => import.meta.resolve(id) },
    },
  },
})
const A = await import(
  'data:text/javascript;base64,' +
    Buffer.from(bundle.output.find((o) => o.type === 'chunk').code).toString(
      'base64',
    )
)

const HELD = A.ITEMS.filter((i) => i.slot === 'held').map((i) => i.id)
const wear = (pet, eq) => ({ pet: 'pet_' + pet, ...eq })
const scene = (pet, eq) => A.sceneParts(pet, wear(pet, eq), 'x')
import { writeFile, mkdtemp } from 'node:fs/promises'
import { createHash } from 'node:crypto'
const out = await mkdtemp('/tmp/aslan-pafta-')
console.log(out)
const goals = ['icardi', 'yildiz', 'yamal', 'trossard'].map((key) => ({
  pose: 'pose_goal_' + key,
}))
const ids = (k) => A.ITEMS.filter((i) => i.slot === k).map((i) => i.id)
{
  const hats = [undefined, ...ids('hat')],
    hairs = ids('hair')
  const modes = [
    { pose: 'pose_hug' },
    { pose: 'pose_side' },
    { held: 'held_toycar' },
    { held: 'held_kite' },
    { clothes: 'clothes_jersey_messi' },
    ...goals,
  ]
  const N = 144
  const card = await loadImage('public/av/pet/lion.webp')
  const rest = await loadImage('public/av/held/pet-lion-rest.webp')
  for (const [j, mode] of modes.entries()) {
    if (process.argv[2] && j !== Number(process.argv[2])) continue
    const seen = new Map(),
      groups = new Map(),
      records = []
    for (const hair of hairs)
      for (const hat of hats) {
        const s = scene('lion', {
          hair,
          hat,
          pose: 'pose_side',
          clothes: 'clothes_tshirt',
          ...mode,
        })
        const key = JSON.stringify(s.kid)
        if (!seen.has(key)) {
          const c = createCanvas(N, N),
            g = c.getContext('2d'),
            b = s.kidBox
          g.fillStyle = '#ffedcd'
          g.fillRect(0, 0, N, N)
          if (j === 0) g.drawImage(await A.draw(s.kid, 192), 0, 0, N, N)
          else {
            g.drawImage(
              await A.draw(s.kid, 192),
              b.x * N,
              b.y * N,
              b.size * N,
              b.size * N,
            )
            if (s.heldPet) {
              const a = s.heldPet
              g.drawImage(
                rest,
                a.left * N,
                (1 - a.bottom - a.width) * N,
                a.width * N,
                a.width * N,
              )
            } else {
              const w = j >= 4 ? 0.25 : 0.33
              g.drawImage(
                card,
                (j >= 4 ? 0.72 : 0.81 - w / 2) * N,
                (1 - (j >= 4 ? 0.03 : 0.065) - w) * N,
                w * N,
                w * N,
              )
            }
          }
          const [x, y, w, h] = [
            [57, 72, 49, 65],
            [92, 84, 47, 55],
            [89, 81, 47, 56],
            [104, 96, 35, 40],
            ...Array(5).fill([100, 99, 43, 44]),
          ][j]
          const stamp = createHash('sha256')
            .update(g.getImageData(x, y, w, h).data)
            .digest('hex')
          if (!groups.has(stamp)) groups.set(stamp, c)
          seen.set(key, stamp)
        }
        records.push([hair, hat, seen.get(key)])
      }
    console.log(j, records.length, seen.size, groups.size)
    const grid = createCanvas(10 * N, Math.ceil(groups.size / 10) * N)
    let i = 0
    for (const c of groups.values()) {
      grid.getContext('2d').drawImage(c, (i % 10) * N, Math.floor(i / 10) * N)
      i++
    }
    await writeFile(out + '/g' + j + '.png', grid.toBuffer('image/png'))
    await writeFile(out + '/g' + j + '.json', JSON.stringify(records))
  }
}
{
  if (process.argv[2] && process.argv[2] !== 'matrix') process.exit(0)
  const shapes = new Map(),
    counts = {}
  for (const clothes of ids('clothes'))
    for (const hair of ids('hair'))
      for (const hat of [undefined, ...ids('hat')]) {
        const base = { clothes, hair, hat, pose: 'pose_side' }
        const first = scene('lion', base)
        for (const item of first.goal || clothes.startsWith('clothes_jersey_')
          ? [{}, ...goals]
          : [
              {},
              ...goals,
              { pose: 'pose_hug' },
              ...HELD.map((held) => ({ held })),
            ]) {
          const s = Object.keys(item).length
            ? scene('lion', { ...base, ...item })
            : first
          const mode = s.mode
          counts[mode] = (counts[mode] || 0) + 1
          if (mode === 'v2') {
            const i = s.kid.findIndex((x) =>
              x.src.endsWith('cradle-lion-pet.webp'),
            )
            assert.ok(i >= 0)
            const parts = s.kid.slice(i)
            if (s.kid[0].stage)
              parts[0] = { ...parts[0], stage: s.kid[0].stage }
            const key = JSON.stringify(parts)
            if (!shapes.has(key)) shapes.set(key, await A.draw(parts, 192))
          } else if (mode === 'elimde') {
            assert.ok(s.heldPet.src.includes('pet-lion-rest'))
            assert.equal(s.heldPetReaction.frames[0], 'held/pet-lion-roar.webp')
            const key = JSON.stringify(s.heldPet)
            if (!shapes.has(key)) {
              const c = createCanvas(192, 192),
                g = c.getContext('2d'),
                a = s.heldPet
              g.drawImage(
                await loadImage('public/av/held/pet-lion-rest.webp'),
                a.left * 192,
                (1 - a.bottom - a.width) * 192,
                a.width * 192,
                a.width * 192,
              )
              shapes.set(key, c)
            }
          } else assert.equal(s.p.id, 'lion')
        }
      }
  console.log(counts, shapes.size)
  const sheet = createCanvas(10 * 144, Math.ceil(shapes.size / 10) * 144),
    g = sheet.getContext('2d')
  g.fillStyle = '#ffedcd'
  g.fillRect(0, 0, sheet.width, sheet.height)
  let i = 0
  for (const c of shapes.values()) {
    g.drawImage(c, (i % 10) * 144, Math.floor(i / 10) * 144, 144, 144)
    i++
  }
  await writeFile(out + '/fore.png', sheet.toBuffer('image/png'))
}
