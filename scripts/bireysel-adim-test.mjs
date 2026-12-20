import assert from 'node:assert/strict'
import test, { after, before } from 'node:test'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'
import { buildTaskSteps, nextInSeries, paragraphs, sentences, splitInstruction, visibleTasks } from '../src/student/taskSequence.ts'

// Uydurma örnekler: gerçek öğrenci ya da ödev metni değildir, yalnız yönerge kalıbını taklit eder.
const PREP = 'Kalemini ve defterini hazırla. Not verilmeyecek. Kopya çekmeden kendin dene.'
const audioQuestion = { kind: 'audio', instruction: `${PREP}\nKaydı başlat. İki cümleyi sesli oku.\nSonra aynı kayıtta “Topu kim attı?” sorusunu cevapla.\n\nAli topu attı.\nTop çite takıldı.` }
const audioChoice = { kind: 'audio', instruction: `${PREP}\nKaydı başlat. Öyküyü sesli oku. İki sözden hangisi bu olaya uyuyor? Aynı kayıtta seçimini açıkla.\n\nBahçede fidan diktik. Her gün suladık.\n\n“Birinci söz.”\n“İkinci söz.”` }
const counting = { kind: 'audio', instruction: 'Sessiz bir yer seç.\nKaydı başlat. Şekilleri tek tek say.\nÖnce kalpleri, sonra kareleri, en son üçgenleri say. Sonunda kaç tane bulduğunu söyle.\n\n♥   ♥\n\n■   ■   ■\n■   ■   ■\n\n▲\n▲' }
const words = { kind: 'photo', instruction: 'Sözcükleri kullanıp bir cümle kur. Defterine yaz.\nSözcükler arasında boşluk bırak. Yazdığını oku.\nSayfanın fotoğrafını ekle.\n\nelma   •   sepet   •   koydu' }
const complete = { kind: 'photo', instruction: 'Kendini öyküdeki çocuğun yerine koy. Neden sevindin?\nSon cümleyi kendi sözlerinle tamamla. Defterine sadece o cümleyi yaz. Yazdığını sesli oku.\nSayfanın fotoğrafını ekle.\n\nKedim kayboldu. Komşumuz onu buldu.\n\nÇok sevindim çünkü …' }

const allText = steps => steps.flatMap(s => [...s.lines, s.text, s.question, ...(s.options ?? []), s.material, ...(s.shapes ?? []).map(r => r.join(' '))]).filter(Boolean).join('\n')
const squash = s => s.replace(/\s+/g, ' ').trim()

test('yönerge ve okuma metni eski kurala göre ayrılır', () => {
  assert.deepEqual(splitInstruction('Oku.\r\n  \r\n\r\n  Bir.\r\n\r\nİki.\n\n'), { directions: 'Oku.', reading: '  Bir.\n\nİki.' })
  assert.deepEqual(splitInstruction('\nHarfi yaz.\nFotoğrafını yükle.\n\n'), { directions: 'Harfi yaz.\nFotoğrafını yükle.', reading: '' })
  assert.deepEqual(paragraphs('A.\nB.\n\n  \n“C.”'), ['A.\nB.', '“C.”'])
  assert.deepEqual(sentences('Bir şey yap. İkinci “Ne oldu?” sorusunu cevapla.\nSon.'), ['Bir şey yap.', 'İkinci “Ne oldu?” sorusunu cevapla.', 'Son.'])
})

test('sesli okuma: hazırlık, yalnız metin + kayıt, yalnız gerçek soru, dinle-gönder', () => {
  const steps = buildTaskSteps(audioQuestion)
  assert.deepEqual(steps.map(s => s.kind), ['prep', 'read', 'question', 'send'])
  assert.deepEqual(steps[0].lines, ['Kalemini ve defterini hazırla.', 'Not verilmeyecek.', 'Kopya çekmeden kendin dene.'])
  assert.equal(steps[1].record, true)
  assert.equal(steps[1].text, 'Ali topu attı.\nTop çite takıldı.')
  assert.doesNotMatch(allText([steps[1]]), /Topu kim/)
  assert.equal(steps[2].question, 'Topu kim attı?')
  assert.deepEqual(steps[2].lines, ['Aynı kayıtta bu soruyu cevapla.'])
  assert.equal(steps[2].text, undefined)
  assert.doesNotMatch(allText(steps), /Kaydı başlat/) // düğme olur, metin olarak tekrar etmez
})

test('seçmeli soru: öykü okuma adımında, iki söz ve neden soru adımında', () => {
  const steps = buildTaskSteps(audioChoice)
  assert.deepEqual(steps.map(s => s.kind), ['prep', 'read', 'question', 'send'])
  assert.equal(steps[1].text, 'Bahçede fidan diktik. Her gün suladık.')
  assert.deepEqual(steps[1].lines, ['Öyküyü sesli oku.'])
  assert.deepEqual(steps[2].options, ['“Birinci söz.”', '“İkinci söz.”'])
  assert.deepEqual(steps[2].lines, ['İki sözden hangisi bu olaya uyuyor?', 'Aynı kayıtta seçimini açıkla.'])
})

test('sayma: her adımda tek grup, sırayla, adet ipucu yok, kayıt ilk grupta başlar', () => {
  const steps = buildTaskSteps(counting)
  assert.deepEqual(steps.map(s => s.kind), ['prep', 'count', 'count', 'count', 'send'])
  assert.deepEqual(steps.slice(1, 4).map(s => s.title), ['Kalpleri say', 'Kareleri say', 'Üçgenleri say'])
  assert.deepEqual(steps.slice(1, 4).map(s => !!s.record), [true, false, false])
  assert.deepEqual(steps[2].shapes, [['■', '■', '■'], ['■', '■', '■']]) // iki sıra, tek grup
  assert.deepEqual(steps[3].shapes, [['▲'], ['▲']])
  for (const step of steps.slice(1, 4)) {
    assert.equal(new Set(step.shapes.flat()).size, 1)
    assert.doesNotMatch(allText([{ ...step, shapes: [] }]), /\d/)
  }
})

test('fotoğraf: yazma yönergesi + malzeme, sonra kontrol, en son fotoğraf', () => {
  const steps = buildTaskSteps(words)
  assert.deepEqual(steps.map(s => s.kind), ['prep', 'write', 'check', 'photo'])
  assert.equal(steps[1].material, 'elma   •   sepet   •   koydu')
  assert.deepEqual(steps[1].lines, ['Sözcükleri kullanıp bir cümle kur.', 'Defterine yaz.', 'Sözcükler arasında boşluk bırak.'])
  assert.deepEqual(steps[2].lines, ['Yazdığını oku.'])
  assert.deepEqual(steps[3].lines, ['Sayfanın fotoğrafını ekle.'])
})

test('tamamlama: öyküyü oku-düşün, yalnız tamamlanacak cümleyle yaz, oku, fotoğraf', () => {
  const steps = buildTaskSteps(complete)
  assert.deepEqual(steps.map(s => s.kind), ['prep', 'think', 'write', 'check', 'photo'])
  assert.equal(steps[1].text, 'Kedim kayboldu. Komşumuz onu buldu.')
  assert.equal(steps[2].material, 'Çok sevindim çünkü …')
  assert.equal(steps[2].text, undefined)
  assert.doesNotMatch(allText([steps[2]]), /Kedim/)
  assert.deepEqual(steps[3].lines, ['Yazdığını sesli oku.'])
})

test('serbest ve eski görevlerde hiçbir cümle ve paragraf kaybolmaz', () => {
  const free = [
    { kind: 'photo', instruction: 'Harfi yaz.\nFotoğrafını yükle.' },
    { kind: 'audio', instruction: 'Şiirini ezbere söyle.' },
    { kind: 'photo', instruction: 'Bahçedeki bir yaprağı incele. Resmini çiz!\n\nYaprak yeşil.\n\n“Bir söz.”\n\n◆ ◆' },
    { kind: 'audio', instruction: 'Hazır olunca anlat. Dün ne yaptın? Neden?\nSonra bir şarkı söyle.\n\nİlk paragraf.\n\nİkinci paragraf.' },
    audioQuestion, audioChoice, counting, words, complete,
  ]
  for (const task of free) {
    const steps = buildTaskSteps(task)
    assert.equal(steps[0].kind, 'prep')
    assert.equal(steps.at(-1).kind, task.kind === 'audio' ? 'send' : 'photo')
    assert.equal(steps.filter(s => s.record).length, task.kind === 'audio' ? 1 : 0)
    const shown = squash(allText(steps))
    const { directions, reading } = splitInstruction(task.instruction)
    for (const s of sentences(directions)) {
      if (/^Kaydı başlat/.test(s) || /“[^”]*\?”/.test(s) || /^Önce .*sonra/.test(s)) continue
      assert.ok(shown.includes(squash(s)), `kayıp cümle: ${s}`)
    }
    for (const p of paragraphs(reading)) for (const line of p.split('\n')) assert.ok(shown.includes(squash(line)), `kayıp satır: ${line}`)
  }
})

const T = (id, title, closes_at = '2026-12-18T14:00:00Z') => ({ id, title, closes_at })

test('aynı teslim saatli 1. ve 2. ödev sırayla tek tek görünür; ilgisizler engellenmez', () => {
  const second = T('b', '2. İkinci'), first = T('a', '1. Birinci'), other = T('c', 'Şekiller'), later = T('d', '2. Başka gün', '2026-12-25T14:00:00Z')
  assert.deepEqual(visibleTasks([second, other, first, later]).map(t => t.id), ['a', 'c', 'd'])
  assert.deepEqual(visibleTasks([second, other]).map(t => t.id), ['b', 'c'])
  assert.equal(nextInSeries([second, other, later], first)?.id, 'b')
  assert.equal(nextInSeries([other, later], first), null)
  assert.equal(nextInSeries([second, first], other), null)
})

let vite, TaskStepView
before(async () => {
  vite = await createServer({ appType: 'custom', envFile: false, logLevel: 'error', server: { middlewareMode: true, ws: false, watch: null } })
  ;({ TaskStepView } = await vite.ssrLoadModule('/src/student/TaskSteps.tsx'))
})
after(() => vite?.close())

const recorder = (state = 'idle', extra = {}) => ({ supported: true, state, seconds: 12, error: '', start: async () => {}, stop: () => {}, busy: state !== 'idle', ...extra })
const noop = () => {}
const view = (task, step, props = {}) => renderToStaticMarkup(h(TaskStepView, {
  token: 't', task: { id: 'x', title: '1. Deneme', closes_at: '2026-12-18T14:00:00Z', submitted_at: null, ...task },
  steps: buildTaskSteps(task), step, setStep: noop, media: '', busy: false, decoding: false, closed: false, error: '',
  recorder: recorder(), locked: false, onBack: noop, onPhoto: noop, onClear: noop, onSubmit: noop, ...props,
}))

test('ekranda yalnız o adımın işi ve tek büyük birincil düğme var', () => {
  const prep = view(audioQuestion, 0)
  assert.match(prep, /Hazırım/)
  assert.doesNotMatch(prep, /Ali topu|Topu kim|Kaydı başlat|<audio/)
  assert.match(prep, /1\/4/)
  const read = view(audioQuestion, 1)
  assert.match(read, /Ali topu attı/)
  assert.match(read, /Kaydı başlat/)
  assert.match(read, /Önce soruya bak/)
  assert.doesNotMatch(read, /Topu kim|MB|1024/)
  const recording = view(audioQuestion, 1, { recorder: recorder('recording') })
  assert.match(recording, /Kayıt alınıyor/)
  assert.match(recording, /Kaydı bitir/)
  assert.match(recording, /Okudum, soruya geç/)
  const asking = view(audioQuestion, 2, { recorder: recorder('recording') })
  assert.match(asking, /Cevabını sesli söyle/)
  assert.match(asking, /Topu kim attı\?/)
  assert.doesNotMatch(asking, /Ali topu/)
  assert.match(asking, /Kaydı bitir/)
  assert.equal(asking.match(/Kaydı bitir/g)?.length, 1)
  assert.doesNotMatch(asking, /Aynı kayıtta bu soruyu cevapla/)
  for (const html of [prep, read, recording, asking]) assert.equal(html.match(/step-primary/g)?.length, 1)
})

test('gerçek ses yoksa gönder düğmesi yok; ses varsa dinle, sil, yeniden kaydet, gönder', () => {
  const empty = view(audioQuestion, 3)
  assert.doesNotMatch(empty, /Öğretmenime gönder|<audio/)
  assert.match(empty, /Henüz ses kaydın yok/)
  const ready = view(audioQuestion, 3, { media: 'data:audio/webm;base64,YQ==' })
  assert.match(ready, /<audio controls=""/)
  assert.doesNotMatch(ready, /autoplay/i)
  assert.match(ready, /Öğretmenime gönder/)
  assert.match(ready, /Kaydı sil/)
  assert.match(ready, /Yeniden kaydet/)
  const busy = view(audioQuestion, 3, { media: 'data:audio/webm;base64,YQ==', recorder: recorder('recording') })
  assert.doesNotMatch(busy, /Öğretmenime gönder/)
})

test('fotoğraf adımı yalnız çek/galeri; ön izlemede gönder; sonra sıradaki ödev', () => {
  const pick = view(words, 3)
  assert.match(pick, /Fotoğraf çek/)
  assert.match(pick, /Galeriden seç/)
  assert.doesNotMatch(pick, /Öğretmenime gönder|elma|MB/)
  const ready = view(words, 3, { media: 'data:image/jpeg;base64,YQ==' })
  assert.match(ready, /<img[^>]*ön izlemesi/)
  assert.match(ready, /Öğretmenime gönder/)
  const done = view({ ...words, submitted_at: '2026-12-18T10:00:00Z' }, 3, { onNext: noop })
  assert.match(done, /Sıradaki ödev/)
  assert.match(done, /öğretmenine ulaştı/)
  const doneLast = view({ ...words, submitted_at: '2026-12-18T10:00:00Z' }, 3)
  assert.doesNotMatch(doneLast, /Sıradaki ödev/)
})

test('kayıtsız ön bakış ve sesli cevap yönlendirmesi', () => {
  const read = view(audioQuestion, 1)
  assert.match(read, /Önce soruya bak/)
  assert.doesNotMatch(read, /Topu kim/)
  const question = view(audioQuestion, 2)
  assert.match(question, /Soruya göz at/)
  assert.doesNotMatch(question, /Cevabını sesli söyle/)
  assert.match(question, /Metne dönüp kaydı başlat/)
  assert.match(question, /Şu an sesin kaydedilmiyor/)
  assert.match(question, /Metne dön/)
  assert.doesNotMatch(question, />İleri</)
  assert.match(view(audioChoice, 2, { recorder: recorder('recording') }), /Seç ve söyle/)
  assert.match(view(counting, 1), /Sonraki şekillere bak/)
  assert.match(view(counting, 3), /İlk gruba dön/)
  assert.match(view(audioQuestion, 1, { recorder: recorder('idle', { supported: false }) }), /bir büyüğünden yardım iste/)
})

test('tek ses adımında kayda doğrudan başlanır ve hayalî soru yoktur', () => {
  const read = view({ kind: 'audio', instruction: 'En sevdiğin rengi söyle.' }, 1)
  assert.match(read, /Kaydı başlat/)
  assert.doesNotMatch(read, /Metne dön|soruya bak|şekillere bak/)
  assert.doesNotMatch(view(audioQuestion, 2), /step-back/)
})

test('şekli adıyla sorar, iki sıra tek toplamdır ve cevap gösterilmez', () => {
  const sample = { kind: 'audio', instruction: 'Şekilleri tek tek say. Sonunda kaç tane bulduğunu söyle.\n\n★ ★\n\n□ □\n□ □\n\n△ △' }
  const first = view(sample, 1)
  assert.match(first, /Her yıldıza bir kez dokun/)
  assert.match(first, /Kaç yıldız var/)
  assert.match(first, /Önce “Kaydı başlat”/)
  assert.equal(first.match(/aria-pressed="false"/g)?.length, 2)
  const rec = { recorder: recorder('recording') }
  const middle = view(sample, 2, rec)
  assert.match(middle, /Alt sırada kaldığın sayıdan devam et/)
  assert.match(middle, /İki sırada toplam kaç kare var/)
  assert.match(middle, /Üçgenlere geç/)
  assert.doesNotMatch(middle, /Önce “Kaydı başlat”|[4D]ört kare|4 kare/)
  assert.match(view(sample, 3, rec), /Kaç üçgen var/)
  assert.match(view({ ...sample, instruction: 'Sadece içi dolu olanları say.\n\n★ ☆' }, 1), /Sadece içi dolu olanları say/)
})
