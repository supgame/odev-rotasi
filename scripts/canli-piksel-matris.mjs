// Tekrarlanabilir tam matris: node scripts/canli-piksel-matris.mjs
// --pilot küçük ve tüm altçarpanları açılmış bir karşılaştırma kanıtı üretir.
// --plan yalnız tüm ağaç ve maliyet tablosunu çıkarır, resim çizmez.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { createWriteStream } from 'node:fs'
import { mkdir, statfs, open, writeFile } from 'node:fs/promises'
import { once } from 'node:events'
import { resolve, dirname, join } from 'node:path'
import { sharedProof } from './canli-piksel-kanit.mjs'
import { createGzip, deflateRawSync, inflateRawSync } from 'node:zlib'
import { A, assetDigest, bundleHash, canvas, clearAllCache, root } from './canli-piksel-node.mjs'
import { catalog, factorCatalog, ids } from './canli-piksel-carpan.mjs'
import { drawFore, paintChild, projected, reactionFrames, scene } from './canli-piksel-sahne.mjs'
import { n, rgba, bounds, intersects, inkFootprint, placement, composeScene, changes, changedBounds, relativePixels, proofPrefix, encodeProof, decodeDelta } from './canli-piksel-raster.mjs'
import { regionFor } from './canli-piksel-daralt.mjs'

const args = new Map(process.argv.slice(2).map(arg => {
  const [name, value = 'true'] = arg.slice(2).split('=')
  assert(['pilot', 'geometry', 'verify', 'plan', 'out', 'clothes', 'hair', 'hats', 'pets', 'modes', 'faces', 'skins', 'items', 'rest', 'budget-mb', 'relative', 'shared'].includes(name),
    'Bilinmeyen seçenek: ' + name)
  return [name, value]
}))
const pilot = args.has('pilot')
const visual = !args.has('geometry')
const reactive = !args.has('rest')
const options = { ...catalog }
for (const [flag, field, examples] of [
  ['pets', 'pets', [undefined, 'lion', 'parrot', 'horse', 'elephant']],
  ['clothes', 'clothes', ['clothes_tshirt', 'clothes_hoodie', 'clothes_jersey_messi']],
  ['hair', 'hairs', ['hair_short', 'hair_curly_long']],
  ['hats', 'hats', [undefined, 'hat_propeller', 'hat_wizard_purple']],
]) {
  if (pilot) options[field] = examples
  if (args.has(flag)) options[field] = args.get(flag).split(',').map(id => id === 'none' ? undefined : id)
  assert(options[field].every(id => catalog[field].includes(id)), 'Geçersiz katalog seçimi: ' + flag)
}
if (args.has('modes')) options.modes = args.get('modes').split(',')
for (const [key, slot] of [['faces', 'fshape'], ['skins', 'skin'], ['items', 'held']]) {
  if (!args.has(key)) continue
  const allowed = [undefined, ...ids(slot)]
  options[key] = args.get(key).split(',').map(id => id === 'none' ? undefined : id)
  assert(options[key].every(id => allowed.includes(id)), 'Geçersiz ek seçim: ' + key)
}
const start = performance.now()
const { recipes, ...plan } = factorCatalog(options, reactive)
const planning = { ...plan, bundleHash, childRecipes: recipes.size, seconds: Math.round((performance.now() - start) / 100) / 10 }
console.log(JSON.stringify(planning))
if (args.has('plan')) process.exit(0)

const local = resolve(root, '.check/alanlar')
const out = resolve(local, args.get('out') ?? (pilot ? 'carpan-pilot' : 'carpan-tam'))
assert(out.startsWith(local + '/'), 'Çıktı konumu .check/alanlar altında olmalı.')
await mkdir(local, { recursive: true })
await mkdir(out)
const raw = await open(out + '/pikseller.deflate', 'w+')
const diskLimit = Number(args.get('budget-mb') ?? 480) * 1024 * 1024
assert(Number.isFinite(diskLimit) && diskLimit > 0, 'Pozitif disk sınırı gerekli.')
const fs = await statfs(out)
assert(fs.bavail * fs.bsize > diskLimit, 'Denetim için ayrılan alanda yer yok.')
const shared = args.has('shared') ? sharedProof(join(dirname(out), 'kanit.sqlite'), bundleHash, replay) : undefined
const rawIndex = new Map()
const recentPixels = new Map()
let rawOffset = 0, rawFull = false
let recentBytes = 0

function remember(hash, bytes) {
  const old = recentPixels.get(hash)
  if (old) {
    recentBytes -= old.length
    recentPixels.delete(hash)
  }
  // encodeProof, replay ve inflate kendi tamponlarını döndürür. Okunan
  // baytlar bir daha yazılmadığı için son kullanılanı kopyalamak gerekmez.
  recentPixels.set(hash, bytes)
  recentBytes += bytes.length
  while (recentBytes > 112_000_000) {
    const first = recentPixels.keys().next().value
    recentBytes -= recentPixels.get(first).length
    recentPixels.delete(first)
  }
}

function compressed(name) {
  const target = createWriteStream(out + '/' + name + '.ndjson.gz')
  const stream = createGzip({ level: 1 })
  const done = once(target, 'finish')
  stream.pipe(target)
  return { stream, done }
}
const matrices = compressed('matris')
const drawings = compressed('bolgeler')
const issues = compressed('bulgular')

async function line(output, row) {
  if (!output.stream.write(JSON.stringify(row) + '\n')) await once(output.stream, 'drain')
}
function cache(limit) {
  const map = new Map()
  return (key, factory) => {
    let hit = map.get(key)
    if (hit === undefined) {
      hit = factory()
      map.set(key, hit)
      if (map.size > limit) map.delete(map.keys().next().value)
    }
    return hit
  }
}
const areaCache = cache(1_200)
const recorded = cache(args.has('verify') ? 300 : 12_000)
const layoutCache = cache(process.env.UYUM_AUDIT_MEMORY ? 16 : 180)
const clothLayouts = cache(18)
const baseCache = cache(process.env.UYUM_AUDIT_MEMORY ? 12 : 42)
const childCache = cache(8)
const foreCache = cache(process.env.UYUM_AUDIT_MEMORY ? 75 : 240)
const foreAreas = cache(2_400)
const bodyIds = cache(4_500)
const touchingCache = new WeakMap()
let objectId = 0
const nextId = () => ++objectId
const counter = {
  recipes: 0, positions: 0, scenes: 0, smiles: 0, branches: 0, pixelsCompared: 0,
  contextsPrinted: 0, skippedByBounds: 0, replayed: 0, intentionalSuppressed: 0,
  overflow: 0, motifLoss: 0, motifForeLoss: 0, motifEdge: 0, motifFrameLoss: 0, rotorDetached: 0, hidden: 0,
  bodyMatches: 0, verifiedComparisons: 0, verifiedEmpty: 0, tapBranches: 0, hiddenTaps: 0,
}
let lastClean = 0
async function freeTemporaryImages() {
  // Canvas'ın yerel yüzeyleri ve ImageData sonuçları olay döngüsüne
  // dönene kadar tutulabilir. Çok hayvanlı tek bir giysinin tüm tepki
  // dallarını bitirmeyi beklemeden bu kaynakları serbest bırak.
  if (!global.gc) return
  const rss = process.memoryUsage.rss()
  if (rss < 885_000_000) return
  if (Date.now() - lastClean > (rss >= 1_150_000_000 ? 170 : 310)) {
    clearAllCache()
    global.gc()
    lastClean = Date.now()
  }
  await new Promise(resolve => setImmediate(resolve))
}
const clippingKey = s => JSON.stringify([s.outer, s.box, s.clip, s.softClip, s.frameClip])
const plain = '[]'
const empty = new Uint32Array(0)
const foreKey = (s, layers) => layers.length ? JSON.stringify([s.outer, layers]) : plain
const blank = Promise.resolve(null)
const bufferList = array => {
  const result = Buffer.alloc(array.length * 4)
  for (let i = 0; i < array.length; i++) result.writeUInt32LE(array[i], i * 4)
  return result.toString('base64')
}
const front = (s, list) => list.length ? foreCache(foreKey(s, list), async () => {
  const [image, ctx] = projected(n, s.outer)
  await drawFore(ctx, list, n)
  const pixels = rgba(image)
  const alpha = new Uint8Array(n * n)
  for (let i = 0; i < alpha.length; i++) alpha[i] = pixels[i * 4 + 3]
  return { id: nextId(), image, rect: bounds(pixels), alpha }
}) : blank
// Bir arkadaş yüzlerce şapkada aynı düzlemi kullanır. Tam tuval serbest
// bırakıldığında da görünür alanın her alfa değerini ve kimliğini koru.
const plane = (s, list) => list.length ? foreAreas(foreKey(s, list), async () => {
  const { id, rect, alpha } = await front(s, list)
  const [left, top, right, bottom] = rect
  const stride = Math.max(0, right - left + 1)
  const ink = new Uint8Array(stride * Math.max(0, bottom - top + 1))
  for (let i = top; i <= bottom; i++) ink.set(alpha.subarray(i * n + left, i * n + left + stride), (i - top) * stride)
  return { id, rect, ink, stride }
}) : blank
const bodyKey = (s, split) => split ? s.splitBase : s.content
const base = (s, behind, split) => baseCache(JSON.stringify([clippingKey(s), bodyKey(s, split), behind]), async () => {
  const [image, ctx] = projected(n, s.outer)
  await drawFore(ctx, behind, n)
  await paintChild(ctx, s, n, split, parts => childCache(JSON.stringify(parts), () => A.draw(parts, 512)))
  return { image, pixels: rgba(image) }
})
const region = key => areaCache(key, () => A.getRegions(key))

function effect(s, area, kind, name) {
  const key = JSON.stringify([clippingKey(s), kind, name, area.image, area.x, area.y, area.w, area.h, area.anchor])
  return (kind === 'cloth' ? clothLayouts : layoutCache)(key, async () => {
    const resting = kind === 'tap' ? await effect(s, area, 'hat', name) : undefined
    const frame = await placement(s, area, name, kind, resting?.frame)
    return { id: nextId(), frame, kind, ...inkFootprint(frame, kind) }
  })
}

function compare({ frame, rect: crop, kind }, background, foreground, full = false) {
  const rect = full ? [0, 0, n, n] : crop
  const { stencil, ink } = frame
  const before = composeScene(stencil, background, frame.previous, foreground, rect)
  const after = composeScene(stencil, background, ink, foreground, rect)
  if (!full) counter.pixelsCompared += rect[2] * rect[3]
  return encodeProof(changes(before, after, rect), after, kind, rect)
}

function diagnostics(built, source, foreground) {
  const { frame, support } = built
  let outside = 0, maxAlpha = 0, visibleMotif = 0, motifForegroundLoss = 0, mounted = 0
  for (const index of support) {
    const i = index * 4 + 3
    const coverage = 1 - ((foreground?.alpha[index] ?? 0) / 255)
    const visibleDecoration = Math.round(frame.decoration[i] * coverage)
    if (!source.pixels[i] && visibleDecoration) {
      outside++
      maxAlpha = Math.max(maxAlpha, visibleDecoration)
    }
    if (frame.rotorPixels?.[i] && frame.pixelMask[i]) mounted++
    const motif = frame.motifPixels?.[i] ?? 0
    const visible = Math.round(motif * coverage)
    if (visible) visibleMotif++
    if (motif > visible) motifForegroundLoss++
  }
  return { outside, maxAlpha, visibleMotif, motifForegroundLoss,
    detached: !frame.previous && !!frame.rotorPixels && !mounted,
    covered: !!frame.motifRaw && !visibleMotif,
  }
}

function regionFlags(s, eq) {
  const bottom = s.mode === 'pilot' || s.mode === 'cradle' ? 1 :
    Math.min(1, ((eq.pet ? .98 : .945) - s.box[1]) / s.box[3])
  return [!!eq.hat, Object.hasOwn(A.FABRICS, eq.clothes), n, bottom, s.occlusion, s.roundedFrame]
}

async function replay({ eq, kind, name, branch, split }) {
  const s = scene(eq)
  const content = split ? s.alternate : s.content
  const key = A.regionKey(content, ...regionFlags(s, eq))
  const area = await regionFor(key, kind === 'tap' ? 'hat' : kind, region, false)
  const built = await effect(s, area, kind, name)
  const foregrounds = [s.fore, ...(reactive ? reactionFrames(s) : [])]
  const fore = await front(s, foregrounds[branch])
  const childImage = visual ? (await base(s, s.behind, split)).image : undefined
  return compare(built, childImage, fore?.image)
}

async function identify(bytes, representative) {
  if (!bytes.length) return 0
  const hash = createHash('sha256').update(proofPrefix(representative.kind, representative.status)).update(bytes).digest('hex')
  const old = rawIndex.get(hash)
  if (old) {
    let previous = recentPixels.get(hash)
    if (!previous && old.representative) {
      previous = await replay(old.representative)
      counter.replayed++
    } else if (!previous) {
      const packed = Buffer.alloc(old.size)
      const { bytesRead } = await raw.read(packed, 0, packed.length, old.offset)
      assert.equal(bytesRead, packed.length)
      previous = inflateRawSync(packed)
    }
    assert.ok(previous.equals(bytes), 'Aynı özet farklı gerçek piksel içeriği verdi.')
    remember(hash, previous)
    return old.id
  }
  remember(hash, bytes)
  const canonical = shared && await shared.check(hash, bytes, representative)
  const packed = !shared && !rawFull ? deflateRawSync(bytes, { level: 1 }) : null
  const id = rawIndex.size + 1
  let stored
  if (packed && rawOffset + packed.length <= diskLimit) {
    stored = { offset: rawOffset, size: packed.length }
    const { bytesWritten } = await raw.write(packed, 0, packed.length, rawOffset)
    assert.equal(bytesWritten, packed.length)
    rawOffset += packed.length
    rawIndex.set(hash, { id, ...stored })
  } else {
    // Disk örneği yerine gerçek seçim kaydedilir. Aynı SHA-256 tekrar
    // bulunursa önceki seçim yeniden çizilir ve baytlar yine karşılaştırılır.
    rawFull = true
    rawIndex.set(hash, { id, representative })
  }
  const delta = decodeDelta(bytes)
  const box = changedBounds(delta)
  const relativeHash = args.has('relative')
    ? createHash('sha256').update(proofPrefix(representative.kind, representative.status)).update(relativePixels(delta).patch).digest('hex')
    : undefined
  await line(drawings, { id, hash, canonical, relativeHash, box, ...stored, changedPixels: delta.length / 12, ...representative })
  return id
}

function touching(built, candidate) {
  if (!candidate) return false
  let tested = touchingCache.get(built)
  if (!tested) {
    tested = new WeakMap()
    touchingCache.set(built, tested)
  }
  if (!tested.has(candidate)) {
    const [x, y, w, h] = built.rect
    let hit = false
    if (intersects([x, y, x + w - 1, y + h - 1], candidate.rect)) {
      const [left, top, right, bottom] = candidate.rect
      const begin = Math.max(left, x), end = Math.min(right + 1, x + w)
      for (let row = Math.max(top, y); row < Math.min(bottom + 1, y + h) && !hit; row++) {
        const offset = (row - top) * candidate.stride - left
        for (let i = begin; i < end; i++) {
          if (candidate.ink[offset + i]) { hit = true; break }
        }
      }
    }
    tested.set(candidate, hit)
  }
  return tested.get(candidate)
}

async function result(context, kind, name, descriptor, x, eq, branch, split, bodyId, built) {
  const { frame } = built
  const { prefix, suffix, behind } = context
  if (!built.support.length) {
    if (args.has('verify')) {
      const [fore, back] = await Promise.all([front(x, [...prefix, ...suffix]), visual ? base(x, behind, split) : blank])
      assert.equal(compare(built, back?.image, fore?.image, true).length, 0, 'Boş sanılan kaplama gerçek sahneyi değiştirdi.')
      counter.verifiedEmpty++
    }
    return { id: 0, noInk: true }
  }
  context.planes ??= Promise.all([plane(x, prefix), plane(x, suffix), visual ? plane(x, behind) : blank])
  const [a, b, c] = await context.planes
  // Sadece bütün kesit boyunca alfası tam sıfır olan bir dış katmanı atla.
  const prefixAt = touching(built, a)
  const suffixAt = touching(built, b)
  const behindAt = touching(built, c)
  if (a && !prefixAt) counter.skippedByBounds++
  if (b && !suffixAt) counter.skippedByBounds++
  if (c && !behindAt) counter.skippedByBounds++
  const sibling = prefixAt ? suffixAt ? [...prefix, ...suffix] : prefix : suffixAt ? suffix : []
  const lower = behindAt ? behind : []
  const pixelHash = [built.id, behindAt ? bodyId.original : bodyId.local, behindAt ? c.id : 0, prefixAt ? a.id : 0, suffixAt ? b.id : 0].join('/')
  const value = await recorded(pixelHash, async () => {
    const [overlay, childImage, childOnly] = await Promise.all([
      front(x, sibling),
      visual ? base(x, lower, split) : blank,
      base(x, [], split),
    ])
    const bytes = compare(built, childImage?.image, overlay?.image)
    const diagnostic = diagnostics(built, childOnly, overlay)
    const status = [diagnostic.outside && 'kenar', diagnostic.detached && 'pervane', diagnostic.covered && 'ana-motif'].filter(Boolean)
    return { id: await identify(bytes, { eq, kind, name, branch, split, descriptor, status: status.length ? status : undefined }),
      ...diagnostic, motifMaskLoss: frame.motifLoss, motifEdge: frame.motifClipped,
      motifFrameLoss: frame.motifFrameLoss, proof: args.has('verify') ? bytes : undefined }
  })
  if (args.has('verify')) {
    const [allFore, allBase] = await Promise.all([front(x, [...prefix, ...suffix]), visual ? base(x, behind, split) : blank])
    const expected = compare(built, allBase?.image, allFore?.image, true)
    assert.ok(expected.equals(value.proof), 'Önbellek veya kırpılan alan, tam sahneden farklı RGBA üretti.')
    counter.verifiedComparisons++
    if (counter.verifiedComparisons % 64 === 0) await freeTemporaryImages()
  }
  return value
}

// Geçerli katalogda hiç boş kalıp bulunmadığında da kısa yolun yanlış
// sınıflandırmayı reddettiğini sına. Yapay kontrolleri toplamdan ayrı tut.
async function emptyControls() {
  const eq = { hair: 'hair_short', clothes: 'clothes_hoodie', pose: 'pose_side' }
  const view = scene(eq)
  const context = { prefix: [], suffix: [], behind: [] }
  const ink = canvas(n), stencil = canvas(n)
  stencil.getContext('2d').fillRect(0, 0, n, n)
  const frame = { ink, stencil }
  const check = () => result(context, 'hat', undefined, '', view, eq, 0, false, null,
    { kind: 'hat', support: empty, frame })
  const prior = counter.verifiedEmpty
  assert.deepEqual(await check(), { id: 0, noInk: true })
  assert.equal(counter.verifiedEmpty, prior + 1)
  const g = ink.getContext('2d')
  g.fillStyle = '#ff00ff'
  g.fillRect(100, 80, 1, 1)
  await assert.rejects(check(), /Boş sanılan kaplama/)
  counter.verifiedEmpty = prior
  return { empty: 'unchanged', missedPixel: 'rejected' }
}

// Tuval üzerinde kırpma, çizimden sonra ve fiziksel piksel sınırlarında
// yapılır. Bu anahtar, saç/şapka farklıyken kumaşa düşen tüm girdi
// pikselleri gerçekten aynıysa tekrar kullanılabilir. Arka katman o
// aralığa girerse özgün kimlik kullanılır. Ölçüm Canvas'ın ham,
// premultiplied renkleriyle yapılır, alfa çözme yuvarlaması yoktur.
const sameCrop = cache(200)
async function bodyIdentity(s, split, built, original) {
  if (!built?.support.length || built.kind !== 'cloth') return { original, local: original }
  const [x, y, w, h] = built.rect
  const { image } = await base(s, [], split)
  const pixels = image.data()
  const crop = Buffer.allocUnsafe(w * h * 4)
  for (let j = 0; j < h; j++) {
    const begin = ((y + j) * n + x) * 4
    pixels.copy(crop, j * w * 4, begin, begin + w * 4)
  }
  const key = built.id + ':' + createHash('sha256').update(crop).digest('hex')
  const stored = sameCrop(key, () => ({ local: nextId(), crop }))
  assert.ok(stored.crop.equals(crop))
  if (stored.crop !== crop) counter.bodyMatches++
  return { original, local: stored.local }
}

function actorContexts(x, tail, behind, tailUpdates, hair) {
  // Uçurtmanın iki ipi de saçla birlikte yer değiştirir. Atın yelesini
  // uzun buklelerden ayıran ince kontur aynı seçimde tepki karelerine de geçer.
  if (behind.some(layer => layer.string)) behind = x.behind
  const rim = layer => Object.hasOwn(layer, 'horseRim') ? { ...layer, horseRim: hair === 'hair_curly_long' } : layer
  const fore = [...x.fore.slice(0, x.foreCut), ...tail]
  const updates = [
    ...x.updates.filter(u => u.insert || u.index < x.foreCut),
    ...tailUpdates.map(u => ({ ...u, index: u.index + x.foreCut })),
  ]
  const alternate = reactive ? [...reactionFrames({ ...x, fore, updates })] : []
  return [fore, ...alternate].map(layers => {
    const cut = x.foreCut + layers.length - fore.length
    return { prefix: layers.slice(0, cut), suffix: layers.slice(cut).map(rim), behind }
  })
}

function makePosition([layout, foregrounds]) {
  const actors = [...foregrounds].map(([key, members]) => {
    const [tail, behind, updates] = JSON.parse(key)
    return { members, tail, behind, updates }
  })
  return {
    layout, actors, sample: actors[0].members[0],
    actorCount: actors.reduce((num, row) => num + row.members.length, 0),
    vectors: [], statesSeen: new Map(), mappings: [], branches: 0,
  }
}

async function auditVariant(pos, hair, hat) {
  const { layout, actors, sample, actorCount, vectors, statesSeen, mappings } = pos
  const eq = { ...sample, hair, hat }
  const s = scene(eq)
  if (eq.__mood) counter.smiles += actorCount
  else counter.scenes += actorCount
  const flags = regionFlags(s, eq)
  const areaA = A.regionKey(s.content, ...flags)
  const areaB = s.splitBase ? A.regionKey(s.alternate, ...flags) : areaA
  const contexts = actors.map(({ tail, behind, updates }) => actorContexts(s, tail, behind, updates, hair))
  const sceneId = bodyIds(JSON.stringify(s.content), nextId)
  const splitId = s.splitBase && bodyIds(JSON.stringify(s.splitBase), nextId)
  if (args.has('verify')) for (const [i, actor] of actors.entries()) {
    for (const member of actor.members) {
      const other = scene({ ...member, hair, hat })
      assert.equal(clippingKey(other), clippingKey(s))
      assert.deepEqual(other.content, s.content)
      assert.deepEqual(other.alternate, s.alternate)
      assert.deepEqual(other.splitBase, s.splitBase)
      assert.deepEqual(other.occlusion, s.occlusion)
      assert.deepEqual(other.roundedFrame, s.roundedFrame)
      const actual = [other.fore, ...(reactive ? reactionFrames(other) : [])].map(fore => ({ fore, behind: other.behind }))
      const unfolded = contexts[i].map(({ prefix, suffix, behind }) => ({ fore: [...prefix, ...suffix], behind }))
      assert.equal(JSON.stringify(actual), JSON.stringify(unfolded))
    }
  }
  const count = contexts.reduce((sum, v, i) => sum + (v.length * (s.splitBase ? 2 : 1)) * actors[i].members.length, 0)
  counter.branches += count
  if (reactive && hat) counter.tapBranches += count
  pos.branches += count
  const stateKey = JSON.stringify([eq.hat, eq.clothes, areaA, areaB, s.fore.slice(0, s.foreCut),
    s.updates.filter(u => u.insert || u.index < s.foreCut), s.content, s.splitBase])
  let vectorId = statesSeen.get(stateKey)
  if (vectorId === undefined) {
    const packed = []
    const offsets = []
    const art = await Promise.all([['hat', eq.hat], ['cloth', flags[1] && eq.clothes], ['tap', reactive && eq.hat]].map(async ([kind, name]) => {
      if (!name) return null
      const channel = kind === 'tap' ? 'hat' : kind
      const first = await regionFor(areaA, channel, region, args.has('verify'))
      const second = areaB === areaA ? first : await regionFor(areaB, channel, region, args.has('verify'))
      const common = first && await effect(s, first, kind, name)
      const alternate = second === first ? common : second && await effect(s, second, kind, name)
      const body = await bodyIdentity(s, false, common, sceneId)
      const otherBody = s.splitBase ? await bodyIdentity(s, true, alternate, splitId) : body
      return { kind, name, common, alternate, body, otherBody,
        hidden: kind === 'cloth' && first?.anchor && (!first.anchor.w || !first.anchor.h),
      }
    }))
    for (const [i, variations] of contexts.entries()) {
      offsets.push(packed.length)
      const representative = { ...actors[i].members[0], hair, hat }
      for (const [j, context] of variations.entries()) for (const split of s.splitBase ? [false, true] : [false]) {
        for (const r of art) {
          const state = r ? split ? r.alternate : r.common : undefined
          const meta = { eq: representative, kind: r?.kind, mode: s.mode, phase: j, split }
          let id = 0
          if (r && !state) await line(issues, { ...meta, reason: 'bos-maske' })
          if (state) {
            const value = await result(context, r.kind, r.name, layout, s, representative, j, split, split ? r.otherBody : r.body, state)
            id = value.id
            if (value.motifMaskLoss) counter.motifLoss++
            if (value.motifForegroundLoss) counter.motifForeLoss++
            if (value.motifEdge) counter.motifEdge++
            if (value.motifFrameLoss) {
              counter.motifFrameLoss++
              await line(issues, { ...meta, reason: 'nakis-kadraj-disinda', pixels: value.motifFrameLoss })
            }
            if (value.outside) {
              counter.overflow++
              await line(issues, { ...meta, reason: 'gorunur-kaynaktan-tasan-cizim', pixels: value.outside, maxAlpha: value.maxAlpha })
            }
            if (value.detached) {
              counter.rotorDetached++
              await line(issues, { ...meta, reason: 'pervane-sapka-alfalarinda-temas-yok' })
            }
            if (r.kind === 'tap' && !id) counter.hiddenTaps++
            if (!id && r.hidden) counter.intentionalSuppressed++
            if (!id && !r.hidden || id && value.covered) {
              counter.hidden++
              await line(issues, { ...meta, reason: value.noInk ? 'cizim-maske-disinda' :
                value.covered ? 'ana-motif-tam-ortulu' : 'gorunur-piksel-yok' })
            }
          }
          packed.push(id)
        }
      }
    }
    // Eksik ürünün kanalı sıfırdır. Her tepki için aynı üçlü sıra korunur.
    vectorId = vectors.length
    vectors.push({ offsets: bufferList(offsets), ids: bufferList(packed.length ? packed : empty) })
    statesSeen.set(stateKey, vectorId)
    counter.contextsPrinted++
  }
  mappings.push(vectorId)
}
const controls = args.has('verify') ? await emptyControls() : undefined
for (const child of recipes.values()) {
  const positions = [...child.positions].map(makePosition)
  const { hats } = child
  // Aynı saç/şapkanın çocuk katmanları bütün nesne ve yer dallarında aynı
  // sırada değerlendirilir. Gövdeyi yeniden kurmak gerekmez.
  let collected = 0
  for (const hair of options.hairs) for (const hat of hats) {
    for (const pos of positions) {
      await auditVariant(pos, hair, hat)
      if (++collected % 24 === 0) await freeTemporaryImages()
    }
  }
  for (const { layout, actors, vectors, mappings, actorCount, sample, branches } of positions) {
    await line(matrices, { layout: JSON.parse(layout), actors: actors.map(a => a.members),
      hats, hairs: options.hairs, order: ['phase', 'single/split', 'hat/cloth/tap'], states: bufferList(mappings), vectors,
      scenes: sample.__mood ? 0 : actorCount * mappings.length,
      smiles: sample.__mood ? actorCount * mappings.length : 0, branches })
    counter.positions++
  }
  if (global.gc && process.env.UYUM_AUDIT_MEMORY) {
    clearAllCache()
    global.gc()
    await new Promise(resolve => setImmediate(resolve))
  }
  counter.recipes++
  if (counter.recipes % 10 === 0) console.log(JSON.stringify({ progress: counter, groups: rawIndex.size, bytes: rawOffset }))
}

assert.equal(counter.scenes, plan.rows, 'Matrisin en az bir geçerli seçimi açılmadı.')
assert.equal(counter.smiles, plan.smiles, 'Gülümseyen çizimlerin kapsamı eksik.')
for (const o of [matrices, drawings, issues]) {
  o.stream.end()
  await o.done
}
await raw.close()
shared?.close()
const seconds = (performance.now() - start) / 1_000
const summary = { planning, counter, controls, canonical: shared?.stats, groups: rawIndex.size, bytes: rawOffset, visual, reactive, seconds, bundleHash, assets: await assetDigest(),
  limits: ['320 px Canvas sahnesi, 512 px gerçek taban.', 'Sürekli CSS ara kareleri, gölgeler ve tarayıcı dinamikleri yok.',
    'Raf ürünleri, kulak, gözlük ve saç rengi seçenekleri ayrı incelenir. Yüz/ten seçenekleri yalnız istenen ek taramalarda değişir.'] }
await writeFile(out + '/ozet.json', JSON.stringify(summary, null, 2) + '\n')
console.log(JSON.stringify(summary))
