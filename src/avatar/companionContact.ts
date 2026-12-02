import type { Part } from './render'
import placement from '../../public/av/pose/hero/placement.json' with { type: 'json' }
import posed from '../../public/av/pose/contact/manifest.json' with { type: 'json' }

export const COMPANION_ACTIONS: Partial<Record<string, { label: string; reply: string }>> = {
  cat: { label: 'Kediyi sev', reply: 'Mırr!' },
  dog: { label: 'Köpeğin patisini tut', reply: 'Çak!' },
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

type PosedGarment = { torso: string; animals: Partial<Record<string, { sleeve: string; mask?: string }>> }
const posedGarments: Partial<Record<string, PosedGarment>> = posed.garments
const posedHands: Partial<Record<string, { short: string; long: string }>> = posed.hands
export const CONTACT_KID_BOX = posed.kidBox

export function posedContact(art: ContactArt | undefined, garment: Part | null, skin: string | undefined) {
  if (!art || !garment) return null
  const entry = posedGarments[garment.src]
  const arm = entry?.animals[art.pet]
  const hands = posedHands[art.pet]
  if (!arm || !hands) return null
  const length = posed.short.includes(garment.src) ? 'short' : 'long'
  const x = art.x + posed.xShift
  const { x: left, y: top, size } = CONTACT_KID_BOX
  return {
    art: { ...art, x },
    torso: { ...garment, src: entry.torso },
    sleeve: { ...garment, src: arm.sleeve, mask: arm.mask },
    hand: {
      src: hands[length], color: skin, ref: art.skinRef,
      scale: art.size / size,
      dx: 512 * ((x + art.size / 2 - left) / size - .5),
      dy: 512 * ((art.y + art.size / 2 - top) / size - .5),
    },
  }
}

const FIXED_SLEEVE: Partial<Record<string, string>> = {
  'clothes/knight.webp': '98949f',
  'clothes/dinosaur.webp': '567f42',
  'clothes/astronaut.webp': 'd9dbe0',
  'clothes/doctor.webp': 'dddbe9',
  // Tulumun kolu altındaki sarı tişört; askı mavisi değil (#/denetim G3 kol-rengi).
  'clothes/overalls.webp': 'e0a139',
  'clothes/striped_tee.webp': 'e9e2c8',
}

/** Kıyafetin kol rengi: boyanabilirse seçilen renk, değilse çizimin kendi kol rengi. */
export const clothColor = (garment: Part | null) => garment?.color ?? FIXED_SLEEVE[garment?.src ?? ''] ?? '665565'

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
