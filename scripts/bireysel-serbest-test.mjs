import assert from 'node:assert/strict'
import test from 'node:test'
import { buildTaskSteps } from '../src/student/taskSequence.ts'

// Tamamen uydurma kısa örnekler.
const kinds = steps => steps.map(s => s.kind)
const text = steps => steps.flatMap(s => [...s.lines, s.text, s.question, s.material, ...(s.options ?? [])]).filter(Boolean).join('\n')

test('tek başına başlat atlanır, ek yönergeli başlat cümlesi korunur', () => {
  const alone = buildTaskSteps({ kind: 'audio', instruction: 'Kaydı başlat.\nŞiiri oku.' })
  assert.ok(!text(alone).includes('Kaydı başlat'))
  const extra = buildTaskSteps({ kind: 'audio', instruction: 'Kaydı başlat ve bugünü anlat.' })
  assert.ok(text(extra).includes('Bugünü anlat.'))
  assert.ok(!text(extra).includes('Kaydı başlat'))
  assert.equal(extra.find(s => s.kind === 'read').record, true)
})

test('üç nokta ile biten ses metni düşmez', () => {
  const steps = buildTaskSteps({ kind: 'audio', instruction: 'Sesli oku.\n\nGeceydi, sessizdi…' })
  assert.ok(text(steps).includes('Geceydi, sessizdi…'))
  assert.equal(steps.find(s => s.kind === 'read').text, 'Geceydi, sessizdi…')
})

test('sayma isteği yoksa şekiller bölünmez, tırnaklı hikâye seçenek olmaz', () => {
  const shapes = buildTaskSteps({ kind: 'audio', instruction: 'Sesli oku.\n\n★ ★\n\nSon.' })
  assert.deepEqual(kinds(shapes), ['prep', 'read', 'send'])
  assert.ok(shapes[1].text.includes('★ ★'))
  const story = buildTaskSteps({ kind: 'audio', instruction: 'Hikâyeyi sesli oku.\n\n“Kuş uçtu.”\n“Kedi baktı.”' })
  assert.deepEqual(kinds(story), ['prep', 'read', 'send'])
  assert.equal(story[1].options, undefined)
  assert.ok(story[1].text.includes('“Kedi baktı.”'))
})

test('açık sayma isteğinde şekil hâlâ bölünür', () => {
  const steps = buildTaskSteps({ kind: 'audio', instruction: 'Önce yıldızları, sonra kareleri say.\n\n★ ★\n\n■' })
  assert.deepEqual(kinds(steps), ['prep', 'count', 'count', 'send'])
})

test('fotoğrafta şekil, tırnak ve boşluk öğretmenin sırasıyla korunur', () => {
  const steps = buildTaskSteps({ kind: 'photo', instruction: 'Deftere yaz.\n\n“bir”\n“iki”\n\n▲   ▲\n\nson …' })
  const m = steps.find(s => s.kind === 'write').material
  assert.equal(m, '“bir”\n“iki”\n\n▲   ▲\n\nson …')
})

test('yazma yoksa defter hazırlığı, uydurma yazı ve kontrol adımı eklenmez', () => {
  const steps = buildTaskSteps({ kind: 'photo', instruction: 'Yaptığın kulenin fotoğrafını çek.' })
  assert.deepEqual(kinds(steps), ['photo'])
  assert.equal(steps[0].lines[0], 'Yaptığın kulenin fotoğrafını çek.')
  const make = buildTaskSteps({ kind: 'photo', instruction: 'Bir kule yap. Yaptığın kulenin fotoğrafını çek.' })
  assert.deepEqual(kinds(make), ['write', 'photo'])
  assert.deepEqual(make[0].lines, ['Bir kule yap.'])
})

test('açık yazma görevinde hazırlık ve kontrol varsayımı kalır', () => {
  const steps = buildTaskSteps({ kind: 'photo', instruction: 'Bir cümle yaz. Fotoğrafını çek.' })
  assert.deepEqual(kinds(steps), ['prep', 'write', 'check', 'photo'])
})
