// UYUM_AUDIT_MEMORY=1 node --test scripts/omuz-siniri-test.mjs
// OMUZ_PAFTA=1 ile üretim sahnesinin önce/sonra paftalarını da yazar.
import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { test } from 'node:test'
import { A, createCanvas } from './canli-piksel-node.mjs'
import { paintChild, projected, scene, sceneClip } from './canli-piksel-sahne.mjs'

const drawings = JSON.parse(await readFile(new URL('../public/av/goal/clothes.json', import.meta.url)))
const output = new URL('../.check/omuz-v3/', import.meta.url)
const size = 512
const studentSize = 320
const poses = process.env.OMUZ_POZ ? [process.env.OMUZ_POZ] : Object.keys(drawings)
const exposedEnds = {
  yamal: [[133, 360], [373, 361], [181, 335], [325, 335]],
  icardi: [[92, 344], [420, 344]],
  trossard: [[107, 347], [404, 350]],
  yildiz: [[59, 405], [449, 405]],
}
// Önceki daha derin kırpımın kestiği özgün omuz çizgisinden iki piksel.
const preservedShoulders = {
  yamal: {
    points: [[140, 368], [367, 368]],
    clothes: ['chef', 'denim_jacket', 'dinosaur', 'doctor', 'knight', 'knit_sweater', 'raincoat', 'superhero', 'vest'],
  },
  trossard: {
    points: [[112, 353], [399, 354]],
    clothes: ['chef', 'denim_jacket', 'dinosaur', 'doctor', 'dress', 'firefighter', 'knight', 'knit_sweater',
      'pajama', 'pirate', 'plaid_shirt', 'princess', 'raincoat', 'superhero', 'vest', 'winter_coat'],
  },
}
const sourceAlpha = (bytes, x, y) => bytes[(y * size + x) * 4 + 3]

function pixels(image) {
  return image.getContext('2d').getImageData(0, 0, image.width, image.height).data
}

async function studentScene(s) {
  const [image, ctx] = projected(studentSize, s.outer)
  await paintChild(ctx, s, studentSize)
  ctx.resetTransform()
  ctx.globalCompositeOperation = 'destination-in'
  ctx.drawImage(sceneClip(s, studentSize), 0, 0)
  return image
}

const eqFor = (pose, clothes, ccolor) => ({
  pose: 'pose_goal_' + pose, clothes, ccolor,
  skin: 'skin_tan', hair: 'hair_short', hcolor: 'hcolor_dark_brown',
})
const trossardLowerSleeves = new Set([
  'clothes_astronaut', 'clothes_blazer', 'clothes_collared_sweater', 'clothes_hoodie', 'clothes_tracksuit',
])
const trossardShortSleeves = new Set(['clothes_football', 'clothes_overalls', 'clothes_striped_tee'])
const inTrossardLowerArea = (x, y) => y >= 418 && y <= 448 && (x < 129 || x > 376)
const inTrossardElbowArea = (x, y) => y >= 407 && y <= 448 && (x < 148 || x >= 365)
const inLocalArea = {
  yamal: (x, y) => y >= 352 && y <= 384 && (x < 155 || x > 352) ||
    y >= 325 && y <= 346 && (x >= 166 && x <= 198 || x >= 312 && x <= 345),
  icardi: (x, y) => y >= 332 && y <= 354 && (x >= 72 && x <= 119 || x >= 390 && x <= 440),
  trossard: (x, y) => y >= 332 && y <= 359 && (x >= 85 && x <= 129 || x >= 382 && x <= 426),
  yildiz: (x, y) => y >= 390 && y <= 431 && (x < 125 || x > 388),
}

for (const pose of poses) {
  test(pose + ' özgün giysilerinde kırpım yalnız kol ağzını etkiliyor', async () => {
    const variants = Object.entries(drawings[pose]).sort(([left], [right]) => left.localeCompare(right))
    assert.equal(variants.length, 25)
    const sheets = []
    for (const [i, [clothes, art]] of variants.entries()) {
      const s = scene(eqFor(pose, clothes, 'ccolor_gold'))
      assert.equal(s.mode, 'goal')
      const index = s.content.findIndex(part => part.src === art.src)
      assert.ok(index >= 0, clothes)
      const { sourceClip, sourceHem, ...original } = s.content[index]
      assert.equal(!!sourceClip, clothes !== 'clothes_tshirt', clothes)
      assert.equal(original.mask, art.mask, clothes)
      assert.equal(original.ref, art.ref, clothes)

      const before = pixels(await A.draw([original], size))
      const after = pixels(await A.draw([{ ...original, sourceClip }], size))
      const lowerSleeves = pose === 'trossard' && trossardLowerSleeves.has(clothes)
      const shortSleeves = pose === 'trossard' && trossardShortSleeves.has(clothes)
      assert.equal(!!sourceHem, shortSleeves, clothes)
      let localChanges = 0
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const alpha = (y * size + x) * 4 + 3
          if (before[alpha - 3] === after[alpha - 3] && before[alpha - 2] === after[alpha - 2] &&
              before[alpha - 1] === after[alpha - 1] && before[alpha] === after[alpha]) continue
          assert.ok(inLocalArea[pose](x, y) || lowerSleeves && inTrossardLowerArea(x, y) ||
            shortSleeves && inTrossardElbowArea(x, y), clothes + ' ' + x + ',' + y)
          assert.ok(before[alpha] >= after[alpha], clothes)
          localChanges++
        }
      }
      assert.equal(localChanges > 0, !!sourceClip, clothes)
      if (sourceClip) {
        const ends = pose === 'yamal' && clothes === 'clothes_knight' ? exposedEnds.yamal.slice(2) : exposedEnds[pose]
        for (const [x, y] of ends) {
          const hint = clothes + ' ' + x + ',' + y
          assert.ok(sourceAlpha(before, x, y) > 100, hint)
          assert.equal(sourceAlpha(after, x, y), 0, hint)
        }
      }

      if (lowerSleeves) {
        for (const [x, y] of [[90, 429], [411, 430]]) {
          assert.ok(sourceAlpha(before, x, y) >= 140, clothes)
          assert.equal(sourceAlpha(after, x, y), 0, clothes)
        }
        for (const [x, y] of [[112, 432], [395, 430]]) {
          assert.ok(sourceAlpha(before, x, y) >= 240, clothes)
          assert.equal(sourceAlpha(after, x, y), sourceAlpha(before, x, y), clothes)
        }
      }
      if (shortSleeves) {
        for (const [x, y] of [[99, 417], [408, 417], [90, 429], [411, 430], [112, 432], [395, 430]]) {
          const hint = clothes + ' açıkta kalan astar ' + x + ',' + y
          assert.ok(sourceAlpha(before, x, y) >= 240, hint)
          assert.equal(sourceAlpha(after, x, y), 0, hint)
        }
        for (const [x, y] of [[123, 425], [387, 425], [136, 433], [378, 433]]) {
          const start = (y * size + x) * 4
          const hint = clothes + ' özgün manşet ' + x + ',' + y
          assert.ok(sourceAlpha(before, x, y) >= 240, hint)
          assert.deepEqual(after.subarray(start, start + 4), before.subarray(start, start + 4), hint)
        }
        const arm = s.content.find(part => part.src === 'goal/trossard/arms.webp')
        assert.ok(arm, clothes)
        const joined = pixels(await A.draw([s.content[index], arm], size))
        for (const [x, top] of [[118, 410], [389, 412]]) {
          for (let y = top; y < top + 12; y++) {
            assert.ok(sourceAlpha(joined, x, y) >= 240, clothes + ' dirsek birleşimi ' + x + ',' + y)
          }
        }
      }
      const shoulder = preservedShoulders[pose]
      if (shoulder?.clothes.includes(clothes.slice('clothes_'.length))) {
        for (const [x, y] of shoulder.points) {
          const alpha = sourceAlpha(before, x, y)
          assert.ok(alpha >= 240, clothes + ' özgün omuz çizgisi')
          assert.equal(sourceAlpha(after, x, y), alpha, clothes + ' ' + x + ',' + y)
        }
      }

      if (process.env.OMUZ_PAFTA) {
        const rowsPerSheet = 5
        const page = Math.floor(i / rowsPerSheet)
        const sheet = sheets[page] ??= createCanvas(studentSize * 2, 177 * rowsPerSheet)
        const ctx = sheet.getContext('2d')
        const oy = i % rowsPerSheet * 177
        ctx.fillStyle = '#f3f8f4'
        ctx.fillRect(0, oy, studentSize * 2, 177)
        const priorContent = s.content.map((part, indexInScene) => indexInScene === index ? original : part)
        for (const [j, current] of [await studentScene({ ...s, content: priorContent }), await studentScene(s)].entries()) {
          ctx.drawImage(current, 0, 150, studentSize, 155, j * studentSize, oy, studentSize, 155)
          ctx.fillStyle = '#14201d'
          ctx.font = '16px sans-serif'
          ctx.fillText(clothes.replace('clothes_', '') + (j === 0 ? ' · önce' : ' · sonra'), j * studentSize + 8, oy + 171)
        }
      }
    }
    for (const { id } of A.ITEMS.filter(item => item.raw.jersey)) {
      const s = scene(eqFor(pose, id))
      const jersey = s.content.find(part => part.src === 'goal/' + pose + '/' + id.slice('clothes_jersey_'.length) + '.webp')
      assert.ok(jersey, id)
      assert.equal(jersey.sourceHem, undefined, id)
      if (pose === 'yildiz') assert.match(jersey.sourceClip, /^M0 0H512V512H0Z M100 327/)
      else assert.equal(jersey.sourceClip, undefined)
    }
    if (sheets.length) {
      await mkdir(output, { recursive: true })
      for (const [i, sheet] of sheets.entries()) {
        await writeFile(new URL(pose + '-' + (i + 1) + '.jpg', output), sheet.toBuffer('image/jpeg'))
      }
    }
  })
}

if (poses.includes('trossard')) {
  test('Trossard kısa kol dikişi kumaşın rengini yerel değiştiriyor, alfayı ve boya maskesini koruyor', async () => {
    for (const clothes of trossardShortSleeves) {
      const art = drawings.trossard[clothes]
      for (const color of [undefined, 'ccolor_white', 'ccolor_black']) {
        const eq = eqFor('trossard', clothes, color)
        const s = scene(eq)
        const garment = s.content.find(part => part.src === art.src)
        assert.ok(garment?.sourceHem, clothes)
        const withoutHem = { ...garment, sourceHem: undefined }
        const side = scene({ ...eq, pose: 'pose_side' })
        assert.ok(side.content.every(part => part.sourceHem === undefined), clothes)
        for (const n of [260, 320, 512]) {
          const before = pixels(await A.draw([withoutHem], n))
          const after = pixels(await A.draw([garment], n))
          const hint = clothes + ' ' + (color ?? 'özgün renk') + ' ' + n
          const changes = [0, 0]
          for (let y = 0; y < n; y++) {
            for (let x = 0; x < n; x++) {
              const i = (y * n + x) * 4
              assert.equal(after[i + 3], before[i + 3], hint + ' alfa')
              if (before[i] === after[i] && before[i + 1] === after[i + 1] && before[i + 2] === after[i + 2]) continue
              const sx = (x + .5) * size / n, sy = (y + .5) * size / n
              assert.ok(before[i + 3] > 0 && sy >= 403 && sy <= 446 &&
                (sx >= 105 && sx <= 146 || sx >= 366 && sx <= 403), hint + ' ' + sx + ',' + sy)
              changes[sx < size / 2 ? 0 : 1]++
            }
          }
          assert.ok(changes.every(count => count >= 30 && count < n * .4), hint + ' iki ince dikiş')
          const beforeMask = pixels(await A.draw([withoutHem], n, 'surfaces'))
          const afterMask = pixels(await A.draw([garment], n, 'surfaces'))
          assert.deepEqual(afterMask, beforeMask, hint + ' boya maskesi')
        }
      }
    }
  })
}
