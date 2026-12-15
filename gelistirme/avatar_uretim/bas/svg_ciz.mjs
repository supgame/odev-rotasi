// SVG -> 512x512 PNG (yerel @napi-rs/canvas). Kullanım: node svg_ciz.mjs <canvas-modül-klasörü> <çıkış-klasörü> a.svg b.svg ...
import { createRequire } from 'node:module'
import { readFileSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
const [mods, out, ...files] = process.argv.slice(2)
const { createCanvas, loadImage } = createRequire(join(mods, 'x.js'))('@napi-rs/canvas')
for (const f of files) {
  const img = await loadImage(readFileSync(f))
  const c = createCanvas(512, 512)
  c.getContext('2d').drawImage(img, 0, 0, 512, 512)
  writeFileSync(join(out, basename(f, '.svg') + '.png'), c.toBuffer('image/png'))
}
