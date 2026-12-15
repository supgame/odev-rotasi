import manifest from '../../public/av/pose/v2/manifest.json' with { type: 'json' }
import type { Part } from './render'
import { registerClip } from './render'
import { POSE_JAWS } from './poseV2Jaw'
import { COMPANION_ACTIONS, contactEncounters } from './companionContact'

export interface PoseReaction {
  type: 'nod' | 'nose' | 'settle' | 'rub' | 'ear' | 'blink' | 'roar'
  pivot: [number, number]
  label: string
  reply: string
  accessoryPivot?: [number, number]
}

interface PoseGarment {
  body: string
  skinMask: string
  clothMask: string
  skinRef: number
  clothRef: number
  front?: string
  frontSkinMask?: string
  frontClothMask?: string
  pet?: string
  /** Hayvan, tepki ve yüz ayrıntıları aynı konuma gelir. Taşıyan kollar değişmez. */
  petPlace?: { scale: number; dx: number; dy: number }
  /** Actual animal hit target in full-scene 512px coordinates. */
  petRect?: [number, number, number, number]
  /** Head/nose removed from pet, placed here at its exact resting position. */
  detail: string
  reactionDetail?: string
  accessory?: string
  reaction?: PoseReaction
}

interface PoseTemplate {
  animal: string
  name: string
  /** Existing persisted IDs without the pose_ prefix. */
  pose: string
  head: { scale: number; dx: number; dy: number; clip: string | string[] }
  garments: Record<string, PoseGarment>
  reaction: PoseReaction
}

export interface PoseV2Selection { template: PoseTemplate; garment: PoseGarment; reaction: PoseReaction }

interface EncounterArt {
  rest: string
  box: [number, number, number]
  target: [number, number, number, number]
  reaction: { label: string; reply: string; frames: [string, string] }
}

/** Missing garments/poses deliberately keep the original renderer. */
const finiteArray = (v: unknown, length: number): v is number[] => Array.isArray(v) && v.length === length && v.every(Number.isFinite)
function validEncounter(value: unknown): value is EncounterArt {
  if (!value || typeof value !== 'object') return false
  const { rest, box, target, reaction } = value as Partial<EncounterArt>
  return typeof rest === 'string' && finiteArray(box, 3) && box[2] > 0 &&
    finiteArray(target, 4) && target[2] > 0 && target[3] > 0 && !!reaction &&
    typeof reaction.label === 'string' && typeof reaction.reply === 'string' &&
    Array.isArray(reaction.frames) && reaction.frames.length === 2 && reaction.frames.every((src) => typeof src === 'string')
}
const encounters = new Map(Object.entries({ ...manifest.encounters, ...contactEncounters }).filter((entry): entry is [string, EncounterArt] => validEncounter(entry[1])))
export const encounterFor = (animal: string, pose: string) => encounters.get(`${animal}-${pose}`)

function validReaction(value: unknown): value is PoseReaction {
  if (!value || typeof value !== 'object') return false
  const r = value as Partial<PoseReaction>
  return (r.type === 'nod' || r.type === 'nose') && finiteArray(r.pivot, 2) && typeof r.label === 'string' && typeof r.reply === 'string'
}
function validTemplate(value: unknown): value is PoseTemplate {
  if (!value || typeof value !== 'object') return false
  const p = value as Partial<PoseTemplate>
  const h = p.head
  return typeof p.name === 'string' && typeof p.animal === 'string' && typeof p.pose === 'string' && !!h && Number.isFinite(h.scale) && h.scale > 0 && Number.isFinite(h.dx) && Number.isFinite(h.dy)
    && (typeof h.clip === 'string' || Array.isArray(h.clip) && h.clip.every((c) => typeof c === 'string'))
    && validReaction(p.reaction) && !!p.garments && typeof p.garments === 'object'
    && Object.values(p.garments).every((g) => ['body', 'skinMask', 'clothMask', 'pet', 'detail'].every((key) => typeof g[key as keyof PoseGarment] === 'string')
      && Number.isFinite(g.skinRef) && g.skinRef > 0 && Number.isFinite(g.clothRef) && g.clothRef > 0
      && (!g.petRect || finiteArray(g.petRect, 4) && g.petRect[2] > 0 && g.petRect[3] > 0)
      && (!g.reaction || validReaction(g.reaction)))
}
const templates: PoseTemplate[] = (manifest.poses as unknown[]).filter(validTemplate)
type CradleCompanion = Required<Pick<PoseGarment, 'pet' | 'detail' | 'petRect'>> &
  Pick<PoseGarment, 'accessory' | 'reactionDetail' | 'petPlace'> & { reaction: PoseReaction }
function validCompanion(value: unknown): value is CradleCompanion {
  if (!value || typeof value !== 'object') return false
  const art = value as Partial<CradleCompanion>
  const r = art.reaction
  return typeof art.pet === 'string' && typeof art.detail === 'string' &&
    (!art.petPlace || (Number.isFinite(art.petPlace.scale) && art.petPlace.scale > 0 &&
      Number.isFinite(art.petPlace.dx) && Number.isFinite(art.petPlace.dy))) &&
    finiteArray(art.petRect, 4) && art.petRect[2] > 0 && art.petRect[3] > 0 && !!r &&
    (r.type === 'rub' || r.type === 'ear' || r.type === 'blink' || (r.type === 'roar' && typeof art.reactionDetail === 'string')) &&
    finiteArray(r.pivot, 2) && typeof r.label === 'string' && typeof r.reply === 'string' &&
    (art.reactionDetail === undefined || typeof art.reactionDetail === 'string') &&
    (art.accessory === undefined ? r.accessoryPivot === undefined :
      typeof art.accessory === 'string' && finiteArray(r.accessoryPivot, 2))
}
const companions = new Map<string, CradleCompanion>()
for (const [animal, art] of Object.entries(manifest.companions ?? {})) {
  if (validCompanion(art)) companions.set(animal, art)
}
export const hasV2CradleCompanion = (animal: string) => companions.has(animal)
const cradlePets: Readonly<Partial<Record<string, NonNullable<PoseGarment['petRect']>>>> = {
  dog: [163, 294, 224, 195],
  chick: [173, 305, 192, 172],
}

export function poseV2For(animal: string, pose: string, clothes: string | undefined): PoseV2Selection | undefined {
  const companion = pose === 'hug' ? companions.get(animal) : undefined
  const petRect = pose === 'hug' ? cradlePets[animal] : undefined
  const template = templates.find((p) => p.pose === pose && (p.animal === animal || ((companion || petRect) && p.name === 'cradle')))
  const garment = clothes && template?.garments[clothes]
  if (!template || !garment) return undefined
  if (companion) return { template, garment: { ...garment, ...companion }, reaction: companion.reaction }
  const action = COMPANION_ACTIONS[animal]
  if (!petRect || !action) return { template, garment, reaction: garment.reaction ?? template.reaction }

  return {
    template,
    garment: { ...garment, pet: undefined, detail: `pose/v2/cradle-${animal}-pet.webp`, petRect },
    reaction: { ...action, type: 'settle', pivot: [petRect[0] + petRect[2] / 2, petRect[1] + petRect[3]] },
  }
}

function atHead(part: Part, head: PoseTemplate['head']): Part {
  return {
    ...part,
    scale: (part.scale ?? 1) * head.scale,
    ...(part.scaleY !== undefined ? { scaleY: part.scaleY * head.scale } : {}),
    dx: head.dx + (part.dx ?? 0) * head.scale,
    dy: head.dy + (part.dy ?? 0) * head.scale,
  }
}

export function poseV2Parts(pose: PoseV2Selection, back: Part[], head: Part[], hairFront: Part[], skin?: string, cloth?: string, metallic?: boolean, faceShape = 'oval') {
  const art = pose.garment
  const materials = (src: string, skinMask?: string, clothMask?: string): Part => ({
    src,
    dyes: [
      ...(skin && skinMask ? [{ mask: skinMask, ref: art.skinRef, color: skin }] : []),
      ...(cloth && clothMask ? [{ mask: clothMask, ref: art.clothRef, color: cloth, metallic }] : []),
    ],
  })
  const transform = (p: Part) => atHead(p, pose.template.head)
  // Jaw points follow each original face's dark chin outline. Transform the
  // source path into the compositor's 640px scene coordinates; unlike a flat
  // crop this removes old neck/shirt without flattening round or long chins.
  const h = pose.template.head
  const point = ([x, y]: [number, number]) => `${+(((x - 256) * h.scale + 256 + h.dx) * 1.25).toFixed(3)} ${+(((y - 256) * h.scale + 256 + h.dy) * 1.25).toFixed(3)}`
  const jaw = POSE_JAWS[faceShape] ?? POSE_JAWS.oval
  const jawClip = `M${point([0, 0])}L${point([512, 0])}L${point([512, 260])}L${[...jaw].reverse().map(point).join('L')}L${point([0, 260])}Z`
  const jawId = `jaw:${pose.template.animal}:${pose.template.pose}:${faceShape}:${h.scale}:${h.dx}:${h.dy}`
  registerClip(jawId, jawClip)
  return {
    base: [
      ...back.map(transform),
      materials(art.body, art.skinMask, art.clothMask),
      ...head.map((p) => {
        const transformed = transform(p)
        const clips = typeof transformed.clip === 'string' ? [transformed.clip] : transformed.clip ?? []
        const headClips = typeof pose.template.head.clip === 'string' ? [pose.template.head.clip] : pose.template.head.clip
        return { ...transformed, clip: [...clips, ...headClips], clipId: jawId }
      }),
      ...hairFront.map(transform),
      ...(art.pet ? [{ src: art.pet, ...art.petPlace }] : []),
    ],
    detail: [{ src: art.detail, ...art.petPlace }],
    reactionDetail: art.reactionDetail ? [{ src: art.reactionDetail, ...art.petPlace }] : [],
    accessory: art.accessory ? [{ src: art.accessory, ...art.petPlace }] : [],
    front: art.front ? [materials(art.front, art.frontSkinMask, art.frontClothMask)] : [],
  }
}
