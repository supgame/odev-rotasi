import { readFileSync, readdirSync, statSync } from 'node:fs'
import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { matchMotionWeek, isPlannedMotionWeek, createMotionPreviewDrafts, isImportableMotionWeek, isMotionWorkbook, isWorkbookRecord, parseWorkbookPackage, scoreWorkbook } from '../src/motion/IntegrationWeek.ts'
import { parseQuestions } from '../src/teacher/questionText.ts'
const json = name => JSON.parse(readFileSync('src/motion/'+name+'.json','utf8'))
const lessons = json('lessons')
const questions = json('questions')
test('Her sahnenin ayrı ses dosyası var',()=>{
  const names=[]
  assert.equal(Object.keys(lessons).length,4)
  assert.equal(Object.keys(questions).length,20)
  for(const [key,group] of Object.entries({...lessons,...questions})){
    assert.ok(group.length>=2)
    group.forEach((frame,i)=>{
      assert.ok(frame.say.trim())
      const name=key+'-'+i+'.mp3'
      names.push(name)
      assert.ok(statSync('public/motion/'+name).size>1800)
      if(frame.clock)assert.ok([0,15,30,45].includes(frame.clock[1]))
      if(frame.factor)assert.ok(frame.factor<10 && frame.top<100)
      if(frame.focus==='result') assert.equal(frame.factor*frame.top,Number(frame.result))
    })
  }
  assert.deepEqual(names.sort(),readdirSync('public/motion').filter(n=>n.endsWith('.mp3')).sort())
  assert.deepEqual(questions['4-0'].map(f=>f.focus).filter(Boolean),['tens','ones','left','right'])
  const times = new Set(lessons['3m'].map(f => f.digital).filter(Boolean))
  for (const t of ['08.00','10.30','07.15','09.45','06.15']) assert.ok(!times.has(t), 'Anlatımda bağımsız sorunun saati kullanıldı')
  const products = new Set(lessons['4m'].map(f => f.top+'x'+f.factor))
  for (const task of ['32x3','21x4','46x3','27x3','58x4']) assert.ok(!products.has(task))
  assert.ok(questions['3-5'][1].caption.includes('bahçede'))
  assert.ok(!questions['3-7'][1].caption.includes('Ankara'))
})
test('İki öğretmen denemesi arasında cevap geçişi yok',()=>{
  const a=createMotionPreviewDrafts(),b=createMotionPreviewDrafts()
  a.setItem('x','1')
  assert.equal(b.getItem('x'),null)
  a.removeItem('x')
  assert.equal(a.getItem('x'),null)
})
const dir=process.argv[2]
for(const grade of [3,4])test(grade+'. sınıf • gerçek panel metni ile tarih, sıra ve seçenekler',{skip:!dir},()=>{
  const parsed=parseQuestions(readFileSync(dir+'/'+grade+'-sinif-panel.txt','utf8'))
  assert.deepEqual(parsed.errors,[])
  const row={grade,questions:parsed.questions,title:'Matematik ve Türkçe 18.12.26–21.12.26 '+(grade===3?'Saat okuma / Büyük harflerin kullanımı':'Alt alta çarpma / Atasözleri'),opens_at:'2026-12-18T14:00:00Z',closes_at:'2026-12-21T06:00:00Z'}
  assert.ok(isPlannedMotionWeek(row,grade))
  assert.ok(isImportableMotionWeek(row))
  assert.ok(!isImportableMotionWeek({...row,opens_at:'2026-12-18T12:00:00Z'}))
  assert.equal(matchMotionWeek(row)?.grade,grade)
  assert.equal(matchMotionWeek({...row,closes_at:row.opens_at}),null)
  assert.equal(matchMotionWeek({...row,questions:parsed.questions.slice(1)}),null)
  for(const [i,q] of row.questions.entries()){
    assert.ok(questions[grade+'-'+i])
    assert.equal(new Set(q.options).size,3)
    assert.ok(q.explanation && q.options[q.answer])
    q.options.reverse()
    assert.deepEqual(matchMotionWeek(row).optionOrder[i],[2,1,0])
  }
  row.questions[0].text+='?'
  assert.equal(matchMotionWeek(row),null)
})

test('Anlatım durakları yalnız derste, seçenekler ayrı ve çözüm bir sonraki adımda', () => {
  let total = 0
  for (const [topic, frames] of Object.entries(lessons)) {
    assert.ok(frames.some(frame => frame.practice), topic)
    for (const [i, frame] of frames.entries()) {
      const p = frame.practice
      if (!p) continue
      total++
      assert.ok(p.prompt.trim() && p.hint.trim() && frames[i + 1]?.say, topic)
      assert.ok(p.choices.length >= 2 && p.choices.every(s => s.trim()), topic)
      assert.equal(new Set(p.choices).size, p.choices.length)
      assert.ok(Number.isInteger(p.correct) && p.choices[p.correct], topic)
    }
  }
  assert.equal(total, 11)
  for (const frame of Object.values(questions).flat()) {
    assert.equal(frame.practice, undefined)
    assert.equal('correct' in frame, false)
  }
})

test('Basamak tanıtımı, tarafsız yer seçimi, çözüm ve elde doğru sırada', () => {
  const m = lessons['4m']
  const i = m.findIndex(f => f.top === 13 && f.practice)
  assert.deepEqual(m.slice(i - 2, i).map(f => [f.focus, f.note]), [['tens', '1 onluk'], ['ones', '3 birlik']])
  assert.equal(m[i].focus, undefined)
  assert.equal(m[i].factor, undefined)
  assert.equal(m[i].note, undefined)
  assert.match(m[i].practice.prompt, /13 × 2/)
  assert.equal(m[i].practice.choices[m[i].practice.correct], '3’ün altına')
  assert.equal(m[i + 1].cue, 'factor')
  assert.equal(m[i + 1].factor, 2)
  assert.deepEqual(m.filter(f => f.cue === 'write').map(f => f.result), ['6', '26', '1', '141'])
  const split = m.findIndex(f => f.cue === 'split')
  assert.equal(m[split].note, '21 = 2 onluk + 1 birlik')
  assert.equal(m[split + 1].carry, undefined)
  assert.equal(m[split + 2].carry, 2)
  assert.ok(m.every(f => !/^[0-9]+ [×+] [0-9]+ = [0-9]+ onluk$/.test(f.note ?? '')))
  for (const frame of questions['4-0'].slice(-2)) {
    assert.equal(frame.note, '32 × 3')
    assert.equal(frame.factor, undefined)
  }
})

test('Defter paketi doğrulanır, puan paydası yalnız çoktan seçmeli', () => {
  const mc = (id, answer) => ({ id, type: 'mc', text: id, options: ['a', 'b'], answer })
  const first = { ...mc('q1', 1), defterHtml: '<p>x</p>', defterSurum: 'aralik18-v1' }
  const questions = [first, mc('q2', 0), { id: 'q3', type: 'open', text: 'Yaz', options: [] }]
  const all = [...questions, ...Array.from({ length: 27 }, (_, i) => mc('m'+i, 0)),
    ...Array.from({ length: 47 }, (_, i) => ({ ...questions[2], id: 'a'+i }))]
  const pack = parseWorkbookPackage({ grade: 4, title: 'T', questions: all })
  assert.equal(pack.questions.length, 77)
  assert.equal(typeof parseWorkbookPackage({ grade: 4, title: 'T', questions }), 'string')
  assert.equal(typeof parseWorkbookPackage({ grade: 3, title: 'T', questions: all }), 'string')
  assert.equal(pack.questions[0], questions[0])
  assert.equal(typeof parseWorkbookPackage({ grade: 4, title: 'T', questions: [{ ...first, defterSurum: 'x' }, ...all.slice(1)] }), 'string')
  assert.equal(typeof parseWorkbookPackage({ grade: 5, title: 'T', questions }), 'string')
  assert.equal(typeof parseWorkbookPackage({ grade: 4, title: 'T', questions: [first, mc('q1', 0)] }), 'string')
  assert.equal(typeof parseWorkbookPackage({ grade: 4, title: 'T', questions: [first, { ...mc('q2', 5) }] }), 'string')
  assert.deepEqual(scoreWorkbook(questions, { q1: 1, q2: '1', q3: ' cevap ' }), { correct: 1, total: 2, openGiven: 1, openTotal: 1 })
  assert.deepEqual(scoreWorkbook(questions, { q1: 0 }), { correct: 0, total: 2, openGiven: 0, openTotal: 1 })
  assert.ok(isWorkbookRecord(questions) && !isWorkbookRecord([mc('q2', 0)]))
  const row = { id: 'x', grade: 4, title: 'Matematik ve Türkçe 18.12.26–21.12.26 Alt alta çarpma / Atasözleri', opens_at: '2026-12-18T14:00:00Z', closes_at: '2026-12-21T06:00:00Z', questions }
  assert.ok(isMotionWorkbook(row, 4) && !isMotionWorkbook(row, 3) && !isImportableMotionWeek(row))
  assert.ok(!isMotionWorkbook({ ...row, opens_at: '2026-12-18T12:00:00Z' }, 4))
})
