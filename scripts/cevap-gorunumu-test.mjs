import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'
import { buildResult } from '../src/teacher/resultsProgress.ts'
import week from '../src/winter/week.json' with { type: 'json' }

// Vite ile uygulamadaki TSX'i yükle. Dinleme portu ve öğrenci oturumu açılmaz.
const vite = await createServer({
  configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, hmr: false, watch: null },
})
after(() => vite.close())
const { AnswerReviewDialog } = await vite.ssrLoadModule('/src/teacher/AnswerReview.tsx')
const { Activity } = await vite.ssrLoadModule('/src/winter/Activity.tsx')

const student = { id: 'demo', display_name: 'Deneme' }
function render(component, props) {
  // Sayı girişi ve etiketi için React her ağaçta farklı bir kimlik üretir.
  return renderToStaticMarkup(createElement(component, props)).replace(/_R_\w+_/g, '_id_')
}
function fixture(pack) {
  const questions = pack.questions.map((q, i) => ({
    id: 'q' + (i + 1), type: 'mc', text: q.panelText, options: q.panelOptions, answer: 0,
  }))
  return { id: 'demo', title: pack.title, grade: pack.grade, questions }
}
function review(assignment, answers) {
  const result = buildResult(assignment.questions, student.id, undefined, { answers })
  return render(AnswerReviewDialog, { assignment, result, student, onClose() {} })
}

for (const pack of Object.values(week)) {
  test(pack.grade + '. sınıf · her sorunun yanlış filtresindeki görünümü öğrenci etkinliğiyle aynı ve salt okunur', () => {
    const assignment = fixture(pack)
    for (const [i, item] of pack.questions.entries()) {
      const { id, options } = assignment.questions[i]
      // Tek yanlışın süzülmüş listedeki konumu her zaman 0, asıl soru numarası değişir.
      const value = options.length - 1
      const html = review(assignment, { [id]: value })
      const expected = render(Activity, { item, options, value, disabled: true, onPick() {} })
      assert.ok(html.includes(expected), item.id)
      assert.doesNotMatch(expected, /<(button|input)\b(?![^>]*disabled)/)
      assert.ok(!expected.includes('|'), item.id)
      if (item.data?.includes('|')) {
        const rows = item.data.split('\n').filter(line => line.includes('|'))
        assert.equal(expected.match(/<th scope="row">/g)?.length, rows.length - 1, item.id)
        assert.equal(expected.match(/<th scope="col">/g)?.length, rows[0].split('|').length, item.id)
      }
      if (item.kind !== 'pick') {
        assert.doesNotMatch(html, /<dd>[✓✗] [A-D]\)/)
        assert.ok(html.includes('Salt okunur'))
      }
    }
  })
}

test('Örtü deneyinde tablo ve iki cevap birlikte görünür. Değişmiş bir sürüme eski tablo eklenmez', () => {
  const assignment = fixture(week[3])
  const html = review(assignment, { q36: 2 })
  assert.match(html, /<th [^>]*>Örtü<\/th><th [^>]*>Alttaki peçete<\/th>/)
  assert.ok(html.includes('<th scope="row">M</th><td>Islandı</td>'))
  assert.ok(html.includes('<th scope="row">N</th><td>Kuru kaldı</td>'))
  assert.ok(html.includes('✗ C) N · Sıvı') && html.includes('✓ A) N · Katı'))
  assignment.questions[35].text = 'Başka bir soru'
  const changed = review(assignment, { q36: 2 })
  assert.ok(changed.includes('Başka bir soru'))
  assert.doesNotMatch(changed, /winter-item|<table /)
})
