import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { access } from 'node:fs/promises'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { zstdDecompressSync } from 'node:zlib'
import { bundleHash, clearAllCache, createCanvas, loadImage } from './canli-piksel-node.mjs'
import { changedBounds, decodeDelta, n, proofPrefix, renderProof, withContext } from './canli-piksel-raster.mjs'
import { reactionFrames, scene } from './canli-piksel-sahne.mjs'
import { assertLosslessPage, assertStoredProof, pageWidth, pageHeight } from './canli-bolge-pafta-kaynak.mjs'

export { bundleHash, clearAllCache }

export function openFrameEvidence(source) {
  let db, find, initialized = false
  return {
    async read(record) {
      if (record.canonical === undefined) return
      assert(Number.isSafeInteger(record.canonical) && record.canonical > 0, 'Geçersiz kaynak kanıt kimliği.')
      if (!initialized) {
        const path = join(source, 'kanit.sqlite')
        try {
          await access(path)
        } catch (error) {
          if (error.code !== 'ENOENT') throw error
          initialized = true
          return
        }
        db = new DatabaseSync(path, { readOnly: true, timeout: 2_000 })
        db.exec('PRAGMA cache_size=-4000')
        assert.equal(db.prepare('SELECT version FROM config WHERE id=1').get()?.version,
          bundleHash, 'Kaynak kanıt kataloğu sürümü farklı.')
        find = db.prepare(`SELECT items.hash, recent.bytes
          FROM items LEFT JOIN recent ON recent.item=items.id WHERE items.id=?`)
        initialized = true
      }
      const row = find?.get(record.canonical)
      if (!row) return
      assert.equal(Buffer.from(row.hash).toString('hex'), record.hash, 'Kaynak kanıt kimliği özetiyle uyuşmuyor.')
      if (!row.bytes) return
      return zstdDecompressSync(row.bytes, { maxOutputLength: 4 + record.changedPixels * 12 + n * n * 4 })
    },
    close() {
      db?.close()
    },
  }
}

function restoreCrop(pixels, delta, [left, top, width, height]) {
  let previous = -1
  for (let offset = 0; offset < delta.length; offset += 12) {
    const position = delta.readUInt32LE(offset)
    assert(position > previous && position < n * n, 'Kaynak piksel konumu geçersiz.')
    previous = position
    const x = position % n - left, y = Math.floor(position / n) - top
    assert(x >= 0 && x < width && y >= 0 && y < height, 'Kaynak pikseli kesitin dışında.')
    const before = delta.readUInt32LE(offset + 4), after = delta.readUInt32LE(offset + 8)
    assert(before !== after, 'Kaynak pikseli değişmemiş.')
    assert.equal(pixels.readUInt32LE((y * width + x) * 4), after, 'Kaynak pikseli kesit RGBA verisiyle uyuşmuyor.')
  }
  const cut = createCanvas(width, height)
  const ctx = cut.getContext('2d')
  const image = ctx.createImageData(width, height)
  image.data.set(pixels)
  ctx.putImageData(image, 0, 0)
  const actual = ctx.getImageData(0, 0, width, height).data
  assert(pixels.equals(new Uint8Array(actual.buffer, actual.byteOffset, actual.byteLength)),
    'Kesit tuvale aktarılırken RGBA baytları değişti.')
  return cut
}

export async function checkedFrame(source, { job, sample }, { evidence, fullScene = false } = {}) {
  const record = JSON.parse(sample)
  const { eq, kind, split, branch, matrix } = record
  const channels = matrix.channels ?? 2
  const channel = ['hat', 'cloth', 'tap'].indexOf(kind)
  assert([2, 3].includes(channels) && channel >= 0 && channel < channels)
  assert(Number.isSafeInteger(record.changedPixels) && record.changedPixels > 0 && record.changedPixels <= n * n)
  const context = scene(eq)
  const splitCount = context.splitBase ? 2 : 1
  assert(!split || splitCount === 2, 'Temsilcinin bölünmüş katmanı bulunamadı.')
  assert(Number.isSafeInteger(branch) && branch >= 0 && (!branch || branch <= [...reactionFrames(context)].length),
    'Temsilcinin tepki dalı bulunamadı.')
  const slot = matrix.start + (branch * splitCount + Number(split)) * channels + channel
  assert(matrix.slots.includes(slot), job + ':' + record.id + ' beklenen dalda matrisle uyuşmuyor.')
  const temporary = !fullScene && !evidence ? openFrameEvidence(source) : undefined
  let saved
  try {
    if (!fullScene) saved = await (evidence ?? temporary).read(record)
  } finally {
    temporary?.close()
  }
  const rendered = saved ? undefined : await renderProof(record)
  if (rendered) {
    assert.equal(rendered.after.width, n)
    assert.equal(rendered.after.height, n)
  }
  const bytes = saved ?? rendered.bytes
  const delta = decodeDelta(bytes)
  assert.equal(delta.length, record.changedPixels * 12, job + ':' + record.id + ' piksel sayısı uyuşmuyor.')
  const hash = createHash('sha256').update(proofPrefix(kind, record.status)).update(bytes).digest('hex')
  assert.equal(hash, record.hash, job + ':' + record.id + ' SHA-256 eşleşmedi.')
  await assertStoredProof(join(source, job), record, bytes)
  const changed = changedBounds(delta)
  if (record.box) assert.deepEqual(changed, record.box)
  const crop = withContext(changed, kind)
  const pixels = bytes.subarray(4 + delta.length)
  assert.equal(pixels.length, crop[2] * crop[3] * 4, 'Kaynak kesit RGBA boyutu uyuşmuyor.')
  return {
    after: rendered?.after,
    cut: saved ? restoreCrop(pixels, delta, crop) : undefined,
    changed, mode: context.mode, matrix: { ...matrix, slot }, crop,
  }
}

export { pageWidth, pageHeight }
const grid = 8
const inset = 8
const heading = 22

export function newSheet() {
  const image = createCanvas(pageWidth, pageHeight)
  const ctx = image.getContext('2d')
  ctx.fillStyle = '#f2f3f5'
  ctx.fillRect(0, 0, pageWidth, pageHeight)
  ctx.imageSmoothingEnabled = false
  ctx.font = 'bold 13px sans-serif'
  const skyline = new Uint16Array((pageWidth - inset * 2) / grid)
  const cells = []
  return {
    cells,
    paste(id, frame) {
      const [left, top, width, height] = frame.crop
      // Dar bir yıldız kesitinde altı haneli numara resimden geniş olabilir.
      // Sadece etiketin payını büyüt, piksel alanını ölçekleme.
      const labelWidth = Math.ceil(ctx.measureText(String(id)).width) + 12
      const tileWidth = Math.max(width, labelWidth)
      const columns = Math.ceil((tileWidth + inset) / grid)
      let bestY = pageHeight, bestX = -1, bestWaste = Infinity
      for (let x = 0; x <= skyline.length - columns; x++) {
        let y = 0, sum = 0
        for (let i = x; i < x + columns; i++) {
          y = Math.max(y, skyline[i])
          sum += skyline[i]
        }
        const waste = y * columns - sum
        if (y < bestY || y === bestY && waste < bestWaste) [bestX, bestY, bestWaste] = [x, y, waste]
      }
      const bottom = bestY + Math.ceil((heading + height + inset) / grid) * grid
      if (bottom > pageHeight - inset * 2) return false
      skyline.fill(bottom, bestX, bestX + columns)
      const x = inset + bestX * grid, y = inset + bestY
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(x, y, tileWidth, heading + height)
      ctx.textBaseline = 'middle'
      ctx.fillStyle = '#20272d'
      ctx.fillText(String(id), x + 6, y + heading / 2)
      if (frame.cut) ctx.drawImage(frame.cut, x, y + heading)
      else ctx.drawImage(frame.after, left, top, width, height, x, y + heading, width, height)
      cells.push({ id, matrix: frame.matrix, changed: frame.changed, crop: frame.crop, cell: [x, y + heading, width, height] })
      return true
    },
    async encode() {
      // Kalite parametresi tek başına kayıpsızlığı kanıtlamaz. Tam paftayı,
      // etiketleri ve bütün görüntü piksellerini yazmadan önce geri oku.
      const file = image.toBuffer('image/webp', 100)
      assertLosslessPage(file)
      const restored = createCanvas(pageWidth, pageHeight)
      restored.getContext('2d').drawImage(await loadImage(file), 0, 0)
      assert(image.data().equals(restored.data()), 'Pafta kaydında RGBA değişti.')
      return file
    },
  }
}
