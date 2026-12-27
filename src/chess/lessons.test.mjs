import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { Chess } from 'chess.js'
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'
import { lessons, solutions } from './lessons.ts'
import { outcome } from './match.ts'
import { notebookStore } from './save.ts'

let vite, Play, GuideBoard, ChessClub
before(async () => {
  vite = await createServer({
    appType: 'custom', envFile: false, logLevel: 'error',
    server: { middlewareMode: true, ws: false, watch: null },
  })
  ;({ Play, GuideBoard } = await vite.ssrLoadModule('/src/chess/Play.tsx'))
  ;({ default: ChessClub } = await vite.ssrLoadModule('/src/chess/ChessClub.tsx'))
})
after(() => vite?.close())

// scripts/oturum-test.mjs ile aynı tarayıcısız React olay tekniği.
class TestNode extends EventTarget {
  constructor(type, name) {
    super()
    Object.assign(this, { nodeType: type, nodeName: name, childNodes: [], parentNode: null })
  }
  get ownerDocument() { return globalThis.document }
  get firstChild() { return this.childNodes[0] ?? null }
  get textContent() {
    return this.nodeType === 3 ? this.nodeValue : this.childNodes.map(node => node.textContent).join('')
  }
  set textContent(value) { this.childNodes = value ? [this.ownerDocument.createTextNode(value)] : [] }
  appendChild(node) { return this.insertBefore(node, null) }
  insertBefore(node, next) {
    node.parentNode?.removeChild(node)
    this.childNodes.splice(next ? this.childNodes.indexOf(next) : this.childNodes.length, 0, node)
    node.parentNode = this
    return node
  }
  removeChild(node) { this.childNodes.splice(this.childNodes.indexOf(node), 1); node.parentNode = null }
  contains(node) {
    return this === node || this.childNodes.some(child => child.contains(node))
  }
}
class TestElement extends TestNode {
  constructor(tag, namespaceURI) {
    super(1, tag.toUpperCase())
    Object.assign(this, { tagName: this.nodeName, namespaceURI, attrs: new Map(), style: { setProperty() {} } })
  }
  focus(options) {
    const document = this.ownerDocument
    const previous = document.focused
    if (previous === this) return
    document.focused = this
    this.focusOptions = options
    this.labelAtFocus = this.attrs.get('aria-label')
    const host = document.firstChild
    if (previous) dispatch(host, 'focusout', previous, { relatedTarget: this })
    dispatch(host, 'focusin', this, { relatedTarget: previous ?? null })
  }
  get isConnected() { return this.ownerDocument.contains(this) }
  showModal() { this.open = true }
  scrollTo() {}
  scrollIntoView(options) { this.scrollOptions = options }
  querySelector(selector) {
    if (selector === '[role="grid"]') return find(this, 'role', 'grid')
    const [, square] = selector.match(/^\[data-square="([a-h][1-8])"\]$/) ?? []
    if (square) return find(this, 'data-square', square)
    if (selector === '[data-square][tabindex="0"]') return find(this, 'tabindex', '0')
    throw new Error(`Desteklenmeyen seçici: ${selector}`)
  }
  setAttribute(name, value) { this.attrs.set(name, String(value)) }
  removeAttribute(name) { this.attrs.delete(name) }
}
function find(node, attribute, value) {
  if (node.attrs?.get(attribute) === value) return node
  for (const child of node.childNodes) {
    const found = find(child, attribute, value)
    if (found) return found
  }
}
function dispatch(host, type, target, fields = {}) {
  const event = new Event(type, { cancelable: true })
  for (const [name, value] of Object.entries({ target, ...fields })) {
    Object.defineProperty(event, name, { value })
  }
  host.dispatchEvent(event)
}

async function openPlay(t, props, Component = Play, { browser = {}, Date: Clock = Date } = {}) {
  const document = Object.assign(new TestNode(9, '#document'), {
    createElement: tag => new TestElement(tag, 'http://www.w3.org/1999/xhtml'),
    createElementNS: (ns, tag) => new TestElement(tag, ns),
    createTextNode: value => Object.assign(new TestNode(3, '#text'), { nodeValue: value }),
  })
  Object.defineProperty(document, 'activeElement', { get: () => document.focused })
  const window = Object.assign(new EventTarget(), {
    document, HTMLIFrameElement: class {}, setTimeout, clearTimeout, ...browser,
  })
  const globals = { document, window, Date: Clock, HTMLElement: TestElement, IS_REACT_ACT_ENVIRONMENT: true }
  const descriptors = Object.keys(globals).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)])
  Object.assign(globalThis, globals)
  const host = document.appendChild(document.createElement('div'))
  const root = createRoot(host)
  t.after(async () => {
    await act(() => root.unmount())
    for (const [key, descriptor] of descriptors) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor)
      else Reflect.deleteProperty(globalThis, key)
    }
  })
  const solved = [], matches = []
  await act(() => root.render(createElement(Component, {
    me: {}, onMatch: match => matches.push(match), onSolved: id => solved.push(id),
    onNext() {}, onMenu() {}, ...props,
  })))
  return {
    matches, solved, host, document,
    status: () => find(host, 'aria-atomic', 'true').textContent,
    cell: square => find(host, 'data-square', square).attrs,
    async click(square) {
      const target = find(host, 'data-square', square)
      assert.ok(target, square)
      await act(() => dispatch(host, 'click', target))
    },
  }
}

for (const [id, from, forbidden, answer, man, goal] of [
  ['koru', 'd1', 'd2', 'd3', 'kale', /atı kalenle/i],
  ['perde', 'd2', 'c3', 'e3', 'fil', /filini.*araya/i],
]) {
  test(`${id}: yasak deneme ve yasal kaçış ders içinde doğru yönlendirilir`, async t => {
    const lessonIndex = lessons.findIndex(lesson => lesson.id === id)
    const lesson = lessons[lessonIndex]
    const initial = new Chess(lesson.fen)
    assert.ok(initial.inCheck())
    assert.throws(() => initial.move({ from, to: forbidden }))
    assert.ok(initial.moves({ square: 'e1', verbose: true }).some(move => move.to === 'f1'))
    assert.deepEqual(solutions(lesson).map(move => move.lan), [from + answer])
    const page = await openPlay(t, { lessonIndex })

    await page.click(from)
    await page.click(forbidden)
    const rejected = page.status()
    assert.ok(find(page.host, 'class', 'or-feedback or-aim').textContent.includes(lesson.task))
    assert.deepEqual(find(page.host, 'aria-atomic', 'true').scrollOptions, { block: 'nearest' })
    assert.match(rejected, /yapamazsın/)
    assert.match(rejected, goal)
    assert.doesNotMatch(rejected, /güvenli bir kareye git|[a-h][1-8]/i)
    assert.deepEqual(page.solved, [])
    assert.match(page.cell(from).get('aria-label'), new RegExp('Beyaz ' + man))

    await page.click('e1')
    await page.click('f1')
    const offTask = page.status()
    assert.match(offTask, /yapılabilir/)
    assert.match(offTask, goal)
    assert.doesNotMatch(offTask, /güvenli bir kareye git|[a-h][1-8]/i)
    assert.deepEqual(page.solved, [])
    assert.match(page.cell('e1').get('aria-label'), /Beyaz şah, şah altında/)
    assert.match(page.cell('f1').get('aria-label'), /boş/)

    await page.click(from)
    await page.click(answer)
    assert.deepEqual(page.solved, [id])
    assert.match(page.status(), /Buldun!/)
    assert.match(page.cell(answer).get('aria-label'), new RegExp('Beyaz ' + man))
  })
}

test('Kaçış yolu e2 denemesinde görevi hatırlatır ve dört güvenli şah hamlesini kabul eder', async t => {
  const lessonIndex = lessons.findIndex(lesson => lesson.id === 'kac')
  assert.deepEqual(solutions(lessons[lessonIndex]).map(move => move.lan).sort(),
    ['e1d1', 'e1d2', 'e1f1', 'e1f2'])
  const page = await openPlay(t, { lessonIndex })
  await page.click('e1')
  await page.click('e2')
  assert.match(page.status(), /yapamazsın.*Şahın için güvenli bir kare/)
  assert.deepEqual(page.solved, [])
  await page.click('f1')
  assert.deepEqual(page.solved, ['kac'])
})

test('ilk görev piyonda başlar, aynı geçersiz kareyi yeniden duyurur ve gösterilen taşa döner', async t => {
  const page = await openPlay(t, { lessonIndex: 0 })
  const { host, document } = page
  const grid = find(host, 'role', 'grid')
  const objective = find(host, 'class', 'or-feedback or-aim')
  assert.ok(grid.attrs.get('aria-describedby').split(' ').includes(objective.attrs.get('id')))
  assert.match(objective.textContent, /iki kare ilerlet/)
  const pawn = find(host, 'data-square', 'd2')
  assert.equal(find(grid, 'tabindex', '0')?.attrs.get('data-square'), 'd2')
  assert.match(find(host, 'class', 'or-game-keys').textContent, /Ok tuşları.*Enter.*Boşluk/)
  await page.click('d2')
  await page.click('a2')
  const first = page.status()
  assert.match(first, /Buraya gidemezsin/)
  await page.click('a2')
  assert.notEqual(page.status(), first)
  assert.match(page.status(), /Buraya gidemezsin/)
  const hint = find(host, 'class', 'or-tools').firstChild
  await act(() => dispatch(host, 'click', hint))
  assert.match(page.status(), /İşaretli taş d2/)
  assert.match(hint.textContent, /Hamleyi göster/)
  await act(() => dispatch(host, 'click', hint))
  assert.equal(document.focused?.attrs.get('data-square'), pawn.attrs.get('data-square'))
  assert.deepEqual(grid.scrollOptions, { block: 'nearest' })
  assert.match(page.status(), /d2 → d4/)
  assert.match(page.cell('d4').get('aria-label'), /ipucundaki hedef/)
  await page.click('d2')
  await page.click('d4')
  assert.deepEqual(page.solved, ['piyon'])
})

test('taş seçici ve açıklama tahta ile araçlardan önce gelir, giriş karesinde piyon vardır', () => {
  const html = renderToStaticMarkup(createElement(GuideBoard, { pieces: ['p', 'n'], onReady() {} }))
  const order = ['class="or-piece-row"', 'role="status"', 'role="grid"', 'class="or-guide-keys"', 'class="or-actions"']
  let previous = -1
  for (const section of order) {
    const index = html.indexOf(section)
    assert.ok(index > previous, section)
    previous = index
  }
  const tabStops = html.match(/<button[^>]+role="gridcell"[^>]+tabindex="0"[^>]*>/g)
  assert.equal(tabStops?.length, 1)
  assert.match(tabStops[0], /aria-label="d2, Beyaz piyon" aria-selected="true"[^>]+data-square="d2"/)
  const description = html.match(/role="grid"[^>]+aria-describedby="([^"]+)"/)?.[1]
  assert.ok(description)
  assert.ok(html.includes(`id="${description}" class="or-chess-board-sr"`))
  assert.match(html, /Ok tuşlarıyla kareler arasında dolaş\. Enter veya Boşluk ile bir kareyi seç\./)
})

test('taş rehberi klavye etkinleştirmesi, yanlış hedef, yeniden deneme ve işaretçi seçimini işler', async t => {
  const { host, document, cell } = await openPlay(t, { pieces: ['p', 'n'], onReady() {} }, GuideBoard)
  const piyon = find(host, 'aria-pressed', 'true')
  const at = find(host, 'aria-pressed', 'false')
  const focus = node => act(() => node.focus())
  const click = (node, detail = 0) => act(() => dispatch(host, 'click', node, { detail }))
  const square = name => find(host, 'data-square', name)
  const focusTabStop = () => focus(find(host, 'tabindex', '0'))
  const pressArrow = key => act(() => dispatch(host, 'keydown', document.focused, { key }))
  const feedback = () => find(host, 'class', 'or-guide-call').textContent

  await focus(at)
  await focusTabStop()
  assert.ok(document.focused === square('d2'), 'Beklenen kare d2')
  await focus(at)
  // Enter ve Boşluk ile düğme etkinleştirmesi, tarayıcıda detail=0 click üretir.
  await click(at)
  assert.ok(document.focused === square('d4'), 'Beklenen kare d4')
  assert.match(document.focused.labelAtFocus, /d4, Beyaz at/)
  assert.equal(cell('d4').get('aria-selected'), 'true')

  await pressArrow('ArrowUp')
  assert.ok(document.focused === square('d5'), 'Beklenen kare d5')
  await click(document.focused)
  assert.match(feedback(), /İşaretlenen karelerden birini dene/)
  assert.ok(document.focused === square('d5'), 'Beklenen kare d5')
  await focus(at)
  assert.equal(cell('d5').get('tabindex'), '-1')
  assert.equal(cell('d4').get('tabindex'), '0')
  await click(at)
  assert.ok(document.focused === square('d4'), 'Beklenen kare d4')
  assert.match(feedback(), /Seçili taşı/)

  await pressArrow('ArrowUp')
  await pressArrow('ArrowUp')
  await pressArrow('ArrowRight')
  await click(document.focused)
  assert.match(cell('e6').get('aria-label'), /Beyaz at/)
  const retry = find(host, 'class', 'or-secondary')
  assert.equal(retry.textContent, 'Yeniden dene')
  await focus(retry)
  await click(retry)
  assert.ok(document.focused === square('d4'), 'Beklenen kare d4')
  assert.equal(cell('d4').get('aria-disabled'), undefined)

  await focus(piyon)
  await click(piyon, 1)
  assert.ok(document.focused === piyon, 'Odak piyon düğmesinde olmalı')
  assert.equal(cell('d2').get('tabindex'), '0')
  assert.equal(cell('d2').get('aria-selected'), 'true')
  await focusTabStop()
  assert.ok(document.focused === square('d2'), 'Beklenen kare d2')

  await click(square('d3'), 1)
  const pointerRetry = find(host, 'class', 'or-secondary')
  await focus(pointerRetry)
  await click(pointerRetry, 1)
  assert.ok(document.focused === square('d2'), 'Beklenen kare d2')
  assert.equal(document.focused.focusOptions?.preventScroll, true)
})

test('gerçek maçta görev metni yerine geçerli şah savunmaları gösterilir', async t => {
  const moves = ['e2e4', 'd7d5', 'f1b5']
  const page = await openPlay(t, { match: { mode: 'pair', side: 'w', level: 'steady', moves } })
  await page.click('d8')
  await page.click('d6')
  assert.match(page.status(), /araya bir taş koy/)
  assert.deepEqual(page.matches, [])
  await page.click('d7')
  assert.deepEqual(page.matches[0].moves, [...moves, 'd8d7'])
  assert.deepEqual(page.solved, [])
})

test('h8 şahı g6 vezirle pat, g7 vezirle mat olur ve rehber farkı açıklar', () => {
  const pat = new Chess('7k/5K2/6Q1/8/8/8/8/8 b - - 0 1')
  const mat = new Chess('7k/5KQ1/8/8/8/8/8/8 b - - 0 1')
  assert.deepEqual(pat.moves(), [])
  assert.deepEqual(mat.moves(), [])
  assert.equal(pat.inCheck(), false)
  assert.equal(mat.inCheck(), true)
  assert.equal(pat.isStalemate(), true)
  assert.equal(mat.isCheckmate(), true)
  assert.equal(outcome(pat).winner, null)
  assert.match(outcome(pat).title, /Berabere/)
  assert.equal(outcome(mat).winner, 'w')
  assert.match(outcome(mat).title, /Şah mat/)
  const html = renderToStaticMarkup(createElement(GuideBoard, { pieces: ['p'], onReady() {} }))
  const help = html.match(/<summary>Oyunun amacı ne\?<\/summary>(.*?)<\/details>/)?.[1]
  assert.match(help, /şahı tehdit altındaysa ve şahını kurtaracak hamlesi yoksa şah mat/)
  assert.match(help, /Şahı tehdit altında değilse ve yapabileceği hiçbir hamle yoksa pat/)
  assert.match(help, /Pat, beraberliğin bir nedenidir\. Beraberlikte kazanan olmaz\./)
})


for (const cancelled of [false, true]) {
  test('Günün hamlesi kayıt beklerken ' + (cancelled ? 'iptal edilebilir' : 'sonraki sekmenin altıncı rozetini görür'), async t => {
    const key = 'rota:chess:v1:daily-student'
    const badges = lessons.slice(0, 5).map(lesson => lesson.id)
    const disk = new Map([[key, JSON.stringify({ badges, sound: true })]])
    const localStorage = {
      getItem: name => disk.get(name) ?? null,
      setItem: (name, value) => disk.set(name, value),
    }
    let releaseWrite
    const locks = {
      request(name, commit) {
        assert.equal(name, key)
        return new Promise((resolve, reject) => {
          releaseWrite = () => {
            try { resolve(commit()) } catch (error) { reject(error) }
          }
        })
      },
    }
    class Clock extends Date {
      constructor(...args) { super(...(args.length ? args : ['2027-01-01T10:00:00Z'])) }
    }
    const { host, document } = await openPlay(t, { me: { id: 'daily-student' }, onClose() {} }, ChessClub, {
      browser: { localStorage, navigator: { locks } }, Date: Clock,
    })
    const heading = () => find(host, 'id', 'or-club-title').textContent
    const daily = () => find(host, 'aria-label', 'Satranç alıştırmaları').childNodes[2]
    const click = target => act(() => dispatch(host, 'click', target))
    const sound = find(host, 'aria-label', 'Taş sesi')
    await click(sound)
    assert.equal(sound.attrs.get('aria-pressed'), 'false')
    assert.ok(releaseWrite)

    const second = notebookStore('daily-student', localStorage)
    assert.equal((await second.update({ badges: ['capraz'], match: {
      mode: 'pair', level: 'easy', side: 'w', moves: ['e2e4'],
    } }, second.read())).status, 'saved')
    await act(() => dispatch(window, 'storage', window, { key }))
    await click(daily())
    assert.equal(heading(), 'Satranç Kulübü')
    assert.equal(find(host, 'role', 'status').textContent, 'Günün hamlesi hazırlanıyor…')
    const cancel = find(host, 'class', 'or-secondary')
    assert.ok(document.activeElement === cancel, 'İptal düğmesine odaklanmalı')
    if (cancelled) {
      await click(cancel)
      assert.ok(document.activeElement === daily(), 'Günün hamlesine geri dönmeli')
    }
    await act(async () => releaseWrite())
    assert.equal(heading(), cancelled ? 'Satranç Kulübü' : 'Yeni bir vezir')
    assert.ok(!find(host, 'role', 'alert'), 'Beklenmeyen kayıt uyarısı')
    assert.equal(sound.attrs.get('aria-pressed'), 'false')
    assert.deepEqual(JSON.parse(disk.get(key)).match.moves, ['e2e4'])
    if (cancelled) {
      await click(daily())
      assert.equal(heading(), 'Yeni bir vezir')
    }
  })
}
