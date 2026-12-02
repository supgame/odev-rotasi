// Pull the production Part[] values from Avatar.tsx through Vite's SSR module
// loader. This does not start HTTP preview or open a browser.
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { createServer } from 'vite'

const root = resolve(import.meta.dirname, '../..')
const output = resolve(root, 'gelistirme/hayvan_parti/kontrol1')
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
  const [{ layers, sceneOf, sceneParts }, { contactFor, contactParts }, { POSE_JAWS }] = await Promise.all([
    server.ssrLoadModule('/src/avatar/Avatar.tsx'),
    server.ssrLoadModule('/src/avatar/companionContact.ts'),
    server.ssrLoadModule('/src/avatar/poseV2Jaw.ts'),
  ])
  const manifest = JSON.parse(await (await import('node:fs/promises')).readFile(resolve(root, 'public/av/pose/v2/manifest.json'), 'utf8'))
  const cradle = manifest.poses.find((pose) => pose.name === 'cradle')
  const palm = manifest.poses.find((pose) => pose.animal === 'chick' && pose.pose === 'side')
  const garmentIds = Object.keys(cradle.garments)
  const skins = ['skin_light', 'skin_wheat', 'skin_brown', 'skin_tan', 'skin_dark']
  const hairs = ['hair_short', 'hair_straight_long', 'hair_headscarf']
  const records = []
  const jawPath = (head) => {
    const point = ([x, y]) => `${+(((x - 256) * head.scale + 256 + head.dx) * 1.25).toFixed(3)} ${+(((y - 256) * head.scale + 256 + head.dy) * 1.25).toFixed(3)}`
    const jaw = POSE_JAWS.oval
    return `M${point([0, 0])}L${point([512, 0])}L${point([512, 260])}L${[...jaw].reverse().map(point).join('L')}L${point([0, 260])}Z`
  }

  for (const animal of ['cat', 'panda', 'capybara']) {
    for (const clothes of garmentIds) {
      const garment = clothes.replace(/^clothes_/, '')
      const eq = { skin: 'skin_wheat', hair: 'hair_short', hcolor: 'hcolor_dark_brown',
        clothes, ccolor: 'ccolor_gray', pose: 'pose_hug', fshape: 'fshape_oval', ears: 'ears_small',
        eyes: 'eyes_brown', face: 'face_smile', brow: 'brow_expression', nose: 'nose_original', cheek: 'cheek_none' }
      const garmentData = cradle.garments[clothes]
      const scene = sceneParts(animal, eq, 'parti1-kontrol', null, true)
      records.push({ animal, scene: 'hug', garment, skin: 'skin_wheat', hair: 'hair_short',
        mode: scene.mode, parts: scene.kid, stage: scene.kid[0]?.stage ?? null,
        jawClip: jawPath(cradle.head) })
    }

    for (const skin of skins) for (const hair of hairs) {
      const eq = { skin, hair, hcolor: 'hcolor_dark_brown', clothes: 'clothes_tshirt', ccolor: 'ccolor_gray',
        pose: 'pose_hug', fshape: 'fshape_oval', ears: 'ears_small', eyes: 'eyes_brown',
        face: 'face_smile', brow: 'brow_expression', nose: 'nose_original', cheek: 'cheek_none' }
      const scene = sceneParts(animal, eq, `parti1-${animal}-${skin}-${hair}`, null, true)
      records.push({ animal, scene: 'hug-variant', garment: 'tshirt', skin, hair,
        mode: scene.mode, parts: scene.kid, stage: scene.kid[0]?.stage ?? null,
        jawClip: jawPath(cradle.head) })
    }
  }

  const sideAnimals = ['chick', 'rabbit', 'cat', 'panda', 'capybara']
  for (const animal of sideAnimals) for (const skin of skins) for (const hair of hairs) {
    const eq = { skin, hair, hcolor: 'hcolor_dark_brown', clothes: 'clothes_tshirt', ccolor: 'ccolor_gray',
      pose: 'pose_side', fshape: 'fshape_oval', ears: 'ears_small', eyes: 'eyes_brown',
      face: 'face_smile', brow: 'brow_expression', nose: 'nose_original', cheek: 'cheek_none' }
    const seed = `parti1-${animal}-${skin}-${hair}`
    const current = sceneParts(animal, eq, seed, null, true)
    const oldScene = sceneOf(animal, eq, seed, null, true, true, true)
    const oldLayers = layers(eq, seed, undefined, oldScene.cradle, null, oldScene.pilot)
    const oldArt = oldScene.contact ? contactParts(oldScene.contact, oldLayers.skin, oldLayers.garment) : []
    records.push({ animal, scene: 'side', version: 'old', skin, hair, mode: oldScene.contact ? 'contact' : 'yanimda',
      parts: oldLayers.all, contact: oldScene.contact, contactParts: oldArt,
      jawClip: animal === 'chick' && palm ? jawPath(palm.head) : undefined,
      stage: animal === 'chick' ? current.kid[0]?.stage ?? null : null })
    records.push({ animal, scene: 'side', version: 'new', skin, hair, mode: current.mode,
      parts: current.kid, contact: current.contact, grip: current.grip,
      contactSleeve: current.contactSleeve, contactTorso: current.contactTorso,
      jawClip: animal === 'chick' && palm ? jawPath(palm.head) : undefined,
      stage: current.kid[0]?.stage ?? null })
  }

  await writeFile(resolve(output, 'katmanlar.json'), JSON.stringify(records))
  console.log(`Üretim Part[] kaydı: ${records.length} sahne`)
} finally {
  await server.close()
}
