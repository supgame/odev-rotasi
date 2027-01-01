import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { topicsFor } from '../src/student/topics.ts'
import { questionDisplay } from '../src/student/questionDisplay.ts'
import { readable } from '../src/winter/readable.ts'

const load = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8')
const week = JSON.parse(load('src/winter/week.json'))
const migration = load('supabase/migrations/0057_kis_kupasi.sql')
const model = load('src/winter/model.ts')
const allIds = new Set()
for (const [g, sizes] of [[3, [14,14,12]], [4, [16,14,5,8,7]]]) {
  const pack = week[g]
  test(g+'. sınıf · öğrenci paketi, dersler ve cevap eşleştirmesi', () => {
    assert.equal(pack.grade,g)
    const questions = pack.questions.map((q,i) => {
      assert.equal(q.answer,undefined)
      assert.equal(q.why,undefined)
      assert.equal(q.explanation,undefined)
      assert.equal(q.panelOptions.length,new Set(q.panelOptions).size)
      assert.ok([3,4].includes(q.panelOptions.length))
      if(q.kind==='match') {
        assert.equal(q.left.length,2)
        assert.deepEqual(q.choices.map(c=>c.length),[2,2])
        // Kartlar saniyeyi açık yazar, panel aynı birim için sn kısaltmasını da kullanır.
        const label = text => text.replaceAll(' saniye',' sn')
        assert.deepEqual(q.choices[0].flatMap(l=>q.choices[1].map(r=>label(l+' · '+r))),q.panelOptions.map(label))
      }
      if(q.kind==='fill')assert.ok(q.panelOptions.every(o=>/^\d+$/.test(o)))
      if(q.kind==='move')assert.ok(q.slot)
      return {id:'q'+(i+1),type:'mc',text:q.panelText,options:q.panelOptions}
    })
    const groups = topicsFor({title:pack.title,questions})
    assert.deepEqual(groups.map((p,i)=>(groups[i+1]?.start??questions.length)-p.start), sizes)
    assert.ok(questionDisplay(questions[0].text,0).preparation)
    for(const group of groups)assert.ok(pack.notes.some(n=>n.subject===pack.questions[group.start].subject))
    assert.equal(new Set(pack.questions.map(q=>q.kind)).size,4)
    assert.equal(pack.game.length,41)
    assert.equal(pack.cup.length,6)
    for(const q of [...pack.game,...pack.cup])assert.ok(q.options[q.answer] && q.why)
    for(const q of [...pack.questions,...pack.game,...pack.cup]) {
      assert.ok(!allIds.has(q.id))
      allIds.add(q.id)
    }
  })
  test(g+'. sınıf · uygulama ile veritabanı aynı haftayı ve kupayı doğrular', () => {
    const id = '0de60031-2026-4dec-a00'+g+'-0000000000'+pack.questions.length
    assert.ok(model.includes(id) && migration.includes(id))
    const encode = a=>Array.isArray(a)?'['+a.map(encode).join(', ')+']':JSON.stringify(a)
    const data = pack.questions.map((q,i)=>['q'+(i+1),'mc',q.panelText,q.panelOptions])
    assert.ok(migration.includes(createHash('sha256').update(encode(data)).digest('hex')))
    assert.ok(migration.includes('v_key := array['+pack.cup.map(c=>c.answer).join(',')+']'))
    assert.ok(migration.includes('v_sizes := array['+pack.cup.map(c=>c.options.length).join(',')+']'))
    assert.ok(load('supabase/KURULUM_TEK_SEFER.sql').includes(migration))
  })
}
test('Sayı grupları bölünmez, işlem ve sözcük araları korunur',()=>{
 assert.equal(readable('21 × 4 000 = 84 000 olur.'),'21 × 4\u00a0000 = 84\u00a0000 olur.')
})
