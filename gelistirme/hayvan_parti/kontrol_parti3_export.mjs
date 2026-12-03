// Export production avatar layers through Vite SSR. This does not start a
// browser or an HTTP server.
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { createServer } from 'vite'

const root = resolve(import.meta.dirname, '../..')
const output = resolve(root, 'gelistirme/hayvan_parti/kontrol3')
await mkdir(output, { recursive: true })

const server = await createServer({
  configFile: false,
  configLoader: 'runner',
  root,
  appType: 'custom',
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] },
})

try {
  const [{ sceneParts, sceneOf, layers, poseOf }, { ITEMS }, { POSE_JAWS }, { CONTACT_KID_BOX }, { BG }] = await Promise.all([
    server.ssrLoadModule('/src/avatar/Avatar.tsx'),
    server.ssrLoadModule('/src/avatar/catalog.ts'),
    server.ssrLoadModule('/src/avatar/poseV2Jaw.ts'),
    server.ssrLoadModule('/src/avatar/companionContact.ts'),
    server.ssrLoadModule('/src/avatar/bg.ts'),
  ])
  const { readFile } = await import('node:fs/promises')
  const petManifest = JSON.parse(await readFile(resolve(root, 'public/av/manifest.json'), 'utf8'))
  const skins = ['skin_light', 'skin_wheat', 'skin_brown', 'skin_tan', 'skin_dark']
  const hairStyles = ['hair_short', 'hair_straight_long', 'hair_headscarf']
  const species = ['lion', 'horse', 'unicorn', 'trex', 'kuromi']
  const clothes = ITEMS.filter((item) => item.slot === 'clothes')
  const records = []
  const base = {
    hcolor: 'hcolor_dark_brown', ccolor: 'ccolor_gray', fshape: 'fshape_oval',
    ears: 'ears_small', eyes: 'eyes_brown', face: 'face_smile', brow: 'brow_expression',
    nose: 'nose_original', cheek: 'cheek_none',
  }

  function pilotJaw(pilot) {
    const { scale, dx, dy } = pilot.template.head
    const point = ([x, y]) => `${((x - 256) * scale + 256 + dx) * 1.25} ${((y - 256) * scale + 256 + dy) * 1.25}`
    return `M${point([0, 0])}L${point([512, 0])}L${point([512, 260])}L${[...POSE_JAWS.oval].reverse().map(point).join('L')}L${point([0, 260])}Z`
  }

  function add(animal, key, eq, seed) {
    const scene = sceneParts(animal, eq, seed, null, true)
    const sideEq = { ...eq, pose: 'pose_side' }
    const old = sceneOf(animal, sideEq, seed, null, true, true)
    const oldParts = old.contact
      ? layers(sideEq, seed, undefined, undefined, null, undefined, old.contact).all
      : sceneParts(animal, sideEq, seed, null, true).kid
    const rendered = scene.contact
      ? layers(eq, seed, undefined, undefined, null, scene.pilot, scene.contact, scene.contactLayout)
      : null
    const pilotParts = scene.pilot ? layers(eq, seed, undefined, undefined, null, scene.pilot).pilot : undefined
    records.push({
      animal, key, mode: scene.mode, parts: scene.kid, encounter: scene.encounter,
      pilotParts, pilotJaw: scene.pilot ? pilotJaw(scene.pilot) : undefined,
      kidBox: scene.kidBox, contact: scene.contact, grip: scene.grip,
      ground: scene.contactLayout?.ground, contactSleeve: rendered?.contactArm?.sleeve,
      contactTorso: rendered?.contactArm?.torso, stage: scene.kid?.[0]?.stage ?? null,
      old: {
        parts: oldParts,
        kidBox: old.contact ? CONTACT_KID_BOX : sceneParts(animal, sideEq, seed, null, true).kidBox,
        contact: old.contact,
      },
    })
  }

  for (const animal of species) {
    for (const item of clothes) {
      add(animal, `outfit:${item.id}`, { ...base, pet: `pet_${animal}`, clothes: item.id,
        skin: 'skin_wheat', hair: 'hair_short' }, `parti3-${animal}-outfit-${item.id}`)
    }
    for (const skin of skins) for (const hair of hairStyles) {
      add(animal, `variant:${skin}:${hair}`, { ...base, pet: `pet_${animal}`, clothes: 'clothes_tshirt',
        skin, hair }, `parti3-${animal}-${skin}-${hair}`)
    }
    add(animal, 'variant:skin_wheat:hair_afro', { ...base, pet: `pet_${animal}`, clothes: 'clothes_tshirt',
      skin: 'skin_wheat', hair: 'hair_afro' }, `parti3-${animal}-afro`)
    for (const hat of ['hat_pom_red', 'hat_cap_red']) {
      const hatItem = ITEMS.find((item) => item.id === hat)
      if (hatItem) add(animal, `hat:${hat}`, { ...base, pet: `pet_${animal}`, clothes: 'clothes_tshirt',
        skin: 'skin_wheat', hair: 'hair_short', hat }, `parti3-${animal}-${hat}`)
    }
  }

  const cards = Object.fromEntries(species.map((animal) => {
    const item = petManifest.slots.pet.items.find((entry) => entry.id === `pet_${animal}`)
    return [animal, item?.image ?? `pet/${animal}.webp`]
  }))
  const assert = (value, reason) => { if (!value) throw new Error(reason) }
  assert(clothes.length === 14 && records.length === 160, 'Kıyafet veya görünüm kapsamı eksik')
  for (const record of records) {
    if (record.animal === 'lion') {
      assert(record.pilotParts?.reactionDetail?.length, `Aslan kükreme katmanı eksik: ${record.key}`)
      continue
    }
    assert(record.encounter && record.grip?.hand && record.contactSleeve,
      `Temas sahnesi/kolu eksik: ${record.animal} ${record.key} ${JSON.stringify({ encounter: !!record.encounter, grip: record.grip, sleeve: record.contactSleeve, contact: record.contact })}`)
  }
  for (const animal of species) {
    const seed = `parti3-kayit-${animal}`
    const scene = (pose, held) => sceneParts(animal, { ...base, pet: `pet_${animal}`, pose, held }, seed, null, true)
    assert(scene(undefined, 'held_football').held && !scene(undefined, 'held_football').encounter && !scene(undefined, 'held_football').pilot,
      `Elimde varsayılanı: ${animal}`)
    assert(poseOf({ pose: 'pose_side' }, animal) === 'side', `Kayıtlı Yanımda: ${animal}`)
    assert(!scene('pose_side').encounter && !scene('pose_side').pilot, `Kayıtlı Yanımda sahnesi: ${animal}`)
    if (animal === 'lion') assert(scene('pose_hug').pilot, 'Kayıtlı aslan kucağı')
    else assert(scene(undefined).encounter, `Birincil el uzanmış sahnesi: ${animal}`)
  }

  const lionEq = { ...base, pose: 'pose_hug', clothes: 'clothes_tshirt', skin: 'skin_wheat', hair: 'hair_short' }
  const lion = sceneParts('lion', { ...lionEq, pet: 'pet_lion' }, 'parti3-hug', null, true)
  const lionLayers = layers({ ...lionEq, pet: 'pet_lion' }, 'parti3-hug', undefined, undefined, null, lion.pilot).pilot
  await writeFile(resolve(output, 'katmanlar.json'), JSON.stringify({
    records, cards, lionHug: { parts: lion.kid, pilotParts: lionLayers, jawClip: pilotJaw(lion.pilot), stage: lion.kid[0]?.stage },
    background: BG.none, expected: { species, outfitsPerSpecies: clothes.length, variantViewsPerSpecies: 18 },
  }, null, 2))
  console.log(`Parti 3 üretim sahneleri kaydedildi: ${records.length}`)
} finally {
  await server.close()
}
