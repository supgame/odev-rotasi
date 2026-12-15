import assert from 'node:assert/strict'
import test, { after, before } from 'node:test'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'
import { customReward } from '../src/student/reward.ts'

// Örnek veri: gerçek öğrenci ya da ödev bilgisi değildir.
let vite, HomeScreen, TaskInstruction
before(async () => {
  vite = await createServer({ appType: 'custom', envFile: false, logLevel: 'error', server: { middlewareMode: true, ws: false, watch: null } })
  ;({ HomeScreen } = await vite.ssrLoadModule('/src/student/HomeScreen.tsx'))
  ;({ TaskInstruction } = await vite.ssrLoadModule('/src/student/IndividualTasks.tsx'))
})
after(() => vite?.close())

const home = (reward) => ({
  me: { id: 's', display_name: 'Deneme', animal: '🐱', equipped: {}, gender: 'kiz', grade: 3, stars: 0 },
  assignment: null, next_opens_at: null, my_result: null, past: [], classmates: [],
  goal: { target: 300, current: 10, reward },
})
const noop = () => {}
const page = (reward, current = 10) => renderToStaticMarkup(h(HomeScreen, {
  home: { ...home(reward), goal: { ...home(reward).goal, current } }, error: '', onRetry: noop, onStart: noop, onShowResult: noop, onShop: noop, onLogout: noop,
  token: 't', mediaDrafts: new Map(),
}))

test('boş ve eski ödülde yalnızca sandıkla yıldız ilerlemesi görünür', () => {
  for (const reward of ['Pazartesi 15 dakika oyun!', '  Pazartesi 15 dakika oyun!  ', '', '   ', null, undefined]) {
    assert.equal(customReward(reward), '')
    const html = page(reward)
    assert.match(html, /Sınıf sandığı/)
    assert.match(html, /Sınıfça 10 .*300 yıldız/)
    assert.doesNotMatch(html, /15 dakika/)
  }
})

test('öğretmenin yazdığı ödül korunur ve gösterilir', () => {
  assert.equal(customReward(' Film izleyelim '), 'Film izleyelim')
  const html = page('Film izleyelim')
  assert.match(html, /Sınıf sandığı/)
  assert.match(html, /Film izleyelim/)
})

const instruction = (text) => renderToStaticMarkup(h(TaskInstruction, { text }))

test('ilk paragraf yönerge, sonrası satırları korunan okuma metni', () => {
  assert.equal(instruction('İki cümleyi sesli oku.\n\nEce bir minder aldı.\nKedi mindere yattı.'),
    '<p class="individual-instruction">İki cümleyi sesli oku.</p><div class="individual-reading">Ece bir minder aldı.\nKedi mindere yattı.</div>')
  assert.equal(instruction('Oku.\r\n  \r\n\r\n  Bir.\r\n\r\nİki.\n\n'),
    '<p class="individual-instruction">Oku.</p><div class="individual-reading">  Bir.\n\nİki.</div>')
})

test('tek paragraflı yönergede metin kutusu yok', () => {
  assert.equal(instruction('\nHarfi yaz.\nFotoğrafını yükle.\n\n'),
    '<p class="individual-instruction">Harfi yaz.\nFotoğrafını yükle.</p>')
})

test('ödev yokken bölümde tek kısa cümle kalır, uzun açıklama çıkmaz', () => {
  const html = page('')
  assert.equal(html.split('Şu an açık ortak ödev yok.').length, 2)
  assert.equal(html.match(/hw-empty/g).length, 2) // bireysel ve ortak bölümün birer cümlesi
  assert.doesNotMatch(html, /hw-why|belli bir süre|süresi bitmiş olabilir/)
})

test('sandık son yıldız gelmeden açılmaz, hedef üstünde çubuk taşmaz', () => {
  assert.doesNotMatch(page('', 299), /Sınıf sandığı açıldı/)
  assert.match(page('', 300), /Sınıf sandığı açıldı/)
  assert.match(page('', 317), /aria-valuenow="300"/)
})
