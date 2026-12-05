import art from '../../public/av/held/art.json' with { type: 'json' }
import poses from '../../public/av/held/poses.json' with { type: 'json' }
import petFrames from '../../public/av/held/pet-frames.json' with { type: 'json' }
import type { Part } from './render'
import { POSE_JAWS } from './poseV2Jaw'

export type HeldKind = keyof typeof art

export interface HeldArt {
  item: string
  target: [number, number, number, number]
  fixed?: string
  page?: string
  pivot?: [number, number]
  string?: { from: [number, number]; control: [number, number]; to: [number, number] }
}

export interface HeldPose {
  body: Part
  front: Part
}

export interface HeldPetFrames {
  rest: string
  frames: [string, string]
  bounds: [number, number, number, number]
}

export interface HeldPetPlacement {
  src: string
  left: number
  bottom: number
  width: number
  flipX: boolean
}

export const HELD_ACTION: Record<HeldKind, string> = {
  football: 'Topu avucunda sektir',
  book: 'Kitabın sayfasını çevir',
  kite: 'Uçurtmaya ip ver',
  toycar: 'Arabayı avucunda sür',
  flower: 'Çiçeği uzat',
}

export function heldKind(id?: string): HeldKind | undefined {
  const key = id?.slice('held_'.length)
  return id?.startsWith('held_') && key && Object.hasOwn(art, key) ? key as HeldKind : undefined
}

export function heldArt(kind: HeldKind): HeldArt {
  return art[kind] as HeldArt
}

export function heldPetFrames(id: string): HeldPetFrames | undefined {
  const entry = petFrames[id as keyof typeof petFrames]
  if (!entry || entry.frames.length !== 2 || entry.bounds.length !== 4) return undefined
  return {
    rest: entry.rest,
    frames: [entry.frames[0], entry.frames[1]],
    bounds: [entry.bounds[0], entry.bounds[1], entry.bounds[2], entry.bounds[3]],
  }
}

export function heldPetPlacement(id: string, defaultSrc: string, broad: boolean): HeldPetPlacement {
  const frames = heldPetFrames(id)
  if (!frames) {
    const width = broad ? 0.34 : 0.33
    return { src: defaultSrc, left: 0.81 - width / 2, bottom: 0.065, width, flipX: id === 'chick' }
  }
  const [x, y, width, height] = frames.bounds
  const visibleWidth = Math.min(0.28, 0.28 * width / height)
  const scale = visibleWidth / width
  const top = 0.93 - (y + height) * scale
  return {
    src: frames.rest,
    left: 0.81 - (x + width / 2) * scale,
    bottom: 1 - (top + scale),
    width: scale,
    flipX: false,
  }
}

export function heldPose(clothes: string | undefined, skin: string | undefined,
  color: string | undefined, metallic = false, faceShape = 'oval'): HeldPose | undefined {
  const entry = (poses as Record<string, {
    body: string; front: string; skinMask: string; clothMask?: string
    frontSkinMask: string; frontClothMask?: string; skinRef: number; clothRef?: number
  }>)[clothes ?? '']
  if (!entry) return undefined
  const dyes = (mask: string, ref: number | undefined, tint: string | undefined, metal = false) =>
    mask && tint ? [{ mask, ref, color: tint, ...(metal ? { metallic: true } : {}) }] : []
  return {
    body: {
      src: entry.body,
      sourceClip: `M0 260L${(POSE_JAWS[faceShape] ?? POSE_JAWS.oval).map((point) => point.join(' ')).join('L')}L512 260V512H0Z`,
      dyes: [
      ...dyes(entry.skinMask, entry.skinRef, skin),
      ...dyes(entry.clothMask ?? '', entry.clothRef, color, metallic),
      ],
    },
    front: { src: entry.front, dyes: [
      ...dyes(entry.frontSkinMask, entry.skinRef, skin),
      ...dyes(entry.frontClothMask ?? '', entry.clothRef, color, metallic),
    ] },
  }
}
