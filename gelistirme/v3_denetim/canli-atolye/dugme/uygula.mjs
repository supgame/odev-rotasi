// Varsayılan çalıştırma salt okunur. Adayları önce kendi klasöründe üret.
import assert from 'node:assert/strict'
import { readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createCanvas, loadImage } from '@napi-rs/canvas'

const root = fileURLToPath(new URL('.', import.meta.url))
const live = fileURLToPath(new URL('../../../../public/av/pose/v2/', import.meta.url))
const garments = {
  yagmurluk: 'raincoat', ekose: 'plaid-shirt', yelek: 'vest', pijama: 'pajama',
  ceket: 'blazer', doktor: 'doctor', asci: 'chef', kot: 'denim-jacket',
}
const args = process.argv.slice(2)
const apply = args[0] === '--yaz'
if (apply) args.shift()
const queue = []
const side = 512
const canvas = createCanvas(side, side)
const ctx = canvas.getContext('2d')
async function pixels(data) {
  const image = await loadImage(data)
  assert.equal(image.width, side)
  assert.equal(image.height, side)
  ctx.clearRect(0, 0, side, side)
  ctx.drawImage(image, 0, 0)
  return ctx.getImageData(0, 0, side, side).data
}
for (const folder of args.length ? args : Object.keys(garments)) {
  assert(Object.hasOwn(garments, folder), folder)
  const stem = 'palm-' + garments[folder] + '-'
  for (const part of ['body', 'cloth-mask', 'skin-mask', 'front']) {
    const name = stem + part + '.webp'
    const target = join(live, name)
    const source = await readFile(join(root, 'eski', name))
    const editedMask = part === 'cloth-mask' && ['yagmurluk', 'ekose', 'pijama', 'ceket'].includes(folder)
    const edit = part === 'body' || editedMask
    const candidate = edit ? await readFile(join(root, folder, name)) : source
    const actual = await readFile(target)
    assert(actual.equals(source) || actual.equals(candidate), name + ' işlemden sonra değişmiş')
    if (edit) {
      const before = await pixels(source), after = await pixels(candidate)
      let changed = 0
      for (let i = 0; i < before.length; i += 4) {
        assert.equal(before[i + 3], after[i + 3], name)
        if (before[i] !== after[i] || before[i + 1] !== after[i + 1] || before[i + 2] !== after[i + 2]) {
          assert(i >= 4 * side * 312, name + ' üst katman değişti')
          changed++
        }
      }
      assert(changed > 0, name + ' yeni çizim bulunamadı')
      console.log(name, changed)
    }
    if (actual.equals(candidate)) continue
    assert(apply, name + ' ilgili çizimle eşleşmiyor')
    queue.push({ target, candidate })
  }
}
for (const { target, candidate } of queue) {
  const tmp = target + '.yeni-' + process.pid
  await writeFile(tmp, candidate, { flag: 'wx' })
  await rename(tmp, target)
}
console.log('Güncellenen dosya sayısı', queue.length)
