import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'
import { stillArt } from './canli-piksel-stil.mjs'

const canvasPath = process.env.UYUM_CANVAS ?? '@napi-rs/canvas'
let server, HatArt, ITEMS
before(async () => {
  server = await createServer({
    configFile: false, envFile: false, appType: 'custom', logLevel: 'error',
    server: { middlewareMode: true, ws: false, watch: null },
  })
  ;({ HatArt } = await server.ssrLoadModule('/src/avatar/motion/HatArt.tsx'))
  ;({ ITEMS } = await server.ssrLoadModule('/src/avatar/catalog.ts'))
})
after(async () => { await server?.close() })

const hat = (id, pulse = 0) => renderToStaticMarkup(createElement(HatArt, { id, pulse }))

test('üretim şapkalarında durağan CSS görünümü, sınıf dışındaki SVG’de özgün metin kullanılır', () => {
  const wizard = stillArt(hat('hat_wizard_purple', 1))
  assert.match(wizard, /data-hat-motion="gleam" style="[^"]*opacity:\.28;animation:none"/)
  assert.match(wizard, /data-hat-motion="tap" style="opacity:0;animation:none"/)
  const flash = stillArt(hat('hat_wizard_purple', 1), true)
  assert.match(flash, /<path transform="scale\(1\.18\)"[^>]*data-hat-motion="tap" style="opacity:1;animation:none"/)
  assert.equal(flash.match(/scale\(1\.18\)/g)?.length, 1)
  assert.equal(stillArt(wizard), wizard)

  const outside = '<svg class="fabric-art"><path data-hat-motion="gleam"/></svg>'
  assert.equal(stillArt(outside), outside)
  assert.equal(stillArt(''), '')

  const hats = ITEMS.filter(item => item.slot === 'hat')
  assert.equal(hats.length, 60)
  for (const { id } of hats) {
    const source = hat(id, 1)
    const svg = stillArt(source)
    assert.ok(svg.includes('animation:none'), id)
    assert.doesNotMatch(svg, /pathLength=/, id)
    assert.equal(stillArt(svg), svg, id)
  }
  assert.throws(() => stillArt('<svg class="hat-art"><path data-hat-motion="unknown"/></svg>'),
    /CSS kuralı bulunamadı/)
})

test('dikişin CSS dizesi, alt yolların toplam uzunluğu ile ölçeklenir', () => {
  const stitch = '<svg class="hat-art"><path d="M10 10H30M60 10H80" pathLength="100" data-hat-motion="stitch"/></svg>'
  assert.match(stillArt(stitch), /stroke-dasharray:6\.000000 34\.000000;opacity:\.4;animation:none/)
  const cap = stillArt(hat('hat_cap_red'))
  assert.match(cap, /data-hat-motion="stitch" style="[^"]*stroke-dasharray:3\.7\d+ 21\.4\d+;opacity:\.4/)
})

test('SVG rasterında sihirbaz parıltısı solar ve dikiş doğru yerde kesilir', async () => {
  const { createCanvas, loadImage } = (await import(canvasPath)).default
  async function raster(svg, width, height) {
    const ctx = createCanvas(width, height).getContext('2d')
    const xml = svg.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ')
    ctx.drawImage(await loadImage(Buffer.from(xml)), 0, 0, width, height)
    return (x, y) => ctx.getImageData(x, y, 1, 1).data[3]
  }
  const wizard = hat('hat_wizard_purple')
  const [before, after] = await Promise.all([raster(wizard, 512, 512), raster(stillArt(wizard), 512, 512)])
  assert.equal(before(256, 114), 255)
  assert.equal(after(256, 114), 71)

  const cap = await raster(stillArt(hat('hat_cap_red')), 512, 512)
  assert.equal(cap(209, 122), 151)
  assert.equal(cap(214, 122), 82)

  const stitch = '<svg class="hat-art" width="100" height="20"><path d="M10 10H30M60 10H80" pathLength="100" data-hat-motion="stitch" fill="none" stroke="red" stroke-width="4"/></svg>'
  const [unscaled, scaled] = await Promise.all([
    raster(stitch.replace('/>', ' opacity=".4" stroke-dasharray="15 85"/>'), 100, 20),
    raster(stillArt(stitch), 100, 20),
  ])
  for (const x of [12, 62]) assert.equal(scaled(x, 10), 102)
  for (const x of [17, 67]) {
    assert.equal(unscaled(x, 10), 102)
    assert.equal(scaled(x, 10), 0)
  }
})
