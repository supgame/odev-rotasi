import { useEffect, useRef, useState } from 'react'
import { api } from '../data/api'
import { SLOT_NAMES } from '../data/shopItems'
import { errText, type Equipped, type ShopItem, type Slot, type StudentHome } from '../data/types'
import { Avatar, ItemPreview, availablePoses, currentId, petOf, poseOf, speciesOf } from '../avatar/Avatar'
import { ACTIVE_PETS, ITEMS, petItemId } from '../avatar/catalog'
import { SHOP_FILTERS, defaultFilter, inFilter, isRecommended, type ShopFilter } from '../avatar/gender'
import { goalKey, jerseyKey, sportOf } from '../avatar/goal'
import { Icon, StarCount } from '../ui/Icon'
import { Confetti } from './Confetti'
import './shop.css'

const REMOVABLE: Slot[] = ['hat', 'glasses', 'bg', 'pet', 'held']
const FACE_SLOTS: Slot[] = ['fshape', 'face', 'mouth', 'nose', 'brow', 'eshape', 'eyes', 'ears', 'cheek']
const BACKEND_GATED_FACE_SLOTS: Slot[] = ['mouth', 'nose', 'brow', 'eshape']
const SECTIONS: { name: string; categories: { label: string; slot: Slot }[] }[] = [
  { name: 'Giyin', categories: [
    { label: 'Şapka', slot: 'hat' }, { label: 'Gözlük', slot: 'glasses' }, { label: 'Kıyafet', slot: 'clothes' }, { label: 'Elimde', slot: 'held' },
  ] },
  { name: 'Görünüşüm', categories: [
    { label: 'Saç', slot: 'hair' }, { label: 'Ten', slot: 'skin' }, { label: 'Yüz', slot: 'fshape' },
  ] },
  { name: 'Arkadaşım', categories: [
    { label: 'Hayvan', slot: 'pet' }, { label: 'Poz', slot: 'pose' }, { label: 'Arka plan', slot: 'bg' },
  ] },
]
const CATALOG = new Map(ITEMS.map((it) => [it.id, it]))

// Renkler ayrı eşya kimliklerini ve sahipliklerini korur, aynı model tek kartta görünür.
function productGroups(items: ShopItem[]) {
  const groups = new Map<string, ShopItem[]>()
  for (const item of items) {
    const coloredModel = (item.slot === 'hat' || item.slot === 'glasses') && CATALOG.get(item.id)?.raw.color
    const key = coloredModel ? item.id.replace(/_[^_]+$/, '') : item.id
    const group = groups.get(key) ?? []
    group.push(item)
    groups.set(key, group)
  }
  return [...groups.entries()]
}

export function Shop({ home, token, onBack, onChange }: {
  home: StudentHome; token: string; onBack: () => void; onChange: () => Promise<void>
}) {
  const [items, setItems] = useState<ShopItem[]>([])
  const [section, setSection] = useState(0)
  const [slot, setSlot] = useState<Slot>('hat')
  const [variants, setVariants] = useState<Record<string, string>>({})
  const [draft, setDraft] = useState<Equipped>({})
  // Seçilmediyse profilin grubu; seçim kategoriler arasında korunur.
  const [picked, setPicked] = useState<ShopFilter | null>(null)
  const [msg, setMsg] = useState<{ text: string; ok: boolean; preview?: boolean } | null>(null)
  const [party, setParty] = useState(0)
  const [busy, setBusy] = useState(false)
  const actionLock = useRef(false)
  const [purchase, setPurchase] = useState<ShopItem | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const mirrorDialog = useRef<HTMLDialogElement>(null)
  useEffect(() => { if (purchase) dialog.current?.showModal() }, [purchase])
  useEffect(() => {
    api.shop().then((catalog) => setItems(catalog.map((item) => ({ ...item, name: CATALOG.get(item.id)?.name ?? item.name }))))
      .catch((e) => setMsg({ text: errText(e), ok: false }))
  }, [])
  useEffect(() => {
    if (!party) return
    const t = window.setTimeout(() => setParty(0), 1600)
    return () => window.clearTimeout(t)
  }, [party])

  async function act(fn: () => Promise<void>, ok: string, bought = false) {
    if (actionLock.current) return
    actionLock.current = true
    setBusy(true)
    setMsg(null)
    try {
      await fn()
      if (bought) setParty((n) => n + 1)
      await onChange()
      setMsg({ text: ok, ok: true })
    } catch (e) {
      setMsg({ text: errText(e), ok: false })
    } finally {
      actionLock.current = false
      setBusy(false)
    }
  }

  const { animal, id: seed, gender } = home.me
  const eq = home.me.equipped
  const previewEq = { ...eq, ...draft }
  const basePet = petItemId(speciesOf(animal).id)
  const slotId = (look: Equipped, s: Slot) => {
    if (s === 'pet') return petItemId(petOf(animal, look).id)
    if (s === 'pose') {
      if (goalKey(look.pose)) return look.pose
      const pose = poseOf(look, petOf(animal, look).id); return 'pose_' + (pose === 'reach' ? 'side' : pose)
    }
    return REMOVABLE.includes(s) ? look[s] : currentId(look, s, seed, gender)
  }
  const wornId = (s: Slot) => slotId(eq, s)
  const owned = (it: ShopItem) => it.id === basePet || it.price === 0 || home.owned.includes(it.id)
  const ownedPetIds = new Set([...ACTIVE_PETS.map(petItemId), 'pet_tiger', 'pet_dragon', 'pet_wolf', 'pet_eagle', ...home.owned, basePet, petItemId(petOf(animal, eq).id)])
  const previewPet = petOf(animal, previewEq)
  const poses = availablePoses(previewPet.id, previewEq.held)
  const handsFull = poseOf(previewEq, previewPet.id) === 'hug'
  // Forma ya da gol sevinci: hayvan yalnız yanda, eldeki eşya görünmez (kayıtlı poz/eşya silinmez).
  const sport = sportOf(previewEq)
  const previewJersey = jerseyKey(previewEq.clothes)
  const wornJersey = jerseyKey(eq.clothes)
  const nameOf = (id?: string) => (id && (items.find((item) => item.id === id)?.name ?? CATALOG.get(id)?.name)) || ''
  // Formayla yalnız Yanımda çizili: diğer arkadaş pozları kapalı görünür (açıklamasıyla), seçince yanıltmasın.
  // Takılı forma, aynada normal kıyafet denense de kucak/omuz takmayı engeller.
  const formBlocked = (it: ShopItem) => it.slot === 'pose' && !!(wornJersey || previewJersey) && !goalKey(it.id) && it.id !== 'pose_side'
  // Gol pozunda normal kıyafet ve rengi aynada görünmez; formalar görünür.
  const goalBlocked = (it: ShopItem) => it.slot === 'clothes' && !!sport?.goal && !jerseyKey(it.id)
  // Sevinci bırakmanın yolu: takılıysa Poz bölümündeki düğme, yalnız deneniyorsa denemeyi geri almak.
  const leaveGoal = goalKey(eq.pose) ? "Poz'da sevinci bırak" : 'Poz denemesini geri al'
  const heldHidden = !sport ? '' : sport.goal && sport.jersey
    ? `Eşyan için iki şey yap: ${leaveGoal}, ${wornJersey ? 'formayı çıkar' : 'forma denemesini geri al'}.`
    : sport.goal ? `Eşyan için ${leaveGoal}.` : `Eşyan için ${wornJersey ? 'formayı çıkar' : 'forma denemesini geri al'}.`
  const filter = picked ?? defaultFilter(gender)
  // Satın alınan, takılı ve aynada denenen parça her filtrede görünür (bedava olmak tek başına yetmez).
  const kept = (it: ShopItem) => home.owned.includes(it.id) || wornId(it.slot) === it.id || draft[it.slot] === it.id
  const available = items.filter((it) => {
    if (it.slot !== slot) return false
    if (slot === 'pose') return poses.includes(it.id) || !!goalKey(it.id) || (!!previewJersey && it.id === 'pose_side')
    if (slot === 'pet') return ownedPetIds.has(it.id)
    return true
  })
  const list = available.filter((it) => inFilter(it.id, filter) || kept(it)).sort((a, b) => Number(isRecommended(b.id, gender)) - Number(isRecommended(a.id, gender)) || a.price - b.price)
  // Formalar boyanmaz: renk seçimi normal kıyafete kalır, forma denenirken gizlenir.
  const colorSlot = slot === 'hair' ? 'hcolor' : slot === 'clothes' && !previewJersey && !sport?.goal ? 'ccolor' : null
  const colors = colorSlot ? items.filter((it) => it.slot === colorSlot) : []
  const chosenColor = colorSlot ? colors.find((it) => it.id === slotId(previewEq, colorSlot)) : undefined
  const trials = Object.entries(draft) as [Slot, string][]
  const inFace = FACE_SLOTS.includes(slot)

  function selectSlot(next: Slot) {
    if (slot === next) return
    setSlot(next)
    setMsg(null)
    window.scrollTo({ top: 0, behavior: 'instant' })
  }

  function clearTrial(slot: Slot) {
    setDraft((previous) => {
      const next = { ...previous }
      delete next[slot]
      return next
    })
  }

  function tryItem(it: ShopItem) {
    const base = { ...previewEq, [it.slot]: eq[it.slot] }
    if (slotId(base, it.slot) === it.id) clearTrial(it.slot)
    else setDraft((previous) => ({ ...previous, [it.slot]: it.id }))
    setMsg({ text: `${it.name} aynada.`, ok: true, preview: true })
  }

  function applyItem(it: ShopItem) {
    void act(async () => {
      if (!home.owned.includes(it.id) && it.id !== basePet) await api.buy(token, it.id)
      await api.equip(token, it.slot, it.id === basePet ? null : it.id)
      clearTrial(it.slot)
    }, `${it.name} takıldı.`)
  }

  function itemActions(it: ShopItem, showTry = true) {
    const has = owned(it)
    const worn = wornId(it.slot) === it.id
    const canBuy = home.me.stars >= it.price
    const jersey = !!jerseyKey(it.id), goal = !!goalKey(it.id)
    // Forma çıkınca varsayılan kıyafet, sevinç bitince varsayılan poz gelir.
    const removable = (REMOVABLE.includes(it.slot) || jersey || goal) && it.id !== basePet
    if (formBlocked(it)) return <div className="item-foot">
      {showTry && !previewJersey && <button className="try-item" aria-pressed={draft[it.slot] === it.id} disabled={busy} onClick={() => tryItem(it)}>Dene</button>}
      <span className="need">{wornJersey ? 'Önce formayı çıkar.' : 'Önce forma denemesini geri al.'}</span>
    </div>
    if (goalBlocked(it)) return <div className="item-foot">
      <span className="need">Önce {leaveGoal}.</span>
    </div>
    return <div className="item-foot">
      {showTry && !(worn && !draft[it.slot]) && <button className="try-item" aria-pressed={draft[it.slot] === it.id} disabled={busy} onClick={() => tryItem(it)}>Dene</button>}
      {worn ? removable ? <button className="btn small ghost" disabled={busy} onClick={() => {
        void act(async () => {
          await api.equip(token, it.slot, null)
          clearTrial(it.slot)
        }, jersey ? 'Formayı çıkardın.' : goal ? 'Sevinci bıraktın.' : 'Çıkardın.')
      }}>{jersey ? 'Formayı çıkar' : goal ? 'Sevinci bırak' : 'Çıkar'}</button> : !showTry ? <span className="now">Takılı</span> : null : has ?
        <button className="btn small blue" disabled={busy} onClick={() => applyItem(it)}>Tak</button> :
        <button className="btn small gold" disabled={busy || !canBuy} aria-label={`${it.name}, ${it.price} yıldızla satın al`} onClick={() => setPurchase(it)}>
          <Icon name="star" size={20} />{it.price} · Satın al
        </button>}
      {!has && !canBuy && <span className="need">{it.price - home.me.stars} yıldız daha gerekiyor</span>}
    </div>
  }

  function colorChoices(group: ShopItem[], selected: string, onSelect: (item: ShopItem) => void) {
    return <div className="product-colors" role="group" aria-label="Renk seçenekleri">
      {group.map((it) => <button key={it.id} className={selected === it.id ? 'selected' : ''} aria-label={`${it.name}${owned(it) ? ', sende var' : `, ${it.price} yıldız`}`} title={`${it.name} · ${owned(it) ? 'Sende var' : `${it.price} yıldız`}`} aria-pressed={selected === it.id} disabled={busy} onClick={() => onSelect(it)}>
        <span style={{ background: '#' + (CATALOG.get(it.id)?.raw.color ?? 'ddd') }} />
      </button>)}
    </div>
  }

  return (
    <div className="page shop shop-refresh">
      <dialog ref={dialog} className="panel buy-dialog" aria-labelledby="purchase-title" onCancel={() => setPurchase(null)} onClose={() => setPurchase(null)}>
        {purchase && <>
          <h2 id="purchase-title">{purchase.name} alınsın mı?</h2>
          <p>{purchase.price} yıldız harcayacaksın. Geriye {home.me.stars - purchase.price} yıldızın kalacak.</p>
          {goalKey(purchase.id) && <p className="buy-note">{wornJersey
            ? `Sevinçte ${nameOf(eq.clothes)} forman görünür.`
            : previewJersey
            ? 'Denediğin forma takılı değil. Sevinçte mavi antrenman forması giyersin.'
            : 'Sevinçte mavi antrenman forması giyersin.'}
            {' '}Arkadaşın yanında durur.</p>}
          {jerseyKey(purchase.id) && <p className="buy-note">Formayla arkadaşın yanında durur. Kucak, omuz ve eldeki eşya formayı çıkarınca geri gelir.</p>}
          <div className="row">
            <button className="btn ghost" autoFocus disabled={busy} onClick={() => dialog.current?.close()}>Vazgeç</button>
            <button className="btn gold" disabled={busy || owned(purchase) || home.me.stars < purchase.price} onClick={() => {
              const item = purchase
              dialog.current?.close()
              void act(() => api.buy(token, item.id), `${item.name} artık senin! Tak düğmesiyle kullanabilirsin.`, true)
            }}>Evet, {purchase.price} yıldızla al</button>
          </div>
        </>}
      </dialog>
      <dialog ref={mirrorDialog} className="panel mirror-dialog" aria-label="Büyük ayna">
        <Avatar animal={animal} equipped={previewEq} seed={seed} gender={gender} size={260} pet interactive />
        {previewEq.held && handsFull && <p className="shop-caption">Ellerin kucaktaki arkadaşını tutuyor. Eşyanı görmek için Yanımda pozunu seç.</p>}
        {previewEq.held && sport && <p className="shop-caption">{heldHidden}</p>}
        <button className="btn ghost" onClick={() => mirrorDialog.current?.close()}>Kapat</button>
      </dialog>
      {party > 0 && <Confetti key={party} n={16} />}
      <div className="hud">
        <button className="icon-btn" disabled={busy} onClick={onBack} aria-label="Ana sayfa"><Icon name="back" size={26} /></button>
        <span className="hud-title pop">Dükkân</span>
        <span className="grow" />
        <StarCount n={home.me.stars} key={home.me.stars} bump={party > 0} />
      </div>
      <div className="shop-layout">
        <div className="shop-editor">
          <aside className="panel mirror" aria-label="Kombin aynası">
            <button type="button" className="mirror-open" aria-label="Aynayı büyüt" onClick={() => mirrorDialog.current?.showModal()}>
              <div className="stage"><Avatar animal={animal} equipped={previewEq} seed={seed} gender={gender} size={160} pet /></div>
              <span className="mirror-zoom"><Icon name="eye" size={18} /> Büyüt</span>
            </button>
            {trials.length > 0 && <div className="shop-trials" role="group" aria-label="Denenen parçalar">
              {trials.map(([part, id]) => <button type="button" key={part} disabled={busy}
                aria-label={`${part === 'pet' ? 'Hayvan' : SLOT_NAMES[part]} denemesini geri al`} title={items.find((item) => item.id === id)?.name}
                onClick={() => { clearTrial(part); setMsg(null) }}>
                {part === 'pet' ? 'Hayvan' : SLOT_NAMES[part]} <Icon name="x" size={15} />
              </button>)}
              {trials.length > 1 && <button type="button" className="reset-look" disabled={busy}
                onClick={() => { setDraft({}); setMsg(null) }}>Tümünü geri al</button>}
            </div>}
            <p role="status" className={'shop-status' + (!msg || msg.preview ? ' visually-hidden' : msg.ok ? '' : ' error')}>{msg?.text}</p>
          </aside>
          <div className="shop-controls">
            <nav className="shop-sections" aria-label="Dükkân bölümleri">
              {SECTIONS.map((group, index) => <button type="button" key={group.name} aria-pressed={section === index}
                onClick={() => { if (section !== index) { setSection(index); selectSlot(group.categories[0].slot) } }}>{group.name}</button>)}
            </nav>
            <div className="shop-categories" role="group" aria-label={`${SECTIONS[section].name} seçenekleri`}>
              {SECTIONS[section].categories.map(({ label, slot: category }) => <button type="button" key={category}
                aria-pressed={category === 'fshape' ? inFace : slot === category} onClick={() => selectSlot(category)}>{label}</button>)}
            </div>
            {inFace && <div className="shop-face-options" role="group" aria-label="Yüz ayrıntıları">
              {FACE_SLOTS.filter((part) => !BACKEND_GATED_FACE_SLOTS.includes(part) || items.some((item) => item.slot === part))
                .map((part) => <button type="button" key={part} aria-pressed={slot === part}
                  onClick={() => selectSlot(part)}>{SLOT_NAMES[part]}</button>)}
            </div>}
          </div>
        </div>
        <section className="shop-products" aria-label="Ürünler">
          <div className="shop-filters" role="group" aria-label="Kime göre">
            {SHOP_FILTERS.map(({ value, label }) => <button type="button" key={value} aria-pressed={filter === value}
              onClick={() => setPicked(value)}>{label}</button>)}
          </div>
          {colorSlot && chosenColor && <details key={colorSlot} className="clothing-colors">
            <summary className="color-heading"><strong>{SLOT_NAMES[colorSlot]}</strong><span><i style={{ background: '#' + CATALOG.get(chosenColor.id)?.raw.color }} />{chosenColor.name}</span></summary>
            {colorChoices(colors, chosenColor.id, tryItem)}
            <div className="color-actions">{itemActions(chosenColor, false)}</div>
          </details>}
          {slot === 'face' && currentId(previewEq, 'mouth', seed, gender) !== 'mouth_expression' &&
            <p className="shop-caption">Seçtiğin ağız korunur. İfadenin kendi ağzını görmek için Ağız bölümünde <b>İfadeye göre</b> seç.</p>}
          {slot === 'face' && (currentId(previewEq, 'brow', seed, gender) !== 'brow_expression' || currentId(previewEq, 'eshape', seed, gender) !== 'eshape_expression') &&
            <p className="shop-caption">Seçtiğin kaş ve göz biçimi ifadeden bağımsız kalır.</p>}
          {slot === 'pose' && <p className="shop-caption"><b>{previewPet.name} için duruşlar</b>
            {(wornJersey || previewJersey) && <><br />Kucak ve omuz için {wornJersey ? "Kıyafet'ten formayı çıkar" : 'forma denemesini geri al'}.</>}</p>}
          {slot === 'clothes' && previewJersey && <p className="shop-caption">Formayla {previewPet.name.toLocaleLowerCase('tr-TR')} yanında durur.
            {eq.pose && !goalKey(eq.pose) && eq.pose !== 'pose_side' ? ` ${nameOf(eq.pose)} pozun formayı çıkarınca geri gelir.` : ''}
            {' '}Formalar boyanmaz, renk seçimin normal kıyafette kalır.</p>}
          {slot === 'clothes' && sport?.goal && <p className="shop-caption">Sevinçte yalnız formalar görünür. Diğerleri için {leaveGoal}.</p>}
          {slot === 'held' && <p className="shop-caption">{sport
            ? heldHidden
            : handsFull
            ? 'Eşyanı aynada görmek için Yanımda pozunu seç.'
            : 'Dene, aynayı büyüt ve eşyana dokun.'}</p>}
          {!items.length && <p className="center-text loading">Raflar diziliyor…</p>}
          {!!items.length && !list.length && <div className="shop-empty">
            {available.length ? <>
              <p>Bu filtrede burada bir şey yok.</p>
              <button type="button" className="btn small blue" onClick={() => setPicked('all')}>Tümünü göster</button>
            </> : <p>Bu rafta henüz bir şey yok.</p>}
          </div>}
          {[list.filter((it) => !goalKey(it.id)), list.filter((it) => goalKey(it.id))].map((part, gi) => part.length > 0 && <div key={gi}>
          {gi === 1 && <p className="shop-caption"><b>Gol sevinçleri</b><br />{wornJersey
            ? 'Forman sevinçte de görünür.'
            : 'Forman takılı değilse mavi antrenman forması giyersin.'}</p>}
          <div className="shop-grid">
            {productGroups(part).map(([key, group]) => {
              const it = group.find((item) => item.id === variants[key]) ?? group.find((item) => wornId(slot) === item.id) ?? group[0]
              const worn = wornId(slot) === it.id
              const tier = slot === 'held' ? (it.price >= 20 ? ' rare' : ' common') : ''
              return <article key={key} className={'item' + tier + (worn ? ' worn' : '')}>
                <div className={'item-thumb slot-' + slot}>
                  <ItemPreview id={it.id} slot={it.slot} animal={animal} seed={seed} gender={gender}
                    equipped={formBlocked(it) && previewJersey ? { ...previewEq, clothes: wornJersey ? undefined : eq.clothes } : previewEq} />
                  {worn && <span className="worn-tag"><Icon name="check" size={14} />Takılı</span>}
                  {!worn && group.some((item) => isRecommended(item.id, gender)) && <span className="pick-tag"><Icon name="star" size={12} />Sana önerilen</span>}
                </div>
                <span className="item-name">{it.name}</span>
                {group.length > 1 && colorChoices(group, it.id, (item) => {
                  setVariants((previous) => ({ ...previous, [key]: item.id }))
                  tryItem(item)
                })}
                {goalKey(it.id) && !wornJersey && !owned(it) && <span className="item-note">Mavi antrenman formasıyla</span>}
                {itemActions(it)}
              </article>
            })}
          </div>
          </div>)}
        </section>
      </div>
    </div>
  )
}
