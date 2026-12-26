import assert from 'node:assert/strict'
import test, { after, before } from 'node:test'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'
import { questionDisplay } from '../src/student/questionDisplay.ts'
import { parseQuestions, questionsToText } from '../src/teacher/questionText.ts'
import { topicsFor } from '../src/student/topics.ts'

const note = 'Kalemini ve defterini hazırla. Bu çalışmaya not verilmeyecek. Kopya çekmeden kendi başına dene.'
const prefix = 'Türkçe · '
const stem = 'Kapı açıldı. Sonra ne oldu?'
const full = prefix + note + ' ' + stem

test('yalnızca ilk sorunun başındaki eksiksiz hazırlığı ayırır ve ders etiketini korur', () => {
  assert.deepEqual(questionDisplay(full, 0), { text: prefix + stem, preparation: note })
  for (const [text, index] of [
    [full, 1], [prefix + stem, 0], [prefix + note, 0], [prefix + note + '  ', 0],
    [prefix + 'Bu cümleyi oku. ' + note, 0], [prefix + 'Kalemini ve defterini hazırla. ' + stem, 0],
    [note + ' ' + stem, 0], ['', 0],
  ]) assert.deepEqual(questionDisplay(text, index), { text, preparation: null })
})

let vite, HomeScreen, Quiz
before(async () => {
  vite = await createServer({ appType: 'custom', cacheDir: 'node_modules/.vite-hazirlik', envFile: false, logLevel: 'error', server: { middlewareMode: true, ws: false, watch: null } })
  ;({ HomeScreen } = await vite.ssrLoadModule('/src/student/HomeScreen.tsx'))
  ;({ Quiz } = await vite.ssrLoadModule('/src/student/Quiz.tsx'))
})
after(() => vite?.close())

const noop = () => {}
for (const grade of [3, 4]) {
  test(grade + '. sınıfta hazırlık konu listesinden önce bir kez görünür, soru ve cevaplar değişmez', () => {
    const raw = full + '\n* Kedi girdi.\n- Zil çaldı.\n! Örnek.\n\nMatematik · Üçten sonra kaç gelir?\n- 2\n* 4'
    const parsed = parseQuestions(raw)
    assert.deepEqual(parsed.errors, [])
    const assignment = {
      id: 'test', title: 'Türkçe ve Matematik 01.01.2030–04.01.2030 Okuma / Sayılar',
      closes_at: '2030-01-04T17:00:00Z', questions: parsed.questions,
    }
    const me = { id: 'ornek', display_name: 'Deneme', grade, animal: 'kedi', equipped: {}, gender: 'kiz', stars: 0 }
    const home = { me, assignment, my_result: null, past: [], classmates: [], goal: { target: 80, current: 2 } }
    const render = data => renderToStaticMarkup(h(HomeScreen, {
      home: data, error: '', onRetry: noop, onStart: noop, onShowResult: noop, onShop: noop, onLogout: noop,
      token: 'test', mediaDrafts: new Map(),
    }))
    const html = render(home)
    assert.equal(html.split(note).length, 2)
    assert.ok(html.indexOf('Başlamadan önce') < html.indexOf(note) && html.indexOf(note) < html.indexOf('hw-topic-0'))
    assert.doesNotMatch(render({ ...home, my_result: { correct: 2, total: 2, stars_earned: 12 } }), /hw-preparation/)
    assert.doesNotMatch(render({ ...home, assignment: null, next_opens_at: null }), /hw-preparation/)
    const normal = { ...assignment, questions: [{ ...assignment.questions[0], text: prefix + stem }] }
    assert.doesNotMatch(render({ ...home, assignment: normal }), /hw-preparation/)
    for (const startIndex of [0, 1]) {
      const quiz = renderToStaticMarkup(h(Quiz, {
        assignment, startIndex, token: null, trialDrafts: new Map(), onSubmit: noop, onCancel: noop,
        seed: me.id, equipped: {}, animal: me.animal, gender: me.gender,
      }))
      assert.doesNotMatch(quiz, /Kalemini|not verilmeyecek|Kopya çekmeden/)
      assert.ok(quiz.includes(startIndex ? assignment.questions[1].text : prefix + stem))
      for (const option of assignment.questions[startIndex].options) assert.ok(quiz.includes(option))
    }
    assert.deepEqual(topicsFor(assignment).map(t => t.start), [0, 1])
    assert.equal(questionsToText(assignment.questions), raw)
  })
}
