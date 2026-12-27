import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { createCanvas } from '@napi-rs/canvas'
import { atPhase, nod, paintReactionLayer, palmPivot, reactionLayers, reactionSamples, touchShadow, turn } from './nakis-tepki.mjs'

function close(actual, reference) {
  assert(Math.abs(actual - reference) < 1e-7, `${actual} ≠ ${reference}`)
}

test('civciv 720 ms boyunca alt ortadan ölçeklenen gerçek menteşede döner', () => {
  assert.equal(nod.duration, 720)
  assert.equal(atPhase(nod, 0).angle, 0)
  assert.equal(atPhase(nod, .35).angle, -5)
  assert.equal(atPhase(nod, .58).angle, -5)
  assert.equal(atPhase(nod, .76).angle, 1)
  assert.equal(atPhase(nod, 1).angle, 0)
  close(atPhase(nod, .35 / 4).angle, -5 * .129161931)
  const pivot = [414.146, 337.556]
  assert.deepEqual(palmPivot(pivot), pivot.map(value => value / 512))
  assert.deepEqual(palmPivot(pivot, .5), [(256 + pivot[0]) / 1024, (512 + pivot[1]) / 1024])
  assert.equal(reactionSamples.palm.at(-1).angle, 0)
})

test('kitabın dönüşü oran ile alfayı ayrı aralıklarda değerlendirir', () => {
  assert.equal(turn.duration, 940)
  assert.deepEqual(atPhase(turn, 0), { angle: 0, scaleX: 1, scaleY: .18, opacity: 0 })
  assert.deepEqual(atPhase(turn, .48), { angle: 0, scaleX: .12, scaleY: 1, opacity: 1 })
  close(atPhase(turn, .60).scaleX, -.305)
  close(atPhase(turn, .60).scaleY, .835)
  close(atPhase(turn, .08).opacity, .5)
  close(atPhase(turn, .825).opacity, .5)
  assert.equal(atPhase(turn, .93).opacity, 0)
  assert.equal(atPhase(turn, 1).opacity, 0)
  const crossing = reactionSamples.book.find(frame => frame.kind === 'yaprak kenarı')
  close(crossing.ms, 510.102573)
  close(crossing.scaleX, 0)
  assert.equal(crossing.opacity, 1)
  assert.deepEqual(reactionSamples.book.at(-1),
    { kind: 'azaltılmış hareket', angle: 0, scaleX: -.88, scaleY: 1, opacity: 1 })
})

const src = relative => readFileSync(new URL('../src/avatar/' + relative, import.meta.url), 'utf8')
test('katman ve dönüşüm merkezi üretimde aynı öğelere bağlanır', () => {
  const avatar = src('Avatar.tsx')
  const pilot = avatar.slice(avatar.indexOf('<div className="av-stage av-v2"'), avatar.indexOf(') : cradle ? ('))
  assert.match(pilot, /\{art\}[\s\S]*uriPilotReactionDetail[\s\S]*av-v2-\$\{pilot\.reaction\.type\}[\s\S]*transformOrigin: `\$\{pivot\[0\] \/ 512 \* 100\}% \$\{pivot\[1\] \/ 512 \* 100\}%`[\s\S]*<img src=\{uriPilotFront\}/)
  assert.match(avatar, /const k = L\.pilot\?\.stage \?\? 1[\s\S]*256 \+ \(x - 256\) \* k[\s\S]*512 - \(512 - y\) \* k[\s\S]*\[sx\(pilot\.reaction\.pivot\[0\]\), sy\(pilot\.reaction\.pivot\[1\]\)\]/)
  const held = src('HeldScene.tsx')
  assert.match(held, /const pivot = art\.pivot \?\? \[0\.5, 0\.5\][\s\S]*--held-pivot-x[\s\S]*\$\{pivot\[0\] \* 100\}%[\s\S]*--held-pivot-y[\s\S]*\$\{pivot\[1\] \* 100\}%/)
  assert.match(held, /className="av-held-object" src=\{ASSETS \+ art\.item\}[\s\S]*playing && art\.page && <img className="av-book-leaf" src=\{ASSETS \+ art\.page\}[\s\S]*<img className="av-held-front" src=\{front\}/)
  assert.match(held, /av-held-touch" style=\{masked\(front\)\}/)
})

test('gerçek ön katman sırasını kullanır ve eksik ele sessizce geçmez', () => {
  const box = [0, 0, 1, 1]
  const head = { parts: [{ src: 'detail', stage: .9 }], box }
  const other = { parts: [{ src: 'other-detail', stage: .9 }], box }
  const hand = { parts: [{ src: 'hand', stage: .9 }], box }
  const palm = { fore: [head, { parts: [], box }, hand], updates: [{ index: 0, choices: [other] }], content: [{ stage: .9 }] }
  const choice = { pilot: { reaction: { type: 'nod', pivot: [400, 341] } } }
  const [moving, fixed] = reactionLayers('palm', palm, choice)
  assert.equal(moving.parts, other.parts)
  assert.equal(moving.rest, head)
  assert.deepEqual(moving.pivot, palmPivot([400, 341], .9))
  assert.equal(fixed, hand)
  assert.throws(() => reactionLayers('palm', { ...palm, fore: [head, { parts: [], box }, { parts: [], box }] }, choice), /ön el/)
  const book = { src: 'cover', box }
  const page = { src: 'page', box }
  const bookScene = { fore: [book, hand], updates: [{ index: 1, insert: [page] }] }
  const bookChoice = { item: 'book', held: { item: 'cover', page: 'page', pivot: [.49, .73], touch: [[250, 375, 4, 5, .19]] } }
  assert.deepEqual(reactionLayers('book', bookScene, bookChoice).map(layer => layer.src ?? layer.parts[0].src),
    ['cover', 'page', 'hand', 'hand'])
  assert.throws(() => reactionLayers('book', { ...bookScene, updates: [{ index: 2, insert: [page] }] }, bookChoice), /ön el/)
})

test('çevrilen yarı saydam yaprak sabit elin altına çizilir', () => {
  const size = 32
  const canvas = createCanvas(size, size)
  const canvasOf = (color, rect) => {
    const image = createCanvas(size, size)
    const ctx = image.getContext('2d')
    ctx.fillStyle = color
    ctx.fillRect(...rect)
    return image
  }
  const page = canvasOf('#ff0000', [19, 11, 7, 8])
  const hand = canvasOf('#0000ff', [10, 10, 2, 12])
  const layer = { box: [0, 0, 1, 1], pivot: [.5, .5] }
  const ctx = canvas.getContext('2d')
  const pixel = (x, y) => [...ctx.getImageData(x, y, 1, 1).data]
  paintReactionLayer(ctx, page, layer, size, { angle: 0, scaleX: -1, scaleY: 1, opacity: .5 })
  assert.deepEqual(pixel(8, 14), [255, 0, 0, 128])
  assert.deepEqual(pixel(22, 14), [0, 0, 0, 0])
  paintReactionLayer(ctx, hand, layer, size)
  assert.deepEqual(pixel(10, 14), [0, 0, 255, 255])
  assert.deepEqual(pixel(8, 14), [255, 0, 0, 128])

  ctx.clearRect(0, 0, size, size)
  const dot = canvasOf('#ff0000', [20, 14, 2, 2])
  paintReactionLayer(ctx, dot, layer, size, { angle: 90, scaleX: 1, scaleY: 1, opacity: 1 })
  assert.deepEqual(pixel(16, 20), [255, 0, 0, 255])
  assert.deepEqual(pixel(20, 14), [0, 0, 0, 0])

  const shade = touchShadow(hand, [[160, 224, 60, 60, .2]], size, createCanvas)
  const shadeCtx = shade.getContext('2d')
  assert(shadeCtx.getImageData(10, 14, 1, 1).data[3] > 0)
  assert.equal(shadeCtx.getImageData(8, 14, 1, 1).data[3], 0)
})
