import assert from 'node:assert/strict'
import test from 'node:test'
import { topicsFor } from '../src/student/topics.ts'

// Örnek veri: gerçek öğrenci ya da ödev bilgisi değildir.
const title = 'Matematik ve Türkçe 01.01.2030 - 05.01.2030 Toplama / Eş Anlam'
const ask = (...subjects) => subjects.map((s, k) => ({ id: `q${k}`, text: `${s} · Örnek soru ${k + 1}` }))
const run = (...subjects) => topicsFor({ title, questions: ask(...subjects) })
const whole = [{ title: 'Toplama / Eş Anlam', start: 0 }]

test('başlıkla eşleşen iki ders grubu iki konuya bölünür', () => {
  assert.deepEqual(run('Matematik', 'Matematik', 'Türkçe'), [
    { title: 'Toplama', start: 0 },
    { title: 'Eş Anlam', start: 2 },
  ])
})

test('gruplar başlıktakinin tersi sıradaysa tek konu kalır', () => {
  assert.deepEqual(run('Türkçe', 'Matematik'), whole)
})

test('gruplardan biri eksikse tek konu kalır', () => {
  assert.deepEqual(run('Matematik', 'Matematik'), whole)
})

test('ders etiketi olmayan soru varsa tek konuya döner', () => {
  const questions = [...ask('Matematik', 'Türkçe'), { id: 'x', text: 'Etiketsiz örnek soru' }]
  assert.deepEqual(topicsFor({ title, questions }), whole)
})
