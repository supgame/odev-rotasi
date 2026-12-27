// npm run dev → scripts/canli-pafta.html?view=hug[&blind][&size=160]
// Hiçbir hesap veya hizmete bağlanmadan, üretim bileşenlerini gerçek ölçeklerinde gösterir.
import { useLayoutEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import '../src/index.css'
import { Avatar, ItemPreview } from '../src/avatar/Avatar'
import { ITEMS, SPECIES, petItemId } from '../src/avatar/catalog'
import { FABRICS } from '../src/avatar/motion/fabrics'
import type { Equipped } from '../src/data/types'

const query = new URLSearchParams(location.search)
const view = query.get('view') || 'portre'
const index = Math.max(0, Math.min(2, Math.trunc(Number(query.get('index') || 0))))
const blind = query.has('blind')
const requestedSize = Number(query.get('size'))
const portraitSize = [128, 160].includes(requestedSize) ? requestedSize : 260
// Yalnız denetim sayfasında kullanılır. Başlangıç karesine ek olarak
// her CSS hareketinin kendi ara anahtar karelerini de görünür kılar.
const keyframe = Number(query.get('keyframe'))
// Canlı dokunuşla aynı sinyali üret, çoklu denetimde animasyonun
// seçilen anahtar karesini eşzamanlı gör. Üründe bu düğme yok.
const tapTest = query.has('tap') && view === 'case' && keyframe > 0

function proofFrames() {
  const root = document.querySelector<HTMLElement>('.sheet')
  if (!root || query.has('live') || !Number.isInteger(keyframe) || keyframe < 1) return
  let raf = 0
  const applyFrame = () => {
    const cells = root.querySelectorAll('.sheet-cell')
    let motions = 0, painted = 0
    for (const cell of cells) {
      let changed = false
      for (const animation of cell.getAnimations({ subtree: true })) {
        const effect = animation.effect
        if (!(effect instanceof KeyframeEffect)) continue
        const { duration, delay } = effect.getTiming()
        if (typeof duration !== 'number' || !duration) continue
        const keys = effect.getKeyframes().filter(f => f.computedOffset > 0 && f.computedOffset < 1)
        const frame = keys[Math.min(keyframe, keys.length) - 1]
        const offset = frame?.computedOffset ?? (keyframe === 1 ? .25 : .75)
        animation.pause()
        animation.currentTime = delay + duration * offset
        motions++
        changed = true
      }
      if (changed) painted++
    }
    root.dataset.checkedFrames = String(motions)
    root.dataset.animatedCells = String(painted)
  }
  function queue() {
    cancelAnimationFrame(raf)
    raf = requestAnimationFrame(applyFrame)
  }
  // Raf, maske ve sahne ayrı zamanlarda yüklenebilir.
  const observer = new MutationObserver(queue)
  observer.observe(root, { childList: true, subtree: true, attributes: true,
    attributeFilter: ['class', 'data-active', 'data-cloth-active', 'data-av-motion', 'style'] })
  queue()
  return () => { observer.disconnect(); cancelAnimationFrame(raf) }
}
// Uzun paftaları tarayıcının tek kare sınırına takılmadan, ölçek değiştirmeden al.
const page = Number(query.get('part')) || 0
const ids = (slot: string) => ITEMS.filter(i => i.slot === slot).map(i => i.id)
const code = (n: number) => String(n + 1).padStart(2, '0')
const stage: Record<string, string> = {
  portre: 'Portre', side: 'Yanımda', hug: 'Kucağımda', shoulder: 'Omzumda', held: 'Elimde', reach: 'Uzanma',
  goal_icardi: 'Gol sevinci · 1', goal_yildiz: 'Gol sevinci · 2', goal_yamal: 'Gol sevinci · 3', goal_trossard: 'Gol sevinci · 4',
  hat: 'Şapkalar', head: 'Şapka ve saç', bg: 'Arka planlar', rack: 'Kıyafetler', touch: 'Temas', palm: 'Avucumda',
  neck: 'Elimde · Yakalar', cloth: 'Hareketli desenler', starter: 'İlk görünüm',
  cord: 'Elimde · Uçurtma',
  case: 'Birleşimler',
}
const colors = ['mint','blue','red','navy','fuchsia','green','purple','sky','lemon','pink','orange','white','black','gold','ice','gray','smoke']
const hats = ids('hat'), hair = ids('hair'), skins = ids('skin'), dyes = ids('hcolor'), backgrounds = ids('bg'), toys = ids('held')
const clothing = Object.keys(FABRICS)
const cordHats = ['pirate', 'straw_cream', 'straw_pink', 'grad_black', 'grad_navy']
// Örnek kodundan sonra yalnız yerleşik katalog kimliklerine izin ver.
const cases = query.getAll('sample').slice(0, 20).map(row => {
  const [number, ...list] = row.split(',')
  const items = list.map(id => ITEMS.find(i => i.id === id)
    ?? (SPECIES.some(p => petItemId(p.id) === id) ? { slot: 'pet', id } : undefined))
  if (!/^\d+$/.test(number) || items.some(i => !i)) throw Error('Geçersiz örnek')
  return { number, equipped: Object.fromEntries(items.map(item => [item!.slot, item!.id])) as Equipped }
})
const jerseys = ids('clothes').filter(id => id.startsWith('clothes_jersey_'))
const wardrobe = [...clothing, ...ids('clothes').filter(id => !clothing.includes(id) && !jerseys.includes(id))]
const favorite = ['frog','propeller','wizard_purple','straw_cream','pom_red','bear_brown','tophat','crown','sailor','bike_green','cowboy_brown','cat_black','grad_black','beret_red','cap_blue','pilot','unicorn','flower_crown','bunny_white','earflap_blue']
const products = ['bg','rack','hat','cloth'].includes(view)
const solo = ['portre','rack','hat','head','bg','cloth','starter'].includes(view)
const dressList = (['portre','side','rack'].includes(view) || view.startsWith('goal_')) ? [...wardrobe,...jerseys] : wardrobe
const looks = view === 'hat' || view === 'head' ? hats.slice(index * 20, index * 20 + 20)
  : view === 'bg' ? backgrounds
  : view === 'cloth' ? clothing : view === 'starter' ? hair
  : view === 'cord' ? cordHats.flatMap(hat => ['hat_' + hat, 'hat_' + hat])
  : view === 'case' ? cases.map(item => item.equipped.clothes ?? 'clothes_tshirt')
  : view === 'neck' ? Array.from({ length: 20 }, (_, i) => ['clothes_raincoat','clothes_winter_coat','clothes_football','clothes_tshirt'][i % 4])
  : dressList
function outfit(i: number): Equipped {
  const j = i + index * 20
  if (view === 'case') return cases[i].equipped
  if (view === 'cord') return { pose: 'pose_side', clothes: 'clothes_tshirt', hair: 'hair_short',
    hat: looks[i], held: 'held_kite', pet: i % 2 ? 'pet_fox' : undefined }
  const pet = solo ? undefined : view === 'shoulder' ? 'parrot' : view === 'palm' ? 'chick' :
    view === 'hug' ? ['rabbit','lion','panda','dog','cat','capybara','chick'][i%7] :
    view === 'reach' ? ['horse','trex','unicorn','elephant'][i%4] : view === 'touch' ? ['dog','cat','rabbit','dragon'][i%4] :
    view === 'side' ? ['giraffe','bear','lion','owl','fox'][i%5] : ['giraffe','elephant','chick','owl','fox'][i%5]
  const palette = {
    skin: skins[(view === 'neck' ? Math.floor(j / 4) : j) % skins.length],
    hair: hair[(j*3+index)%hair.length], hcolor: dyes[(j*2)%dyes.length],
  }
  if (view === 'starter') return { ...palette, hair: looks[i], clothes: 'clothes_tshirt' }
  return {
    hat: view === 'hat' || view === 'head' ? looks[i] : i === 18 || i === 19 ? undefined : 'hat_' + favorite[i % favorite.length],
    clothes: view === 'neck' ? looks[i] : dressList[i], ccolor: 'ccolor_' + colors[(j+3)%colors.length], ...palette,
    bg: backgrounds[(j*7+5)%backgrounds.length],
    pose: view === 'hug' || view === 'shoulder' || view.startsWith('goal_') ? 'pose_' + view : 'pose_side',
    pet: pet && 'pet_' + pet, held: view === 'held' || view === 'neck' ? toys[i%toys.length] : undefined,
  }
}
function caption(i: number, id: string) {
  if (jerseys.includes(id)) return 'Takım forması ' + (jerseys.indexOf(id) + 1)
  const item = ITEMS.find(it => it.id === id)!
  return (view === 'rack' ? undefined : FABRICS[id]) ?? item.name
}
export function AvatarSheet() {
  const [pulse, setPulse] = useState(0)
  useLayoutEffect(proofFrames, [])
  return <div className="sheet" data-still={!query.has('live')}>
    {(query.has('live') || tapTest) && <button type="button" aria-label="Hep birlikte" style={{ position: 'fixed', top: 0, left: 0, width: 22, height: 22, padding: 0 }}
      onClick={() => setPulse(n => n + 1)}>✧</button>}
    {!blind && page !== 2 && <div className="sheet-top"><b>Ödev Rotası · {stage[view]}{(view === 'hat' || view === 'head') && ' · ' + (index + 1)}</b>
      <span>{products ? 'Dükkân' : `Öğrenci görünümü · ${portraitSize} px`} &nbsp; / &nbsp; {looks.length} görünüm</span>
    </div>}
    <div className="sheet-grid">
      {looks.map((id, i) => {
        if (page && Math.floor(i / 20) + 1 !== page) return null
        const eq = outfit(i)
        const it = ITEMS.find(it => it.id === id)!
        return <div key={i} className="sheet-cell">
          {products ? <ItemPreview animal="fox" seed="ornek" equipped={eq} id={id} slot={it.slot} />
            : <Avatar animal="fox" seed={view === 'case' ? 'canli-piksel' : 'ornek'} equipped={eq} size={portraitSize} pet alive={query.has('live') || keyframe > 0} pulse={pulse} />}
          <span><small>{view === 'case' ? cases[i].number : code(i+index*20)}</small>{!blind && caption(i,id)}</span>
        </div>
      })}
    </div>
  </div>
}
createRoot(document.getElementById('root')!).render(<AvatarSheet />)
