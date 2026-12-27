// Vite üzerinden /scripts/canli-dokunus.html?normal. Her portreye veya
// eşya / hayvan düğmesine art arda dokun. Sahne boyunca aynı düğümün
// aynı CSSAnimation nesnesiyle, zaman geri gitmeden çalışmasını bekle.
import { createRoot } from 'react-dom/client'
import '../src/index.css'
import { Avatar } from '../src/avatar/Avatar'
import type { Equipped } from '../src/data/types'

const cases: Array<[string, Equipped, boolean?]> = [
  ['Portre', {}],
  ['Yanımda', { pet: 'pet_owl' }],
  ['Kucağımda', { pet: 'pet_rabbit', pose: 'pose_hug' }, true],
  ['Elimde', { held: 'held_book' }, true],
  ['Arkadaşım', { pet: 'pet_tiger' }, true],
  ['Top', { held: 'held_football' }, true],
  ['Kedi', { pet: 'pet_cat', pose: 'pose_hug' }, true],
  ['Uçurtma', { held: 'held_kite' }, true],
  ['Kamera', { held: 'held_camera' }, true],
  ['Yelkenli', { held: 'held_boat' }, true],
  ['Araba', { held: 'held_toycar' }, true],
  ['Hediye', { held: 'held_gift' }, true],
  ['Çiçek', { held: 'held_flower' }, true],
  ['Basketbol', { held: 'held_basketball' }, true],
  ['Saksı', { held: 'held_plant' }, true],
  ['Farklı saç', { hair: 'hair_curly_long', pet: 'pet_owl' }],
]

const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
const gap = Number(new URLSearchParams(location.search).get('ara'))
const automatic = gap === 250 || gap === 800
const faceOnly = new URLSearchParams(location.search).has('yuz')

function collect(box: HTMLElement) {
  const motion = box.querySelector('.fa-paper-plane')
  const propeller = box.querySelector('.av-blades')
  const plane = motion?.getAnimations()[0]
  const rotor = propeller?.getAnimations()[0]
  const out = box.querySelector('output')!
  if (!motion || !plane || !rotor || !propeller) {
    out.textContent = 'Çizim henüz hazır değil.'
    return
  }
  let count = 0, lost = false, ticks = 0, response = 0
  let planeTime = 0, rotorTime = 0, advances = 0
  const samples: number[][] = []
  const jumps = { kidjump: 0, petjump: 0 }
  const seen = new Set<number>()
  const side = !!box.querySelector('.av-pet.pose-side')
  const portrait = box.querySelector('figcaption')?.textContent === 'Portre'
  const held = !!box.querySelector('.av-held') && !faceOnly
  const reactions = new Set<Animation>()
  let until = 0
  function observe() {
    const p = Number(plane!.currentTime), r = Number(rotor!.currentTime)
    lost ||= !motion!.isConnected || plane !== motion!.getAnimations()[0] || p < planeTime ||
      !propeller!.isConnected || rotor !== propeller!.getAnimations()[0] || r < rotorTime ||
      plane!.playState !== 'running' || rotor!.playState !== 'running'
    if (p > planeTime && r > rotorTime) advances++
    planeTime = p
    rotorTime = r
    samples.push([Math.round(p), Math.round(r)])
    ticks++
    if (performance.now() < until) { requestAnimationFrame(observe); return }
    const ok = !lost && reactions.size === count && advances >= 2 && (!held || response === count)
      && jumps.kidjump === (reduced || (!portrait && !side) ? 0 : count)
      && jumps.petjump === (reduced || !side ? 0 : count)
    out.dataset.times = JSON.stringify(samples)
    out.dataset.result = ok ? 'sürekli' : 'kopuk'
    out.textContent = [count + ' dokunuş', reactions.size + ' nakış tepkisi',
      held ? response + ' eşya' : 'Zıplama ' + jumps.kidjump + ' / ' + jumps.petjump, ticks + ' kare',
      ok ? 'Kesintisiz' : 'Katman, tepki veya saat hatası'].join(' · ')
  }
  // İlk resmedilen anda her iki zıplamanın da yeniden sıfırdan
  // başladığını denetle. İkinci tıklama bazı durumlarda 600 ms’den sonra.
  function inspect() {
    if (!count || performance.now() > until) return
    const animations = box.getAnimations({ subtree: true }).filter(a => a instanceof CSSAnimation)
    const reaction = animations.find(a => /^(fa-tap|av-soft)-(odd|even)$/.test(a.animationName))
    if (!reaction || reactions.has(reaction)) return
    reactions.add(reaction)
    if (seen.has(count)) return
    seen.add(count)
    for (const a of animations) {
      const name = a.animationName
      if ((name === 'kidjump' || name === 'petjump') && Number(a.currentTime) < 210) jumps[name]++
    }
    const current = box.querySelector('.av-held-playing')
    if (!current) return
    if (faceOnly) { lost = true; return }
    const leaf = current.querySelector('.av-book-leaf')
    const flash = current.querySelector('.av-held-burst')
    if (current.classList.contains('av-held-book') && (!leaf || (reduced && getComputedStyle(leaf).transform === 'none'))) return
    if (current.classList.contains('av-held-camera') && (!flash || (reduced && Number(getComputedStyle(flash).opacity) !== .6))) return
    if (reduced && current.getAnimations({ subtree: true }).length) return
    const part = (leaf ?? flash) as HTMLImageElement | null
    if (!part) { response++; return }
    const loaded = () => {
      if (part.isConnected && part.complete && part.naturalWidth && part.getBoundingClientRect().width > 0) response++
    }
    if (part.complete) loaded()
    else part.addEventListener('load', loaded, { once: true })
  }
  new MutationObserver(inspect).observe(box, { childList: true, attributes: true, subtree: true })
  box.addEventListener('pointerdown', () => {
    count++
    out.removeAttribute('data-result')
    out.textContent = 'Tepki ve bitişi izleniyor…'
    if (!until || until <= performance.now()) {
      planeTime = Number(plane.currentTime)
      rotorTime = Number(rotor.currentTime)
      samples.push([Math.round(planeTime), Math.round(rotorTime)])
      advances = 0
      requestAnimationFrame(observe)
    }
    until = performance.now() + 2300
  }, { capture: true })
  out.textContent = 'Hazır'
}

createRoot(document.querySelector('main')!).render(cases.map(([name, eq, interactive]) =>
  <figure key={name}>
    <figcaption>{name}</figcaption>
    <Avatar animal="fox" seed="ornek" size={248} pet interactive={interactive}
      equipped={{ clothes: 'clothes_tshirt', hair: 'hair_short', pose: 'pose_side', hat: 'hat_propeller', ...eq }} />
    <output>Yükleniyor…</output>
  </figure>))

function ready() {
  const figures = document.querySelectorAll('figure')
  if (!figures.length) { requestAnimationFrame(ready); return }
  let pending = false
  figures.forEach(box => {
    if (box.dataset.ready) return
    if (!box.querySelector('.fa-paper-plane')?.getAnimations().length || !box.querySelector('.av-blades')?.getAnimations().length) {
      pending = true
      return
    }
    box.dataset.ready = '1'
    collect(box)
  })
  if (pending && performance.now() < 15000) requestAnimationFrame(ready)
  if (!pending && automatic) {
    const tap = () => figures.forEach(box => {
      const button = faceOnly ? null : box.querySelector('button')
      const target = button ?? box.querySelector('.avatar')!
      target.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
      button?.click()
    })
    tap()
    window.setTimeout(tap, gap)
  }
}
requestAnimationFrame(ready)
