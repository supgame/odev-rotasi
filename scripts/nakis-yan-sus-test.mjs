import assert from 'node:assert/strict'
import test from 'node:test'
import { Children, cloneElement, createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { A, createCanvas, loadImage } from './canli-piksel-node.mjs'
import { fabricAccentBits } from '../src/avatar/motion/accents.ts'
import { drawFore, place, projected, scene, sceneClip, sceneSelection } from './canli-piksel-sahne.mjs'
import { motif } from './canli-piksel-raster.mjs'

const width = 560
const height = 380
const anchor = (x, y, w, h) => ({ x, y, w, h })
const observed = [
  [12937, anchor(90.3, 62.0866, 37.828, 40.4236), null],
  [12944, anchor(92, 85.5, 32.16, 34.72), [91.5, 50.5]],
  [12947, anchor(90.40, 88.15, 32.16, 34.40), [91.5, 50.5]],
  [12948, anchor(89.89, 88.15, 31.98, 34.40), [91.5, 50.5]],
  [12949, anchor(90.25, 60.52, 37.93, 40.89), null],
  [12956, anchor(86.56, 99.03, 31.46, 33.65), [99, 58]],
  [12957, anchor(91.51, 84.91, 32.69, 35.14), [91.5, 50.5]],
]

async function raster(svg, children, pose = {}) {
  const source = cloneElement(svg, { xmlns: 'http://www.w3.org/2000/svg', width, height }, children)
  const markup = renderToStaticMarkup(source).replace(/class="(fa-[\w-]+)"/g, (match, name) =>
    pose[name] ? `transform="${pose[name]}"` : match)
  const image = await loadImage(Buffer.from(markup))
  const ctx = createCanvas(width, height).getContext('2d')
  ctx.drawImage(image, 0, 0)
  return ctx.getImageData(0, 0, width, height).data
}

async function sceneMask(eq) {
  const choice = sceneSelection(eq)
  const s = scene(eq, choice)
  const parts = s.splitBase ? s.alternate : s.content
  const bottom = choice.pilot || choice.cradle ? 1 : Math.min(1, ((choice.p ? .98 : .945) - s.box[1]) / s.box[3])
  const key = A.regionKey(parts, !!eq.hat, true, 320, bottom, s.occlusion, s.roundedFrame)
  const { cloth } = await A.getRegions(key)
  assert(Number.isInteger(cloth.anchor.accents), JSON.stringify(eq))
  const context = createCanvas(width, height).getContext('2d')
  context.drawImage(await loadImage(cloth.image),
    cloth.x * 320, cloth.y * 320, cloth.w * 320, cloth.h * 320, 0, 0, width, height)
  return { box: cloth.anchor, mask: context.getImageData(0, 0, width, height).data }
}

function maskedInk(pixels, mask, hex) {
  const [r, g, b] = shade(hex)
  let ink = 0
  let lost = 0
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i] !== r || pixels[i + 1] !== g || pixels[i + 2] !== b || pixels[i + 3] !== 255) continue
    ink++
    if (mask[i + 3] < 249) lost++
  }
  return { ink, lost }
}

function shade(hex) {
  return hex.match(/../g).map(value => Number.parseInt(value, 16))
}

function countInk(pixels, hex, [left, top, right, bottom] = [0, 0, 280, 190]) {
  const [r, g, b] = shade(hex)
  let count = 0
  for (let y = Math.ceil(2 * top); y < 2 * bottom; y++) {
    for (let x = Math.ceil(2 * left); x < 2 * right; x++) {
      const i = 4 * (y * width + x)
      if (pixels[i] === r && pixels[i + 1] === g && pixels[i + 2] === b && pixels[i + 3] === 255) count++
    }
  }
  return count
}

function scenery(id, anchor, pulse = 0) {
  const svg = A.FabricArt({ id, anchor, pulse })
  const layers = Children.toArray(svg.props.children)
  return { svg, motif: layers.at(-1), side: layers.slice(0, -1) }
}

async function physicalFabric(eq, makeArtwork) {
  const size = 260
  const choice = sceneSelection(eq)
  const s = scene(eq, choice)
  const parts = s.splitBase ? s.alternate : s.content
  const bottom = choice.pilot || choice.cradle ? 1 : Math.min(1, ((choice.p ? .98 : .945) - s.box[1]) / s.box[3])
  const key = A.regionKey(parts, !!eq.hat, true, 320, bottom, s.occlusion, s.roundedFrame)
  const area = (await A.getRegions(key)).cloth
  assert(area, JSON.stringify(eq))
  const artwork = await makeArtwork(area)
  const [x, y, w, h] = s.box
  const box = [x + area.x * w, y + area.y * h, area.w * w, area.h * h]
  const plane = () => {
    const [canvas, ctx] = projected(size, s.outer)
    return { canvas, ctx }
  }
  const pixels = ({ canvas }) => canvas.getContext('2d').getImageData(0, 0, size, size).data
  const raw = plane()
  place(raw.ctx, artwork, box, size)
  const cloth = plane()
  place(cloth.ctx, await loadImage(area.image), s.box, size)
  const foreground = plane()
  await drawFore(foreground.ctx, s.fore, size)
  const frame = sceneClip(s, size).getContext('2d').getImageData(0, 0, size, size).data
  return { raw: pixels(raw), cloth: pixels(cloth), foreground: pixels(foreground), frame, area }
}

function visibleColorMass({ raw, cloth, foreground, frame }, hex) {
  const [r, g, b] = shade(hex)
  let source = 0
  let visible = 0
  for (let i = 0; i < raw.length; i += 4) {
    if (raw[i] !== r || raw[i + 1] !== g || raw[i + 2] !== b || raw[i + 3] === 0) continue
    source++
    const onCloth = raw[i + 3] * cloth[i + 3] * (255 - foreground[i + 3]) / 65025
    if (onCloth >= 127.5 && frame[i + 3] >= 128) visible++
  }
  return { source, visible }
}

async function renderedSvg(element) {
  const svg = cloneElement(element, { xmlns: 'http://www.w3.org/2000/svg', width: 280, height: 190 })
  return loadImage(Buffer.from(renderToStaticMarkup(svg)))
}

function protectedArea({ x, y, w, h }) {
  return [x - w / 2 - 3.5, y - h / 2 - 3.5, x + w / 2 + 3.5, y + h / 2 + 3.5]
}

test('elbise, ölçülen kucak yerleşimlerinde yalnız çakışan çiçek ve sapı değiştirir', async () => {
  const id = 'clothes_dress'
  for (const [row, box, flower] of observed) {
    const { svg, side, motif } = scenery(id, box, 1)
    const pixels = await raster(svg, side)
    const complete = await raster(svg, svg.props.children)
    const yellow = countInk(pixels, 'ffe29d')
    assert.equal(yellow > 0, !!flower, String(row))
    if (flower) {
      const [x, y] = flower
      assert(countInk(complete, 'ffdb73', [x - 2, y - 2, x + 2, y + 2]) > 0, String(row))
      assert(countInk(pixels, '436758', [x + 7, y + 8, x + 15, y + 16]) > 0, String(row))
    } else {
      assert(countInk(complete, 'a9d186', [72, 89, 99, 117]) > 0, String(row))
    }
    assert.equal(countInk(pixels, '436758', [70, 116, 77, 123]), 0, String(row))
    assert(countInk(pixels, 'd4bafb') > 0, String(row))
    assert(countInk(pixels, 'ffd099') > 0, String(row))
    for (const color of ['ffe29d', '436758', 'a9d186']) {
      assert.equal(countInk(pixels, color, protectedArea(box)), 0, `${row}: ${color}`)
    }
    assert.equal(motif.props.tap, 'fa-tap-odd')
    const expected = createElement(A.FabricMotif, { id, anchor: box, tap: 'fa-tap-odd' })
    assert.deepEqual(await raster(svg, motif), await raster(svg, expected), String(row))
  }
})

test('tam dal güvenli konumda kalır ve yer yoksa dalın hiçbir parçası kalmaz', async () => {
  const id = 'clothes_dress'
  const far = scenery(id, anchor(242, 151, 25, 28))
  const farInk = await raster(far.svg, far.side)
  assert(countInk(farInk, 'ffdb73', [97, 56, 101, 60]) > 0)
  assert(countInk(farInk, '436758', [71, 116, 77, 123]) > 0)

  const close = scenery(id, anchor(88, 83, 70, 110))
  const closeInk = await raster(close.svg, close.side)
  assert.equal(countInk(closeInk, 'ffe29d'), 0)
  assert.equal(countInk(closeInk, 'a9d186', [65, 38, 115, 128]), 0)
  assert.equal(countInk(closeInk, '436758', [65, 38, 115, 128]), 0)
  assert(countInk(closeInk, 'd4bafb') > 0)

  const noMotif = A.FabricArt({ id, pulse: 0, anchor: anchor(90, 60, 0, 35) })
  assert.doesNotMatch(renderToStaticMarkup(noMotif), /class="fabric-motif"/)
  assert(countInk(await raster(noMotif, noMotif.props.children), 'ffe29d') > 0)
})

test('taş ve küçük papatya varsayılan rozetten ayrılır, yakın yan simge kaldırılır', async () => {
  const cases = [
    ['clothes_princess', 'bfe4ef', [168, 43, 210, 78], anchor(191, 61, 46, 42)],
    // Durgun kar tanesi bu kutunun dışında, dönüşlü 7 birimlik iniş kutunun içinde.
    ['clothes_winter_coat', 'ebfeff', [50, 36, 96, 76], anchor(72, 82, 40, 34)],
    ['clothes_daisy', 'fff4c8', [184, 52, 230, 84], anchor(207, 62, 40, 43)],
  ]
  for (const [id, color, area, closeAnchor] of cases) {
    const open = scenery(id)
    const openInk = await raster(open.svg, open.side)
    assert(countInk(openInk, color, area) > 0, id)
    const close = scenery(id, closeAnchor)
    const closeInk = await raster(close.svg, close.side)
    assert.equal(countInk(closeInk, color, area), 0, id)
  }
})

test('köpekli kristal ve kısa saçlı elbise, gerçek kumaşta kesik yan süs bırakmaz', async () => {
  const samples = [
    [{ clothes: 'clothes_princess', hair: 'hair_curly_long', pet: 'pet_dog', pose: 'pose_hug' }, 'bfe4ef'],
    [{ clothes: 'clothes_dress', hair: 'hair_bob' }, 'ffe29d'],
  ]
  for (const [eq, color] of samples) {
    const { box, mask } = await sceneMask(eq)
    const { accents, ...before } = box
    const old = scenery(eq.clothes, before)
    const unsafe = maskedInk(await raster(old.svg, old.side), mask, color)
    assert(unsafe.lost > 0, `${eq.clothes}: regresyon girdisi`)
    const art = scenery(eq.clothes, box)
    for (const pose of [
      {},
      { 'fa-blossom': 'translate(.313 -.2) rotate(-9) scale(.78) translate(-.313 .2)' },
      { 'fa-blossom': 'translate(.313 -.2) rotate(6) scale(1.08) translate(-.313 .2)' },
    ]) {
      const newInk = maskedInk(await raster(art.svg, art.side, pose), mask, color)
      assert.equal(newInk.lost, 0, `${eq.clothes}: ${JSON.stringify(pose)}`)
    }
    assert(Number.isInteger(accents))
    assert.equal(renderToStaticMarkup(art.motif), renderToStaticMarkup(old.motif))
  }
})

test('260 px gerçek sahnede pervaneli kapibaranın sarı dalı ve bob elbisenin pembe ana çiçeği bütünüyle görünür', async () => {
  const cases = [
    {
      row: 12956,
      eq: { clothes: 'clothes_dress', hair: 'hair_short', pet: 'pet_capybara', pose: 'pose_hug', hat: 'hat_propeller' },
      color: 'ffe29d',
      art: async area => {
        const full = A.FabricArt({ id: 'clothes_dress', anchor: area.anchor, pulse: 1 })
        const layers = Children.toArray(full.props.children)
        // Ölçülen sarı dal ana nakıştan bağımsız, gerçek yan süs katmanıdır.
        return renderedSvg(cloneElement(full, {}, layers.slice(0, -1)))
      },
    },
    ...[
      [30002, undefined],
      [30003, 'hat_tophat'],
    ].map(([row, hat]) => ({
      row,
      eq: { clothes: 'clothes_dress', hair: 'hair_bob', ...(hat ? { hat } : {}) },
      color: 'f7a8cb',
      // Yalnız kumaşın ana motifini say. Kesikli dikişler yan katmanda
      // bulunduğundan bunlar tek başına bu regresyonu geçiremez.
      art: area => motif(area, 'clothes_dress'),
    })),
  ]
  for (const sample of cases) {
    const measured = await physicalFabric(sample.eq, sample.art)
    if (sample.row !== 12956) assert.equal(measured.area.anchor.accents, 0, `${sample.row}: sade yakaya yan figür eklendi`)
    const ink = visibleColorMass(measured, sample.color)
    assert(ink.source > 0, `${sample.row}: beklenen renk kaynakta yok`)
    assert.equal(ink.visible, ink.source,
      `${sample.row}: 260 px kumaş/ön katman/kadraj ölçümü ${JSON.stringify(ink)}`)
  }
})

test('kapibara çenesinde görünen beş sarı çiçek, hareket uçlarında kumaşa sığar', async () => {
  const cases = observed.filter(([, , flower]) => flower)
  const hats = ['hat_wizard_purple', 'hat_party_blue', 'hat_chef', 'hat_propeller', 'hat_unicorn']
  assert.equal(cases.length, hats.length)
  for (const [i, [row]] of cases.entries()) {
    const eq = { clothes: 'clothes_dress', hair: 'hair_short', pet: 'pet_capybara', pose: 'pose_hug', hat: hats[i] }
    const { box, mask } = await sceneMask(eq)
    const art = scenery(eq.clothes, box)
    for (const transform of ['rotate(-9) scale(.78)', 'rotate(6) scale(1.08)']) {
      const pose = { 'fa-blossom': `translate(.313 -.2) ${transform} translate(-.313 .2)` }
      const { ink, lost } = maskedInk(await raster(art.svg, art.side, pose), mask, 'ffe29d')
      assert(ink > 0, String(row))
      assert.equal(lost, 0, String(row))
    }
  }
})

test('Avucumda ve kucak dosyalarındaki tireli adlar aynı süs kurallarını alır', async () => {
  const names = ['winter_coat', 'knit_sweater', 'plaid_shirt']
  const matte = new Uint8ClampedArray(280 * 280 * 4).fill(255)
  const bounds = [0, 0, 280, 190]
  const box = anchor(0, 0, 0, 0)
  for (const name of names) {
    const ordinary = fabricAccentBits(`clothes/${name}.webp`, box, matte, 280, bounds, 190)
    assert(ordinary > 0, name)
    for (const pose of ['palm', 'cradle']) {
      const src = `pose/v2/${pose}-${name.replaceAll('_', '-')}-body.webp`
      assert.equal(fabricAccentBits(src, box, matte, 280, bounds, 190), ordinary, src)
    }
    await sceneMask({ clothes: 'clothes_' + name, hair: 'hair_short', pet: 'pet_chick', pose: 'pose_side' })
  }
})
