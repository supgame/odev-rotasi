// Avatar = ImageGen katmanları (saç arkası, temel, ifade, kıyafet, saç önü, şapka, gözlük) canvas'ta birleşir + yanında hayvan + arka plan.
import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import type { Equipped, Gender } from '../data/types'
import { WILD } from './wild'
import './wild.css'
import { BG } from './bg'
import { Scene } from './worlds/Scene'
import { Starter } from './worlds/Starter'
import { ArtLayer } from './motion/ArtLayer'
import { PrincessLining } from './motion/PrincessLining'
import { WaitingStar } from './motion/WaitingStar'
import { rotorBase } from './motion/surface'
import { useReducedMotion, useSurprise, useVisible } from './motion/movement'
import { fx, ITEMS, MANIFEST, SPECIES, type CatalogItem, type ItemSlot, type Raw, type Species } from './catalog'
import { printedDye, type Print } from './prints'
import { compose, composed, loadDrawing, type Part } from './render'
import { headParts, headTop } from './head'
import { cradleFor, cradleParts, type CradleShape } from './companionCradle'
import { COMPANION_ACTIONS, CONTACT_KID_BOX, ENCOUNTER_KID_BOX, clothColor, contactFor, contactLayoutFor, contactParts, gripLayers, placedContact, posedContact, type ContactLayout } from './companionContact'
import { HELD_ACTION, heldArt, heldKind, heldPetFrames, heldPetPlacement, heldPose } from './held'
import { POSE_JAWS } from './poseV2Jaw'
import { HeldScene } from './HeldScene'
import { encounterFor, hasV2CradleCompanion, poseV2For, poseV2Parts, type PoseV2Selection } from './poseV2'
import { GOAL_HEAD_CLIP, YILDIZ_HEAD_CLIP, goalBody, sportOf } from './goal'
import './poseV2.css'
import { BOND_LOOK_X, POINT_FOREARM_CLIP, bondFor, bondRatio, buddyFor, cutHand, type Bond } from './bond'
import { BondGesture } from './BondGesture'
import './bond.css'
import { SIDE_HEAD_CLIP } from './sideHeadClip'

export type Mood = 'idle' | 'happy'
export interface Look { x: number; y: number } // -1..1

const BY_ID = new Map(SPECIES.map((s) => [s.id, s]))
const ITEM = new Map(ITEMS.map((i) => [i.id, i]))

/** Eski hesap simgesi (animal) sahiplik veya seçim değildir. Aynada da yalnız takılan/denenen ürün çizilir. */
export function companionOf(_animal: string, eq?: Equipped): Species | null {
  const id = eq?.pet
  return id?.startsWith('pet_') ? BY_ID.get(id.slice(4)) ?? null : null
}

// Takılmamış yuvalar: kız erkek ve öğrenci fark etmeksizin herkes aynı başlangıç avatarıyla açılır
// (orta ten, koyu kahve saç, mavi tişört, aynı yüz). Görünen başlangıç saçı sahiplik vermez.
const ONE = (id: string) => ITEMS.filter((i) => i.id === id)
const DEF: Partial<Record<ItemSlot, CatalogItem[]>> = {
  skin: ONE('skin_wheat'), hair: ONE('hair_short'), hcolor: ONE('hcolor_dark_brown'),
  clothes: ONE('clothes_tshirt'), ccolor: ONE('ccolor_blue'),
  fshape: ONE('fshape_oval'), ears: ONE('ears_small'), eyes: ONE('eyes_brown'), cheek: ONE('cheek_none'),
  mouth: ONE('mouth_expression'), nose: ONE('nose_original'), brow: ONE('brow_expression'), eshape: ONE('eshape_expression'),
}
function hash(s: string) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}
function pick(eq: Equipped, slot: ItemSlot, _seed?: string, _g?: Gender | null): CatalogItem | undefined {
  const it = eq[slot] ? ITEM.get(eq[slot]!) : undefined
  if (it && it.slot === slot) return it // katalogdan kalkmış eski eşya sayılmaz
  return DEF[slot]?.[0]
}

/** Yuvada şu an görünen eşya id'si (takılı ya da varsayılan). */
export const currentId = (eq: Equipped, slot: ItemSlot, seed: string, g?: Gender | null) => pick(eq, slot, seed, g)?.id

export const skinColor = (eq: Equipped, seed: string, g?: Gender | null) => '#' + (pick(eq, 'skin', seed, g)?.raw.color ?? 'e0ac80')

// Manifest alanları eşyadan eşyaya biraz farklı olabilir: layer | layers[k], mask (yol ya da {k: yol}), ref (sayı ya da {k: sayı}).
const at = (v: unknown, k: string) => (v && typeof v === 'object' ? (v as Record<string, unknown>)[k] : v)
function part(r: Raw | undefined, k: string | null, color?: string): Part | null {
  if (!r) return null
  const src = (k ? at(r.layers, k) : r.layer) as string | undefined
  if (!src) return null
  const mask = (k ? at(r.mask, k) : r.mask) as string | undefined
  const ref = (k ? at(r.ref, k) : r.ref) as number | undefined
  return mask && color ? { src, mask, ref, color } : { src }
}

/** Mutluyken kullanılacak ifade (varsa). */
const HAPPY = ITEMS.find((i) => i.id === 'face_bigsmile' || i.id === 'face_grin')

const V = MANIFEST.variants
const NO_BLINK = ['face_wink', 'face_happy_closed']
const COLORED_EXPRESSIONS = new Set(['face_surprised', 'face_hearts', 'face_stars'])
const MOUTH_TOP = 251 // Ortak 512 px yüz tuvalinde göz katmanlarının bittiği çizgi.
const EYES_TOP = 188
const AV = (p: string) => `${import.meta.env?.BASE_URL ?? '/'}av/${p}`

const SIDE_PETS = new Set(['giraffe', 'elephant', 'flamingo', 'llama', 'camel', 'mammoth', 'sauropod', 'moose', 'whale'])
const BULKY_PETS = new Set(['dragon', 'trex', 'unicorn', 'phoenix', 'rhino', 'hippo', 'bison', 'croc', 'shark', 'peacock'])

/** Yanımda temel duruştur. Yıldızlı kucak ve omuz ancak ayrıca seçilirse gösterilir. */
export function availablePoses(petId: string): string[] {
  if (petId === 'parrot') return ['pose_side', 'pose_shoulder']
  return hasV2CradleCompanion(petId) || cradleFor(petId) || contactFor(petId, 'hug')
    ? ['pose_side', 'pose_hug'] : ['pose_side']
}

export const poseOf = (eq: Equipped, petId: string) => {
  // Forma ya da gol pozu: hayvan yalnız yanda (temas/uzanma/kucak çizimi formasız). Kayıtlı poz silinmez.
  if (sportOf(eq)) return 'side'
  const poses = availablePoses(petId)
  const touch = (pose: string) => pose === 'side' && !heldKind(eq.held) && encounterFor(petId, 'reach') ? 'reach' : pose
  if (eq.pose && poses.includes(eq.pose)) return touch(eq.pose.slice('pose_'.length))
  return touch('side')
}

function kidBoxFor(p: Species | null, pose: string, held: ReturnType<typeof heldKind>, contactArm: boolean, layout?: ContactLayout, sport?: ReturnType<typeof sportOf>, bond?: Bond) {
  if (bond) return bond.kidBox
  // Tüm formalar 512. satıra kadar uzanır. Açık dirsekler tuvalin iki ucuna değer.
  if (sport) {
    return { x: p && !sport.goal ? -0.04 : 0, y: 0, size: 1 }
  }
  if (p && WILD[p.id] && !held) return { x: -0.13, y: 0.025, size: 1.01 }
  if (contactArm) return layout?.kidBox ?? CONTACT_KID_BOX
  if (!held && pose === 'shoulder') return ENCOUNTER_KID_BOX
  if (held === 'kite') return { x: -0.07, y: 0.035, size: 0.98 }
  const broad = p && (SIDE_PETS.has(p.id) || BULKY_PETS.has(p.id))
  const size = held ? 0.98 : p ? (broad ? 1.02 : 1.16) : SOLO_SCALE
  const y = held ? 0.025 : p ? 0.035 : SOLO_TOP
  const offset = p ? (held ? -0.11 : pose === 'hug' ? -0.018 : -0.145) : 0
  return { x: (1 - size) / 2 + offset, y, size }
}

/** Hayvan çizimi ve dokunma alanı çocuğun temas noktasını izler. */
function fitEncounter(art: ReturnType<typeof encounterFor>, pose: string, kidBox: ReturnType<typeof kidBoxFor>, layout?: ContactLayout): typeof art {
  if (!art) return art
  if (!layout && pose !== 'shoulder') return art
  const [left, top, size] = art.box
  const source = layout ? { x: left, y: top, size } : CONTACT_KID_BOX
  const [newLeft, newTop, newSize] = layout?.petBox ?? [kidBox.x, kidBox.y, kidBox.size]
  const scale = newSize / source.size
  const x = (n: number) => newLeft + (n - source.x) * scale
  const y = (n: number) => newTop + (n - source.y) * scale
  const [tx, ty, tw, th] = art.target
  return { ...art, box: [x(left), y(top), size * scale], target: [x(tx), y(ty), tw * scale, th * scale] }
}

/** Şapka tepesi tuvalin dışına çıkıyorsa sahnenin alt-ortaya sabit küçültme oranı. */
export function stageFor(parts: Part[]): number | undefined {
  let top = Infinity
  for (const p of parts) {
    const t = headTop(p)
    if (t === undefined || (p.sourceRows && p.sourceRows[0] > t)) continue
    const S = p.scaleY ?? p.scale ?? 1
    top = Math.min(top, (512 - 512 * S) / 2 + (p.dy ?? 0) + t * S)
  }
  return top < 6 ? (512 - 6) / (512 - top) : undefined
}
const staged = (ps: Part[], k?: number) => (k && ps.length ? [{ ...ps[0], stage: k }, ...ps.slice(1)] : ps)
// Aynı tepe payıyla yaka ve omuzu da göster. Örgüler ve eşarp takılıyken
// desenin yeri yuvarlak çerçevenin altında kalmasın.
const SOLO_SCALE = 1.08
const SOLO_TOP = 0.045 - 6 / 512 * SOLO_SCALE

/** Baskılı kıyafet kendi kalıbının (raw.template) parçalarını kullanır, rengi baskıyla birlikte taşınır. */
const templateOf = (it?: CatalogItem) => (it?.raw.template as string | undefined) ?? it?.id
function fabricDye(raw: Raw | undefined, dye: CatalogItem | undefined) {
  if (!raw?.print || !dye) return dye
  return { ...dye, raw: { ...dye.raw, color: printedDye(dye.raw.color, raw.print as Print) } }
}

function clothesPart(cl: Raw | undefined, color: CatalogItem | undefined, skin?: string) {
  const layer = part(cl, null, cl?.tintable === false ? undefined : color?.raw.color)
  if (layer && skin && cl?.skinMask) {
    layer.dyes = [{ mask: cl.skinMask, ref: cl.skinRef, color: skin }]
  }
  return layer && color?.id === 'ccolor_gold' && layer.mask ? { ...layer, metallic: true } : layer
}

type Pilot = ReturnType<typeof poseV2Parts> & { stage?: number }
export interface Layers { all: Part[]; lower: Part[]; iris: Part[]; blink: Part[]; blinkCover: Part[]; upper: Part[]; moving: boolean; skin?: string; garment: Part | null; eyeOpen?: string; pilot?: Pilot; contactArm: ReturnType<typeof posedContact>; heldKid?: Part[]; heldPose?: ReturnType<typeof heldPose> }
const fitStage = (ps: Part[]) => staged(ps, stageFor(ps))
function fitPilot(p: ReturnType<typeof poseV2Parts>): Pilot {
  const k = stageFor(p.base)
  return k ? {
    base: staged(p.base, k), detail: staged(p.detail, k), reactionDetail: staged(p.reactionDetail, k),
    accessory: staged(p.accessory, k), front: staged(p.front, k), stage: k,
  } : p
}

/** Katmanları sıraya koyar. Canlı avatar için ayrıca: alt (gözler boş), kayan iris, kırpma, üst (kıyafet, saç önü, şapka, gözlük). */
export function layers(eq: Equipped, seed: string, mood?: Mood, cradle?: CradleShape, g?: Gender | null, pilot?: PoseV2Selection, layout?: ContactLayout, heldItem?: ReturnType<typeof heldKind>, gaze?: [number, number], friend?: { calm: boolean; cut: boolean }) {
  const skin = pick(eq, 'skin', seed, g)?.raw.color as string | undefined
  const hairItem = pick(eq, 'hair', seed, g)
  const hcol = pick(eq, 'hcolor', seed, g)?.raw.color as string | undefined
  const hat = pick(eq, 'hat', seed, g)?.raw
  const gl = pick(eq, 'glasses', seed, g)?.raw
  const clothes = pick(eq, 'clothes', seed, g)
  const ccol = fabricDye(clothes?.raw, pick(eq, 'ccolor', seed, g))
  const faceIt = mood === 'happy' && HAPPY ? HAPPY : pick(eq, 'face', seed, g)
  // Arkadaşlı sahnede yüz sakin: seçilmemiş ifade dev açık ağızlı gülüşe düşmez.
  // Seçilmemiş yüz ifadesi herkeste aynı sade gülümsemedir (taban çizim).
  const face = faceIt?.raw
  const mouth = pick(eq, 'mouth', seed, g)
  const overrideMouth = mood !== 'happy' && mouth && mouth.id !== 'mouth_expression'
  const shape = (pick(eq, 'fshape', seed, g)?.raw.key as string) ?? 'oval'
  const ears = (pick(eq, 'ears', seed, g)?.raw.key as string) ?? 'small'
  const eyes = pick(eq, 'eyes', seed, g)?.raw.color as string | undefined
  const cheek = pick(eq, 'cheek', seed, g)?.raw
  const b = MANIFEST.base
  const sub = (t: string) => t.replace('{shape}', shape).replace('{ears}', ears)
  const brow = part(pick(eq, 'brow', seed, g)?.raw, null)
  const nose = part(pick(eq, 'nose', seed, g)?.raw, null)
  // Decorative eye expressions retain their own artwork. Every ordinary
  // expression uses the chosen registered open/closed pair, including default.
  const eyeStyle = pick(eq, 'eshape', seed, g)?.raw
  const ownExpressionEyes = ['face_happy_closed', ...COLORED_EXPRESSIONS].includes(faceIt?.id ?? '')
  const openEye = ownExpressionEyes ? null : part(eyeStyle, null, eyes)
  const closedEye = openEye && eyeStyle?.closed ? { src: eyeStyle.closed as string } : null
  const wink = faceIt?.id === 'face_wink'
  const movingIris = !!V?.eyes && !openEye && !V.eyes.ownEyes.includes(faceIt?.id ?? '')
  const moving = movingIris || !!openEye
  const clearSkin = (feature: string, src = `features/clear_${feature}.webp`): Part => ({ src, color: skin, ref: b.skinRef })
  const eyeClear = clearSkin('eyes', eyeStyle?.clear as string | undefined)
  // Göz kırpma ifadesi seçildiyse biçim yalnız açık kalan göze uygulanır.
  const openColumns: [number, number] | undefined = wink ? [256, 512] : undefined
  const eyeDraw = openEye && { ...openEye, sourceColumns: openColumns }
  const gazeEyes = !!openEye && !!eyeStyle?.empty && !!eyeStyle?.iris
  const clearEyes = openEye ? { ...eyeClear, sourceColumns: openColumns } : null
  // Kaynak çizimde irisler burna yakın (şaşı): eski iris silinip her biri ayrı ayrı dışa çizilir.
  // Göz başına [merkez x, merkez y, yarıçap, x düzeltmesi], 512 px kaynak; kapak ve kirpik yerinde kalır.
  const irisShape = gazeEyes ? /eshape_(\w+)_iris/.exec(eyeStyle!.iris as string)?.[1].replace('plain_', '') : undefined
  const irisFix = ({
    upturn: [[214.2, 219, 14.5, -5], [300, 219, 14.5, 4]], upturned: [[214.2, 219, 14.5, -5], [300, 219, 14.5, 4]],
    round: [[213.2, 218, 17.5, -4], [299, 218, 17.5, 4]],
    bright: [[212.8, 218, 19, -4], [299, 218, 19, 5]], sparkle: [[212.8, 218, 19, -4], [299, 218, 19, 5]],
    small: [[208, 219, 14.5, -4], [304.5, 219, 14.5, 4]], gentle: [[214, 220, 15, -4], [299, 219, 15, 4]],
  } as Record<string, number[][]>)[irisShape ?? '']?.filter(([cx]) => !wink || cx > 256) ?? []
  const disc = (cx: number, cy: number, r: number) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`
  const fixedIris = ([sx, sy]: [number, number] = [0, 0]): Part[] => irisFix.flatMap(([cx, cy, r, dx]) => {
    const window = eyeStyle!.open as string
    const moved = (lift: number): Part => ({
      src: eyeStyle!.iris as string, mask: eyeStyle!.mask as string, ref: eyeStyle!.ref as number, color: eyes,
      sourceClip: disc(cx + dx + sx, cy + sy, r), sourceWindow: { mask: window, offset: [dx + sx, lift + sy] },
    })
    // Alttaki 4 px yukarı kopya, kaydırınca kapak altında açılan beyaz dikişi kapatır.
    return [{ src: eyeStyle!.empty as string, sourceClip: disc(cx + sx, cy + sy, r + .5), sourceWindow: { mask: window, offset: [sx, sy] } }, moved(-4), moved(0)]
  })
  const P = (x: Part | null | undefined) => (x && x.src ? [x] : [])
  const { back: backHair, front } = headParts({
    hair: hairItem, hcol, hat, glasses: gl, skin, backDx: V?.hairBackDx?.[shape] ?? 0,
    ear: V?.ears ? { layer: sub(V.ears.layer), mask: sub(V.ears.mask), ref: V.ears.ref } : undefined,
  })
  const goal = !cradle && !pilot && !heldItem ? sportOf(eq)?.goal : undefined
  const goalLayers = goal ? goalBody(goal, templateOf(clothes), skin, clothes?.raw.tintable === false ? undefined : {
    color: ccol?.raw.color,
    metallic: ccol?.id === 'ccolor_gold',
  }) : undefined
  const garment = goalLayers ? goalLayers.garment : clothesPart(clothes?.raw, ccol, skin)
  const heldLayers = heldItem && heldPose(templateOf(clothes), skin, ccol?.raw.color, ccol?.id === 'ccolor_gold', shape)
  const posed = posedContact(garment, skin, shape, layout)
  const cutBody = posed && friend?.cut ? { ...posed.body, sourceClip: cutHand(posed.body.sourceClip!) } : undefined
  const contactArm = posed && cutBody ? { ...posed, body: cutBody, hand: cutBody } : posed
  const head = [
    { src: V ? sub(V.base) : b.layer, mask: V ? sub(V.mask) : b.skinMask, ref: b.skinRef, color: skin,
      sourceRows: contactArm ? [0, 318] as [number, number] : undefined,
      // Gol pozu: taban gövde kırpılır, yalnız baş ve boyun kalır (kıyafet ve kollar ayrı çizim).
      sourceClip: goal === 'yildiz' && !clothes?.raw.jersey ? YILDIZ_HEAD_CLIP : goalLayers ? GOAL_HEAD_CLIP : undefined },
    ...P(V && eyes && !openEye ? { src: V.iris.layer, mask: V.iris.mask, ref: V.iris.ref, color: eyes } : null),
  ]
  const lowerBase = [...backHair, ...P(goalLayers?.neck), ...head]
  const expression = part(face, null, skin)
  if (expression && eyes && COLORED_EXPRESSIONS.has(faceIt?.id ?? '')) expression.iris = eyes
  const expressionTop = brow ? EYES_TOP : 0
  const expressionBottom = overrideMouth ? MOUTH_TOP : 512
  const expressionLayers: Part[] = !expression ? [] : openEye && !wink ? [
    ...(brow ? [] : [{ ...expression, sourceRows: [0, EYES_TOP] as [number, number] }]),
    { ...expression, sourceRows: [249, expressionBottom] },
  ] : [{ ...expression, sourceRows: [expressionTop, expressionBottom] }]
  const mouthLayer = overrideMouth ? part(mouth.raw, null) : null
  const mouthExpression = overrideMouth && mouth.raw.sourceFace ? part(ITEM.get(mouth.raw.sourceFace)?.raw, null, skin) : null
  if (mouthExpression) mouthExpression.sourceRows = [MOUTH_TOP, 512]
  const cheekKey = cheek?.key as string | undefined
  const deeperSkin = ['skin_brown', 'skin_tan', 'skin_dark'].includes(currentId(eq, 'skin', seed, g) ?? '')
  const mid = [
    ...P(V && cheekKey && V.cheek[cheekKey] ? { src: V.cheek[cheekKey], stronger: deeperSkin } : null),
    ...expressionLayers,
    ...P(brow && clearSkin('brows')),
    ...P(nose && clearSkin('nose')),
    ...P(clearEyes),
    ...P(eyeDraw),
    ...fixedIris(),
    ...P(brow),
    ...P(mouthLayer && clearSkin('mouth')),
    ...P(nose && { ...nose, color: skin, ref: b.skinRef }),
    ...P(mouthExpression),
    ...P(mouthLayer),
    ...P(part(cheek, null)),
  ]
  // Canlı avatarda göz bebeği ayrı katmandadır: alttaki yüzde yalnız boş göz kalır.
  const eyeAt = gazeEyes ? mid.indexOf(eyeDraw as Part) : -1
  const movingMid = eyeAt < 0 ? mid : [...mid.slice(0, eyeAt),
    { src: eyeStyle!.empty as string, sourceColumns: openColumns }, ...mid.slice(eyeAt + 1 + irisFix.length * 3)]
  // Uzun ön saç bileği örtmesin. İşaret pozunda öne alınan kol, ayrı elin
  // birleştiği çizgide biter ve kıyafetin kendi ten ve kumaş maskelerini taşır.
  const extended = contactArm && hairItem && (
    ['hair_curly_long', 'hair_wavy_long', 'hair_straight_long', 'hair_braids', 'hair_bangs_long'].includes(hairItem.id) ||
    (friend?.cut && hairItem.id === 'hair_half_up')
  ) ? [{ ...contactArm.body, sourceClip: friend?.cut ? POINT_FOREARM_CLIP : contactArm.arm.sourceClip }] : []
  const upper = contactArm
    ? [contactArm.body, ...front, ...extended]
    : [...P(garment), ...front, ...P(goalLayers?.arms)]
  const ir = V?.eyes?.iris
  const iris: Part[] = gazeEyes
    ? [{ src: eyeStyle!.iris as string, mask: eyeStyle!.mask as string, ref: eyeStyle!.ref as number, color: eyes, sourceColumns: openColumns }]
    : movingIris && ir ? [eyes ? { src: ir.layer, mask: ir.mask, ref: ir.ref, color: eyes } : { src: ir.layer }] : []
  // Elde eşya çiziminde göz tek görseldedir: uçurtmaya ya da arkadaşa bakış burada kaydırılır.
  // Dar gözlerde de irisin üst kapağın altında kaybolmaması için bakışı sınırlı tut.
  const eyeShift: [number, number] | undefined = heldItem === 'kite' ? [3, -1] : gaze
  const shiftWindow = heldItem && eyeShift && (gazeEyes ? eyeStyle?.open as string : movingIris ? V?.eyes?.open : undefined)
  const heldFace: Part[] = shiftWindow ? [
    ...(movingIris ? head.slice(0, 1) : head),
    ...P(movingIris && V?.eyes ? { src: V.eyes.layer } : null),
    ...movingMid,
    ...iris.map((p): Part => ({ ...p, sourceWindow: { mask: shiftWindow, offset: eyeShift } })),
    ...fixedIris(eyeShift),
  ] : [...head, ...mid]
  const tshirt = templateOf(clothes) === 'clothes_tshirt'
  const shirtDye = garment ? { color: clothColor(garment), metallic: garment.metallic } : undefined
  const jaw = POSE_JAWS[shape] ?? POSE_JAWS.oval
  const heldHeadClip = `M0 0H512V260L${[...jaw].reverse().map((point) => point.join(' ')).join('L')}L0 260Z`
  return {
    all: cradle
      ? fitStage(cradleParts(cradle, backHair, [...head, ...mid], front, tshirt ? null : garment, skin, shirtDye))
      : [...lowerBase, ...mid, ...upper],
    lower: movingIris && V?.eyes ? [...lowerBase, { src: V.eyes.layer }, ...mid] : [...lowerBase, ...movingMid],
    iris: [...iris, ...fixedIris()],
    eyeOpen: gazeEyes ? eyeStyle!.open as string : undefined,
    blink: V && !NO_BLINK.includes(faceIt?.id ?? '') ? [
      ...(closedEye ? [eyeClear, closedEye] : [{ src: V.blink.layer, mask: V.blink.mask, ref: V.blink.ref, color: skin }]),
    ] : [],
    // Tek katmanlı çizimde kırpma resmin en üstüne biner: gözlük, ön saç ve şapka yine üstte kalsın.
    blinkCover: goalLayers ? [...front, goalLayers.arms] : [...front, ...extended],
    upper,
    moving,
    skin,
    garment,
    contactArm,
    pilot: pilot ? fitPilot(poseV2Parts(pilot, backHair, [...head, ...mid], front, skin, ccol?.raw.color, ccol?.id === 'ccolor_gold', shape)) : undefined,
    heldKid: heldLayers ? [...backHair, heldLayers.body,
      // Gözün kendi kesimi korunur; o parçalar zaten çene çizgisinin içinde.
      ...heldFace.map((p) => ({ ...p, sourceClip: p.sourceClip ?? heldHeadClip })), ...front] : undefined,
    heldPose: heldLayers,
    // Uçurtma ipi ön saçın ve şapkanın arkasından geçer.
    heldCordOcclusion: heldItem === 'kite' ? front : [],
    goal,
  }
}

/** Hangi sahne çizilecek: hayvan, poz, kucak/v2/temas/Elimde (Avatar ve #/denetim aynı seçimi kullanır). */
export function sceneOf(animal: string, eq: Equipped, sd: string, gender: Gender | null | undefined, frame: boolean, showPet: boolean, legacyPose = false) {
  const p = showPet ? companionOf(animal, eq) : null
  const wanted = p ? poseOf(eq, p.id) : 'side'
  const pose = legacyPose && (wanted === 'reach' || wanted === 'shoulder') ? 'side' : wanted
  // Forma ya da gol pozu: hayvan düz yanda, temas/kucak/v2/Elimde sahnesi yok (formalı çizimleri yok).
  const sport = sportOf(eq)
  const plain = !!sport
  // Hands stay occupied in hug/shoulder poses. In other poses held art owns the child pose.
  // Dokunuş sahnesi: yalnız yanda/uzanmada, eli boş, formasız ve uzanma kolu çizili kıyafetle.
  const bondArt = p && frame && !plain && !legacyPose && !heldKind(eq.held) && (pose === 'side' || pose === 'reach') ? bondFor(p.id) : undefined
  const garmentSrc = bondArt ? part(pick(eq, 'clothes', sd, gender)?.raw, null) : null
  const armLayout = (b: Bond): ContactLayout | undefined => b.arm && { pose: b.arm, kidBox: b.kidBox, petBox: [], ground: [0, 0, 0] }
  // Kollu dokunuş yalnız uzanma kolu çizili kıyafetle; sokulma her kıyafetle.
  const bond = bondArt && (!bondArt.arm || posedContact(garmentSrc, undefined, 'oval', armLayout(bondArt))) ? bondArt : undefined
  const requestedItem = frame && !plain && pose !== 'hug' && pose !== 'shoulder' ? heldKind(eq.held) : undefined
  const pilot = p && !bond && !plain && !legacyPose && !requestedItem ? poseV2For(p.id, pose, templateOf(pick(eq, 'clothes', sd, gender))) : undefined
  const item = requestedItem && !pilot ? requestedItem : undefined
  const held = item ? heldArt(item, item === 'kite' ? currentId(eq, 'hair', sd, gender) : undefined) : undefined
  // Formalı çocukta arkadaş omzun arkasından bakar. Elde eşya varken tam gövdeyle yanda, öndedir (heldPetPlacement):
  // omuz çizimi yarım gövdelidir, çocuğun ve kolların arkasında patisi yüzü kaybolur.
  const beside = p && frame && !legacyPose && (pose === 'side' || pose === 'reach') ? buddyFor(p.id) : undefined
  const buddy = sport && !sport.goal ? beside : undefined
  // Eşya elindeyken çocuk yanındaki arkadaşına bakar; uçurtmada gözü uçurtmadadır.
  const glance = item && item !== 'kite' ? beside : undefined
  const cradle = p && !plain && !pilot && pose === 'hug' ? cradleFor(p.id) : undefined
  const encounter = p && !bond && !plain && !legacyPose && (!held || pose === 'shoulder') ? encounterFor(p.id, pose) : undefined
  const contact = p && !bond && !plain && !held && !pilot ? contactFor(p.id, pose) : undefined
  const contactLayout = bond ? armLayout(bond) : p && !plain && !legacyPose && !held && !pilot ? contactLayoutFor(p.id, pose) : undefined
  const sideHeadClip = frame && !legacyPose && !!p && pose === 'side' && !plain && !item &&
    !pilot && !cradle && !contact && !contactLayout && !encounter && !bond && !WILD[p.id]
  return { p, pose, cradle, item, held, pilot, contact, encounter, contactLayout, bond, buddy, glance, goal: sport?.goal, sideHeadClip }
}

/** Denetim: sahnenin çocuk katmanları tek liste halinde (v2 ise taban + ayrıntı + ön). */
export function sceneParts(animal: string, eq: Equipped, sd: string, gender?: Gender | null, showPet = true, legacyPose = false) {
  const s = sceneOf(animal, eq, sd, gender, true, showPet, legacyPose)
  const watched = s.buddy ?? s.glance
  const friend = s.bond ?? watched
  const L = layers(eq, sd, undefined, s.cradle, gender, s.pilot, s.contactLayout, s.item,
    watched ? [Math.round(BOND_LOOK_X * 5.12), Math.round(watched.lookY * 5.12)] : undefined,
    friend && { calm: true, cut: s.bond?.gesture === 'point' })
  const mode = L.goal ? 'gol' : s.pilot ? 'v2' : s.cradle ? 'kucak' : s.held ? 'elimde' : (s.contact || L.contactArm) ? 'temas' : s.p ? 'yanimda' : 'portre'
  const kid: Part[] = L.heldKid ?? (s.pilot && L.pilot ? [...L.pilot.base, ...L.pilot.detail, ...L.pilot.accessory, ...L.pilot.front] : L.all)
  const contact = placedContact(s.contact, L.contactArm ? s.contactLayout : undefined)
  const gripArt = s.item ? undefined : contact
  const grip: ReturnType<typeof gripLayers> | null = L.contactArm
    ? { hand: L.contactArm.hand }
    : gripArt ? gripLayers(gripArt, L.skin, L.garment) : null
  const kidBox = kidBoxFor(s.p, s.pose, s.item, !!L.contactArm, s.contactLayout, sportOf(eq), s.bond)
  return {
    ...s, contact, mode, kid, grip, contactSleeve: L.contactArm?.arm, contactBody: L.contactArm?.body,
    // Durağan bakışın pikselleri de arkadaşın konumuna bağlı.
    splitKid: !s.pilot && !s.cradle && !s.held && friend && L.moving
      ? { lower: L.lower, iris: L.iris, upper: L.upper, opening: L.eyeOpen ?? V?.eyes?.open,
          gaze: [BOND_LOOK_X, friend.lookY] as [number, number] }
      : undefined,
    contactFlesh: L.contactArm?.hand,
    garment: L.garment, skin: L.skin, kidBox, encounter: fitEncounter(s.encounter, s.pose, kidBox, L.contactArm ? s.contactLayout : undefined),
    heldKid: L.heldKid ?? kid, heldPose: L.heldPose, heldObject: s.held, heldKind: s.item,
    heldCordOcclusion: L.heldCordOcclusion,
    heldAnimal: s.item && s.p ? s.p : undefined,
    heldReaction: s.item && s.p ? COMPANION_ACTIONS[s.p.id] : undefined,
    heldPet: s.item && s.p ? heldPetPlacement(s.p.id, fx(s.p.id), SIDE_PETS.has(s.p.id) || BULKY_PETS.has(s.p.id), s.item) : undefined,
    heldPetReaction: s.item && s.p ? heldPetFrames(s.p.id) : undefined,
  }
}

/** Katman listesini birleştirip görsel döndürür: hazırsa hemen, değilse çizilince. */
function useComp(ps: Part[], px: number, retainPrevious = true, look?: string) {
  const n = Math.min(512, Math.max(96, Math.ceil(px / 64) * 64))
  const key = ps.length ? n + JSON.stringify(ps) : ''
  const [state, setState] = useState(() => ({ key, look, uri: ps.length ? composed(ps, n) : undefined }))
  useEffect(() => {
    let live = true
    if (!ps.length) return
    compose(ps, n).then((uri) => live && setState({ key, look, uri })).catch(() => {})
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, look])
  if (!ps.length) return undefined
  return (state.key === key ? state.uri : undefined) ?? composed(ps, n) ??
    (retainPrevious && state.look === look ? state.uri : undefined)
}

// Eşya ve eller aynı karede gelsin. Küçük sayfa, flaş, konfeti ve su
// çizimlerini de önceden yükle. İlk dokunmanın süresi ağda geçmesin.
function useHeldReady(art: ReturnType<typeof heldArt> | undefined, flower: boolean) {
  const item = art?.item, fixed = art?.fixed, top = art?.top, page = art?.page, burst = art?.burst
  const [ready, setReady] = useState<string>()
  useEffect(() => {
    if (!item) return
    let live = true
    const parts = [item, fixed, top, flower && 'held/bouquet.svg']
    let retry: number | undefined
    async function prepare(again: boolean) {
      try {
        await Promise.all([
          ...parts.map(path => path && loadDrawing(path)),
          // Süs dosyasındaki hata kullanılır durumdaki eşyayı gizlemesin.
          ...[page, burst].map(path => path && loadDrawing(path).catch(() => undefined)),
        ])
        if (live) setReady(item)
      } catch {
        if (live && !again) retry = window.setTimeout(() => void prepare(true), 650)
      }
    }
    void prepare(false)
    return () => { live = false; window.clearTimeout(retry) }
  }, [item, fixed, top, page, burst, flower])
  return !item || ready === item
}

/** Kart kenarından bakarken (çerçevesiz avatar): görselin ne kadarı kartın üstünde kalsın. */
export function peekMetrics(size: number) {
  return { offset: Math.round(0.66 * size), room: Math.round(0.56 * size) }
}

const EX = 0.62 // gözün en fazla kayması: görsel genişliğinin yüzdesi (512'de ~3 px)

export function Avatar({ animal, equipped, seed, gender, size = 96, bounce = false, look, mood, frame = true, pet, alive, interactive = false, onPlay, pulse = 0, legacyPose = false }: {
  animal: string; equipped?: Equipped; seed?: string; gender?: Gender | null; size?: number; bounce?: boolean; look?: Look; mood?: Mood; frame?: boolean
  /** Yanında hayvanı göster (varsayılan: çerçeveli ve 96 piksel veya daha büyük). */ pet?: boolean
  /** Bakınma + göz kırpma + nefes (varsayılan: büyük avatarlarda; listelerde kapalı kalır). */ alive?: boolean
  /** Profil ve büyük ayna gibi kendi düğmesine yer olan sahneler. */ interactive?: boolean
  onPlay?: (kind: 'pet' | 'avatar') => void
  /** Ana sahne, ayna veya kombin ekranında yeniden oynatılan küçük tepki. */ pulse?: number
  /** Gallery comparison with the previous contact artwork. */ legacyPose?: boolean
}) {
  const eq = equipped ?? {}
  const sd = seed ?? animal
  const sideHeadClipId = useId()
  const { p, pose, cradle, item, held, pilot, contact: baseContact, encounter, contactLayout, bond, buddy, glance, sideHeadClip } = sceneOf(animal, eq, sd, gender, frame, (pet ?? size >= 96) && frame, legacyPose)
  const wild = p && !bond ? WILD[p.id] : undefined
  const action = interactive && p && (bond ?? wild ?? encounter?.reaction ?? pilot?.reaction ?? ((baseContact || cradle) && COMPANION_ACTIONS[p.id]))
  const root = useRef<HTMLDivElement>(null)
  const reduced = useReducedMotion()
  const detailed = frame && size >= 128 && !legacyPose
  const animated = detailed && (alive ?? true)
  // Gülümseme ve göz kırpma aynı sahneye aittir. Ürün, renk, arkadaş
  // veya poz değişirse önceki görüntü ve tek seferlik tepkiler taşınmaz.
  const outfit = JSON.stringify([eq, sd, gender, p?.id, pose, item, size, frame, legacyPose])
  const [playing, setPlaying] = useState<{ key: string; motion: boolean; outfit: string } | null>(null)
  if (playing && playing.outfit !== outfit) setPlaying(null)
  // Görüş alanından çıkınca o dokunuşun tepkisi sonlansın.
  const onScreen = useVisible(root, animated, () => {
    if (detailed && playing) setPlaying(null)
  })
  const active = onScreen
  const spinning = detailed && eq.hat === 'hat_propeller'
  const canLook = !pilot && !cradle && (alive ?? size >= 100)
  const live = canLook && (!frame || (!reduced && (!detailed || onScreen)))
  const [touch, setTouch] = useState(0)
  const [tap, setTap] = useState(0)
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const companionKey = (p?.id ?? '') + ':' + pose
  const allowMotion = !detailed || onScreen
  const reply = playing?.outfit === outfit ? playing : null
  const playingMotion = allowMotion && !reduced && !!reply?.motion
  const isPlaying = tap > 0 && reply?.key === companionKey
  const heldPlaying = tap > 0 && item !== undefined && reply?.key === item
  // Gövdeyi yeniden kurmak şapkayı ve nakışı iki kez başa sarar. Yalnız
  // yinelenen dokunuşa ait gövde tepkisini, devam eden süsleri koruyarak başlat.
  useLayoutEffect(() => {
    if (tap < 2 || !playingMotion) return
    for (const el of root.current?.querySelectorAll('.av-stage, .av-body, .av-blink, .av-pet') ?? []) {
      for (const animation of el.getAnimations?.() ?? []) {
        if ('animationName' in animation && /^(kidjump|petjump|held-petjump|held-pet-peep|companion-\w+|av-bond-lean-(kid|eyes))$/.test(String(animation.animationName))) {
          animation.currentTime = 0
          animation.play()
        }
      }
    }
  }, [tap, playingMotion])
  const play = (key: string) => {
    onPlay?.(key === companionKey && p ? 'pet' : 'avatar')
    const motion = allowMotion && !reduced
    if (active) setTouch(n => n + 1)
    setPlaying({ key, motion, outfit })
    setTap((t) => t + 1)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setTap(0), key === 'football' ? 1350 : 1000)
  }
  const dpr = typeof devicePixelRatio === 'number' ? Math.min(devicePixelRatio, 3) : 2
  const px = (frame ? 1.6 : 1) * size * dpr
  // The pilot reacts through its isolated detail; keep its composed body stable
  // on tap so a cold smile composition cannot briefly reveal the old scene.
  const watched = buddy ?? glance
  const friend = bond ?? watched // çocuk yeni çizimli arkadaşına bakar
  const L = layers(eq, sd, !pilot && !encounter && ((action && isPlaying && !friend) || heldPlaying) ? 'happy' : mood, cradle, gender, pilot, contactLayout, item,
    watched && !look ? [Math.round(BOND_LOOK_X * 5.12), Math.round(watched.lookY * 5.12)] : undefined,
    friend && { calm: true, cut: bond?.gesture === 'point' })
  const contact = placedContact(baseContact, L.contactArm ? contactLayout : undefined)
  const pilotBase = rotorBase(L.pilot?.base ?? [], spinning)
  const uriPilotBase = useComp(pilotBase, px, false)
  const uriPilotDetail = useComp(L.pilot?.detail ?? [], px, false)
  const uriPilotReactionDetail = useComp(L.pilot?.reactionDetail ?? [], px, false)
  const uriPilotAccessory = useComp(L.pilot?.accessory ?? [], px, false)
  const uriPilotFront = useComp(L.pilot?.front ?? [], px, false)
  const pilotReady = !!(pilot && uriPilotBase && uriPilotDetail &&
    (!L.pilot?.accessory.length || uriPilotAccessory) && (!L.pilot?.front.length || uriPilotFront))
  // Arkadaşlı sahnede durağan avatarın da irisi ona bakar.
  // Ekrana geri dönerken göz katmanlarını yeniden yükleme.
  const split = (canLook || !!friend) && L.moving && !held
  const all = rotorBase(L.all, spinning)
  const upper = rotorBase(L.upper, spinning)
  const heldKid = rotorBase(L.heldKid ?? [], spinning)
  const uriCradle = useComp(cradle ? all : [], px, true, outfit)
  const uriAll = useComp(split || cradle || held ? [] : all, px, true, outfit)
  const uriLow = useComp(split ? L.lower : [], px, true, outfit)
  const uriIris = useComp(split ? L.iris : [], px, true, outfit)
  const uriUp = useComp(split ? upper : [], px, true, outfit)
  const splitReady = !!(uriLow && (!L.iris.length || uriIris) && (!L.upper.length || uriUp))
  const uriBlink = useComp(live && L.blink.length ? (split ? L.blink : [...L.blink, ...L.blinkCover]) : [], px, true, outfit)
  const uriContact = useComp(contact && !encounter
    ? L.contactArm ? [{ src: contact.pet }] : contactParts(contact, L.skin, L.garment)
    : [], px, true, outfit)
  const uriHeldKid = useComp(held ? heldKid : [], px, true, outfit)
  const uriHeldFront = useComp(held && L.heldPose ? [L.heldPose.front] : [], px, false)
  const uriHeldCordOcclusion = useComp(held ? L.heldCordOcclusion : [], px, false)
  const heldReady = useHeldReady(held, item === 'flower')
  const completeHands = heldReady && uriHeldKid && uriHeldFront && (!L.heldCordOcclusion?.length || uriHeldCordOcclusion)

  // Bakış çocukta kalır. Temas katmanı, elle temas noktasını korur.
  const hasLook = !!look
  const befriended = !!friend
  useEffect(() => {
    const el = root.current
    if (!el || !live) return
    let t = 0
    const ts: number[] = []
    const later = (f: () => void, ms: number) => { ts.push(window.setTimeout(f, ms)) }
    const gaze = (x: number, y = 0) => {
      el.style.setProperty('--ex', `${x * EX}%`)
      el.style.setProperty('--ey', `${y * EX * 0.5}%`)
      el.style.setProperty('--tl', `${x * 1.6}deg`)
      el.style.setProperty('--tx', `${x * 1.2}%`)
    }
    const blink = (twice = false) => {
      el.classList.add('blinking')
      later(() => el.classList.remove('blinking'), 120)
      if (twice) later(() => { el.classList.add('blinking'); later(() => el.classList.remove('blinking'), 110) }, 260)
    }
    const step = () => {
      if (document.hidden) { t = window.setTimeout(step, 1500); return }
      const r = Math.random()
      if (hasLook || befriended) { // dokunuşta el ve kafa sabit; soru ekranında bakışı dışarıdan alır, yalnız kırpar
        blink(r < 0.2)
      } else if (r < 0.22) gaze(-1, (Math.random() - 0.5) * 0.6)
      else if (r < 0.44) gaze(1, (Math.random() - 0.5) * 0.6)
      else if (r < 0.64 && p) { gaze(pose === 'hug' ? 0 : 1, 0.7); later(() => blink(), 500) }
      else if (r < 0.9) { gaze(0); blink(r > 0.84) }
      else blink()
      if (!hasLook && !befriended && Math.random() < 0.35) later(() => blink(), 300 + Math.random() * 500)
      t = window.setTimeout(step, 1300 + Math.random() * 2200)
    }
    if (!befriended) gaze(0)
    t = window.setTimeout(step, 600 + Math.random() * 1200)
    return () => {
      window.clearTimeout(t)
      ts.forEach((x) => window.clearTimeout(x))
      if (el.isConnected) el.classList.remove('blinking')
    }
  }, [live, hasLook, befriended, pose, p])

  const lookVars: CSSProperties = look
    ? ({ ['--ex' as string]: `${look.x * EX}%`, ['--ey' as string]: `${look.y * EX * 0.5}%`, ['--tl' as string]: `${look.x * 4}deg`, ['--tx' as string]: '0%' } as CSSProperties)
    : friend // arkadaşı sağda
      ? ({ ['--ex' as string]: `${BOND_LOOK_X}%`, ['--ey' as string]: `${friend.lookY}%`, ['--tl' as string]: '0deg', ['--tx' as string]: '0%' } as CSSProperties)
      : {}
  const broadPet = p && (SIDE_PETS.has(p.id) || BULKY_PETS.has(p.id))
  const kidBox = kidBoxFor(p, pose, item, !!L.contactArm, contactLayout, frame ? sportOf(eq) : undefined, bond)
  const kidStyle: CSSProperties | undefined = frame || L.contactArm
    ? { top: kidBox.y * size, left: kidBox.x * size, width: kidBox.size * size }
    : undefined
  const eyeBox: CSSProperties = { ...(kidStyle ?? { top: 0, left: 0, width: '100%' }), aspectRatio: '1', position: 'absolute' }
  const opening = L.eyeOpen ?? V?.eyes?.open
  if (opening) {
    const m = `url(${AV(opening)})`
    eyeBox.maskImage = m; eyeBox.WebkitMaskImage = m; eyeBox.maskSize = '100% 100%'; eyeBox.WebkitMaskSize = '100% 100%'
  }
  // Forma / gol: hayvan küçülüp sağ alta çekilir, baskıyı kapatmaz.
  const sporty = frame && !!sportOf(eq)
  // Yakın portre: elde eşya ve forma yokken vahşi dostlar büyük, çerçeveden taşar.
  const closePet = !held && !sporty && !!wild
  const petWidth = closePet ? 0.68 : sporty ? 0.25 : wild ? 0.47 : broadPet ? 0.34 : 0.33
  const petLeft = closePet ? 0.44 : sporty ? 0.72 : wild ? 0.515 : 0.81 - petWidth / 2
  const petBottom = closePet ? (p?.id === 'tiger' ? -0.035 : -0.08) : sporty ? 0.03 : wild ? 0.026 : 0.065
  const petStyle: CSSProperties & { left: number; bottom: number; width: number } = {
    left: petLeft * size, bottom: petBottom * size, width: petWidth * size, zIndex: closePet ? 2 : undefined,
  }
  // Filin kartındaki geniş şeffaf kenar, forma sahnesinde ayakları havada bırakır.
  // Ayak konumunu bildiğimiz yan çizimi aynı zemin çizgisine oturt.
  const elephant = sporty && p?.id === 'elephant' ? heldPetPlacement(p.id, fx(p.id), true) : undefined
  const heldPetVisual = held && p ? heldPetPlacement(p.id, fx(p.id), !!broadPet, item)
    : elephant ? { ...elephant, src: AV(elephant.src), left: elephant.left + .025, bottom: elephant.bottom - .03 } : undefined
  const heldPetStyle = heldPetVisual ? {
    left: heldPetVisual.left * size, bottom: heldPetVisual.bottom * size, width: heldPetVisual.width * size,
    ['--held-pet-facing' as string]: heldPetVisual.flipX ? -1 : 1,
  } as CSSProperties : petStyle
  const heldPetReaction = held && p ? heldPetFrames(p.id) : undefined
  const heldPetMotion = p?.id === 'chick' ? 'av-react-chick' : undefined
  // Atın koyu başı koyu uzun buklelerde kaybolmasın: sıcak krem ayırıcı.
  const heldPetRim = held && p?.id === 'horse' && currentId(eq, 'hair', sd, gender) === 'hair_curly_long'
  // Papağanın ayakları boşta kalmasın. Ayak çizgisi kaynak çizimden ölçüldü (dolu alanın %72'si).
  const perch = held && p?.id === 'parrot' ? heldPetVisual?.visible : undefined
  const contactStyle = contact ? { left: contact.x * size, top: contact.y * size, width: contact.size * size } : undefined
  const contactImage = uriContact && <img key={isPlaying ? tap : 0}
    className={`av-contact${isPlaying && playingMotion && action && p?.id !== 'cat' ? ` av-react-${p?.id}` : ''}`}
    src={uriContact} style={contactStyle} alt={p?.name ?? ''} draggable={false} />
  const heldStyle = held ? { ...kidStyle, height: kidBox.size * size } : undefined
  const heldTargetStyle = held?.target ? {
    inset: 'auto',
    left: (kidBox.x + held.target[0]) * size,
    top: (kidBox.y + held.target[1]) * size,
    width: held.target[2] * size,
    height: held.target[3] * size,
  } : heldStyle
  const jerseyEagle = sporty && p?.id === 'eagle'
  const buddyBox = buddy && { x: kidBox.x + buddy.x + (jerseyEagle ? 0.019 : 0), y: kidBox.y + buddy.y + (jerseyEagle ? 0.037 : 0), w: buddy.w }
  const friendBox = bond ?? buddyBox
  const grounded = p && !bond && !buddy && (pose === 'side' || pose === 'reach') && (held || p.id !== 'chick')
  const encounterLayout = fitEncounter(encounter, pose, kidBox, L.contactArm ? contactLayout : undefined)
  const boxStyle = ([x, y, w, h]: [number, number, number, number?]): CSSProperties => ({
    inset: 'auto', left: x * size, top: y * size, width: w * size, height: h === undefined ? undefined : h * size,
  })
  // Yakın portrede hayvan çerçeveden taşar: dokunma alanı görünür çerçevenin içiyle sınırlı.
  const closeReach = !!L.contactArm && pose === 'reach' && ['trex', 'horse', 'unicorn'].includes(p?.id ?? '')
  // Temas kolu yana uzandığı için çocuğun başı sola kayar. İç sahnenin
  // %90'lık sınırına göre saç kesme. Görünümü dış kartın kenarı bitirir.
  const clipAtFrame = frame && (closePet || !!L.contactArm || !!bond)
  const inFrame = ([x, y, w, h]: [number, number, number, number]): [number, number, number, number] => {
    const left = Math.max(x, 0.02), top = Math.max(y, 0.04)
    return [left, top, Math.max(0, Math.min(x + w, 0.98) - left), Math.max(0, Math.min(y + h, 0.99) - top)]
  }
  const pilotRect = pilot?.garment.petRect
  // Şapka için küçültülmüş sahnede (alt-orta sabit) dokunma alanı ve dönme noktası da aynı oranda kayar.
  const k = L.pilot?.stage ?? 1
  const sx = (x: number) => 256 + (x - 256) * k, sy = (y: number) => 512 - (512 - y) * k
  const pivot = pilot ? [sx(pilot.reaction.pivot[0]), sy(pilot.reaction.pivot[1])] : [0, 0]
  const accessoryPivot = pilot?.reaction.accessoryPivot
  const animatePilot = isPlaying && playingMotion && action
  const pilotTarget = pilotReady && pilot ? {
    inset: 'auto',
    left: `${sx(pilotRect?.[0] ?? pilot.reaction.pivot[0] - 48) / 512 * 100}%`,
    top: `${sy(pilotRect?.[1] ?? pilot.reaction.pivot[1] - 48) / 512 * 100}%`,
    width: `${(pilotRect?.[2] ?? 96) * k / 512 * 100}%`,
    height: `${(pilotRect?.[3] ?? 96) * k / 512 * 100}%`,
  } : undefined
  const cls = [
    'avatar', bond ? 'scene-bond' : '', frame ? '' : 'bare', bounce ? 'bounce' : '', mood === 'happy' ? 'happy' : '',
    live ? 'alive' : '', playingMotion && ((isPlaying && !action && !encounter && !bond) || heldPlaying) ? 'tap' : '', p ? 'with-pet' : '',
    p && `scene-${pose}`, contact || L.contactArm || held ? 'scene-contact' : '', held ? 'scene-held' : '',
    item === 'kite' ? 'scene-kite' : '',
    L.goal ? 'scene-goal' : '', sporty ? 'scene-sport' : '',
    pilotReady ? 'scene-v2' : '',
  ].filter(Boolean).join(' ')
  const h = hash(sd)
  const reaction = useSurprise(active, pulse + touch, outfit)
  const artParts = pilotReady ? pilotBase : cradle ? all : held ? heldKid : split ? upper : all
  const hasPortrait = pilot ? pilotReady : cradle ? !!uriCradle : held ? !!completeHands : split ? splitReady : !!uriAll
  const art = detailed && hasPortrait
    ? <ArtLayer key={outfit} parts={artParts} hat={eq.hat} clothes={currentId(eq, 'clothes', sd, gender)}
        cover={held ? { art: held, hand: L.heldPose?.front.src }
          : pilotReady && L.pilot ? { overlays: [L.pilot.detail, L.pilot.reactionDetail, L.pilot.accessory, L.pilot.front].filter(ps => ps.length) } : undefined}
        bottom={pilotReady || cradle ? 1 : Math.min(1, ((p ? .98 : .945) - kidBox.y) / kidBox.size)}
        roundedFrame={frame && !sporty && !pilotReady && !cradle ? {
          ...kidBox,
          edge: !p ? 'portrait' : clipAtFrame ? 'outer' : held && item !== 'football' ? 'encounter' : 'ordinary',
          motion: bond?.gesture === 'lean' ? 'lean'
            : bond || contact || L.contactArm || held ? 'still'
              : p && ['head', 'hug', 'shoulder', 'peek'].includes(pose) ? 'stage' : 'free',
        } : undefined}
        style={pilotReady || cradle ? undefined : kidStyle} active={active} spinning={spinning} pulse={reaction} />
    : null
  return (
    <div ref={root} className={cls} data-av-motion={frame && !allowMotion ? 'off' : undefined} style={{ width: size, height: size, ['--breath-delay' as string]: `-${h % 3000}ms`, ...lookVars }} onPointerDown={event => {
      if (!hasPortrait || event.button !== 0) return
      if (action || (interactive && held)) {
        // Düğme kendi tepkisini verir. Yüze veya çevreye dokunmak ise
        // arkadaşın ayrı oyununu tetiklemeden sahneyi ve giysiyi canlandırır.
        if (active && !(event.target as Element).closest('button')) setTouch(n => n + 1)
      } else play(held && item ? item : companionKey)
    }}>
      {frame && <div className="av-bg" style={{ background: BG[eq.bg ?? 'none'] ?? BG.none }}>
        {eq.bg ? size >= 96 && <Scene id={eq.bg} active={active} pulse={reaction} />
          : detailed && <Starter active={active} pulse={reaction} kite={item === 'kite'} />}
      </div>}
      {sideHeadClip && <svg width="0" height="0" aria-hidden="true" style={{ position: 'absolute' }}>
        <defs><clipPath id={sideHeadClipId} clipPathUnits="objectBoundingBox"><path d={SIDE_HEAD_CLIP} /></clipPath></defs>
      </svg>}
      <div className="av-frame" style={clipAtFrame ? { overflow: 'clip' } : undefined}>
      {frame && !hasPortrait && <WaitingStar />}
      <div className="av-scene" style={hasPortrait ? undefined : { visibility: 'hidden' }}>
      {pilotReady ? (
        <div className="av-stage av-v2" role="img" aria-label={p ? `${p.name} tutan çocuk` : undefined}>
          <img src={uriPilotBase} alt="" draggable={false} />
          {art}
          <img key={isPlaying ? tap : 0} src={isPlaying && action && uriPilotReactionDetail ? uriPilotReactionDetail : uriPilotDetail} alt="" draggable={false}
            className={animatePilot ? `av-v2-${pilot.reaction.type}` : undefined}
            style={{ transformOrigin: `${pivot[0] / 512 * 100}% ${pivot[1] / 512 * 100}%`, ['--av-nose-shift' as string]: `${1.5 / 512 * 100}%` }} />
          {uriPilotAccessory && accessoryPivot && <img key={`accessory:${isPlaying ? tap : 0}`}
            src={uriPilotAccessory} alt="" draggable={false}
            className={animatePilot ? 'av-v2-accessory' : undefined}
            style={{ transformOrigin: `${sx(accessoryPivot[0]) / 512 * 100}% ${sy(accessoryPivot[1]) / 512 * 100}%` }} />}
          {uriPilotFront && <img src={uriPilotFront} alt="" draggable={false} />}
        </div>
      ) : cradle ? (
        <div className={`av-stage av-illustration${isPlaying && playingMotion && action ? ` av-react-${p?.id}` : ''}`}>
          {uriCradle && <img src={uriCradle} alt={p ? `Kucağında ${p.name.toLocaleLowerCase('tr-TR')} tutan çocuk` : ''} draggable={false} />}
          {art}
        </div>
      ) : (
        <div style={clipAtFrame ? { overflow: 'visible', clipPath: 'none' }
          : sideHeadClip ? { overflow: 'visible', clipPath: `url("#${sideHeadClipId}")` } : undefined}
          className={frame ? 'av-clip' : 'av-free'} data-av-side-head-clip={sideHeadClip || undefined}>
          <div className="av-stage">
            {L.contactArm && contactLayout && grounded && !closeReach && <span className="av-companion-ground" aria-hidden="true"
              style={{ left: `${contactLayout.ground[0]}%`, bottom: `${contactLayout.ground[1]}%`, width: `${contactLayout.ground[2]}%` }} />}
            <div className="av-body">
              <div className="av-head">
                {split ? splitReady && (
                  <>
                    {uriLow && <img className="av-kid" src={uriLow} alt="" draggable={false} style={kidStyle} />}
                    {uriIris && <div className="av-eyes" style={eyeBox}><img className="av-iris" src={uriIris} alt="" draggable={false} /></div>}
                    {uriBlink && <img className="av-kid av-blink" src={uriBlink} alt="" draggable={false} style={kidStyle} />}
                    {uriUp && <img className="av-kid" src={uriUp} alt="" draggable={false} style={kidStyle} />}
                  </>
                ) : (
                  <>
                    {(held ? uriHeldKid : uriAll) && <img className="av-kid" src={(held ? uriHeldKid : uriAll)!} alt="" draggable={false} style={kidStyle} />}
                    {live && uriBlink && <img className="av-kid av-blink" src={uriBlink} alt="" draggable={false} style={kidStyle} />}
                  </>
                )}
                {art}
              </div>
              {held && item && heldStyle && <HeldScene key={heldPlaying ? tap : 0} art={held} kind={item} front={uriHeldFront}
                cordOcclusion={uriHeldCordOcclusion} style={heldStyle} playing={heldPlaying && allowMotion && (playingMotion || reduced)} />}
            </div>
            {!L.contactArm && grounded && !closePet && <span className="av-companion-ground" aria-hidden="true"
              style={held && heldPetVisual ? { left: `${(heldPetVisual.visible[0] + heldPetVisual.visible[2] / 2) * 100}%`, bottom: `${(1 - heldPetVisual.visible[1] - heldPetVisual.visible[3]) * 100}%`, width: `${heldPetVisual.visible[2] * 100}%` }
                : { left: sporty ? '84.5%' : '83%', bottom: contact || sporty ? '3.5%' : '7%' }} />}
            {bond && (split ? uriUp : uriAll) && <BondGesture gesture={bond.gesture} at={bond.prop} skin={L.skin} playing={!!(isPlaying && playingMotion)}
              key={isPlaying ? 'g' + tap : 'g'} style={{ ...kidStyle, height: kidBox.size * size }} />}
            {perch && <HeldPerch visible={perch} />}
            {buddyBox && p ? <img key={isPlaying || heldPlaying ? tap : 0}
              className={`av-bond ${p.id === 'eagle' ? '' : 'av-encounter-behind'} av-bond-${p.id}${(isPlaying || heldPlaying) && playingMotion ? ' av-bond-playing' : ''}`}
              src={AV(`bond/${p.id}.webp`)} alt={p.name} draggable={false}
              style={{ left: buddyBox.x * size, top: buddyBox.y * size, width: buddyBox.w * size, transformOrigin: '50% 100%' }} />
            : bond && p ? <img key={isPlaying ? tap : 0}
              className={`av-bond av-bond-front av-bond-${bond.gesture}${isPlaying && playingMotion ? ' av-bond-playing' : ''}`}
              src={AV(`bond/${p.id}.webp`)} alt={p.name} draggable={false}
              style={{ left: bond.x * size, top: bond.y * size, width: bond.w * size, transformOrigin: `${(bond.touch[0] - bond.x) * size}px ${(bond.touch[1] - bond.y) * size}px` }} />
            : encounterLayout ? <div key={isPlaying ? tap : 0} className={`av-encounter${contactLayout?.petBehind ? ' av-encounter-behind' : ''}${isPlaying && playingMotion && action ? ' av-encounter-playing' : ''}`}
              style={boxStyle(encounterLayout.box)}>
              <img src={AV(encounterLayout.rest)} alt={p?.name ?? ''} draggable={false} />
              {action && encounterLayout.reaction.frames.map((src) => <img key={src} src={AV(src)} alt="" draggable={false} />)}
            </div> : contact ? contactImage : p && (
              heldPetReaction && heldPetVisual ? <div key={heldPlaying ? tap : 0} className={`av-encounter av-held-pet-encounter${heldPetRim ? ' av-held-pet-rim' : ''}${heldPlaying && playingMotion ? ' av-encounter-playing' : ''}`}
                style={{ ...boxStyle([heldPetVisual.left, 1 - heldPetVisual.bottom - heldPetVisual.width, heldPetVisual.width]), ['--held-u' as string]: `${size / 512}px` }}>
                <img src={AV(heldPetReaction.rest)} alt={p.name} draggable={false} />
                {heldPetReaction.frames.map((src) => <img key={src} src={AV(src)} alt="" draggable={false} />)}
              </div> : <img key={wild && isPlaying ? tap : 0} className={`av-pet pose-side${wild ? ' av-wild wild-' + p.id + (isPlaying && playingMotion ? ' wild-' + wild.effect : '') : ''}${held ? ' av-held-companion' : ''}${heldPlaying && playingMotion && heldPetMotion ? ` ${heldPetMotion}` : ''}`}
                src={heldPetVisual?.src ?? fx(p.id)} alt={p.name} title={p.name} draggable={false} style={heldPetStyle} />
            )}
          </div>
        </div>
      )}
      {wild && action && isPlaying && playingMotion && <svg key={tap} className="av-wild-burst" style={held && heldPetVisual ? { right: '3%', width: '24%', bottom: `${(1 - heldPetVisual.visible[1]) * 100}%` } : undefined} viewBox="0 0 100 80" aria-hidden="true" fill="none" stroke="#fffbd8" strokeWidth="3">
        {wild.effect === 'howl' ? <path d="M32 35q-10-8-5-19M22 42Q4 26 16 7M45 22l9-4v16a6 5 0 1 1-3-4V12l14-5v19a6 5 0 1 1-3-4V12l-8 3" /> :
          wild.effect === 'spark' ? <path fill="#ffb739" stroke="#fff3a9" d="m15 19 4 12 11 3-11 3-4 12-3-12-11-3 11-3zM44 1l3 8 8 3-8 3-3 8-3-8-8-3 8-3zM3 7l6 6m23 10 4-5"/> :
          wild.effect === 'soar' ? <path d="M7 57q21 6 28-8M1 45q20 5 25-10m53 20q17-9 9-29M70 44q11-9 9-17"/> :
          <path stroke="#ffe7a4" d="M70 16 97 4M74 24l24-8M77 32l18-2"/>}
      </svg>}
      {action && <button type="button" className={`av-play-pet${pose === 'hug' ? ' av-play-pet-hug' : ''}`}
        style={friendBox && p ? boxStyle(inFrame([friendBox.x, friendBox.y, friendBox.w, friendBox.w * bondRatio(p.id)]))
          : closePet ? boxStyle(inFrame([petLeft, 1 - petBottom - petWidth, petWidth, petWidth]))
          : held && heldPetVisual ? boxStyle(inFrame(heldPetVisual.visible))
          : wild ? boxStyle([petLeft, 1 - petBottom - petWidth, petWidth, petWidth])
          : encounterLayout ? boxStyle(closeReach ? inFrame(encounterLayout.target) : encounterLayout.target) : pilotTarget} onClick={() => play(companionKey)} aria-label={action.label} title={action.label} />}
      {interactive && held && item && <button type="button" className="av-play-held"
        style={heldTargetStyle} onClick={() => play(item)} aria-label={HELD_ACTION[item]} title={HELD_ACTION[item]} />}
      </div></div>
      {isPlaying && action && <span key={tap} className="av-companion-reply" style={friend || closePet || closeReach ? { top: friend ? '6%' : '7%', fontSize: Math.min(14, size * .075) } : undefined} role="status">{action.reply}</span>}
      {isPlaying && playingMotion && !action && !bond && <span className="av-hearts" key={tap} aria-hidden><i>💖</i><i>✨</i><i>💛</i></span>}
    </div>
  )
}

/** Elde eşya varken papağanın altındaki ince tünek; koordinatlar avatar kenarının yüzdesi. */
function HeldPerch({ visible: [x, y, w, h] }: { visible: [number, number, number, number] }) {
  const n = (v: number) => +(v * 100).toFixed(2)
  const feet = n(y + h * 0.723), post = n(x + w * 0.28), left = n(x - 0.028), right = n(x + w + 0.012)
  return <svg className="av-held-perch" viewBox="0 0 100 100" aria-hidden="true" fill="none" strokeLinecap="round">
    <path stroke="#5a3b29" strokeWidth="2.2" d={`M${post} ${feet}V93.2M${post - 4.5} 93.4H${post + 4.5}M${left} ${feet + .3}Q${post} ${feet - .5} ${right} ${feet}`} />
    <path stroke="#a9744a" strokeWidth="1.1" d={`M${post} ${feet}V93.2M${post - 4.5} 93.4H${post + 4.5}M${left} ${feet + .3}Q${post} ${feet - .5} ${right} ${feet}`} />
  </svg>
}

function BackgroundCard({ id }: { id: string }) {
  const root = useRef<HTMLDivElement>(null)
  const active = useVisible(root)
  return <div ref={root} className="av-background-preview" style={{ background: BG[id] ?? BG.none }}>
    <Scene id={id} active={active} />
  </div>
}

function ProductLayer({ layer, kind, id }: { layer: Part; id?: string; kind: 'hat' | 'clothes' | 'glasses' | 'costume' }) {
  const root = useRef<HTMLDivElement>(null)
  const visible = useVisible(root, !!id)
  const spinning = id === 'hat_propeller'
  // Düz tişörtün ana çizimindeki iki kol konturu çocuğun kolu üstünde
  // kalır. Tek başına raf kartında kol ağzından sonrasını kırp.
  const product = kind === 'clothes' && layer.src === 'clothes/tshirt.webp'
    ? { ...layer, sourceClip: 'M0 0H512V477H385L361 512H151L125 477H0Z' } : layer
  const layers = rotorBase([product], spinning)
  const src = useComp(layers, layer.src === 'hat/party.webp' ? 512 : 320, false)
  const base = AV(layer.src)
  const fit = useProductFit(src ?? base, kind)
  return <div ref={root} className={`av-product av-product-${kind}`}>
    {layer.src === 'clothes/princess-card.webp' && <PrincessLining color={layer.color} />}
    <img src={src ?? base} alt="" draggable={false} style={fit} />
    {id && src && (visible || spinning) && <ArtLayer parts={layers} active={visible} style={fit} pulse={0} small
      hat={kind === 'hat' ? id : undefined} clothes={kind !== 'hat' ? id : undefined} spinning={spinning} />}
  </div>
}

/** Şapka ve gözlükte çizimin boş kenarlarını kırpar: küçük eşya (parti külahı, saç bandı) da kartı doldursun. */
const FIT_CACHE = new Map<string, CSSProperties | undefined>()
function useProductFit(src: string, kind: string) {
  const on = kind === 'hat' || kind === 'glasses'
  const [fit, setFit] = useState<CSSProperties | undefined>(() => FIT_CACHE.get(src))
  useEffect(() => {
    if (!on) return
    if (FIT_CACHE.has(src)) { setFit(FIT_CACHE.get(src)); return }
    let alive = true
    const img = new Image()
    img.onload = () => {
      const n = 96, c = document.createElement('canvas')
      c.width = c.height = n
      const g = c.getContext('2d', { willReadFrequently: true })
      if (!g) return
      g.drawImage(img, 0, 0, n, n)
      const d = g.getImageData(0, 0, n, n).data
      let x0 = n, y0 = n, x1 = -1, y1 = -1
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (d[(y * n + x) * 4 + 3] > 24) {
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y
      }
      let style: CSSProperties | undefined
      if (x1 >= 0) {
        const w = (x1 - x0 + 1) / n, h = (y1 - y0 + 1) / n
        const k = Math.min(0.82 / w, 0.72 / h, 4)
        const cx = (x0 + x1 + 1) / 2 / n, cy = (y0 + y1 + 1) / 2 / n
        style = { width: `${k * 100}%`, height: `${k * 100}%`, left: `${(0.5 - cx * k) * 100}%`, top: `${(0.5 - cy * k) * 100}%`, transform: 'none' }
      }
      FIT_CACHE.set(src, style)
      if (alive) setFit(style)
    }
    img.src = src
    return () => { alive = false }
  }, [src, on])
  return on ? fit : undefined
}

export function ItemPreview({ id, slot, animal, equipped, seed, gender }: { id: string; slot: string; animal: string; equipped: Equipped; seed: string; gender?: Gender | null }) {
  if (slot === 'pet') {
    const sp = BY_ID.get(id.replace(/^pet_/, '')) ?? SPECIES[0]
    const wild = WILD[sp.id]
    if (wild) return <div className="wild-habitat" style={{ background: BG[wild.bg] }}><img src={fx(sp.id)} alt="" /></div>
    return <div className="pet-preview"><img src={fx(sp.id)} alt="" /></div>
  }
  if (slot === 'bg') return <BackgroundCard id={id} />
  const eq: Equipped = { ...equipped, [slot]: id }
  const raw = ITEM.get(id)?.raw
  if (slot === 'hat' || slot === 'glasses') {
    const layer = part(raw, null, raw?.color)
    if (layer) return <ProductLayer layer={layer} kind={slot} id={slot === 'hat' ? id : undefined} />
  }
  if (slot === 'clothes' && raw?.cardSvg) {
    // Takım forması kartı: hazır SVG, boyanmaz (goal.ts).
    return <div className="av-product av-product-jersey"><img src={AV(raw.cardSvg)} alt="" draggable={false} /></div>
  }
  if (slot === 'clothes' || slot === 'ccolor') {
    const design = slot === 'ccolor' ? 'clothes_tshirt' : id
    const color = slot === 'ccolor' ? ITEM.get(id) : fabricDye(raw, pick(equipped, 'ccolor', seed, gender))
    const garment = slot === 'ccolor' ? ITEM.get('clothes_tshirt')?.raw : raw
    if (garment?.card) {
      const card = clothesPart(garment.card, color)
      if (card) return <ProductLayer id={design} layer={card} kind="costume" />
    }
    const layer = clothesPart(garment, color)
    if (layer && id === 'clothes_dinosaur') {
      return <ProductLayer layer={{ src: 'clothes/dinosaur-card.webp' }} kind="costume" />
    }
    if (layer && id === 'clothes_superhero') {
      return <ProductLayer id={design} layer={{ ...layer, src: 'clothes/superhero-card.webp', mask: 'clothes/superhero-card-mask.webp', ref: 58 }} kind="costume" />
    }
    if (layer) return <ProductLayer id={design} layer={layer} kind="clothes" />
  }
  if (slot === 'held') {
    // Raf, spor pozunda da hangi eşyanın seçildiğini göstermeli. Yalnız kartın kopyasını değiştir.
    const sample = sportOf(eq) ? { ...eq, pose: 'pose_side', clothes: 'clothes_tshirt' } : eq
    return <Avatar animal={animal} equipped={sample} seed={seed} gender={gender} size={116} pet={false} alive={false} />
  }
  if (slot === 'pose') {
    const pet = companionOf(animal, eq)
    return <Avatar animal={pet?.id ?? animal} equipped={eq} seed={seed} gender={gender} size={128} pet={!!pet} alive={false} />
  }
  const portrait = ['face', 'mouth', 'skin', 'ears', 'fshape', 'cheek', 'eyes', 'eshape', 'brow', 'nose'].includes(slot)
  const size = slot === 'fshape' || slot === 'ears' ? 200 : portrait ? 112 : 116
  // Yüz şekli ve kulak saçın altında kalıyor: kartta kısa saç ve başlıksız göster ki farkı görünsün.
  const shown: Equipped = slot === 'fshape' || slot === 'ears' ? { ...eq, hair: 'hair_buzz', hat: undefined, glasses: undefined } : eq
  const face = <Avatar animal={animal} equipped={shown} seed={seed} gender={gender} size={size} pet={false} alive={false} />
  return shown === eq ? face : <div className="shape-zoom">{face}</div>
}
