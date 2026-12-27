import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { report, useVisit } from './activity'
import { SLOT_NAMES } from '../data/shopItems'
import { errText, type Equipped, type ShopItem, type Slot, type StudentHome } from '../data/types'
import { Avatar, ItemPreview, availablePoses, companionOf, currentId, poseOf } from '../avatar/Avatar'
import { ACTIVE_PETS, ITEMS, petItemId } from '../avatar/catalog'
import { SHOP_FILTERS, defaultFilter, inFilter, isRecommended, type ShopFilter } from '../avatar/gender'
import { goalKey, jerseyKey } from '../avatar/goal'
import { Icon, StarCount } from '../ui/Icon'
import { Confetti } from './Confetti'
import { NO_TRIAL, canUsePetPose, equipConflicts, hiddenParts, previewOf, rebaseTrial, trialsOf, tryOn, untry, type Trial } from './shopTrial'
import { useStudentApi } from './previewContext'
import { SurpriseButton } from '../avatar/motion/SurpriseButton'
import { FABRICS } from '../avatar/motion/fabrics'
import { useLargePortraitSize } from './portraitSize'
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
  { name: 'Pozlar', categories: [{ label: 'Pozlar', slot: 'pose' }] },
  { name: 'Arkadaşım', categories: [
    { label: 'Hayvan', slot: 'pet' }, { label: 'Arka plan', slot: 'bg' },
  ] },
]
const CATALOG = new Map(ITEMS.map((it) => [it.id, it]))
const UNVERIFIED = 'Sonucu kontrol edemedik. Yenile düğmesi yıldızlarını ve takılı eşyalarını tekrar kontrol eder.'
const list = (names: string[]) => names.length < 2 ? names.join('') : names.slice(0, -1).join(', ') + ' ve ' + names[names.length - 1]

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

function openShopConfirmation(dialog: HTMLDialogElement | null) {
  if (!dialog || dialog.open) return
  dialog.showModal()
  // Uzun onaylarda önce başlık ve açıklama okunsun. İlk Tab, Vazgeç'e gider.
  const first = dialog.scrollHeight > dialog.clientHeight
    ? dialog.querySelector('h2')
    : dialog.querySelector('button')
  first?.focus({ preventScroll: true })
  dialog.scrollTop = 0
}

// Tarayıcı, yalnız kenarı görünen düğmeyi odakladığında şeridi kaydırmayabilir.
function revealChoice(button: HTMLButtonElement) {
  if (button.matches(':focus-visible')) button.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}

interface Fix { item: ShopItem; clear: Slot[] }
interface MirrorResult { item: ShopItem; before: Trial; text: string }
interface Change {
  validate: (saved: StudentHome) => string | undefined
  write: (saved: StudentHome) => Promise<void>
  matches: (saved: StudentHome) => boolean
  finished?: (saved: StudentHome) => void
  success: string
  failed: (saved: StudentHome) => string
  purchase?: boolean
}

export function Shop({ home, token, onBack, onChange, onSessionExpired }: {
  home: StudentHome; token: string; onBack: () => void; onChange: (saved: StudentHome) => void
  onSessionExpired?: () => void
}) {
  const api = useStudentApi(token)
  useVisit(token, ['shop_open'])
  const [items, setItems] = useState<ShopItem[]>([])
  const [loadState, setLoadState] = useState<'loading' | 'empty' | 'error' | 'ready'>('loading')
  const [attempt, retry] = useState(0)
  const portrait = useLargePortraitSize()
  const [pulse, setPulse] = useState(0)
  const backButton = useRef<HTMLButtonElement>(null)
  const retryButton = useRef<HTMLButtonElement>(null)
  const retryHadFocus = useRef(false)
  const [section, setSection] = useState(0)
  const [slot, setSlot] = useState<Slot>('hat')
  const topBar = useRef<HTMLDivElement>(null)
  const editor = useRef<HTMLDivElement>(null)
  const controls = useRef<HTMLDivElement>(null)
  const productSection = useRef<HTMLElement>(null)
  const selectedSection = useRef<HTMLButtonElement>(null)
  const openedBy = useRef<{ trigger: HTMLButtonElement; top: number } | null>(null)
  useLayoutEffect(() => {
    const before = openedBy.current
    openedBy.current = null
    if (!before) return
    const { trigger, top } = before
    // Hayvan seç kısayolu yeni rafta yok. Klavye yeni bölümden devam etsin.
    const target = trigger.isConnected ? trigger : selectedSection.current
    if (!target) return
    if (target !== trigger) target.focus({ preventScroll: true })
    // Aşağıda sabit kalan menüden başka rafa geçince ilk ürünleri geri getir.
    // Uzun, normal akıştaki menüde ise parmağın altındaki düğme yerinde kalsın.
    if (window.scrollY > 0 && productSection.current && editor.current && controls.current) {
      const bottom = Math.max(editor.current.getBoundingClientRect().bottom, controls.current.getBoundingClientRect().bottom)
      const overlap = bottom - productSection.current.getBoundingClientRect().top
      // Yüz ayrıntıları açılınca uzun menü sabit konumdan çıkar.
      const shift = target === trigger && top >= 0 && top < window.innerHeight ? top - target.getBoundingClientRect().top : 0
      const distance = Math.max(shift, overlap > 0 ? overlap + 6 : 0)
      if (distance > 0.5) window.scrollTo({ top: Math.max(0, window.scrollY - distance), behavior: 'instant' })
    }
    // Uzun prova listesinin altındaki etkin düğme de görünür kalmalı.
    const box = target.getBoundingClientRect()
    const covered = window.scrollY > 0 ? Math.max(0, topBar.current?.getBoundingClientRect().bottom ?? 0) : 0
    if (box.top < covered || box.bottom > window.innerHeight) {
      target.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' })
    }
  }, [slot])
  const [variants, setVariants] = useState<Record<string, string>>({})
  const [choices, setTrial] = useState<Trial>(NO_TRIAL)
  // Seçilmediyse profilin grubu; seçim kategoriler arasında korunur.
  const [picked, setPicked] = useState<ShopFilter | null>(null)
  const [msg, setMsg] = useState<{ text: string; ok: boolean; preview?: boolean } | null>(null)
  const [party, setParty] = useState(0)
  const [busy, setBusy] = useState(false)
  const actionLock = useRef(false)
  const [unverified, setUnverified] = useState<Change | null>(null)
  const actionsDisabled = busy || !!unverified
  const [purchase, setPurchase] = useState<ShopItem | null>(null)
  const [fix, setFix] = useState<Fix | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const fixDialog = useRef<HTMLDialogElement>(null)
  const mirrorDialog = useRef<HTMLDialogElement>(null)
  const mirrorButton = useRef<HTMLButtonElement>(null)
  const mirrorClose = useRef<HTMLButtonElement>(null)
  const [mirrorResult, setMirrorResult] = useState<MirrorResult>()
  const trialList = useRef<HTMLUListElement>(null)
  const afterTrial = useRef<Slot | 'mirror' | 'filter' | null>(null)
  useLayoutEffect(() => {
    const part = afterTrial.current
    afterTrial.current = null
    if (!part) return
    // Filtre dışındaki kart yalnız deneme sürdüğü için rafta kalabilir.
    // Geri alınca kontrol kaybolduysa seçili filtreye dön.
    if (part === 'filter') {
      if (document.activeElement === document.body && !mirrorDialog.current?.open) {
        const target = productSection.current?.querySelector<HTMLButtonElement>('.shop-filters button[aria-pressed="true"]')
          ?? selectedSection.current
        target?.focus()
      }
      return
    }
    // Göster ve geri alma düğmesi işlemden sonra kalkar. Büyük ayna
    // açıksa arkasındaki prova listesi klavye odağı alamaz.
    if (mirrorDialog.current?.open) {
      const mirror = mirrorDialog.current
      if (mirrorResult) {
        // Göster'e aşağıdan da basılabilir. İlk anda yeni portreyi ve
        // çıkışı beraber göster, odağın aynayı tekrar kaydırmasını önle.
        mirror.scrollTop = 0
        mirrorClose.current?.focus({ preventScroll: true })
        return
      }
      const target = mirror.querySelector<HTMLButtonElement>(`[data-show-part="${part}"]`) ?? mirrorClose.current
      target?.focus()
      return
    }
    if (document.activeElement !== document.body) return
    const button = part === 'mirror' ? null : trialList.current?.querySelector<HTMLButtonElement>(`[data-trial-part="${part}"]`)
    const target = button ?? mirrorButton.current
    target?.focus()
    // En dar ekranda ayna listenin üstünde. Birlikte sığıyorlarsa,
    // klavye odağını kaydırmadan çocuğun yüzünü de görünür tut.
    if (button && mirrorButton.current && window.scrollY > 0) {
      const start = Math.max(0, topBar.current?.getBoundingClientRect().bottom ?? 0) + 8
      const distance = start - mirrorButton.current.getBoundingClientRect().top
      if (distance > .5 && button.getBoundingClientRect().bottom + distance <= window.innerHeight - 8)
        window.scrollTo({ top: Math.max(0, window.scrollY - distance), behavior: 'instant' })
    }
  }, [choices, mirrorResult])
  useLayoutEffect(() => {
    if (document.activeElement === document.body) backButton.current?.focus({ preventScroll: true })
  }, [])
  useLayoutEffect(() => { if (purchase) openShopConfirmation(dialog.current) }, [purchase])
  useLayoutEffect(() => { if (fix) openShopConfirmation(fixDialog.current) }, [fix])
  useEffect(() => {
    let stale = false
    const timeout = window.setTimeout(() => {
      stale = true
      setLoadState('error')
    }, 20000)
    api.shop().then(catalog => {
      if (stale) return
      const products = catalog.map(item => ({ ...item, name: CATALOG.get(item.id)?.name ?? item.name }))
      // Ağ hatasında son liste kalır. Başarılı boş yanıt da güncel bir listedir.
      setItems(products)
      setLoadState(products.length ? 'ready' : 'empty')
    }).catch(() => {
      if (!stale) setLoadState('error')
    }).finally(() => window.clearTimeout(timeout))
    return () => { stale = true; window.clearTimeout(timeout) }
  }, [api, attempt])
  const retrying = loadState === 'loading' && attempt > 0
  const productActionsDisabled = actionsDisabled || retrying
  useLayoutEffect(() => {
    if (loadState === 'loading' || !retryHadFocus.current) return
    retryHadFocus.current = false
    if (mirrorDialog.current?.open || purchase || fix || document.activeElement !== document.body) return
    const target = retryButton.current
      ?? productSection.current?.querySelector<HTMLButtonElement>('.shop-filters button[aria-pressed="true"]')
      ?? selectedSection.current
      ?? backButton.current
    target?.focus()
  }, [loadState, purchase, fix])

  function reloadShelf() {
    if (loadState === 'loading' || actionsDisabled) return
    retryHadFocus.current = document.activeElement === retryButton.current
    setLoadState('loading')
    retry(n => n + 1)
  }
  useEffect(() => {
    if (!party) return
    const t = window.setTimeout(() => setParty(0), 1600)
    return () => window.clearTimeout(t)
  }, [party])

  async function checkChange(change: Change) {
    let saved: StudentHome
    try {
      saved = await api.home(token)
    } catch (error) {
      if (String(error).includes('OTURUM_YOK')) onSessionExpired?.()
      setUnverified(change)
      return
    }
    setUnverified(null)
    onChange(saved)
    if (change.matches(saved)) {
      change.finished?.(saved)
      if (change.purchase) setParty((n) => n + 1)
      setMsg({ text: change.success, ok: true })
    } else {
      setMsg({ text: change.failed(saved), ok: false })
    }
  }

  async function act(change: Change, readOnly = false) {
    if (actionLock.current || (unverified && !readOnly)) return
    actionLock.current = true
    setBusy(true)
    setMsg(null)
    try {
      if (!readOnly) {
        const before = await api.home(token)
        onChange(before)
        const reason = change.validate(before)
        if (reason) { setMsg({ text: reason, ok: false }); return }
        // Yanıt ulaşmasa bile kayıt gerçekleşmiş olabilir. Sonucu öğrenci kaydından oku.
        try { await change.write(before) } catch { /* Aşağıdaki okuma sonucu doğrular. */ }
      }
      await checkChange(change)
    } catch (error) {
      if (String(error).includes('OTURUM_YOK')) onSessionExpired?.()
      setMsg({ text: errText(error), ok: false })
    } finally {
      actionLock.current = false
      setBusy(false)
    }
  }

  const { animal, id: seed, gender } = home.me
  const eq = home.me.equipped
  const mirrorBase = eq
  const trial = rebaseTrial(animal, mirrorBase, choices)
  const previewEq = previewOf(mirrorBase, trial)
  const slotId = (look: Equipped, s: Slot) => {
    if (s === 'pet') { const pet = companionOf(animal, look); return pet ? petItemId(pet.id) : undefined }
    if (s === 'pose') {
      if (goalKey(look.pose)) return look.pose
      const pet = companionOf(animal, look)
      if (!pet) return undefined
      const pose = poseOf(look, pet.id); return 'pose_' + (pose === 'reach' ? 'side' : pose)
    }
    return REMOVABLE.includes(s) ? look[s] : currentId(look, s, seed, gender)
  }
  const wornId = (s: Slot) => slotId(eq, s)
  const owned = (it: ShopItem) => it.price === 0 || home.owned.includes(it.id)
  const wornPet = companionOf(animal, eq)
  const ownedPetIds = new Set([...ACTIVE_PETS.map(petItemId), 'pet_tiger', 'pet_dragon', 'pet_wolf', 'pet_eagle', ...home.owned,
    ...(wornPet ? [petItemId(wornPet.id)] : [])])
  const previewPet = companionOf(animal, previewEq)
  const poses = previewPet ? availablePoses(previewPet.id) : []
  const poseProblem = (it: ShopItem, savedAnimal = animal, equipped = eq) => {
    if (it.slot !== 'pose' || canUsePetPose(savedAnimal, equipped, it.id, previewPet?.id)) return undefined
    if (companionOf(savedAnimal, equipped)?.id !== previewPet?.id) return 'Önce bu arkadaşını tak.'
    return 'Bu poz kayıtlı görünümünde kullanılamıyor.'
  }
  const jerseyHidesPose = (id: string) => jerseyKey(id) && hiddenParts(animal, { ...eq, clothes: id }).some((h) => h.slot === 'pose')
  const previewJersey = jerseyKey(previewEq.clothes)
  const nameOf = (id?: string) => (id && (items.find((item) => item.id === id)?.name ?? CATALOG.get(id)?.name)) || ''
  const [jerseyPlayer, jerseyTeam] = previewJersey ? nameOf(previewEq.clothes).split(' · ') : []
  const partName = (look: Equipped, s: Slot) => nameOf(s === 'pet' ? slotId(look, s) : look[s]) || SLOT_NAMES[s]
  const filterable = slot !== 'pose' // Pozlar herkes için aynıdır, cinsiyet filtresi uygulanmaz.
  // Satın alınan, takılı ve aynada denenen parça her filtrede görünür (bedava olmak tek başına yetmez).
  const kept = (it: ShopItem) => home.owned.includes(it.id) || wornId(it.slot) === it.id || trial.look[it.slot] === it.id
  const available = items.filter((it) => {
    if (it.slot !== slot) return false
    if (slot === 'pose') return poses.includes(it.id) || !!goalKey(it.id)
    if (slot === 'pet') return ownedPetIds.has(it.id)
    return true
  })
  const inShelf = (it: ShopItem, filter: ShopFilter) => !filterable || inFilter(it.id, filter) || kept(it)
  // Seçili filtrede ürün kalmadıysa boş raf göstermek yerine Tümü'ne dönülür.
  const chosenFilter = picked ?? defaultFilter(gender)
  const filter = available.some((it) => inShelf(it, chosenFilter)) ? chosenFilter : 'all'
  const shelf = available.filter((it) => inShelf(it, filter)).sort((a, b) => Number(isRecommended(b.id, gender)) - Number(isRecommended(a.id, gender)) || a.price - b.price)
  // Formalar boyanmaz: renk seçimi normal kıyafete kalır, forma denenirken gizlenir.
  const colorSlot = slot === 'hair' ? 'hcolor' : slot === 'clothes' && !previewJersey ? 'ccolor' : null
  const colors = colorSlot ? items.filter((it) => it.slot === colorSlot) : []
  const chosenColor = colorSlot ? colors.find((it) => it.id === slotId(previewEq, colorSlot)) : undefined
  const trials = trialsOf(trial)
  const cleared = Object.keys(trial.cleared) as Slot[]
  // Takılı olduğu halde aynada görünmeyen parça (eski kayıt ya da forma sonrası): tek dokunuşla göster.
  const hidden = hiddenParts(animal, previewEq)
  const inFace = FACE_SLOTS.includes(slot)

  function selectSlot(next: Slot, trigger: HTMLButtonElement) {
    if (slot === next) return
    openedBy.current = { trigger, top: window.scrollY > 0 ? trigger.getBoundingClientRect().top : 0 }
    report(token, ['shop_tab', next])
    setSlot(next)
    setMsg(null)
  }

  function tryItem(it: ShopItem) {
    const onMirror = trial.look[it.slot] === it.id && !(it.slot in trial.cleared)
    const visible = !(it.slot in trial.look) && slotId(mirrorBase, it.slot) === it.id && !hidden.some((h) => h.slot === it.slot)
    if (onMirror || visible) { report(token, ['try_off', it.id]); setTrial(untry(animal, mirrorBase, trial, it.slot)); setMsg(null); return }
    const next = tryOn(animal, mirrorBase, trial, it.slot, it.id)
    if (!next.choices.some(([part, id]) => part === it.slot && id === it.id)) {
      setMsg({ text: `${it.name} bu görünümde gösterilemiyor.`, ok: false })
      return
    }
    report(token, ['try_on', it.id])
    setTrial(next)
    const off = (Object.keys(next.cleared) as Slot[]).filter((s) => next.cleared[s] === it.slot && !(s in trial.cleared))
    const subject = it.slot === 'pose' ? it.name + ' pozu' : it.name
    const text = `${subject} aynada.${off.length ? ` ${list(off.map((s) => partName(mirrorBase, s)))} geçici çıktı.` : ''}`
    setMsg({ text, ok: true, preview: true })
    return text
  }

  function showHidden(s: Slot, trigger: HTMLButtonElement) {
    const id = previewEq[s]
    if (!id) return
    const item = items.find((it) => it.id === id) ?? { id, slot: s, name: partName(previewEq, s), price: 0 }
    const text = tryItem(item)
    if (text === undefined) return
    const inMirror = mirrorDialog.current?.open
    if (document.activeElement === trigger || inMirror) afterTrial.current = item.slot
    if (inMirror) setMirrorResult({ item, before: trial, text })
  }

  function restoreMirror(button: HTMLButtonElement) {
    if (!mirrorResult) return
    const { before, item } = mirrorResult
    if (document.activeElement === button || mirrorDialog.current?.open) afterTrial.current = item.slot
    report(token, ['try_off', item.id])
    setTrial(before)
    setMirrorResult(undefined)
    setMsg(null)
  }

  function purchaseItem(it: ShopItem) {
    void act({
      validate: (saved) => saved.owned.includes(it.id) ? `${it.name} zaten sende.`
        : saved.me.stars < it.price ? 'Bu ürün için yıldızın yetmiyor.'
          : saved.me.stars !== home.me.stars ? 'Yıldız sayın değişti. Yeni bakiyeni kontrol edip tekrar onayla.' : undefined,
      write: () => api.buy(token, it.id, it.price),
      matches: (saved) => saved.owned.includes(it.id),
      // Ayna denemesi de bitsin, satın almak arkadaşını kendiliğinden takmış gibi görünmesin.
      finished: it.slot === 'pet' ? (saved) => finishEquip(saved, ['pet']) : undefined,
      success: `${it.name} artık senin! Tak düğmesiyle kullanabilirsin.`,
      failed: () => `${it.name} alınamadı. Tekrar deneyebilirsin.`,
      purchase: true,
    })
  }

  function finishEquip(saved: StudentHome, slots: Slot[]) {
    const { animal, equipped } = saved.me
    setTrial((current) => untry(animal, equipped, current, ...slots))
  }

  function undoTrial(index: number, button: HTMLButtonElement) {
    const [part, id] = trials[index]
    const next = untry(animal, mirrorBase, trial, part)
    if (document.activeElement === button) {
      const remains = ([candidate]: (typeof trials)[number]) => next.choices.some(([slot]) => slot === candidate)
      const neighbor = trials.slice(index + 1).find(remains) ?? trials.slice(0, index).reverse().find(remains)
      afterTrial.current = neighbor?.[0] ?? 'mirror'
    }
    report(token, ['try_off', id])
    setTrial(next)
    setMsg(null)
  }

  function resetLook() {
    report(token, ['try_off'])
    setTrial(NO_TRIAL)
    setMsg(null)
    mirrorButton.current?.focus()
  }

  function applyItem(it: ShopItem, clear: Slot[] = []) {
    const off = list(clear.map((part) => partName(eq, part)))
    const id = it.id
    const hiddenPose = jerseyHidesPose(it.id)
    void act({
      validate: (saved) => {
        const { animal, equipped } = saved.me
        if (it.price > 0 && !saved.owned.includes(id)) return 'Önce bu ürünü satın al.'
        const problem = poseProblem(it, animal, equipped)
        if (problem) return problem
        const conflicts = equipConflicts(animal, equipped, it.slot, it.id)
        if (conflicts.length !== clear.length || conflicts.some((part) => !clear.includes(part) || eq[part] !== equipped[part])) {
          return 'Takılı eşyaların değişti. Yeniden Tak düğmesine bas.'
        }
      },
      write: async (saved) => {
        // Ücretsiz ürünün ilk kullanımında sunucunun istediği sahiplik kaydı oluşturulur.
        if (it.price === 0 && !saved.owned.includes(id)) await api.buy(token, id, 0)
        if (clear.length) await api.equipTogether(token, it.slot, it.id, clear, saved.me.equipped)
        else await api.equip(token, it.slot, id)
      },
      matches: (saved) => saved.me.equipped[it.slot] === id && clear.every((part) => !saved.me.equipped[part]),
      finished: (saved) => finishEquip(saved, [...clear, it.slot]),
      success: `${clear.length ? `${off} çıktı, ${it.name} takıldı.` : `${it.name} takıldı.`}${hiddenPose ? ' Formayı çıkarınca arkadaşın önceki pozuna döner.' : ''}`,
      failed: () => `${it.name} takılamadı. Tekrar deneyebilirsin.`,
    })
  }

  function equip(it: ShopItem) {
    if (!owned(it) || poseProblem(it)) return
    const clear = equipConflicts(animal, eq, it.slot, it.id)
    if (clear.length) setFix({ item: it, clear })
    else applyItem(it)
  }

  function remove(it: ShopItem) {
    const jersey = !!jerseyKey(it.id), goal = !!goalKey(it.id)
    void act({
      validate: (saved) => saved.me.equipped[it.slot] !== it.id ? `${it.name} artık takılı değil.` : undefined,
      write: () => api.equip(token, it.slot, null),
      matches: (saved) => !saved.me.equipped[it.slot],
      finished: (saved) => finishEquip(saved, [it.slot]),
      success: jersey ? 'Formayı çıkardın.' : goal ? 'Sevinci bıraktın.' : `${it.name} çıktı.`,
      failed: () => `${it.name} çıkarılamadı. Tekrar deneyebilirsin.`,
    })
  }

  function itemActions(it: ShopItem, showTry = true) {
    const sold = it.slot !== 'pet' || ownedPetIds.has(it.id)
    const has = sold && owned(it)
    const worn = wornId(it.slot) === it.id
    const onMirror = trial.look[it.slot] === it.id && !(it.slot in trial.cleared)
    const canBuy = home.me.stars >= it.price
    const cannotWear = poseProblem(it)
    const jersey = !!jerseyKey(it.id), goal = !!goalKey(it.id)
    const removable = REMOVABLE.includes(it.slot) || jersey || goal
    const takeOff = jersey ? 'Formayı çıkar' : goal ? 'Sevinci bırak' : 'Çıkar'
    const hiddenInMirror = hidden.some((h) => h.slot === it.slot)
    const canTry = !worn || it.slot in trial.look || hiddenInMirror
    return <div className="item-foot">
      {showTry && canTry && <button type="button" className="try-item"
        aria-pressed={onMirror} disabled={busy}
        aria-label={onMirror ? `${it.name} aynada, geri al` : `${it.name} ürününü aynada dene`}
        onClick={event => {
          if (onMirror && document.activeElement === event.currentTarget) afterTrial.current = 'filter'
          tryItem(it)
        }}>
        {onMirror ? <><Icon name="check" size={16} />Aynada</> : 'Dene'}
      </button>}
      {worn ? removable ? <button className="btn small ghost" disabled={productActionsDisabled}
        aria-label={`${takeOff}, ${it.name}`} onClick={() => remove(it)}>
        {takeOff}</button> : !showTry ? <span className="now">Takılı</span> : null : has ?
        <button className="btn small blue" aria-label={`Tak, ${it.name}`} disabled={productActionsDisabled || !!cannotWear} onClick={() => equip(it)}>Tak</button> : sold &&
        <button className="btn small gold" disabled={productActionsDisabled || !canBuy} aria-label={`${it.name}, ${it.price} yıldızla satın al`} onClick={() => { report(token, ['buy_open', it.id]); setPurchase(it) }}>
          <Icon name="star" size={20} />{it.price} · Satın al
        </button>}
      {has && !worn && cannotWear && <span className="need">{cannotWear}</span>}
      {worn && !has && it.slot === 'hair' && <span className="need">Başlangıç saçı · Değiştirirsen geri almak {it.price} yıldız.</span>}
      {!worn && !has && sold && !canBuy && <span className="need">{it.price - home.me.stars} yıldız daha gerekiyor</span>}
    </div>
  }

  function colorChoices(group: ShopItem[], selected: string, onSelect: (item: ShopItem) => void) {
    return <div className="product-colors" role="group" aria-label="Renk seçenekleri">
      {group.map((it) => <button key={it.id} className={selected === it.id ? 'selected' : ''} aria-label={`${it.name}${owned(it) ? ', sende var' : `, ${it.price} yıldız`}`} title={`${it.name} · ${owned(it) ? 'Sende var' : `${it.price} yıldız`}`} aria-pressed={selected === it.id} disabled={busy} onClick={() => onSelect(it)}>
        <span style={{ background: '#' + (CATALOG.get(it.id)?.raw.color ?? 'ddd') }} />
      </button>)}
    </div>
  }

  const hiddenNote = hidden.length > 0 && <div className="mirror-hidden" role="note">
    {hidden.map((h) => <p key={h.slot}>
      <span><b>{partName(previewEq, h.slot)}</b> görünmüyor: {list(h.by.map((s) => partName(previewEq, s)))} yüzünden.</span>
      <button type="button" data-show-part={h.slot} className="btn small ghost" aria-label={`Göster, ${partName(previewEq, h.slot)}`}
        disabled={busy} onClick={event => showHidden(h.slot, event.currentTarget)}>Göster</button>
    </p>)}
  </div>
  const dismissMirror = <div className="shop-mirror-actions">
    <button ref={mirrorClose} className="btn ghost" type="button" onClick={() => mirrorDialog.current?.close()}>Kapat</button>
    {mirrorResult && <button className="btn ghost" type="button" aria-label={`Geri al, ${mirrorResult.item.name}`}
      onClick={event => restoreMirror(event.currentTarget)}>Geri al</button>}
  </div>

  return (
    <div className="page shop shop-refresh">
      <dialog ref={dialog} className="panel buy-dialog" aria-labelledby="purchase-title" aria-describedby="purchase-cost purchase-note" onCancel={() => setPurchase(null)} onClose={() => setPurchase(null)}>
        {purchase && <>
          <h2 id="purchase-title" tabIndex={-1}>{purchase.name} alınsın mı?</h2>
          <p id="purchase-cost">{purchase.price} yıldız harcarsın. <br />{home.me.stars - purchase.price} yıldızın kalır.</p>
          <p id="purchase-note" className="buy-note">Alınca “Tak” düğmesi görünür.</p>
          {goalKey(purchase.id) && <p className="buy-note">Sevinçte şu an giydiğin kıyafet, şapka ve gözlükle görünürsün.</p>}
          {jerseyKey(purchase.id) && <p className="buy-note">Formayı giyince arkadaşın yanında durur. Formayı çıkarınca arkadaşın önceki pozuna döner.</p>}
          <div className="row">
            <button className="btn ghost" disabled={busy} onClick={() => dialog.current?.close()}>Vazgeç</button>
            <button className="btn gold" disabled={actionsDisabled || owned(purchase) || home.me.stars < purchase.price} onClick={() => {
              dialog.current?.close()
              purchaseItem(purchase)
            }}>{`Evet, ${purchase.price} yıldızla al`}</button>
          </div>
        </>}
      </dialog>
      <dialog ref={fixDialog} className="panel buy-dialog" aria-labelledby="fix-title" aria-describedby="fix-effect fix-note" onCancel={() => setFix(null)} onClose={() => setFix(null)}>
        {fix && <>
          <h2 id="fix-title" tabIndex={-1}>{fix.item.name} görünsün mü?</h2>
          <p id="fix-effect">{fix.item.name} takılırsa {list(fix.clear.map((s) => partName(eq, s)))} çıkar.</p>
          <p id="fix-note" className="buy-note">Hepsi sende kalır. İstediğin zaman geri takarsın.</p>
          {jerseyHidesPose(fix.item.id) && <p className="buy-note">Arkadaşın formayla yanında durur. Formayı çıkarınca önceki pozuna döner.</p>}
          <div className="row">
            <button className="btn ghost" disabled={busy} onClick={() => fixDialog.current?.close()}>Vazgeç</button>
            <button className="btn blue" disabled={actionsDisabled} onClick={() => {
              const { item, clear } = fix
              fixDialog.current?.close()
              applyItem(item, clear)
            }}>{list(fix.clear.map((s) => partName(eq, s)))} çıksın, tak</button>
          </div>
        </>}
      </dialog>
      <dialog ref={mirrorDialog} className={'panel mirror-dialog' + (mirrorResult ? ' mirror-changed' : '')} aria-label="Büyük ayna" onClose={() => {
        setMirrorResult(undefined)
      }}>
        {mirrorResult && dismissMirror}
        {jerseyPlayer && <p className="mirror-jersey">
          <strong>{jerseyPlayer}</strong>
          {jerseyTeam && <span>{jerseyTeam}</span>}
        </p>}
        <Avatar animal={animal} equipped={previewEq} seed={seed} gender={gender} size={portrait} pet interactive pulse={pulse} onPlay={(kind) => report(token, [kind])} />
        <p role="status" className={mirrorResult ? 'mirror-result' : 'shop-status visually-hidden'}>{mirrorResult?.text}</p>
        <SurpriseButton background={previewEq.bg} onPlay={() => setPulse(n => n + 1)} />
        {hiddenNote}
        {!mirrorResult && dismissMirror}
      </dialog>
      {party > 0 && <Confetti key={party} n={16} />}
      <div className="hud" ref={topBar}>
        <button ref={backButton} className="icon-btn" disabled={busy} onClick={onBack} aria-label="Ana sayfa"><Icon name="back" size={26} /></button>
        <span className="hud-title pop">Dükkân</span>
        <span className="grow" />
        <StarCount n={home.me.stars} key={home.me.stars} bump={party > 0} />
      </div>
      <div className="shop-layout">
        <div className="shop-editor" ref={editor}>
          <aside className="panel mirror" aria-label="Kombin aynası">
            <button ref={mirrorButton} type="button" className="mirror-open" aria-label="Aynayı büyüt" onClick={() => {
              report(token, ['mirror'])
              mirrorDialog.current?.showModal()
            }}>
              <div className="stage"><Avatar animal={animal} equipped={previewEq} seed={seed} gender={gender} size={160} pet /></div>
              <span className="mirror-zoom"><Icon name="eye" size={16} /> Büyüt</span>
            </button>
            <section className={'shop-trials' + (trials.length ? '' : ' empty')} aria-labelledby="trials-title">
              <h2 id="trials-title">Denediklerin
                {trials.length > 0 && <span className="trial-count">{trials.length}</span>}
              </h2>
              {trials.length === 0
                ? <p className="trial-hint">Dene’ye bas, aynada gör.</p>
                : <ul ref={trialList}>
                  {trials.map(([part, id], index) => <li key={part}>
                    <button type="button" data-trial-part={part} disabled={busy} title={`${SLOT_NAMES[part]}: geri al`}
                      aria-label={`${nameOf(id) || SLOT_NAMES[part]} denemesini geri al`}
                      onFocus={event => revealChoice(event.currentTarget)}
                      onClick={event => undoTrial(index, event.currentTarget)}>
                      <span>{nameOf(id) || SLOT_NAMES[part]}</span><Icon name="x" size={14} />
                    </button>
                  </li>)}
                </ul>}
              {cleared.length > 0 && <p className="trial-cleared">Geçici çıktı: {list(cleared.map((s) => partName(mirrorBase, s)))}</p>}
              {trials.length > 0 && <button type="button" className="reset-look" disabled={busy}
                onClick={resetLook}>Hepsini geri al</button>}
            </section>
            {hiddenNote}
            <p role="status" className={'shop-status' + (unverified ? ' error' : !msg || msg.preview ? ' visually-hidden' : msg.ok ? '' : ' error')}>{unverified ? UNVERIFIED : msg?.text}</p>
            {unverified && <button type="button" className="btn small ghost" disabled={busy} onClick={() => { void act(unverified, true) }}>Yenile</button>}
          </aside>
          <div className="shop-controls" ref={controls}>
            <nav className="shop-sections" aria-label="Dükkân bölümleri">
              {SECTIONS.map((group, index) => <button type="button" key={group.name} aria-pressed={section === index}
                ref={section === index ? selectedSection : undefined}
                onClick={event => { if (section !== index) { setSection(index); selectSlot(group.categories[0].slot, event.currentTarget) } }}>{group.name}</button>)}
            </nav>
            {SECTIONS[section].categories.length > 1 && <div className="shop-categories" role="group" aria-label={`${SECTIONS[section].name} seçenekleri`}>
              {SECTIONS[section].categories.map(({ label, slot: category }) => <button type="button" key={category}
                aria-pressed={category === 'fshape' ? inFace : slot === category} onClick={event => selectSlot(category, event.currentTarget)}>{label}</button>)}
            </div>}
            {inFace && <div className="shop-face-options" role="group" aria-label="Yüz ayrıntıları">
              {FACE_SLOTS.filter((part) => !BACKEND_GATED_FACE_SLOTS.includes(part) || items.some((item) => item.slot === part))
                .map((part) => <button type="button" key={part} aria-pressed={slot === part}
                  onFocus={event => revealChoice(event.currentTarget)}
                  onClick={event => selectSlot(part, event.currentTarget)}>{SLOT_NAMES[part]}</button>)}
            </div>}
          </div>
        </div>
        <section ref={productSection} className="shop-products" aria-label="Ürünler">
          {filterable && <div className="shop-filters" role="group" aria-label="Kime göre">
            {SHOP_FILTERS.map(({ value, label }) => <button type="button" key={value} aria-pressed={filter === value}
              disabled={value !== 'all' && !available.some((it) => inShelf(it, value))}
              onClick={() => { report(token, ['shop_filter', value]); setPicked(value) }}>{label}</button>)}
          </div>}
          {colorSlot && chosenColor && <details key={colorSlot} className="clothing-colors">
            <summary className="color-heading"><strong>{SLOT_NAMES[colorSlot]}</strong><span><i style={{ background: '#' + CATALOG.get(chosenColor.id)?.raw.color }} />{chosenColor.name}</span></summary>
            {colorChoices(colors, chosenColor.id, tryItem)}
            <div className="color-actions">{itemActions(chosenColor, false)}</div>
          </details>}
          {slot === 'face' && currentId(previewEq, 'mouth', seed, gender) !== 'mouth_expression' &&
            <p className="shop-caption">Seçtiğin ağız korunur. İfadenin kendi ağzını görmek için Ağız bölümünde <b>İfadeye göre</b> seç.</p>}
          {slot === 'face' && (currentId(previewEq, 'brow', seed, gender) !== 'brow_expression' || currentId(previewEq, 'eshape', seed, gender) !== 'eshape_expression') &&
            <p className="shop-caption">Seçtiğin kaş ve göz biçimi ifadeden bağımsız kalır.</p>}
          {slot === 'pet' && !wornPet && <p className="shop-caption">Arkadaşını önce aynada dene. Aldıktan sonra Tak düğmesiyle yanına çağırabilirsin.</p>}
          {slot === 'clothes' && previewJersey && <p className="shop-caption">Formalar boyanmaz, renk seçimin normal kıyafette kalır.</p>}
          {slot === 'held' && <p className="shop-caption">Dene, aynayı büyüt ve eşyana dokun. Forma, sevinç, kucak ya da omuz eşyayı gizliyorsa aynada geçici çıkar.</p>}
          {loadState === 'loading' && !retrying && <p className="center-text loading" role="status">Raflar diziliyor…</p>}
          {(retrying || loadState === 'error' || loadState === 'empty') && <div className="shop-empty">
            <p role="status">{retrying ? 'Raflar diziliyor…'
              : loadState === 'empty' ? 'Dükkânda henüz eşya yok.'
                : 'Rafları yükleyemedik. Bağlantını kontrol edip tekrar deneyebilirsin.'}</p>
            <button ref={retryButton} type="button" className="btn small blue" disabled={actionsDisabled}
              aria-disabled={retrying || undefined} onClick={reloadShelf}>Yeniden dene</button>
          </div>}
          {!!items.length && !shelf.length && <div className="shop-empty">
            {available.length ? <>
              <p>Bu filtrede burada bir şey yok.</p>
              <button type="button" className="btn small blue" onClick={() => { report(token, ['shop_filter', 'all']); setPicked('all') }}>Tümünü göster</button>
            </> : <p>Bu rafta henüz bir şey yok.</p>}
          </div>}
          {(slot === 'pose'
            ? [
              { key: 'goal', title: 'Gol sevinçleri', note: 'Herkes kullanabilir. Giydiğin kıyafet, renk, şapka ve gözlükle birlikte görünür.', items: shelf.filter((it) => goalKey(it.id)) },
              { key: 'pet', title: previewPet ? `${previewPet.name} ile duruşlar` : 'Hayvan duruşları',
                note: previewPet ? (previewJersey ? 'Formayla arkadaşın yanında durur. Kucak ya da omuz denersen forma aynada geçici çıkar.' : '') : '',
                items: shelf.filter((it) => !goalKey(it.id)) },
            ]
            : [{ key: 'all', title: '', note: '', items: shelf }]
          ).map((part) => (part.items.length > 0 || (slot === 'pose' && part.key === 'pet' && !previewPet)) && <div key={part.key} className="shop-part">
          {part.title && <p className="shop-caption"><b>{part.title}</b>{part.note && <><br />{part.note}</>}</p>}
          {part.key === 'pet' && !previewPet && <div className="shop-empty">
            <p>Kucak ve omuz duruşları için önce bir arkadaş seç.</p>
            <button type="button" className="btn small blue" onClick={event => { setSection(3); selectSlot('pet', event.currentTarget) }}>Hayvan seç</button>
          </div>}
          <div className="shop-grid">
            {productGroups(part.items).map(([key, group]) => {
              const it = group.find((item) => item.id === variants[key])
                ?? group.find((item) => wornId(slot) === item.id) ?? group[0]
              const worn = wornId(slot) === it.id
              const tier = slot === 'held' ? (it.price >= 20 ? ' rare' : ' common') : ''
              return <article key={key} className={'item' + tier + (worn ? ' worn' : '')}>
                <div className={'item-thumb slot-' + slot}>
                  <ItemPreview id={it.id} slot={it.slot} animal={animal} seed={seed} gender={gender}
                    equipped={previewOf(mirrorBase, tryOn(animal, mirrorBase, trial, it.slot, it.id))} />
                  {worn && <span className="worn-tag"><Icon name="check" size={14} />Takılı</span>}
                  {!worn && group.some((item) => isRecommended(item.id, gender)) && <span className="pick-tag"><Icon name="star" size={12} />Sana önerilen</span>}
                </div>
                <span className="item-name">{it.name}</span>
                {it.slot === 'clothes' && FABRICS[it.id] && <span className="fabric-name">{FABRICS[it.id]}</span>}
                {group.length > 1 && colorChoices(group, it.id, (item) => {
                  setVariants((previous) => ({ ...previous, [key]: item.id }))
                  tryItem(item)
                })}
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
