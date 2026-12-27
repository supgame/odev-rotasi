// UYUM_AUDIT_MEMORY=1 node --test scripts/yildiz-forma-kol-test.mjs
// YILDIZ_PAFTA=1 ile öğrenci ölçeğinde önce/sonra paftaları oluşturur.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { test } from 'node:test'
import { A, createCanvas } from './canli-piksel-node.mjs'
import { paintChild, projected, scene, sceneClip } from './canli-piksel-sahne.mjs'

const jerseys = A.ITEMS.filter(item => item.slot === 'clothes' && item.raw.jersey)
const selected = process.env.YILDIZ_FORMA ? jerseys.filter(item => item.raw.jersey === process.env.YILDIZ_FORMA) : jerseys
const skins = A.ITEMS.filter(item => item.slot === 'skin')
const hairs = A.ITEMS.filter(item => item.slot === 'hair')
const examples = ['hair_straight_long', 'hair_headscarf', 'hair_braids', 'hair_wavy_long', 'hair_curly_long']
const output = new URL('../.check/yildiz-forma/', import.meta.url)
const n = 320
const armSrc = 'goal/yildiz/arms_ten.webp'
const oldArmSrc = 'goal/yildiz/arms.webp'

async function studentScene(s, render) {
  const [image, ctx] = projected(n, s.outer)
  await paintChild(ctx, s, n, false, render)
  ctx.resetTransform()
  ctx.globalCompositeOperation = 'destination-in'
  ctx.drawImage(sceneClip(s, n), 0, 0)
  return image
}

const eq = (clothes, skin, hair, hcolor = 'hcolor_dark_brown') => ({
  clothes, skin, hair, hcolor, pose: 'pose_goal_yildiz',
})

test('Yıldız formalarda boyalı ten önkolu saçın, şalın ve formanın üstündedir', async () => {
  assert.equal(jerseys.length, 9)
  assert.equal(skins.length, 5)
  assert.ok(selected.length)
  for (const jersey of selected) {
    const garment = 'goal/yildiz/' + jersey.raw.jersey + '.webp'
    const sheet = process.env.YILDIZ_PAFTA && createCanvas(n * 2, (n + 22) * skins.length)
    for (const [skinIndex, skin] of skins.entries()) {
      for (const hair of hairs) {
        const frame = scene(eq(jersey.id, skin.id, hair.id))
        assert.equal(frame.mode, 'goal')
        assert.ok(frame.content.some(part => part.src === garment && part.sourceClip), jersey.id)
        assert.ok(frame.content.some(part => part.src === 'goal/yildiz/neck.webp'), jersey.id)
        assert.deepEqual(frame.content.at(-1), { src: armSrc, color: skin.raw.color, ref: 190 })
      }

      const wear = eq(jersey.id, skin.id, examples[skinIndex])
      const after = scene(wear)
      const jerseyPart = after.content.find(part => part.src === garment)
      const armPart = after.content.at(-1)
      const connection = (await A.draw([jerseyPart, armPart], 512)).getContext('2d')
      for (const x of [65, 80, 90, 100, 412, 422, 432, 442]) {
        const column = connection.getImageData(x, 380, 1, 37).data
        for (let i = 3; i < column.length; i += 4) {
          assert.ok(column[i] > 190, jersey.id + ' ' + skin.id + ' ' + x + ',' + (380 + (i - 3) / 4))
        }
      }

      const renderedAfter = await A.draw(after.content, 512)
      const full = renderedAfter.getContext('2d')
      const bare = (await A.draw([armPart], 512)).getContext('2d')
      for (const x of [140, 150, 360, 370]) {
        const [r, g, b, a] = bare.getImageData(x, 360, 1, 1).data
        const drawn = full.getImageData(x, 360, 1, 1).data
        assert.ok(a > 250)
        assert.ok([r, g, b].every((v, k) => Math.abs(v - drawn[k]) <= 4), jersey.id + ' ' + wear.hair)
      }

      if (skinIndex === 0) {
        const beforeLayer = (await A.draw([{ src: garment }], 512)).getContext('2d')
        const afterLayer = (await A.draw([jerseyPart], 512)).getContext('2d')
        for (const [x, y] of [[128, 334], [384, 335]]) {
          assert.ok(beforeLayer.getImageData(x, y, 1, 1).data[3] > 130, jersey.id)
          assert.equal(afterLayer.getImageData(x, y, 1, 1).data[3], 0, jersey.id)
        }
        assert.deepEqual(afterLayer.getImageData(0, 343, 512, 169).data, beforeLayer.getImageData(0, 343, 512, 169).data)
      }
      if (sheet) {
        const previous = after.content.map(part => part.src === armSrc ? { ...part, src: oldArmSrc } :
          part.src === garment ? { src: garment } : part)
        const ctx = sheet.getContext('2d')
        const y = skinIndex * (n + 22)
        ctx.fillStyle = '#f7f5ef'
        ctx.fillRect(0, y, sheet.width, n + 22)
        for (const [col, frame] of [{ ...after, content: previous }, after].entries()) {
          ctx.drawImage(await studentScene(frame, col ? () => renderedAfter : undefined), col * n, y)
          ctx.fillStyle = '#211b14'
          ctx.font = '14px sans-serif'
          ctx.fillText(skin.id.slice(5) + ' · ' + wear.hair.slice(5) + (col ? ' · sonra' : ' · önce'), col * n + 8, y + n + 16)
        }
      }
    }
    if (sheet) {
      await mkdir(output, { recursive: true })
      await writeFile(new URL(jersey.raw.jersey + '.jpg', output), sheet.toBuffer('image/jpeg'))
    }
  }
})
