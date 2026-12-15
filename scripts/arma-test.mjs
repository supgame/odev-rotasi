// node --test scripts/arma-test.mjs — gerçek kulüp armaları yerelde ve 9 kartta gömülü. Ağ gerekmez.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8')
const DIR = 'gelistirme/gol-sevinci/formalar/'
const CARDS = { icardi: 'gs', yildiz: 'juve', yamal: 'barca', trossard: 'arsenal', messi: 'barca', ronaldo: 'rm', neymar: 'barca', mbappe: 'psg', vlahovic: 'juve' }
const paths = (svg) => [...svg.matchAll(/ d="([^"]+)"/g)].map((m) => m[1])
// dış adres, gömülü bitmap, betik, yazı tipi bağımlılığı yok
const DIS = /<(image|script|style|text)\b|href="(?!#)|url\((?!#)|@import/

test('Altı arma temiz vektör ve kendi başına yeter', () => {
  const kaynak = read(DIR + 'arma/KAYNAK.md')
  for (const a of new Set(Object.values(CARDS))) {
    const svg = read(`${DIR}arma/${a}.svg`)
    assert.match(svg, /^<svg [^>]*viewBox="0 0 [\d.]+ [\d.]+"/, a)
    assert.doesNotMatch(svg, DIS, a)
    assert.doesNotMatch(svg, /sodipodi|inkscape|<metadata|DOCTYPE/, a)
    assert.ok(kaynak.includes(`| ${a}.svg |`), a)
  }
})

test('Dokuz kart kendi kulübünün armasını eksiksiz taşır', () => {
  for (const [player, a] of Object.entries(CARDS)) {
    const card = read(`public/av/goal/card/${player}.svg`)
    for (const d of paths(read(`${DIR}arma/${a}.svg`))) assert.ok(card.includes(`d="${d}"`), `${player}: ${a}`)
    assert.doesNotMatch(card, DIS, player)
    assert.ok(!card.includes('ID-'), player)
    const ids = [...card.matchAll(/ id="([^"]+)"/g)].map((m) => m[1])
    assert.equal(new Set(ids).size, ids.length, player)
    for (const [, ref] of card.matchAll(/url\(#([^)]+)\)/g)) assert.ok(ids.includes(ref), `${player}: ${ref}`)
  }
})

test('Juve siyah çift J beyaz haleyle', () => {
  const card = read('public/av/goal/card/yildiz.svg')
  const [d] = paths(read(DIR + 'arma/juve.svg'))
  assert.ok(card.includes(`<path d="${d}" fill="#fff" stroke="#fff"`))
})
