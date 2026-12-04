import type { Part } from './render'
import { POSE_JAWS } from './poseV2Jaw'
import placement from '../../public/av/pose/hero/placement.json' with { type: 'json' }
import reach from '../../public/av/pose/reach/manifest.json' with { type: 'json' }

export const COMPANION_ACTIONS: Partial<Record<string, { label: string; reply: string }>> = {
  cat: { label: 'Kediyi sev', reply: 'Mırr!' },
  dog: { label: 'Köpeğin patisini tut', reply: 'Hav!' },
  chick: { label: 'Civcive dokun', reply: 'Cik cik!' },
  rabbit: { label: 'Tavşanın burnuna dokun', reply: 'Pıt pıt!' },
}

export const HERO_PETS = Object.keys(COMPANION_ACTIONS)

export interface ContactArt {
  x: number
  y: number
  size: number
  pet: string
  hand: string
  sleeve: string
  skinRef: number
  sleeveRef: number
}

const CONTACTS: Readonly<Partial<Record<string, ContactArt>>> = placement

export function contactFor(petId: string, pose: string) {
  return CONTACTS[`${petId}-${pose}`]
}

export const CONTACT_KID_BOX = { x: -.225, y: .035, size: 1.16 }
export const ENCOUNTER_KID_BOX = { x: -.18, y: .055, size: 1.08 }

interface ReachGarment {
  body: string
  skinMask: string
  clothMask?: string
  clothRef?: number
}
type ReachPose = keyof typeof reach.poses
export interface ContactLayout {
  pose: ReachPose
  kidBox: typeof CONTACT_KID_BOX
  petBox: number[]
  ground: number[]
  petBehind?: boolean
}

const layouts = reach.scenes as Partial<Record<string, ContactLayout>>
export const contactLayoutFor = (petId: string, pose: string) => layouts[`${petId}-${pose}`]
export const contactEncounters = reach.encounters

export function placedContact(art: ContactArt | undefined, layout: ContactLayout | undefined): ContactArt | undefined {
  if (!art || !layout) return art
  const [x, y, size] = layout.petBox
  return { ...art, x, y, size }
}

export function posedContact(garment: Part | null, skin: string | undefined, faceShape: string, layout?: ContactLayout) {
  if (!garment || !layout) return null
  const pose = reach.poses[layout.pose]
  const clothes = (pose.garments as Partial<Record<string, ReachGarment>>)[garment.src]
  if (!clothes) return null
  const jaw = POSE_JAWS[faceShape] ?? POSE_JAWS.oval
  const body: Part = {
    src: clothes.body,
    sourceClip: `M0 260L${jaw.map((point) => point.join(' ')).join('L')}L512 260V512H0Z`,
    dyes: [
      ...(skin ? [{ mask: clothes.skinMask, color: skin, ref: reach.skinRef }] : []),
      ...(garment.color && clothes.clothMask
        ? [{ mask: clothes.clothMask, color: garment.color, ref: clothes.clothRef, metallic: garment.metallic }]
        : []),
    ],
  }
  const hand = { ...body, sourceClip: pose.palmClip }
  return { body, hand, arm: { src: body.src, sourceClip: pose.armClip } }
}

const FIXED_SLEEVE: Partial<Record<string, string>> = {
  'clothes/knight.webp': '98949f',
  'clothes/dinosaur.webp': '567f42',
  'clothes/astronaut.webp': 'd9dbe0',
  'clothes/doctor.webp': 'dddbe9',
  // Tulumun kolu altındaki sarı tişört; askı mavisi değil (#/denetim G3 kol-rengi).
  'clothes/overalls.webp': 'e0a139',
  'clothes/striped_tee.webp': 'e9e2c8',
  'clothes/denim_jacket.webp': '557fa7',
  'clothes/firefighter.webp': '72501b',
  'clothes/chef.webp': 'f1eee5',
  'clothes/pirate.webp': '79513a',
}

/** Kıyafetin kol rengi: boyanabilirse seçilen renk, değilse çizimin kendi kol rengi. */
export const clothColor = (garment: Part | null) =>
  garment?.src === 'clothes/vest.webp' ? 'f1eee5' : garment?.color ?? FIXED_SLEEVE[garment?.src ?? ''] ?? '665565'

export function gripLayers(art: Pick<ContactArt, 'hand' | 'skinRef' | 'sleeveRef'> & { sleeve?: string }, skin: string | undefined, garment: Part | null): { hand: Part; sleeve?: Part } {
  return {
    hand: { src: art.hand, color: skin, ref: art.skinRef },
    sleeve: art.sleeve ? { src: art.sleeve, color: clothColor(garment), ref: art.sleeveRef } : undefined,
  }
}

export function gripParts(art: Parameters<typeof gripLayers>[0], skin: string | undefined, garment: Part | null): Part[] {
  const { hand, sleeve } = gripLayers(art, skin, garment)
  return sleeve ? [sleeve, hand] : [hand]
}

export function contactParts(art: ContactArt, skin: string | undefined, garment: Part | null): Part[] {
  return [{ src: art.pet }, ...gripParts(art, skin, garment)]
}
