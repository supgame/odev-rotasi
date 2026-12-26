import assert from 'node:assert/strict'
import { test } from 'node:test'
import { aimFromDrag, GOAL_LINE, guardedGoal, guardPeriod, KEEPER_LINE, keeperPosition, makeGoals, parseWeatherBars, PUCK_START, SHOT_MS, shotPosition, traceShot } from './rink.ts'
import bank from '../starRounds.json' with { type: 'json' }

test('Dokunmak, tutmak, aşağı çekmek ve küçük titreme atış oluşturmaz', () => {
  for (const [x, y] of [[360, 516], [363, 513], [506, 517], [360, 549], [300, 495]]) {
    assert.equal(aimFromDrag(PUCK_START, { x, y }), null)
  }
})

test('Yönü kısa kaydırmak ve tabelaya kadar sürüklemek aynı kaleye gider, çizgide sıçramaz', () => {
  for (const count of [3, 4]) {
    const goals = makeGoals(count)
    for (const [index, goal] of goals.entries()) {
      for (const fraction of [.1, .42, .9, 1]) {
        const aim = aimFromDrag(PUCK_START, {
          x: PUCK_START.x + (goal.x - PUCK_START.x) * fraction,
          y: PUCK_START.y + (GOAL_LINE - PUCK_START.y) * fraction,
        })
        assert.ok(Math.abs(aim - goal.x) < 1e-8)
      }
      for (const x of [298, 360, 421, 422]) for (const y of [463, 516, 569]) {
        const start = { x, y }
        for (const endY of [92, 150, 240, 241, 242]) {
          const aim = aimFromDrag(start, { x: goal.x, y: endY })
          assert.equal(traceShot(aim, goals, 0, false, false).choice, index)
        }
        for (const endX of [80, 230, 360, 490, 640]) {
          assert.ok(Math.abs(aimFromDrag(start, { x: endX, y: 242 }) - endX) < 2)
        }
      }
    }
  }
})

test('Aynı doğru atış zamanlamayla kurtarılır veya gol olur, ısınma her zaman kalecisizdir', () => {
  for (const reduced of [false, true]) for (const intro of [false, true]) for (const count of [3, 4]) {
    const goals = makeGoals(count)
    for (const [index, goal] of goals.entries()) {
      const outcomes = new Set()
      for (let time = 0; time <= 13000; time += 50) {
        const shot = traceShot(goal.x, goals, time, true, reduced, intro)
        outcomes.add(shot.result)
        assert.equal(traceShot(goal.x, goals, time, false, reduced, intro).choice, index)
        assert.deepEqual(shotPosition(shot, 0), PUCK_START)
        assert.equal(shotPosition(shot, shot.impactAfter).y, shot.impact.y)
        if (shot.result === 'goal') {
          assert.equal(shot.choice, index)
          assert.equal(shot.impact.y, GOAL_LINE)
          assert.equal(shot.impactAfter, SHOT_MS)
        } else {
          assert.equal(shot.choice, -1)
          assert.equal(shot.impact.y, KEEPER_LINE)
          assert.ok(shot.impactAfter < SHOT_MS)
          assert.deepEqual(shotPosition(shot, shot.impactAfter + 700), PUCK_START)
        }
      }
      assert.deepEqual(outcomes, new Set(['goal', 'save']))
    }
  }
})

test('İki kale arası ve yan bantlar puansız, disk yerine döner', () => {
  const goals = makeGoals(4)
  for (const x of [-70, 0, 205, 360, 515, 720, 790]) {
    const shot = traceShot(x, goals, 0, false, false)
    assert.equal(shot.result, 'miss')
    assert.equal(shot.choice, -1)
    assert.deepEqual(shotPosition(shot, shot.impactAfter + 900), PUCK_START)
  }
})

test('Grafiklerde altı birim, üç farklı hava türü ve gözlemlere uyan tek bir kale var', () => {
  const group = bank[4][3]
  for (const q of [group, ...group.variants]) {
    const ok = q.options.map(value => {
      const bars = parseWeatherBars(value)
      assert.equal(new Set(bars.map(b => b.weather)).size, 3)
      assert.equal(bars.reduce((sum, b) => sum + b.count, 0), 6)
      return bars.every(b => b.count === q.weather.filter(item => b.weather === item).length)
    })
    assert.deepEqual(ok, q.options.map((_, i) => q.answer === i))
  }
})

test('Hareket azaltma açıkken penguen sabit kalır, yalnız kalkanlı kale kapanır', () => {
  for (const count of [3, 4]) for (const introductory of [false, true]) {
    const goals = makeGoals(count)
    const period = guardPeriod(introductory)
    for (let step = 0; step < count * 3; step++) {
      const time = step * period + 1
      assert.equal(keeperPosition(time, true, introductory), keeperPosition(0, true, introductory))
      for (const [i, goal] of goals.entries()) {
        const blocked = guardedGoal(time, count, introductory)
        assert.equal(blocked, step % count)
        assert.equal(traceShot(goal.x, goals, time, true, true, introductory).result, i === blocked ? 'save' : 'goal')
      }
    }
  }
})
