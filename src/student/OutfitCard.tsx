import { createContext, memo, useCallback, useContext, useId, useRef, useState, type ReactNode } from 'react'
import { Avatar, companionOf, currentId, poseOf } from '../avatar/Avatar'
import { ITEMS } from '../avatar/catalog'
import { goalKey } from '../avatar/goal'
import { SHOP_ITEMS } from '../data/shopItems'
import type { Equipped, Slot } from '../data/types'
import { Icon } from '../ui/Icon'
import { hiddenParts } from './shopTrial'

const itemNames = new Map(SHOP_ITEMS.map(({ id, name }) => [id, name]))
const fixedColor = new Set(ITEMS.filter(({ slot, raw }) => slot === 'clothes' && raw.tintable === false).map(({ id }) => id))
const itemName = (id?: string) => id ? itemNames.get(id) : undefined
const withColor = (item?: string, color?: string) => item && color ? `${item} (${color})` : item

function describeOutfit(outfit: Equipped) {
  const clothes = currentId(outfit, 'clothes', '')
  const garment = (outfit.clothes || outfit.ccolor) && clothes
    ? withColor(itemName(clothes), fixedColor.has(clothes) ? undefined : itemName(currentId(outfit, 'ccolor', '')))
    : undefined
  const pet = companionOf('', outfit)
  const showPose = outfit.pose && outfit.pose !== 'pose_side' &&
    (goalKey(outfit.pose) || (pet && outfit.pose === 'pose_' + poseOf(outfit, pet.id)))
  const held = hiddenParts('', outfit).some(({ slot }) => slot === 'held') ? undefined : itemName(outfit.held)
  const parts = [
    garment, itemName(outfit.hat), itemName(outfit.glasses), held, pet?.name,
    showPose ? itemName(outfit.pose) : undefined, itemName(outfit.bg),
  ].filter(Boolean)
  if (parts.length) return parts.join(' · ')
  if (outfit.hair || outfit.hcolor) {
    return withColor(itemName(currentId(outfit, 'hair', '')), itemName(currentId(outfit, 'hcolor', '')))
  }
  return 'Avatar görünümü'
}

type WatchPreview = (element: HTMLElement, show: (visible: boolean) => void) => (() => void) | undefined
const PreviewObserver = createContext<WatchPreview>((_, show) => { show(true); return undefined })

/** Uzun sohbetlerde tek gözlemciyle yalnız görünen kartların avatarını çiz. */
export function OutfitPreviews({ children }: { children: ReactNode }) {
  const observer = useRef<IntersectionObserver | null>(null)
  const targets = useRef(new Map<Element, (visible: boolean) => void>())
  const watch: WatchPreview = useCallback((element, show) => {
    if (typeof IntersectionObserver === 'undefined') { show(true); return }
    observer.current ??= new IntersectionObserver((entries) => {
      for (const entry of entries) targets.current.get(entry.target)?.(entry.isIntersecting)
    }, { root: element.closest('.mate-thread'), rootMargin: '130px 0px' })
    targets.current.set(element, show)
    observer.current.observe(element)
    return () => {
      observer.current?.unobserve(element)
      targets.current.delete(element)
      if (!targets.current.size) {
        observer.current?.disconnect()
        observer.current = null
      }
    }
  }, [])
  return <PreviewObserver.Provider value={watch}>{children}</PreviewObserver.Provider>
}

const OutfitAvatar = memo(function OutfitAvatar({ outfit }: { outfit: Equipped }) {
  return <Avatar animal="" equipped={outfit} size={96} pet alive={false} />
}, (before, after) => {
  const slots = Object.keys(after.outfit) as Slot[]
  return slots.length === Object.keys(before.outfit).length &&
    slots.every((slot) => before.outfit[slot] === after.outfit[slot])
})

export function OutfitCard({ outfit, busy, onTry }: {
  outfit: Equipped
  busy: boolean
  onTry: (outfit: Equipped) => void
}) {
  const watch = useContext(PreviewObserver)
  const summaryId = useId()
  const [visible, setVisible] = useState(false)
  const stage = useCallback((element: HTMLDivElement | null) => {
    if (element) return watch(element, setVisible)
  }, [watch])

  return <div className="mate-outfit">
    <div className="mate-outfit-stage" ref={stage} aria-hidden="true">
      {visible && <OutfitAvatar outfit={outfit} />}
    </div>
    <div className="mate-outfit-details">
      <strong>Kombin</strong>
      <p id={summaryId}>{describeOutfit(outfit)}</p>
    </div>
    <button type="button" className="mate-outfit-try" disabled={busy} aria-describedby={summaryId} onClick={() => onTry(outfit)}>
      <Icon name="sparkle" size={17} /> Üzerimde dene
    </button>
  </div>
}
