import type { Part } from './render'
import placement from '../../public/av/pose/hero/placement.json' with { type: 'json' }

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

export function gripParts(art: Pick<ContactArt, 'hand' | 'skinRef' | 'sleeveRef'> & { sleeve?: string }, skin: string | undefined, garment: Part | null): Part[] {
  return [
    ...(art.sleeve ? [{ src: art.sleeve, color: clothColor(garment), ref: art.sleeveRef }] : []),
    { src: art.hand, color: skin, ref: art.skinRef },
  ]
}

export function contactParts(art: ContactArt, skin: string | undefined, garment: Part | null): Part[] {
  return [{ src: art.pet }, ...gripParts(art, skin, garment)]
}
