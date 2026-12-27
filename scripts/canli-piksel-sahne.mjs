import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { A, asset, canvas, loadImage, Path2D } from './canli-piksel-node.mjs'

const unit = [0, 0, 1, 1]
const seed = 'canli-piksel'
const artBox = { cradle: [.05, .05, .9, .9], pilot: unit }
const kidBox = ({ x, y, size }) => [x, y, size, size]
const fitted = (src, x, y, w, h, flip = false) => ({ src, box: h === undefined ? [x, y, w] : [x, y, w, h], flip })
const partsAt = (parts, box) => ({ parts, box })
const layer = (src, [x, y, w, h]) => fitted(src, x, y, w, h ?? w)

const children = new Map()
const heldHead = item => item === 'kite' ? 'kite' : item ? 'held' : undefined
function childLayers(eq, cradle, pilot, contactLayout, item, gaze, friend) {
  // Yalnız layers'a giren değerler anahtara girer. Görsel seçim hâlâ sceneOf'a aittir.
  const { pet: _pet, held: _held, pose: _pose, ...wear } = eq
  const selected = [wear, A.sportOf(eq)?.goal, cradle, pilot, contactLayout?.pose, heldHead(item), gaze, friend]
  const key = JSON.stringify(selected)
  let layers = children.get(key)
  if (!layers) {
    layers = A.layers(eq, seed, eq.__mood, cradle, undefined, pilot, contactLayout, item, gaze, friend)
    children.set(key, layers)
    if (children.size > 160) children.delete(children.keys().next().value)
  }
  return layers
}

export function sceneSelection(eq) {
  return A.sceneOf('fox', eq, seed, undefined, true, true)
}

// Avatar.tsx içindeki dokunma seçimi. Eşya tıklanınca ya da çocuk
// arkadaşına sabit bakmıyorken alabileceği ikinci yüzü gerçekten çiz.
export function canSmile({ p, item, pilot, encounter, buddy, bond, glance, contact, cradle }) {
  if (pilot || encounter) return false
  const action = p && (A.WILD[p.id] || ((contact || cradle) && A.COMPANION_ACTIONS[p.id]))
  return !!(item || (action && !(bond || buddy || glance)))
}

export function scene(eq, selection = sceneSelection(eq)) {
  const { p, pose, item, held, pilot, cradle, contactLayout, bond, buddy, glance, encounter } = selection
  const watched = buddy ?? glance
  const friend = bond ?? watched
  const gaze = watched ? [Math.round(A.BOND_LOOK_X * 5.12), Math.round(watched.lookY * 5.12)] : undefined
  const L = childLayers(eq, cradle, pilot, contactLayout, item, gaze,
    friend && { calm: true, cut: bond?.gesture === 'point' })
  const sport = A.sportOf(eq)
  const child = A.kidBoxFor(p, pose, item, !!L.contactArm, contactLayout, sport, bond)
  const body = kidBox(child)
  const draw = base => A.rotorBase(base, eq.hat === 'hat_propeller')
  const content = pilot ? draw(L.pilot.base) : cradle ? draw(L.all) : held ? draw(L.heldKid ?? []) : draw(L.all)
  const hasSplit = !pilot && !cradle && !held && L.moving
  const alternate = hasSplit ? draw(L.upper) : content
  const splitBase = hasSplit ? {
    lower: L.lower, upper: alternate, iris: L.iris, opening: L.eyeOpen ?? A.MANIFEST.variants?.eyes?.open,
    gaze: friend ? [A.BOND_LOOK_X, friend.lookY] : [0, 0],
  } : undefined
  const mode = pilot ? 'pilot' : cradle ? 'cradle' : held ? 'held' : sport?.goal ? 'goal' :
    sport ? 'jersey' : bond ? 'bond' : p && (encounter || selection.contact || L.contactArm) ? pose : p ? 'side' : 'solo'
  const fore = []
  const behind = []
  const updates = []
  let foreCut = 0

  if (pilot) {
    fore.push(partsAt(L.pilot.detail, unit), partsAt(L.pilot.accessory, unit), partsAt(L.pilot.front, unit))
    if (L.pilot.reactionDetail.length) updates.push({ index: 0, choices: [partsAt(L.pilot.reactionDetail, unit)] })
    foreCut = fore.length
  } else if (!cradle) {
    if (held) {
      const { string, place, pivot, item: picture, fixed, page, top, burst } = held
      if (string) behind.push({ string: { ...string, front: [0, 0, 512, 512], bridge: undefined }, cut: [], box: body })
      if (fixed) fore.push(layer(fixed, body))
      fore.push({ src: picture, box: body, place, pivot })
      if (item === 'flower') fore.push({ src: 'held/bouquet.svg', box: body, place, pivot })
      if (string?.front) fore.push({ string, cut: L.heldCordOcclusion, box: body, cordFront: true })
      if (top) fore.push({ src: top, box: body, place, pivot })
      if (page || burst) updates.push({ index: fore.length, insert: [page, burst].filter(Boolean).map(src => layer(src, body)) })
      if (L.heldPose) fore.push(partsAt([L.heldPose.front], body))
    }
    foreCut = fore.length
    if (p) {
      const pId = p.id
      const wild = !bond && A.WILD[pId]
      const broad = A.SIDE_PETS.has(pId) || A.BULKY_PETS.has(pId)
      const placeHeld = (...args) => A.heldPetPlacement(pId, A.fx(pId), broad, ...args)
      const contact = A.placedContact(selection.contact, L.contactArm ? contactLayout : undefined)
      if (buddy) {
        const eagle = pId === 'eagle'
        const picture = fitted(`bond/${pId}.webp`, child.x + buddy.x + (eagle ? .019 : 0),
          child.y + buddy.y + (eagle ? .037 : 0), buddy.w)
        ;(eagle ? fore : behind).push(picture)
      } else if (bond) {
        if (!['lean', 'perch'].includes(bond.gesture)) {
          fore.push({ component: 'BondGesture', props: { gesture: bond.gesture, at: bond.prop, skin: L.skin, playing: false }, box: body })
        }
        fore.push(fitted(`bond/${pId}.webp`, bond.x, bond.y, bond.w))
      } else if (encounter) {
        const art = A.fitEncounter(encounter, pose, child, L.contactArm ? contactLayout : undefined)
        ;(contactLayout?.petBehind ? behind : fore).push(layer(art.rest, art.box))
        if (!contactLayout?.petBehind) {
          updates.push({ index: fore.length - 1, choices: art.reaction.frames.map(src => layer(src, art.box)) })
        }
      } else if (contact) {
        fore.push(partsAt(L.contactArm ? [{ src: contact.pet }] : A.contactParts(contact, L.skin, L.garment),
          [contact.x, contact.y, contact.size, contact.size]))
      } else if (held || (sport && pId === 'elephant')) {
        const a = placeHeld(item)
        const box = held ? [a.left, 1 - a.bottom - a.width, a.width] :
          [a.left + .025, 1 - (a.bottom - .03) - a.width, a.width]
        const frames = held && A.heldPetFrames(pId)
        if (held && pId === 'parrot') fore.push({ component: 'HeldPerch', props: { visible: a.visible }, box: unit })
        const petLayer = src => {
          const art = fitted(src, ...box, undefined, a.flipX)
          return frames && pId === 'horse' ? { ...art, horseRim: eq.hair === 'hair_curly_long' } : art
        }
        fore.push(petLayer(frames?.rest ?? a.src))
        if (frames) updates.push({ index: fore.length - 1, choices: frames.frames.map(petLayer) })
      } else {
        const close = !held && !sport && wild
        const width = close ? .68 : sport ? .25 : wild ? .47 : broad ? .34 : .33
        const x = close ? .44 : sport ? .72 : wild ? .515 : .81 - width / 2
        const b = close ? (pId === 'tiger' ? -.035 : -.08) : sport ? .03 : wild ? .026 : .065
        fore.push(fitted(A.fx(pId), x, 1 - b - width, width))
      }
    }
  }
  const closePet = !held && !sport && p && !bond && A.WILD[p.id]
  const clip = pilot ? 'pilot' : cradle || closePet || L.contactArm || bond ? 'none' :
    selection.sideHeadClip ? 'side-head' :
    held && p && item !== 'football' ? 'encounter' : sport && !p ? 'sport' : 'ordinary'
  // Ayrı göz katmanında kaplanla kartalın kutusu aynı, bakış yüksekliği
  // farklı. Yuvarlanmış, tek görsele uygulanan kaydırma bunu temsil etmez.
  const childFactor = [eq.clothes, eq.__mood, sport?.goal, cradle, pilot, contactLayout?.pose, heldHead(item), gaze, splitBase?.gaze,
    friend && { calm: true, cut: bond?.gesture === 'point' }]
  return { mode, box: artBox[mode] ?? body, content, alternate, splitBase, fore, foreCut, behind, updates, childFactor,
    outer: p ? [.05, sport ? .09 : .099, .9] : [0, 0, 1],
    roundedFrame: !sport && !pilot && !cradle ? {
      ...child,
      edge: !p ? 'portrait' : clip === 'none' ? 'outer' : clip === 'encounter' ? 'encounter' : 'ordinary',
      motion: bond?.gesture === 'lean' ? 'lean'
        : bond || selection.contact || L.contactArm || held ? 'still'
          : p && ['head', 'hug', 'shoulder', 'peek'].includes(pose) ? 'stage' : 'free',
    } : undefined,
    occlusion: pilot ? { overlays: [L.pilot.detail, L.pilot.reactionDetail, L.pilot.accessory, L.pilot.front].filter(parts => parts.length) } :
      held ? { art: held, hand: L.heldPose?.front.src } : undefined,
    clip, frameClip: !!p, softClip: !p && !sport && clip !== 'none' }
}

export function place(g, image, box, n) {
  const [x, y, w, h] = box
  g.drawImage(image, x * n, y * n, w * n, h * n)
}

export function projected(n, outer) {
  const c = canvas(n)
  const g = c.getContext('2d')
  const [x, y, k] = outer
  g.imageSmoothingQuality = 'high'
  g.setTransform(k, 0, 0, k, n * x, n * y)
  return [c, g]
}

const vectorImages = new Map()
export function vector(component, props) {
  const key = JSON.stringify([component, props])
  if (!vectorImages.has(key)) {
    const source = renderToStaticMarkup(createElement(A[component], props))
    const svg = source.replace(/<svg([^>]+)>/, (_, attrs) =>
      '<svg xmlns="http://www.w3.org/2000/svg"' +
      attrs.replace(/ (width|height)="[^"]+"/g, '') +
      ' width="512" height="512">')
    vectorImages.set(key, loadImage(Buffer.from(svg)))
  }
  return vectorImages.get(key)
}

export function* reactionFrames(s) {
  // Kısa flaş, sayfa ya da konfeti ile arkadaşın tepkisi ayrı sürelidir.
  // Her değişen çizimi ek katman açık ve kapalıyken de gerçek sırasıyla al.
  const inserted = s.updates.find(u => u.insert)
  const replaced = s.updates.find(u => u.choices)
  const list = [...s.fore]
  if (inserted) list.splice(inserted.index, 0, ...inserted.insert)
  if (inserted) yield list
  if (!replaced) return
  const index = replaced.index + (inserted && inserted.index <= replaced.index ? inserted.insert.length : 0)
  for (const image of replaced.choices) {
    const frame = [...list]
    frame[index] = image
    yield frame
    if (inserted) {
      const plain = [...s.fore]
      plain[replaced.index] = image
      yield plain
    }
  }
}

export async function drawFore(g, list, n) {
  for (const entry of list) {
    if (entry.parts) {
      if (entry.parts.length) place(g, await A.draw(entry.parts, 512), entry.box, n)
      continue
    }
    if (entry.string) {
      const c = canvas(n)
      const ink = c.getContext('2d')
      ink.scale(n / 512, n / 512)
      ink.beginPath()
      ink.rect(...entry.string.front)
      if (entry.string.bridge) ink.rect(...entry.string.bridge)
      ink.clip()
      ink.lineWidth = entry.cordFront ? 2.85 : 2.4
      ink.lineCap = 'round'
      ink.shadowColor = '#fff4cb'
      ink.shadowOffsetY = (entry.cordFront ? 1 : .7) * n / 512
      ink.shadowBlur = (entry.cordFront ? 2 : 1.1) * n / 512
      ink.strokeStyle = entry.cordFront ? '#673e27' : '#704c31'
      ink.stroke(new Path2D(A.heldStringPath(entry.string)))
      if (entry.cut.length) {
        ink.resetTransform()
        ink.globalCompositeOperation = 'destination-out'
        ink.drawImage(await A.draw(entry.cut, 512), 0, 0, n, n)
      }
      place(g, c, entry.box, n)
      continue
    }
    if (entry.component) {
      place(g, await vector(entry.component, entry.props), entry.box, n)
      continue
    }
    const img = await asset(entry.src)
    const [left, top, w, height] = entry.box
    const h = height ?? w * img.height / img.width
    g.save()
    if (entry.horseRim) {
      const d = 2.5 * n / 512
      g.filter = `drop-shadow(${d}px 0px .4px #f6dcb0) drop-shadow(-${d}px 0px .4px #f6dcb0) drop-shadow(0px -${d}px .4px #f6dcb0)`
    }
    g.translate(left * n, top * n)
    if (entry.flip) {
      g.translate(w * n, 0)
      g.scale(-1, 1)
    }
    if (entry.place) {
      const [dx, dy, scale, turn] = entry.place
      const [px, py] = entry.pivot ?? [.5, .5]
      g.translate((px + dx / 512) * w * n, (py + dy / 512) * h * n)
      g.rotate(turn * Math.PI / 180)
      g.scale(scale, scale)
      g.translate(-px * w * n, -py * h * n)
    }
    g.drawImage(img, 0, 0, n * w, n * h)
    g.restore()
  }
}

function clipShape([x0, y0, x1, y1], [tx, ty, bx, by]) {
  // CSS inset/overflow yuvarlamasının alt ve üst elips yarıçapları.
  const line = (x, y) => `L${x} ${y}`
  const arc = (rx, ry, x, y) => rx && ry ? `A${rx} ${ry} 0 0 1 ${x} ${y}` : line(x, y)
  return new Path2D(`M${x0 + tx} ${y0}` + line(x1 - tx, y0) + arc(tx, ty, x1, y0 + ty) +
    line(x1, y1 - by) + arc(bx, by, x1 - bx, y1) + line(x0 + bx, y1) + arc(bx, by, x0, y1 - by) +
    line(x0, y0 + ty) + arc(tx, ty, x0 + tx, y0) + 'Z')
}
const clipShapes = {
  // CSS inset() köşelerinin yüzde tabanı, inset düşülmeden önceki
  // referans kutusudur. Tarayıcı deneyi scripts/katman-yerlesim.html.
  pilot: clipShape([0, 0, 1, .99], [0, 0, .23, .15]),
  encounter: clipShape([.02, 0, .98, .99], [0, 0, .22, .15]),
  ordinary: clipShape([0, 0, 1, 1], [0, 0, .26, .14]),
  'side-head': new Path2D(A.SIDE_HEAD_CLIP),
  sport: clipShape([0, 0, 1, 1], [0, 0, .30, .30]),
  frame: clipShape([.02, .04, .98, .99], [.385, .285, .21, .16]),
}
const stencils = new Map()

export function sceneClip(s, n) {
  const id = JSON.stringify([n, s.clip, s.frameClip, s.softClip, s.outer])
  if (stencils.has(id)) return stencils.get(id)
  const [shape, g] = projected(n, s.outer)
  if (s.clip === 'none') {
    g.resetTransform()
    g.fillRect(0, 0, n, n)
  } else {
    g.save()
    g.scale(n, n)
    // Elde eşya ve arkadaş birlikteyken overflow ile inset aynı anda geçerli.
    if (s.clip === 'encounter') g.clip(clipShapes.ordinary)
    g.fill(clipShapes[s.clip])
    g.restore()
  }
  g.globalCompositeOperation = 'destination-in'
  if (s.softClip) {
    const soft = canvas(n)
    const cg = soft.getContext('2d')
    cg.scale(n, n)
    cg.fillRect(0, 0, 1, .58)
    cg.translate(.5, .46)
    cg.scale(.49, .54)
    const ellipse = cg.createRadialGradient(0, 0, .98, 0, 0, 1)
    ellipse.addColorStop(0, 'black')
    ellipse.addColorStop(1, 'transparent')
    cg.fillStyle = ellipse
    cg.fillRect(-1, -1, 2, 2)
    g.resetTransform()
    g.drawImage(soft, 0, 0)
  }
  if (s.frameClip) {
    const frame = canvas(n)
    const cg = frame.getContext('2d')
    cg.scale(n, n)
    cg.fill(clipShapes.frame)
    g.resetTransform()
    g.drawImage(frame, 0, 0)
  }
  stencils.set(id, shape)
  return shape
}

export async function paintChild(g, s, n, split, render = parts => A.draw(parts, 512)) {
  const segmented = split && s.splitBase
  if (!segmented) {
    place(g, await render(s.content), s.box, n)
    return
  }
  const { lower, upper, iris, opening, gaze } = segmented
  place(g, await render(lower), s.box, n)
  if (iris.length) {
    const c = canvas(512)
    const ink = c.getContext('2d')
    ink.drawImage(await render(iris), 512 * gaze[0] / 100, 512 * gaze[1] / 100)
    if (opening) {
      ink.globalCompositeOperation = 'destination-in'
      ink.drawImage(await asset(opening), 0, 0, 512, 512)
    }
    place(g, c, s.box, n)
  }
  if (upper.length) place(g, await render(upper), s.box, n)
}
