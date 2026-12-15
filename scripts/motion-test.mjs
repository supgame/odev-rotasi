import { readFileSync, readdirSync, statSync } from 'node:fs'
import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { matchMotionWeek, isPlannedMotionWeek, createMotionPreviewDrafts } from '../src/motion/IntegrationWeek.ts'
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
  const row={grade,questions:parsed.questions,title:'Matematik ve Türkçe 18.12.26–21.12.26 '+(grade===3?'Saat okuma / Büyük harflerin kullanımı':'Alt alta çarpma / Atasözleri'),opens_at:'2026-12-18T12:00:00Z',closes_at:'2026-12-21T06:00:00Z'}
  assert.ok(isPlannedMotionWeek(row,grade))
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
