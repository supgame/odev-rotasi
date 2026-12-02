// Pull production scene parts for the three new companion encounters through Vite SSR.
// No HTTP server or browser is started.
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { createServer } from 'vite'

const root = resolve(import.meta.dirname, '../..')
const output = resolve(root, 'gelistirme/hayvan_parti/kontrol2')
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
  const species = ['dog', 'parrot', 'elephant']
  const clothes = ITEMS.filter((item) => item.slot === 'clothes')
  const records = []
  const base = {
    hcolor: 'hcolor_dark_brown', ccolor: 'ccolor_gray', fshape: 'fshape_oval',
    ears: 'ears_small', eyes: 'eyes_brown', face: 'face_smile', brow: 'brow_expression',
    nose: 'nose_original', cheek: 'cheek_none',
  }

  function add(animal, key, eq, seed) {
    const scene = sceneParts(animal, eq, seed, null, true)
    const sideEq = { ...eq, pose: 'pose_side' }
    const oldScene = sceneParts(animal, sideEq, seed, null, true)
    const oldContact = animal === 'dog' ? sceneOf(animal, sideEq, seed, null, true, true).contact : undefined
    const oldParts = oldContact ? layers(sideEq, seed, undefined, undefined, null, undefined, oldContact).all : oldScene.kid
    records.push({ animal, key, mode: scene.mode, parts: scene.kid, encounter: scene.encounter,
      kidBox: scene.kidBox, contact: scene.contact, grip: scene.grip, ground: scene.contactLayout?.ground,
      contactSleeve: scene.contactSleeve, contactTorso: scene.contactTorso,
      stage: scene.kid?.[0]?.stage ?? null,
      old: { parts: oldParts, kidBox: oldContact ? CONTACT_KID_BOX : oldScene.kidBox, contact: oldScene.contact } })
  }

  for (const animal of species) {
    for (const item of clothes) {
      add(animal, `outfit:${item.id}`, { ...base, pet: `pet_${animal}`, clothes: item.id,
        skin: 'skin_wheat', hair: 'hair_short' }, `parti2-${animal}-outfit-${item.id}`)
    }
    for (const skin of skins) for (const hair of hairStyles) {
      add(animal, `variant:${skin}:${hair}`, { ...base, pet: `pet_${animal}`, clothes: 'clothes_tshirt',
        skin, hair }, `parti2-${animal}-${skin}-${hair}`)
    }
    add(animal, 'variant:skin_wheat:hair_afro', { ...base, pet: `pet_${animal}`, clothes: 'clothes_tshirt',
      skin: 'skin_wheat', hair: 'hair_afro' }, `parti2-${animal}-afro`)
    for (const hat of ['hat_pom_red', 'hat_cap_red']) {
      const hatItem = ITEMS.find((item) => item.id === hat)
      if (!hatItem) continue
      add(animal, `hat:${hat}`, { ...base, pet: `pet_${animal}`, clothes: 'clothes_tshirt',
        skin: 'skin_wheat', hair: 'hair_short', hat }, `parti2-${animal}-${hat}`)
    }
  }

  const cards = Object.fromEntries(species.map((animal) => {
    const item = petManifest.slots.pet.items.find((entry) => entry.id === `pet_${animal}`)
    return [animal, item?.image ?? `pet/${animal}.webp`]
  }))
  const assert = (value, reason) => { if (!value) throw new Error(reason) }
  assert(clothes.length === 14 && records.length === 96, 'Kıyafet veya görünüm kapsamı eksik')
  for (const record of records) {
    assert(record.encounter, `Varsayılan etkileşim bulunamadı: ${record.animal} ${record.key}`)
    assert(record.animal === 'parrot' || (record.contactSleeve && record.grip?.hand),
      `Temas kolu eksik: ${record.animal} ${record.key}`)
  }
  for (const animal of species) {
    const seed = `parti2-kayit-${animal}`
    const scene = (pose, held) => sceneParts(animal, { ...base, pet: `pet_${animal}`, pose, held }, seed, null, true)
    assert(scene(undefined, 'held_football').held && !scene(undefined, 'held_football').encounter,
      `Elimde varsayılanı: ${animal}`)
    assert(poseOf({ pose: 'pose_side' }, animal) === 'side', `Kayıtlı Yanımda: ${animal}`)
    assert(animal === 'dog' ? !!scene('pose_side').encounter : !scene('pose_side').encounter,
      `Kayıtlı Yanımda katmanı: ${animal}`)
  }
  assert(sceneParts('dog', { ...base, pose: 'pose_hug' }, 'köpek', null, true).pilot, 'Kayıtlı köpek kucağı')
  assert(sceneParts('parrot', { ...base, pose: 'pose_shoulder', held: 'held_football' },
    'papağan', null, true).encounter, 'Kayıtlı omuz pozu')
  const eq = { ...base, pose: 'pose_hug', clothes: 'clothes_tshirt', skin: 'skin_wheat', hair: 'hair_short' }
  function hugRecord(animal) {
    const hug = sceneParts(animal, { ...eq, pet: `pet_${animal}` }, 'parti2-hug', null, true)
    const { scale, dx, dy } = hug.pilot.template.head
    const point = ([x, y]) => `${((x - 256) * scale + 256 + dx) * 1.25} ${((y - 256) * scale + 256 + dy) * 1.25}`
    const jawClip = `M${point([0, 0])}L${point([512, 0])}L${point([512, 260])}L${[...POSE_JAWS.oval].reverse().map(point).join('L')}L${point([0, 260])}Z`
    return { parts: hug.kid, jawClip, stage: hug.kid[0]?.stage }
  }
  const legacy = sceneOf('dog', eq, 'parti2-hug', null, true, true, true)
  const legacyParts = layers(eq, 'parti2-hug', undefined, legacy.cradle).all
  await writeFile(resolve(output, 'katmanlar.json'), JSON.stringify({
    records, cards, hug: { ...hugRecord('dog'), legacyParts }, cardHug: hugRecord('capybara'), background: BG.none,
  }, null, 2))
  console.log(`Parti 2 üretim sahneleri kaydedildi: ${records.length}`)
} finally {
  await server.close()
}
