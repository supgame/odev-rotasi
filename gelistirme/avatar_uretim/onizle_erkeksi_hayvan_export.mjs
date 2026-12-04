// Vite SSR export for the offline masculine-animal acceptance montage.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { createServer } from 'vite'

const root = resolve(import.meta.dirname, '../..')
const output = resolve(process.argv[2] ?? '/tmp/erkeksi-hayvan-preview')
await mkdir(output, { recursive: true })
const server = await createServer({
  configFile: false, configLoader: 'runner', root, appType: 'custom',
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] },
})
try {
  const [{ sceneParts, layers }, { ITEMS }, { POSE_JAWS }, { BG }] = await Promise.all([
    server.ssrLoadModule('/src/avatar/Avatar.tsx'),
    server.ssrLoadModule('/src/avatar/catalog.ts'),
    server.ssrLoadModule('/src/avatar/poseV2Jaw.ts'),
    server.ssrLoadModule('/src/avatar/bg.ts'),
  ])
  const manifest = JSON.parse(await readFile(resolve(root, 'public/av/manifest.json'), 'utf8'))
  const species = ['lion', 'horse', 'trex']
  const skins = ['skin_light', 'skin_dark']
  const clothes = ['clothes_tshirt', 'clothes_overalls', 'clothes_football']
  const heldItems = ['football', 'book', 'kite', 'toycar', 'flower']
  const base = { hcolor: 'hcolor_dark_brown', ccolor: 'ccolor_gray', fshape: 'fshape_oval', ears: 'ears_small', eyes: 'eyes_brown', face: 'face_smile', brow: 'brow_expression', nose: 'nose_original', cheek: 'cheek_none' }
  const records = []
  const pilotJaw = (pilot) => {
    const { scale, dx, dy } = pilot.template.head
    const point = ([x, y]) => `${((x - 256) * scale + 256 + dx) * 1.25} ${((y - 256) * scale + 256 + dy) * 1.25}`
    return `M${point([0, 0])}L${point([512, 0])}L${point([512, 260])}L${[...POSE_JAWS.oval].reverse().map(point).join('L')}L${point([0, 260])}Z`
  }
  const add = (animal, pose, eq) => {
    const key = `${pose}:${eq.skin}:${eq.clothes}`
    const scene = sceneParts(animal, eq, `erkeksi-review-${animal}-${key}`, null, true)
    const pilotParts = scene.pilot ? layers(eq, `erkeksi-review-${animal}-${key}`, undefined, undefined, null, scene.pilot).pilot : undefined
    const expected = pose === 'hug' ? 'v2' : pose === 'reach' ? 'temas' : eq.held ? 'elimde' : 'yanimda'
    if (scene.mode !== expected) throw new Error(`${animal} ${key} beklenen sahne: ${expected}, bulunan: ${scene.mode}`)
    records.push({ animal, pose, skin: eq.skin, clothes: eq.clothes, mode: scene.mode,
      parts: scene.kid, encounter: scene.encounter, pilotParts, grip: scene.grip,
      pilotJaw: scene.pilot ? pilotJaw(scene.pilot) : undefined, kidBox: scene.kidBox,
      heldObject: scene.heldObject, heldPet: scene.heldPet, heldPetReaction: scene.heldPetReaction,
      heldPose: scene.heldPose, kind: scene.heldKind, ground: scene.contactLayout?.ground,
      stage: scene.kid[0]?.stage })
  }
  for (const animal of species) {
    for (const skin of skins) for (const clothesId of clothes) {
      const eq = { ...base, pet: `pet_${animal}`, skin, hair: 'hair_short', clothes: clothesId }
      add(animal, animal === 'lion' ? 'hug' : 'reach', eq)
      add(animal, 'side', { ...eq, pose: 'pose_side' })
      for (const held of heldItems) add(animal, held, { ...eq, held: `held_${held}` })
    }
  }
  const cards = Object.fromEntries(species.map((animal) => {
    const item = manifest.slots.pet.items.find((entry) => entry.id === `pet_${animal}`)
    return [animal, item?.image ?? `pet/${animal}.webp`]
  }))
  if (clothes.some((id) => !ITEMS.some((item) => item.id === id))) throw new Error('Kıyafet katalogda bulunamadı')
  await writeFile(resolve(output, 'katmanlar.json'), JSON.stringify({ records, cards, background: BG.none }))
  console.log(`SSR katmanları yazıldı: ${records.length}`)
} finally { await server.close() }
