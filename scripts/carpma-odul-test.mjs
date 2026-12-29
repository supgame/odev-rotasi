import assert from 'node:assert/strict'
import test from 'node:test'
import { demoRanks } from '../src/race/model.ts'
import { starsForRank } from '../src/race/prizes.ts'

test('ilk üç derece 6, 4 ve 2 yıldız, sonraki dereceler 0 yıldız', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 21].map(starsForRank), [6, 4, 2, 0, 0, 0])
})

const pupils = ['Ada', 'Bora', 'Cem', 'Deniz'].map(name => ({ id: name, display_name: name, grade: 4 }))
const finish = (id, seconds) => ({
  id, start: 0, finish: seconds * 1000, questions: [[12, 10]], answers: [120],
})

test('sıra ortaksa yıldız sayısı aynı kalır ve atlanan sıra ödül getirmez', () => {
  const results = [finish('Ada', 10), finish('Bora', 10), finish('Cem', 12), finish('Deniz', 15)]
  const rows = demoRanks(results, pupils, 'Bora', 20_000)
  assert.deepEqual(rows.map(row => [row.rank, starsForRank(row.rank)]), [[1, 6], [1, 6], [3, 2], [4, 0]])
  assert.equal(starsForRank(rows.find(row => row.mine).rank), 6)
})

test('öğrenci ve öğretmen aynı sıradan aynı yıldız sayısını görür', () => {
  const results = [finish('Ada', 16)]
  const calculateMine = () => demoRanks(results, pupils, 'Ada', 20_000).find(row => row.mine)
  assert.equal(starsForRank(calculateMine().rank), 6)

  results.push(finish('Bora', 10), finish('Cem', 12), finish('Deniz', 14))
  const teacherView = demoRanks(results, pupils, undefined, 20_000)
  assert.equal(calculateMine().rank, 4)
  assert.equal(starsForRank(calculateMine().rank), 0)
  assert.deepEqual(teacherView.map(row => [row.name, starsForRank(row.rank)]),
    [['Bora', 6], ['Cem', 4], ['Deniz', 2], ['Ada', 0]])
})
