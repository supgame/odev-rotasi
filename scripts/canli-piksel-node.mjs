// Yerel denetim için üretim modülleri ve Canvas uyarlaması.
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join, relative, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'
import react from '@vitejs/plugin-react'
import { rendererVersion } from './canli-piksel-surum.mjs'

export const root = fileURLToPath(new URL('..', import.meta.url))
const canvasPath = process.env.UYUM_CANVAS ?? fileURLToPath(import.meta.resolve('@napi-rs/canvas'))
export const { createCanvas, clearAllCache, loadImage, DOMMatrix, Path2D, Image } = (await import(canvasPath)).default
export const canvas = n => createCanvas(n, n)
const bytes = new Map()
const assetPath = name => join(root, 'public', name.startsWith('/av/') ? name : 'av/' + name)
const read = name => {
  const path = assetPath(name)
  if (!bytes.has(path)) bytes.set(path, readFile(path))
  return bytes.get(path)
}
export async function assetDigest() {
  const hash = createHash('sha256')
  for (const key of [...bytes.keys()].sort()) {
    const data = await bytes.get(key)
    hash.update(relative(root, key)).update('\0')
    hash.update(createHash('sha256').update(data).digest())
  }
  return { files: bytes.size, sha256: hash.digest('hex') }
}

const images = new Map()
export function asset(name) {
  if (!images.has(name)) {
    images.set(name, read(name).then(loadImage))
    if (images.size > (process.env.UYUM_AUDIT_MEMORY ? 80 : 160)) images.delete(images.keys().next().value)
  }
  return images.get(name)
}

globalThis.document = { createElement: () => canvas(1) }
Object.assign(globalThis, { DOMMatrix, Path2D })

// Tuvalin gerçekten aynı girdisini önbellekle. Çizim işlevi özgün üretim kodu,
// yerel dönüşüm ve tuvale yazım özgün draw çağrısında aynen çalışır.
const nativeIds = new WeakMap()
let id = 0
globalThis.canliAuditImageId = image => {
  if (!image) return 0
  if (!nativeIds.has(image)) nativeIds.set(image, ++id)
  return nativeIds.get(image)
}
const memo = { tint: new Map(), surface: new Map(), shade: new Map() }
globalThis.canliAuditRaster = (pass, values, render) => {
  const key = JSON.stringify(values)
  const map = memo[pass]
  if (!map.has(key)) {
    map.set(key, render())
    if (map.size > (process.env.UYUM_AUDIT_MEMORY ? (pass === 'shade' ? 12 : 64) : (pass === 'shade' ? 48 : 196))) map.delete(map.keys().next().value)
  }
  return map.get(key)
}
globalThis.Image = class extends Image {
  set src(name) {
    read(name).then(
      data => { super.src = data },
      error => this.onerror(error),
    )
  }
}

const [bundle] = await build({
  root, configFile: false, envFile: false, mode: 'test', logLevel: 'error',
  plugins: [
    react(),
    {
      name: 'canli-piksel-denetim',
      resolveId(id) {
        if (id.endsWith('canli-piksel-entry')) return '\0canli-piksel-entry'
        if (id.endsWith('.css')) return '\0canli-piksel-css'
      },
      load(id) {
        if (id === '\0canli-piksel-css') return ''
        if (id === '\0canli-piksel-entry') return [
          "export { Avatar, sceneOf, layers, currentId, availablePoses, kidBoxFor, fitEncounter, HeldPerch, SIDE_PETS, BULKY_PETS } from '/src/avatar/Avatar.tsx'",
          "export { SIDE_HEAD_CLIP } from '/src/avatar/sideHeadClip.ts'",
          "export { BondGesture } from '/src/avatar/BondGesture.tsx'",
          "export { Propeller } from '/src/avatar/motion/ArtLayer.tsx'",
          "export { rotorBase } from '/src/avatar/motion/surface.ts'",
          "export { regionKey, getRegions, hatBox } from '/src/avatar/motion/regions.ts'",
          "export { FabricMotif } from '/src/avatar/motion/FabricMotif.tsx'",
          "export { FabricArt } from '/src/avatar/motion/FabricArt.tsx'",
          "export { HatArt } from '/src/avatar/motion/HatArt.tsx'",
          "export { FABRICS } from '/src/avatar/motion/fabrics.ts'",
          "export { draw } from '/src/avatar/render.ts'",
          "export { ITEMS, MANIFEST, SPECIES, fx } from '/src/avatar/catalog.ts'",
          "export { sportOf } from '/src/avatar/goal.ts'",
          "export { WILD } from '/src/avatar/wild.ts'",
          "export { COMPANION_ACTIONS, contactParts, placedContact } from '/src/avatar/companionContact.ts'",
          "export { heldPetFrames, heldPetPlacement, heldStringPath } from '/src/avatar/held.ts'",
          "export { BOND_LOOK_X } from '/src/avatar/bond.ts'",
        ].join('\n')
      },
      transform(code, id) {
        if (id.endsWith('/src/avatar/Avatar.tsx')) {
          return code + '\nexport { kidBoxFor, fitEncounter, HeldPerch, SIDE_PETS, BULKY_PETS }\n'
        }
        if (id.endsWith('/src/avatar/render.ts') && !process.env.UYUM_NO_RASTER_CACHE) {
          return code.replace('function tinted(', 'function tintedActual(')
            .replace('function shadeLayer(', 'function shadeLayerActual(') + `
function tinted(im, mask, part, n) {
  return globalThis.canliAuditRaster('tint', [
    globalThis.canliAuditImageId(im), globalThis.canliAuditImageId(mask),
    part.src, part.color, part.ref, part.metallic, part.iris, n,
  ], () => tintedActual(im, mask, part, n))
}
function shadeLayer(shade, hat, on, box, n) {
  return globalThis.canliAuditRaster('shade', [
    shade, globalThis.canliAuditImageId(hat), box, n,
    on.map(o => [o.at, globalThis.canliAuditImageId(o.im),
      o.cuts.map(c => [c.cut, globalThis.canliAuditImageId(c.im)])]),
  ], () => shadeLayerActual(shade, hat, on, box, n))
}
`
        }
        if (id.endsWith('/src/avatar/motion/surface.ts') && !process.env.UYUM_NO_RASTER_CACHE) {
          return code.replace('export function surfaceLayer(', 'function surfaceLayerActual(') + `
export function surfaceLayer(im, mk, part, n) {
  return globalThis.canliAuditRaster('surface', [
    globalThis.canliAuditImageId(im), globalThis.canliAuditImageId(mk), part.src, isHat(part), n,
  ], () => surfaceLayerActual(im, mk, part, n))
}
`
        }
        if (id.endsWith('/src/avatar/motion/ArtLayer.tsx')) return code + '\nexport { Propeller }\n'
      },
    },
  ],
  build: {
    write: false, minify: false,
    lib: { entry: 'canli-piksel-entry', formats: ['es'] },
    rolldownOptions: {
      external: /^react(?:\/|$)/,
      output: { codeSplitting: false, paths: id => import.meta.resolve(id) },
    },
  },
})

const entry = bundle.output.find(item => item.type === 'chunk').code
const canvasVersion = JSON.parse(await readFile(join(dirname(canvasPath), 'package.json'), 'utf8')).version
export const bundleHash = await rendererVersion(root, entry, canvasVersion)
export const A = await import('data:text/javascript;base64,' + Buffer.from(entry).toString('base64'))
