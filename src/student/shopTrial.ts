// Dükkân aynası, denemeleri kaydedilmiş görünümden yeniden kurar.
import type { Equipped, Slot } from '../data/types'
import { availablePoses, companionOf, poseOf } from '../avatar/Avatar'
import { heldKind } from '../avatar/held'
import { goalKey, jerseyKey } from '../avatar/goal'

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
  if (goal && look.clothes && !jersey) out.push({ slot: 'clothes', by: ['pose'] })
  if (jersey && pet && (look.pose === 'pose_hug' || look.pose === 'pose_shoulder') &&
      availablePoses(pet.id, look.held).includes(look.pose)) out.push({ slot: 'pose', by: ['clothes'] })
  return out
}

export function canUsePetPose(animal: string, eq: Equipped, id: string, mirrorPetId?: string): boolean {
  if (goalKey(id)) return true
  const pet = companionOf(animal, eq)
  if (!pet || (mirrorPetId && pet.id !== mirrorPetId)) return false
  return availablePoses(pet.id, eq.held).includes(id) || (id === 'pose_side' && !!jerseyKey(eq.clothes))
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
        else if (h.by.includes(slot)) {
          const declaredTrial = trial.choices.some(([part]) => part === h.slot)
          // Gol sevinci kayıtlı normal kıyafeti geçici olarak örter.
          const savedClothing = !declaredTrial && h.slot === 'clothes' && slot === 'pose'
          if (!savedClothing) remove.add(h.slot)
        }
      }
      const jersey = jerseyKey(look.clothes)
      const goal = goalKey(look.pose)
      if ((jersey || goal) && trial.choices.some(([part]) => part === 'ccolor')) {
        if (slot === 'ccolor') {
          if (jersey) remove.add('clothes')
          if (goal) remove.add('pose')
        } else remove.add('ccolor')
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
