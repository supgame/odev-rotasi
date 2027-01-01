import assert from 'node:assert/strict'
import test from 'node:test'
import { confirmCupEntry } from './cupAccess.js'

const button = textContent => ({
  textContent, isConnected: true, attrs: {},
  setAttribute(k, v) { this.attrs[k] = v },
  removeAttribute(k) { delete this.attrs[k] },
})
for (const label of ['Bilgi Kupası’na geç', 'Yarışa başla', 'Yarışı tekrar oyna']) {
  test(label + ' açık kupa teyidi ister ve kapanışta eski puanı silmez', async () => {
    const action = button(label)
    assert.equal(await confirmCupEntry(action, async () => false), false)
    assert.equal(action.attrs['aria-disabled'], 'true')
    assert.match(action.textContent, /artık açık değil/)
    assert.equal(await confirmCupEntry(button(label), async () => true), true)
  })
}
test('Kesinti tekrar denenebilir, geç gelen cevap ayrılmış ekranda yarış başlatmaz', async () => {
  const action = button('Başla')
  assert.equal(await confirmCupEntry(action, async () => { throw Error('Ağ') }), false)
  assert.equal(action.attrs['aria-disabled'], undefined)
  let finish
  const reply = confirmCupEntry(action, () => new Promise(ok => { finish = ok }))
  assert.equal(action.attrs['aria-disabled'], 'true')
  action.isConnected = false
  finish(true)
  assert.equal(await reply, false)
})

test('Kaydı beklerken iki çıkış ve tekrar kapalı, hatada dönüş, yalnız başarıda yeni tur açık', async () => {
  const { showCupSave } = await import('./snow.js')
  const exits = [{}, {}]
  const again = {}
  const status = {}
  const panel = {
    querySelectorAll: selector => selector === '[data-action="exit"]' ? exits : [],
    querySelector: selector => ({ '[data-action="start-cup"]': again, '[data-role="save-status"]': status })[selector],
  }
  for (const error of ['Süre doldu.', 'Bağlantı kesildi.']) {
    showCupSave(panel, false)
    assert.ok(exits.every(b => b.disabled) && again.hidden)
    assert.match(status.textContent, /kaydediliyor/)
    showCupSave(panel, false, error)
    assert.ok(exits.every(b => !b.disabled) && again.hidden)
    assert.equal(status.textContent, error)
  }
  showCupSave(panel, true)
  assert.ok(exits.every(b => !b.disabled) && !again.hidden)
  assert.match(status.textContent, /kaydedildi/)
})

test('Yanıtı kaybolan ilk kayıt hakkında ikinci isteğin reddiyle hüküm verilmez', async () => {
  const { cupSaveError } = await import('./snow.js')
  for (const code of ['SET_KAPALI', 'OYUN_YOK']) {
    assert.match(cupSaveError(code, false), /kaydedilmedi/)
    assert.equal(cupSaveError('bağlantı', false), '')
    assert.doesNotMatch(cupSaveError(code, true), /kaydedilmedi|kaydedildi/)
    assert.match(cupSaveError(code, true), /doğrulayamadık.*ana sayfada/)
  }
})
