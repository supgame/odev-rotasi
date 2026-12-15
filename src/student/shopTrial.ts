// Dükkân aynası, denemeleri kaydedilmiş görünümden yeniden kurar.
import { SLOT_NAMES } from '../data/shopItems'
import type { Equipped, Gender, Slot } from '../data/types'
import { availablePoses, companionOf, currentId, poseOf } from '../avatar/Avatar'
import { petItemId } from '../avatar/catalog'
import { heldKind } from '../avatar/held'
import { goalKey, jerseyKey } from '../avatar/goal'

const FACE_SLOTS = new Set<Slot>(['skin', 'fshape', 'face', 'mouth', 'nose', 'brow', 'eshape', 'eyes', 'ears', 'cheek'])
const SLOTS = Object.keys(SLOT_NAMES) as Slot[]

type Choice = [Slot, string]
export interface Trial {
  choices: Choice[]
  look: Equipped
  /** Geçici çıkarılan yuva → onu çıkaran deneme yuvası. */
  cleared: Partial<Record<Slot, Slot>>
}
export const NO_TRIAL: Trial = { choices: [], look: {}, cleared: {} }

/** Sahnede çizilmeyen parça ve onu gizleyen yuvalar. */
export interface Hidden { slot: Slot; by: Slot[] }

export function hiddenParts(animal: string, look: Equipped): Hidden[] {
  const out: Hidden[] = []
  const jersey = !!jerseyKey(look.clothes)
  const goal = !!goalKey(look.pose)
  const pet = companionOf(animal, look)
  const pose = pet && !jersey && !goal ? poseOf(look, pet.id) : 'side'
  const busyHands = pose === 'hug' || pose === 'shoulder'
  if (heldKind(look.held) && (jersey || goal || busyHands)) {
    const by: Slot[] = []
    if (jersey) by.push('clothes')
    if (goal || busyHands) by.push('pose')
    out.push({ slot: 'held', by })
  }
  // Gol sevinci normal kıyafeti, rengi, şapkayı ve gözlüğü düşürmez; yalnız elle tutulan eşya sevinçle çakışır.
  if (jersey && pet && (look.pose === 'pose_hug' || look.pose === 'pose_shoulder') &&
      availablePoses(pet.id).includes(look.pose)) out.push({ slot: 'pose', by: ['clothes'] })
  return out
}

/** Aynadaki geçerli ürünler ve temel giysi. Arka plan, yüz ve saç varsayılanları Avatar’dan gelir. */
export function outfitSnapshot(animal: string, look: Equipped, seed: string, gender?: Gender | null): Equipped {
  const snapshot: Equipped = {}
  const pet = companionOf(animal, look)
  const hidden = hiddenParts(animal, look)
  for (const slot of SLOTS) {
    if (slot === 'pet' || slot === 'pose' || hidden.some((part) => part.slot === slot)) continue
    if (slot === 'ccolor' && jerseyKey(look.clothes)) continue
    const id = currentId(look, slot, seed, gender)
    if (id && (id === look[slot] || slot === 'clothes' || slot === 'ccolor')) snapshot[slot] = id
  }
  if (pet) snapshot.pet = petItemId(pet.id)
  if (goalKey(look.pose)) snapshot.pose = look.pose
  else if (pet) {
    const pose = poseOf(look, pet.id)
    snapshot.pose = pose === 'reach' ? 'pose_side' : `pose_${pose}`
  }
  return snapshot
}

/** Gelen kombin aynanın tamamını değiştirir. Ten ve yüz öğrencinin kendi kaydından gelir. */
export function outfitTrialBase(
  animal: string, eq: Equipped, outfit: Equipped, seed: string, gender?: Gender | null, removed: readonly Slot[] = [],
): Equipped {
  const look = outfitSnapshot(animal, outfit, seed, gender)
  for (const slot of FACE_SLOTS) {
    const id = eq[slot]
    if (id) look[slot] = id
    else delete look[slot]
  }
  for (const slot of removed) delete look[slot]
  if (removed.includes('pet') && !goalKey(look.pose)) delete look.pose
  return look
}

export function canUsePetPose(animal: string, eq: Equipped, id: string, mirrorPetId?: string): boolean {
  if (goalKey(id)) return true
  const pet = companionOf(animal, eq)
  if (!pet || (mirrorPetId && pet.id !== mirrorPetId)) return false
  return availablePoses(pet.id).includes(id)
}

export const previewOf = (eq: Equipped, trial: Trial): Equipped => ({ ...eq, ...trial.look })

function rebuild(animal: string, eq: Equipped, choices: Choice[]): Trial {
  const trial: Trial = { choices: [], look: {}, cleared: {} }
  for (const [slot, id] of choices) {
    if (slot === 'pose' && !canUsePetPose(animal, previewOf(eq, trial), id)) continue
    trial.choices.push([slot, id])
    trial.look[slot] = id
    delete trial.cleared[slot]
    for (;;) {
      const look = previewOf(eq, trial)
      const remove = new Set<Slot>()
      for (const h of hiddenParts(animal, look)) {
        const heldTrialWithNewPet = slot === 'pet' && h.slot === 'held' && trial.choices.some(([part]) => part === 'held')
        if (h.slot === slot || heldTrialWithNewPet) h.by.forEach((s) => remove.add(s))
        else if (h.by.includes(slot)) remove.add(h.slot)
      }
      const jersey = jerseyKey(look.clothes)
      // Forma boyanmaz. Gol sevinci ise renkli normal kıyafetle birlikte durur.
      if (jersey && trial.choices.some(([part]) => part === 'ccolor')) {
        if (slot === 'ccolor') remove.add('clothes')
        else remove.add('ccolor')
      }
      const triedPose = trial.choices.find(([part]) => part === 'pose')?.[1]
      if (triedPose && !canUsePetPose(animal, look, triedPose)) remove.add('pose')
      if (!remove.size) break
      // Son deneme daha önceki denemeyi düşürürse, onun çıkardıkları yeniden değerlendirilir.
      const displaced = trial.choices.filter(([part]) => remove.has(part))
      if (displaced.length) return rebuild(animal, eq, choices.filter(([part]) => !displaced.some(([removed]) => removed === part)))
      for (const part of remove) {
        trial.look[part] = undefined
        trial.cleared[part] = slot
      }
    }
  }
  return trial
}

export const rebaseTrial = (animal: string, eq: Equipped, trial: Trial): Trial => rebuild(animal, eq, trial.choices)

export function untry(animal: string, eq: Equipped, trial: Trial, ...slots: Slot[]): Trial {
  return rebuild(animal, eq, trial.choices.filter(([part]) => !slots.includes(part)))
}

export function tryOn(animal: string, eq: Equipped, trial: Trial, slot: Slot, id: string): Trial {
  return rebuild(animal, eq, [...trial.choices.filter(([part]) => part !== slot), [slot, id]])
}

/** Kalıcı olarak çıkarılacak parçalar. Forma, kayıtlı hayvan pozunu yalnızca gizler. */
export function equipConflicts(animal: string, eq: Equipped, slot: Slot, id: string): Slot[] {
  // Renk normal kıyafetler için saklanır. Renk seçmek giyilmiş formayı çıkarmaz.
  if (slot === 'ccolor') return []
  const cleared = Object.keys(tryOn(animal, eq, NO_TRIAL, slot, id).cleared) as Slot[]
  return cleared.filter((part) => !(part === 'pose' && slot === 'clothes' && jerseyKey(id)))
}

export function trialsOf(trial: Trial): Choice[] {
  return [...trial.choices].reverse()
}
