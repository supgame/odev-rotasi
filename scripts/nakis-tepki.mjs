// Nakış denetiminin iki etkileşimli ön katmanı. Zaman ve dönüşüm değerleri üretim CSS'inden okunur.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const source = name => readFileSync(new URL('../src/avatar/' + name, import.meta.url), 'utf8')
const css = name => source(name).replace(/\/\*[\s\S]*?\*\//g, '')
const poseCss = css('poseV2.css')
const heldCss = css('heldScene.css')
const escape = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const rule = (input, selector) => {
  const body = input.match(new RegExp('(?:^|[}\\n])\\s*' + escape(selector) + '\\s*\\{([^{}]*)\\}'))?.[1]
  assert(body !== undefined, 'Üretim CSS kuralı bulunamadı: ' + selector)
  return Object.fromEntries(body.split(';').filter(entry => entry.trim()).map(entry => {
    const [name, value] = entry.split(':').map(part => part.trim())
    return [name, value]
  }))
}

const identity = { angle: 0, scaleX: 1, scaleY: 1, opacity: 1 }
function transform(value) {
  const fields = {}
  let rest = value
  for (const [part, operation, number, unit] of value.matchAll(/(rotate|scaleX|scaleY)\(([+-]?(?:\d+(?:\.\d+)?|\.\d+))(deg)?\)/g)) {
    assert(operation === 'rotate' ? unit === 'deg' || Number(number) === 0 : !unit, value)
    const key = operation === 'rotate' ? 'angle' : operation
    assert(!Object.hasOwn(fields, key), value)
    fields[key] = Number(number)
    rest = rest.replace(part, '')
  }
  assert.equal(rest.trim(), '', 'Desteklenmeyen katman dönüşümü: ' + value)
  assert(fields.angle === undefined || Object.keys(fields).length === 1, value)
  return { angle: 0, scaleX: 1, scaleY: 1, ...fields }
}

function timeline(input, selector, expectedName) {
  const [name, duration, easing, fill, ...rest] = rule(input, selector).animation.split(/\s+/)
  assert.equal(name, expectedName)
  assert(/^\d+ms$/.test(duration) && easing === 'ease-in-out' && fill === 'both' && !rest.length, selector)
  const block = input.match(new RegExp('@keyframes\\s+' + name + '\\s*\\{((?:[^{}]|\\{[^{}]*\\})*)\\}'))?.[1]
  assert(block, '@keyframes ' + name)
  // CSS aynı yüzdeye ait ayrı bildirimleri birleştirir. Opaklık ve
  // dönüşüm, sıradaki kendi anahtar karelerine kadar ayrı ayrı ilerler.
  const keys = new Map([[0, {}], [1, {}]])
  for (const [, selectors, body] of block.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const properties = body.split(';').filter(entry => entry.trim()).map(entry => entry.split(':').map(part => part.trim()))
    for (const offset of selectors.split(',').map(part => part.trim())) {
      assert(/^\d+(\.\d+)?%$/.test(offset), offset)
      const phase = Number.parseFloat(offset) / 100
      assert(phase >= 0 && phase <= 1, offset)
      const entry = keys.get(phase) ?? {}
      for (const [key, value] of properties) {
        assert(key === 'transform' || (key === 'opacity' && Number(value) >= 0 && Number(value) <= 1), key)
        entry[key] = key === 'transform' ? transform(value) : Number(value)
      }
      keys.set(phase, entry)
    }
  }
  const property = (name, fallback) => [...keys].sort(([a], [b]) => a - b)
    .filter(([phase, values]) => phase === 0 || phase === 1 || values[name] !== undefined)
    .map(([phase, values]) => [phase, values[name] ?? fallback])
  return { name, duration: Number.parseInt(duration), transform: property('transform', transform('')), opacity: property('opacity', 1) }
}

export const nod = timeline(poseCss, '.av-v2-nod', 'av-v2-nod')
export const turn = timeline(heldCss, '.av-held.av-held-playing.av-held-book .av-book-leaf', 'held-book-turn')

function ease(phase) {
  if (phase === 0 || phase === 1) return phase
  const cubic = (a, b, t) => 3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t ** 2 * b + t ** 3
  let left = 0
  let right = 1
  for (let step = 0; step < 32; step++) {
    const mid = (left + right) / 2
    if (cubic(.42, .58, mid) < phase) left = mid
    else right = mid
  }
  return cubic(0, 1, (left + right) / 2)
}

function interpolate(keys, phase) {
  const right = Math.max(1, keys.findIndex(([offset]) => offset >= phase))
  const [start, first] = keys[right - 1]
  const [end, last] = keys[right]
  const progress = ease((phase - start) / (end - start))
  const next = (a, b) => a + (b - a) * progress
  return typeof first === 'number' ? next(first, last) :
    Object.fromEntries(Object.entries(first).map(([key, value]) => [key, next(value, last[key])]))
}

export function atPhase(track, phase) {
  assert(phase >= 0 && phase <= 1, phase)
  return { ...interpolate(track.transform, phase), opacity: interpolate(track.opacity, phase) }
}

function sampleTimes(track, reduced) {
  const bounds = [...new Set([...track.transform, ...track.opacity].map(([phase]) => phase))].sort((a, b) => a - b)
  const samples = bounds.map(phase => ({ phase, kind: 'anahtar' }))
  for (const [i, end] of bounds.entries()) {
    if (!i) continue
    const start = bounds[i - 1]
    for (const fraction of [.25, .5, .75]) samples.push({ phase: start + (end - start) * fraction, kind: 'ara' })
  }
  for (const [i, [end, value]] of track.transform.entries()) {
    if (!i) continue
    const [start, from] = track.transform[i - 1]
    if (from.scaleX * value.scaleX >= 0) continue
    let left = start
    let right = end
    for (let step = 0; step < 36; step++) {
      const mid = (left + right) / 2
      if (atPhase(track, mid).scaleX * from.scaleX > 0) left = mid
      else right = mid
    }
    samples.push({ phase: (left + right) / 2, kind: 'yaprak kenarı' })
  }
  return [{ kind: 'durgun', ...identity, opacity: track === turn ? 0 : 1 },
    ...samples.sort((a, b) => a.phase - b.phase).map(({ phase, kind }) => ({
      kind, ms: Number((phase * track.duration).toFixed(6)), ...atPhase(track, phase),
    })),
    { kind: 'azaltılmış hareket', ...reduced }]
}

const leaf = '.av-book-leaf'
assert.equal(rule(poseCss, '.av-held ' + leaf)['transform-origin'], 'var(--held-pivot-x, 50%) var(--held-pivot-y, 50%)')
assert(heldCss.includes('@media (prefers-reduced-motion: reduce) {'))
assert.equal(rule(heldCss, '.av-held-playing *').animation, 'none !important')
const reducedTurn = transform(rule(heldCss, '.av-held-playing ' + leaf).transform)
assert.match(poseCss, /@media \(prefers-reduced-motion: reduce\)\s*\{\s*\.av-v2 > img, [^{}]*\{\s*animation:\s*none !important/)
export const reactionSamples = {
  palm: sampleTimes(nod, identity),
  book: sampleTimes(turn, { ...reducedTurn, opacity: 1 }),
}

export function palmPivot([x, y], stage = 1) {
  return [(256 + (x - 256) * stage) / 512, (512 - (512 - y) * stage) / 512]
}

function bookShadow(selector) {
  const value = rule(heldCss, selector).filter
  const [, y, blur, alpha] = /^drop-shadow\(0 calc\(var\(--held-u, 1px\) \* ([\d.]+)\) calc\(var\(--held-u, 1px\) \* ([\d.]+)\) rgb\([\d ]+ \/ ([\d.]+)\)\)$/.exec(value) ?? []
  assert(y && blur && alpha, 'Kitabın gölge kuralı değişti: ' + selector)
  return [Number(y), Number(blur), Number(alpha)]
}

const zBook = Number(rule(poseCss, '.av-held-object')['z-index'])
const zLeaf = Number(rule(poseCss, '.av-held ' + leaf)['z-index'])
const zHand = Number(rule(poseCss, '.av-held-front')['z-index'])
const zTouch = Number(rule(heldCss, '.av-held-touch')['z-index'])
assert(zBook < zLeaf && zLeaf < zHand && zHand < zTouch, 'Kitap, yaprak, el ve temas gölgesi sırası değişti')
const coverShadow = bookShadow('.av-held .av-held-object')
const handShadow = bookShadow('.av-held .av-held-front')

// Sahne adaptöründeki gerçek çizimleri farklı sıralamayla sessizce kullanma.
export function reactionLayers(kind, s, choice) {
  if (kind === 'palm') {
    const { reaction } = choice.pilot
    const [head, accessory, hand] = s.fore
    assert.equal(reaction.type, 'nod')
    assert(head.parts?.length && !accessory.parts?.length && hand.parts?.length && s.fore.length === 3,
      'Avucumda katmanları baş, boş aksesuar, ön el sırasını kaybetti')
    const stage = s.content[0].stage ?? 1
    const reacting = s.updates.find(update => update.index === 0)?.choices?.[0] ?? head
    assert.equal(reacting.parts[0].stage ?? 1, stage)
    assert.equal(hand.parts[0].stage ?? 1, stage)
    const pivot = palmPivot(reaction.pivot, stage)
    return [{ ...reacting, rest: head, pivot, moves: true }, hand]
  }
  const { held } = choice
  const [book, hand] = s.fore
  const insert = s.updates.find(update => update.insert)
  assert(choice.item === 'book' && !choice.p && !held.place && book.src === held.item &&
    insert?.index === 1 && insert.insert.length === 1 && insert.insert[0].src === held.page &&
    hand.parts?.length && s.fore.length === 2, 'Kitap katmanları kapak, yaprak ve ön el sırasını kaybetti')
  return [{ ...book, shadow: coverShadow }, { ...insert.insert[0], pivot: held.pivot, moves: true },
    { ...hand, shadow: handShadow }, { ...hand, touch: held.touch }]
}

export function paintReactionLayer(g, image, layer, size, motion = identity) {
  const [left, top, width, height] = layer.box.map(unit => unit * size)
  if (motion.opacity <= 0 || Math.abs(motion.scaleX) < 1e-8 || Math.abs(motion.scaleY) < 1e-8) return
  g.save()
  g.globalAlpha = motion.opacity
  if (layer.shadow) {
    const [y, blur, alpha] = layer.shadow
    g.filter = `drop-shadow(0px ${y * height / 512}px ${blur * height / 512}px rgba(0,0,0,${alpha}))`
  }
  const [x, y] = layer.pivot ?? [.5, .5]
  g.translate(left + x * width, top + y * height)
  g.rotate(motion.angle * Math.PI / 180)
  g.scale(motion.scaleX, motion.scaleY)
  g.drawImage(image, -x * width, -y * height, width, height)
  g.restore()
}

export function touchShadow(hand, touch, size, createCanvas) {
  const canvas = createCanvas(size, size)
  const g = canvas.getContext('2d')
  const unit = size / 512
  // CSS çoklu arka planda ilk gradyanı en öne koyar. El maskesi
  // yalnızca temas gölgesine uygulanır ve elin kendisi yerinde kalır.
  for (const [cx, cy, rx, ry, alpha] of [...touch].reverse()) {
    g.setTransform(rx * unit, 0, 0, ry * unit, cx * unit, cy * unit)
    const ramp = g.createRadialGradient(0, 0, 0, 0, 0, 1)
    ramp.addColorStop(0, 'rgba(58,30,20,' + alpha + ')')
    ramp.addColorStop(1, 'rgba(58,30,20,0)')
    g.fillStyle = ramp
    g.fillRect(-1, -1, 2, 2)
  }
  g.resetTransform()
  g.globalCompositeOperation = 'destination-in'
  g.drawImage(hand, 0, 0, size, size)
  return canvas
}
