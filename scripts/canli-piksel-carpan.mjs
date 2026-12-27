// Tüm katalogdaki satırları tek tek belleğe almadan mantıksal çarpanları sayar.
// Çocuk, yer, ön/arka görüntü ve saç/şapka ayrı bağımlılıklardır.
import { A } from './canli-piksel-node.mjs'
import { canSmile, scene, sceneSelection } from './canli-piksel-sahne.mjs'

export const ids = slot => A.ITEMS.filter(i => i.slot === slot).map(i => i.id)
export const catalog = {
  clothes: ids('clothes'),
  pets: [undefined, ...A.SPECIES.map(p => p.id)],
  hairs: ids('hair'),
  hats: [undefined, ...ids('hat')],
}
const goalChoices = A.ITEMS.filter(i => i.slot === 'pose' && i.raw.goal).map(({ id }) => ({ pose: id }))
const heldChoices = ids('held').map(held => ({ pose: 'pose_side', held }))

export function* selections({ clothes, pets, faces = [undefined], skins = [undefined], items }) {
  for (const fshape of faces) for (const skin of skins) for (const garment of clothes) for (const pet of pets) {
    const sprite = { clothes: garment, pet: pet && 'pet_' + pet, ...(fshape && { fshape }), ...(skin && { skin }) }
    const poses = (pet ? A.availablePoses(pet) : ['pose_side']).map(pose => ({ pose }))
    const cases = A.sportOf(sprite) ? [{ pose: 'pose_side' }, ...goalChoices] : [...poses, ...heldChoices, ...goalChoices]
    for (const choice of cases) if (!items || items.includes(choice.held)) yield { ...sprite, ...choice }
  }
}

const add = (map, key, make) => {
  let value = map.get(key)
  if (!value) {
    value = make()
    map.set(key, value)
  }
  return value
}

export function* expressions(options, active = true) {
  for (const selection of selections(options)) {
    yield selection
    if (active && canSmile(sceneSelection({ ...selection, hair: options.hairs[0] }))) {
      yield { ...selection, __mood: 'happy' }
    }
  }
}

export function factorCatalog(options = catalog, active = true) {
  const recipes = new Map()
  const counts = {}
  const [exampleHair] = options.hairs
  let scenarios = 0
  let smiles = 0
  for (const selection of expressions(options, active)) {
    const sample = { ...selection, hair: exampleHair }
    const s = scene(sample)
    if (options.modes && !options.modes.includes(s.mode)) continue
    // Nakışsız giysinin şapkasız hali de geçerli bir sahne. Efektin
    // olmadığı iki düzlem matriste iki ayrı sıfır koduyla saklanır.
    const hats = options.hats
    const rows = options.hairs.length * hats.length
    if (selection.__mood) smiles += rows
    else counts[s.mode] = (counts[s.mode] ?? 0) + rows
    const key = JSON.stringify([s.childFactor, selection.fshape, selection.skin])
    const child = add(recipes, key, () => ({ sample: selection, hats, positions: new Map() }))
    const layout = JSON.stringify([s.box, s.outer, s.clip, s.frameClip, s.softClip, selection.held, s.roundedFrame])
    const position = add(child.positions, layout, () => new Map())
    // İlk dilim çocukla birlikte değişir. Son dilim evcil/temas
    // varlıklarıdır ve gerçek occlusion bit eşitliği ayrı ölçülebilir.
    const fore = JSON.stringify([s.fore.slice(s.foreCut), s.behind, s.updates.filter(u => !u.insert && u.index >= s.foreCut).map(u => ({ ...u, index: u.index - s.foreCut }))])
    const members = add(position, fore, () => [])
    members.push(selection)
    scenarios++
  }
  const positions = [...recipes.values()].flatMap(r => [...r.positions.values()])
  return {
    options, recipes, counts, scenarios, smiles,
    rows: Object.values(counts).reduce((a, b) => a + b, 0),
    childCombinations: [...recipes.values()].reduce((n, r) => n + r.hats.length * options.hairs.length, 0),
    positions: positions.length,
    foregroundRecipes: positions.reduce((n, r) => n + r.size, 0),
  }
}
