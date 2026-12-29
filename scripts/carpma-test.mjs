import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { demoRace, demoRanks, previewRace, rankForPoints, testRace } from '../src/race/model.ts'
import { starsForRank } from '../src/race/prizes.ts'
import bank from '../src/race/pairs.json' with { type: 'json' }

const pupils = ['a','b','c','d','e','f'].map((id,i) => ({ id, display_name:id, grade:i === 5 ? 3 : 4 }))
const solve = (q, correct) => q.map(([a,b],i) => i < correct ? a*b : 0)
test('20 ayrı işlem, her çarpana beş soru, yıllık sınıra ve sunucuya uyuyor', () => {
  const sql = readFileSync('supabase/migrations/0054_carpma.sql', 'utf8')
  assert.deepEqual(JSON.parse(sql.match(/jsonb_array_elements\('(\[.*?\])'\)/s)[1]), bank)
  assert.equal(new Set(bank.map(([n]) => n)).size,20)
  assert.equal(bank.length,20)
  for (const factor of [10,100,25,50]) assert.equal(bank.filter(([,n])=>n===factor).length,5)
  for (const [n,factor] of bank) {
    assert.ok(n>=10 && n<=99 && n*factor<=9999)
    if(factor===25 || factor===50) assert.equal(n%(100/factor),0)
  }
})
test('okuma başlatmaz, derece eşitliği, hız ve doğru sayısı, sürenin dolması', () => {
  const races=[]
  const act=(id,action,now,answers=[]) => demoRace(races,pupils,id,action,answers,now)
  assert.equal(act('a','read',0).state,'ready')
  assert.equal(races.length,0)
  assert.throws(()=>act('f','start',0))
  for(const [id,correct,ms] of [['a',18,60000],['b',19,120000],['c',19,110001],['d',19,111000],['e',20,300000]]) {
    const q=act(id,'start',0).questions
    const repeated=act(id,'start',2000)
    assert.deepEqual(repeated.questions,q)
    assert.equal(repeated.remainingMs,298000)
    const result=act(id,'save',ms,solve(q,correct))
    assert.equal(result.state,'finished')
    assert.deepEqual(result.questions,[])
    assert.deepEqual(result.answers,[])
    assert.deepEqual(act(id,'save',ms+1000,solve(q,20)),result)
  }
  const rows=demoRanks(races,pupils,undefined,300001)
  assert.deepEqual(rows.map(r=>[r.name,r.rank,r.points]),[['c',1,19189],['d',1,19189],['b',3,19180],['a',4,18240],['e',5,0]])
  assert.ok(rows.every(r=>!r.mine))
  assert.deepEqual(act('d','read',300001).rows.map(r=>({...r,mine:false})),rows)
})
test('farklı sekme, yeniden giriş ve yarım turun kesinleşmesi',()=>{
  const races=[]
  const act=(action,now,answers=[])=>demoRace(races,pupils,'a',action,answers,now)
  const q=act('start',0).questions
  const first=solve(q,20).slice(0,3)
  act('save',50,first)
  for(const a of [[], [0,0,0,0], [...first,1.1], [...first,10000], [...first,-1], new Array(21).fill(1)]) {
    assert.deepEqual(act('save',150,a).answers,first)
  }
  assert.deepEqual(act('read',9999).answers,first)
  assert.deepEqual(act('start',300000).rows,[{rank:1,name:'a',mine:true,seconds:300,points:3000,correct:3}])
})
test('iki ayrı öğretmen denemesi bağımsız',async()=>{
  const one=previewRace('A'), two=previewRace('B')
  const r=await one.request('start',[])
  assert.deepEqual(r.questions,bank)
  assert.equal((await one.request('save',solve(bank,20))).rows[0].correct,20)
  assert.equal((await two.request('read',[])).state,'ready')
})

test('geciken okuma süreyi uzatmaz, gidiş ve dönüş gecikmesi ayrı', async () => {
  const { raceClock } = await import('../src/race/model.ts')
  const epoch = 1800000000000
  const clock = raceClock()
  clock({state:'ready',serverMs:epoch},0)
  const state={state:'playing',serverMs:epoch+1,remainingMs:2000}
  assert.equal(clock(state,1801),2001)
  assert.equal(clock({...state,serverMs:epoch+1000,remainingMs:1001},6000),2001)
  const outbound=raceClock()
  assert.equal(outbound({...state,serverMs:epoch+1801},1801),3801)
  assert.equal(outbound({...state,remainingMs:1800,serverMs:epoch+2001},4900),3801)
  const slow = raceClock()
  slow({state:'ready',serverMs:epoch+2500},5000)
  assert.equal(slow({...state,serverMs:epoch+7500,remainingMs:300000},10000),310000)
  assert.equal(slow({...state,serverMs:epoch+15000,remainingMs:292500},15010),307510)
})

test('yalnız deneme profilinde tek dokunuşla ve yanlış yanıttan sonra 20/20, yeniden deneme ve yalıtım', async () => {
  const three = testRace('Aynı isim')
  const four = testRace('Aynı isim')
  assert.equal(three.draftKey, undefined)
  assert.equal(previewRace('Aynı isim').practice, undefined)
  const read = c => c.request('read', [])
  for (const c of [three, four]) {
    for (let n = 0; n < 2; n++) {
      c.practice.fill()
      const state = await read(c)
      assert.equal(state.state, 'finished')
      assert.deepEqual(state.rows.map(r => [r.correct, r.mine, r.rank]), [[20, true, 1]])
    }
    c.practice.reset()
    assert.equal((await read(c)).state, 'ready')
    await c.request('start', [])
    await c.request('save', [0, 0, 0])
    c.practice.fill()
    assert.equal((await read(c)).rows[0].correct, 20)
    c.practice.reset()
    assert.equal((await read(c)).rows.length, 0)
    assert.equal((await read(c === three ? four : three)).state, 'ready')
  }
})

test('sınıf tablosu okunurken deneme sonucu ayrı kalır, eşit puan aynı sırayı ve yıldızı alır', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: 10_000 })
  const rows = [
    { rank: 1, name: 'Deneme ile aynı ad', mine: false, correct: 20, seconds: 5, points: 20295 },
    { rank: 2, name: 'Öğrenci B', mine: false, correct: 20, seconds: 10, points: 20290 },
    { rank: 2, name: 'Öğrenci C', mine: false, correct: 20, seconds: 10, points: 20290 },
    { rank: 4, name: 'Öğrenci D', mine: false, correct: 19, seconds: 6, points: 19294 },
  ]
  const original = structuredClone(rows)
  rows.forEach(Object.freeze)
  Object.freeze(rows)
  let reads = 0
  const client = testRace('Deneme ile aynı ad', async () => {
    if (++reads === 1) throw new Error('Bağlantı hatası')
    return rows
  })

  assert.deepEqual((await client.request('read', [])).rows, [])
  const started = await client.request('start', [])
  t.mock.timers.tick(10_000)
  const finished = await client.request('save', solve(started.questions, 20))
  assert.equal(finished.state, 'finished')
  assert.deepEqual(finished.rows, [])
  assert.deepEqual(finished.practiceScore, { correct: 20, seconds: 10, points: 20290 })
  assert.equal(reads, 0)
  await assert.rejects(client.readRanks(), /Bağlantı hatası/)
  assert.deepEqual(await client.request('read', []), finished)

  const standings = await client.readRanks()
  const projected = rankForPoints(standings, finished.practiceScore.points)
  assert.equal(projected, 2)
  assert.equal(starsForRank(projected), 4)
  assert.equal(rankForPoints(standings, 20289), 4)
  assert.equal(rankForPoints(standings, 20296), 1)
  assert.equal(rankForPoints([], 20290), 1)
  assert.deepEqual(standings, original)

  client.practice.reset()
  assert.equal((await client.request('read', [])).practiceScore, undefined)
  client.practice.fill()
  const refilled = await client.request('read', [])
  assert.equal(refilled.practiceScore.correct, 20)
  assert.deepEqual(refilled.rows, [])
  assert.equal(reads, 2)
})
