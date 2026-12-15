// node --test scripts/futbol-test.mjs — takım formaları ve gol sevinçleri. Ağ ve tarayıcı gerekmez.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { build } from 'vite'

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8')
const PLAYERS = ['icardi', 'yildiz', 'yamal', 'trossard', 'messi', 'ronaldo', 'neymar', 'mbappe']
const POSES = { icardi: 10, yildiz: 15, yamal: 15, trossard: 10 }

// Avatar.tsx'i (sahne seçimi ve katman sırası) proje ayarıyla paketleyip node'da çağırır; CSS ve görseller yüklenmez.
async function avatarModule() {
  const [output] = await build({
    configFile: false, envFile: false, mode: 'test', logLevel: 'error',
    define: { __SUNUM_SURUM__: '"test"' },
    plugins: [{
      name: 'sunum-stub',
      resolveId(id) { if (id === 'virtual:sunum-gorseller') return '\0sunum-stub' },
      load(id) { if (id === '\0sunum-stub') return 'export default null' },
    }, {
      name: 'test-entry',
      resolveId(id) { if (id.endsWith('test-entry')) return 'test-entry' },
      load(id) {
        if (id === 'test-entry') return [
          "export { sceneOf, sceneParts, poseOf, layers } from '/src/avatar/Avatar.tsx'",
          "export * from '/src/avatar/goal.ts'",
          "export { ITEMS } from '/src/avatar/catalog.ts'",
          "export { SHOP_ITEMS } from '/src/data/shopItems.ts'",
          "export { isRecommended } from '/src/avatar/gender.ts'",
          "export { equipConflicts, hiddenParts, NO_TRIAL, previewOf, tryOn } from '/src/student/shopTrial.ts'",
        ].join('\n')
      },
    }],
    build: { write: false, minify: false, cssCodeSplit: true, lib: { entry: 'test-entry', formats: ['es'] }, rolldownOptions: { output: { codeSplitting: false } } },
  })
  const js = output.output.find((o) => o.type === 'chunk').code
  return import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'))
}
const A = await avatarModule()

test('Formaların adı ve fiyatı uret.py F ile, pozlar poz_pafta.py ile aynı', () => {
  const py = read('gelistirme/gol-sevinci/formalar/uret.py')
  const F = [...py.matchAll(/dict\(id="(\w+)",ad="([^"]+)",no=(\d+),kulup="([^"]+)",sezon="([^"]+)",fiyat=(\d+)/g)]
  assert.deepEqual(F.map((m) => m[1]), PLAYERS)
  for (const [, id, ad, no, kulup, sezon, fiyat] of F) {
    const it = A.SHOP_ITEMS.find((i) => i.id === 'clothes_jersey_' + id)
    assert.ok(it, id)
    assert.equal(it.slot, 'clothes')
    assert.equal(it.name, `${ad} ${no} · ${kulup} ${sezon}`)
    assert.equal(it.price, Number(fiyat))
  }
  for (const [id, price] of Object.entries(POSES)) {
    const it = A.SHOP_ITEMS.find((i) => i.id === 'pose_goal_' + id)
    assert.ok(it && it.slot === 'pose' && it.price === price, id)
  }
  assert.match(read('gelistirme/gol-sevinci/poz_pafta.py'), /1 Icardi 10 · 2 Kenan Yıldız 15 · 3 Lamine Yamal 15 · 4 Trossard 10/)
  assert.equal(A.SHOP_ITEMS.filter((i) => /^(clothes_jersey|pose_goal)_/.test(i.id)).length, 12)
})

test('0023 ve kurulum SQL katalogla birebir, idempotent', () => {
  const mig = read('supabase/migrations/0023_gol_formalari.sql')
  const rows = [...mig.matchAll(/\('([^']+)', '(\w+)', '([^']+)', (\d+)\)/g)].map((m) => [m[1], m[2], m[3], Number(m[4])])
  const want = A.SHOP_ITEMS.filter((i) => /^(clothes_jersey|pose_goal)_/.test(i.id)).map((i) => [i.id, i.slot, i.name, i.price])
  assert.deepEqual(rows.sort(), want.sort())
  assert.match(mig, /on conflict \(id\) do update set slot = excluded\.slot, name = excluded\.name, price = excluded\.price;/)
  assert.doesNotMatch(mig, /\b(delete|drop|truncate|update public\.students)\b/i)
  const kur = read('supabase/KURULUM_TEK_SEFER.sql')
  assert.ok(kur.includes(mig.trim()), 'kurulum 0023 bloğunu içermeli')
  assert.ok(kur.indexOf(mig.trim()) < kur.lastIndexOf('commit;'), '0023 bloğu commit öncesinde')
})

test('Katalog: forma boyanmaz, kart SVG, Yanımda katmanı goal/side; erkeğe öneri (kilit yok)', () => {
  for (const p of PLAYERS) {
    const it = A.ITEMS.find((i) => i.id === 'clothes_jersey_' + p)
    assert.equal(it.raw.tintable, false)
    assert.equal(it.raw.layer, `goal/side/${p}.webp`)
    assert.equal(it.raw.cardSvg, `goal/card/${p}.svg`)
    assert.ok(A.isRecommended(it.id, 'erkek'))
    assert.ok(!A.isRecommended(it.id, 'kiz'))
  }
  for (const p of Object.keys(POSES)) assert.ok(A.isRecommended('pose_goal_' + p, 'erkek'))
  assert.equal(A.jerseyKey('clothes_jersey_yok'), undefined)
  assert.equal(A.goalKey('pose_goal_messi'), undefined) // Messi'nin forması var, sevinci yok
})

const KID = { skin: 'skin_tan', hair: 'hair_short', clothes: 'clothes_tshirt', ccolor: 'ccolor_blue' }

test('Sekiz forma ve açık sevinçler için gerçek sahnenin tüm futbol katmanları mevcut ve kadraja sığıyor', () => {
  for (const player of PLAYERS) {
    assert.match(read('public/av/' + A.jerseyCard(player)), /<svg\b/)
    for (const pose of ['side', ...Object.keys(POSES)]) {
      const eq = { ...KID, clothes: 'clothes_jersey_' + player, pose: pose === 'side' ? 'pose_side' : 'pose_goal_' + pose }
      const { kid, kidBox } = A.sceneParts('cat', eq, 'test', 'erkek')
      const jerseyDir = A.isPausedPose(eq.pose) ? 'side' : pose
      assert.ok(kid.some(p => p.src === `goal/${jerseyDir}/${player}.webp`))
      assert.ok(kidBox.y + kidBox.size <= 1, 'Forma altı kesiliyor')
      for (const { src } of kid.filter(p => p.src.startsWith('goal/'))) {
        const bytes = readFileSync(new URL('../public/av/' + src, import.meta.url))
        assert.equal(bytes.toString('ascii', 8, 12), 'WEBP', src)
      }
    }
  }
})

test('Forma takılıyken hayvan düz yanda: kucak, temas, v2 ve Elimde sahnesine düşmez; kayıt korunur', () => {
  for (const pet of ['rabbit', 'cat', 'dog', 'parrot', 'horse', 'capybara', 'kuromi', 'chick']) {
    const eq = { ...KID, clothes: 'clothes_jersey_messi', pose: 'pose_hug', held: 'held_football', pet: 'pet_' + pet }
    const s = A.sceneOf(pet, eq, 'x', 'erkek', true, true)
    assert.equal(s.pose, 'side', pet)
    for (const k of ['cradle', 'pilot', 'contact', 'encounter', 'contactLayout', 'item', 'held']) assert.equal(s[k], undefined, `${pet} ${k}`)
    assert.equal(eq.pose, 'pose_hug')
    assert.equal(eq.held, 'held_football')
    const sp = A.sceneParts(pet, eq, 'x', 'erkek')
    assert.equal(sp.mode, 'yanimda', pet)
    assert.ok(sp.kid.some((p) => p.src === 'goal/side/messi.webp' && !p.mask && !p.color))
    assert.ok(!sp.kid.some((p) => /goal\/(icardi|yildiz|yamal|trossard)\//.test(p.src)))
  }
})

test('Gol pozu: baş, kıyafet, saç önü ve tene boyalı kollar doğru sırada', () => {
  for (const goal of Object.keys(POSES).filter(p => !A.isPausedPose('pose_goal_' + p))) for (const [clothes, file] of [['clothes_tshirt', 'clothes/tshirt'], ['clothes_jersey_ronaldo', 'ronaldo']]) {
    for (const showPet of [true, false]) {
      const eq = { ...KID, clothes, pose: 'pose_goal_' + goal, held: 'held_kite', hat: 'hat_crown' }
      const sp = A.sceneParts('rabbit', eq, 'x', 'erkek', showPet)
      assert.equal(sp.mode, 'gol')
      assert.equal(sp.held, undefined)
      if (showPet) assert.equal(sp.pose, 'side')
      const kid = sp.kid
      const jerseyFolder = goal === 'yildiz' && clothes !== 'clothes_tshirt' ? 'jerseys/' : ''
      const body = kid.findIndex((p) => p.src === `goal/${goal}/${jerseyFolder}${file}.webp`)
      const armFile = goal === 'yildiz' ? 'arms_star_v3' : 'arms'
      const arms = kid.findIndex((p) => p.src === `goal/${goal}/${armFile}.webp`)
      const clip = goal === 'yildiz' ? A.YILDIZ_HEAD_CLIP : A.GOAL_HEAD_CLIP
      const head = kid.findIndex((p) => p.sourceClip === clip)
      assert.ok(head >= 0 && body > head && arms === kid.length - 1, `${goal} ${clothes}`)
      assert.equal(kid[arms].ref, 190)
      assert.equal(kid[arms].mask, goal === 'yildiz' ? 'goal/yildiz/arms_star_v3_mask.webp' : undefined)
      assert.ok(kid[arms].color)
      if (clothes === 'clothes_tshirt') {
        assert.equal(kid[body].mask, `goal/${goal}/clothes/tshirt_mask.webp`)
        assert.equal(kid[body].color, A.ITEMS.find((p) => p.id === KID.ccolor).raw.color)
      } else {
        assert.ok(!kid[body].color && !kid[body].mask)
      }
      assert.ok(kid.slice(body + 1, arms).every((p) => /^(hair|ears|hat|glasses)\//.test(p.src)), 'kıyafet ile kol arasında yalnız saç önü/kulak/şapka/gözlük')
      assert.ok(kid.slice(body + 1, arms).some((p) => p.src.startsWith('hat/')))
      assert.ok(!kid.some((p) => /^clothes\//.test(p.src)), 'düz duruşun kıyafet katmanı gol pozunda kullanılmaz')
      assert.equal(eq.clothes, clothes)
    }
  }
  assert.equal(A.GOAL_HEAD_CLIP, 'M0 0H512V325H292V365H220V325H0Z')
})

test('Canlı avatar (bölünmüş katman): kollar üst katmanda, göz kırpması kolların altında', () => {
  const L = A.layers({ ...KID, pose: 'pose_goal_yamal' }, 'x', undefined, undefined, 'erkek')
  assert.equal(L.goal, 'yamal')
  assert.equal(L.upper.at(-1).src, 'goal/yamal/arms.webp')
  assert.equal(L.blinkCover.at(-1).src, 'goal/yamal/arms.webp')
  assert.ok(L.lower.some((p) => p.sourceClip === A.GOAL_HEAD_CLIP))
})

test('Forma/sevinç yokken eski sahneler aynen çalışır', () => {
  const eq = { ...KID, pose: 'pose_hug', pet: 'pet_rabbit' }
  assert.equal(A.poseOf(eq, 'rabbit'), 'hug')
  const sp = A.sceneParts('rabbit', eq, 'x', 'erkek')
  assert.notEqual(sp.mode, 'gol')
  assert.ok(!sp.kid.some((p) => p.src.startsWith('goal/')))
  const held = A.sceneOf('cat', { ...KID, held: 'held_football', pose: 'pose_side' }, 'x', 'erkek', true, true)
  assert.equal(held.item, 'football')
})

test('Dükkân: yedek forma yok, çıkış düğmeleri, poz listesi', () => {
  const shop = read('src/student/Shop.tsx')
  assert.doesNotMatch(shop, /mavi|antrenman/i)
  assert.match(shop, /Formayı çıkar/)
  assert.match(shop, /Sevinci bırak/)
  assert.match(shop, /!!goalKey\(it\.id\)/) // gol pozları hayvandan bağımsız listelenir
})

test('Forma poz denemesinde geçici çıkar ve kalıcı takmada önce forma için onay gerekir', () => {
  const eq = { clothes: 'clothes_jersey_yamal', pet: 'pet_parrot', pose: 'pose_shoulder' }
  assert.deepEqual(A.hiddenParts('cat', eq), [{ slot: 'pose', by: ['clothes'] }])
  const trial = A.tryOn('cat', eq, A.NO_TRIAL, 'pose', 'pose_shoulder')
  assert.deepEqual(trial.cleared, { clothes: 'pose' })
  assert.equal(A.sceneOf('cat', A.previewOf(eq, trial), 'x', 'erkek', true, true).pose, 'shoulder')
  assert.deepEqual(A.equipConflicts('cat', eq, 'pose', 'pose_shoulder'), ['clothes'])
  assert.deepEqual(A.equipConflicts('cat', { ...eq, clothes: undefined }, 'clothes', eq.clothes), [])
})

test('Görseli bekleyen poz, mevcut alışverişi ve formayı koruyarak öğrenci sahnesinden ve denemeden çıkar', () => {
  const id = 'pose_goal_yildiz'
  assert.equal(A.goalKey(id), 'yildiz')
  assert.equal(A.isPausedPose(id), true)
  assert.equal(A.isPausedPose('clothes_jersey_yildiz'), false)
  assert.deepEqual(Object.keys(POSES).filter(p => !A.isPausedPose('pose_goal_' + p)), ['icardi', 'yamal', 'trossard'])
  for (const animal of ['cat', 'rabbit', 'horse']) {
    const eq = Object.freeze({ ...KID, pose: id, hat: 'hat_crown', clothes: 'clothes_jersey_yildiz' })
    const sp = A.sceneParts(animal, eq, 'x', 'erkek')
    assert.notEqual(sp.mode, 'gol')
    assert.ok(!sp.kid.some(p => p.src.startsWith('goal/yildiz/')))
    assert.ok(sp.kid.some(p => p.src === 'goal/side/yildiz.webp'))
    assert.ok(sp.kid.some(p => p.src.startsWith('hat/')))
    assert.deepEqual(A.tryOn(animal, KID, A.NO_TRIAL, 'pose', id), A.NO_TRIAL)
    assert.equal(eq.pose, id)
  }
})
