import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import { deflateRawSync, zstdCompressSync } from 'node:zlib'
import { bundleHash, checkedFrame, newSheet, openFrameEvidence } from './canli-bolge-pafta-gorsel.mjs'
import { assertLosslessPage } from './canli-bolge-pafta-kaynak.mjs'
import { sharedProof } from './canli-piksel-kanit.mjs'
import { changedBounds, n, proofPrefix, renderProof, withContext } from './canli-piksel-raster.mjs'

const base = fileURLToPath(new URL('../.check/kesit/', import.meta.url))
await mkdir(base, { recursive: true })
const source = await mkdtemp(join(base, 'hazir-sinama-'))
const job = 'sentetik'
const database = join(source, 'kanit.sqlite')
const digest = ({ kind, status }, bytes) => createHash('sha256').update(proofPrefix(kind, status)).update(bytes).digest('hex')
const row = record => ({ job, sample: JSON.stringify(record) })
const eq = { pose: 'pose_side', clothes: 'clothes_tshirt', hair: 'hair_short', hat: 'hat_wizard_purple' }

try {
  const writer = sharedProof(database, bundleHash)
  const fixtures = []
  try {
    for (const [index, kind] of ['hat', 'cloth', 'tap'].entries()) {
      const record = { id: index + 1, eq, kind, name: eq[kind === 'cloth' ? 'clothes' : 'hat'],
        branch: 0, split: false, status: index === 1 ? ['kenar'] : undefined, matrix: { start: 0, slots: [index], channels: 3 } }
      const { bytes, delta } = await renderProof(record)
      record.box = changedBounds(delta)
      record.changedPixels = delta.length / 12
      record.hash = digest(record, bytes)
      record.canonical = await writer.check(record.hash, bytes, record)
      fixtures.push({ record, bytes })
    }
  } finally {
    writer.close()
  }

  const db = new DatabaseSync(database)
  try {
    const fastSheet = newSheet(), fullSheet = newSheet(), narrow = newSheet()
    const evidence = openFrameEvidence(source)
    db.exec('BEGIN IMMEDIATE')
    try {
      for (const { record } of fixtures) {
        const fast = await checkedFrame(source, row(record), { evidence })
        const full = await checkedFrame(source, row(record), { fullScene: true })
        assert(fast.cut && !fast.after)
        assert.equal(full.after.width, n)
        assert.equal(full.after.height, n)
        assert.deepEqual(fast.changed, full.changed)
        assert.deepEqual(fast.matrix, full.matrix)
        assert.equal(fast.mode, full.mode)
        assert.deepEqual(fast.crop, withContext(record.box, record.kind))
        assert.deepEqual(fast.crop, full.crop)
        const [x, y, w, h] = fast.crop
        assert.equal(fast.cut.width, w)
        assert.equal(fast.cut.height, h)
        const expected = full.after.getContext('2d').getImageData(x, y, w, h).data
        if (record.kind !== 'tap') assert(expected.some((alpha, i) => i % 4 === 3 && alpha > 0 && alpha < 255))
        else {
          assert.equal(fast.matrix.slot, 2)
          for (const id of [999999, 1000000]) assert(narrow.paste(id, fast))
          const [first, next] = narrow.cells.map(c => c.cell)
          assert.deepEqual(first.slice(2), [w, h])
          assert(next[0] - first[0] >= Math.max(w, 55) + 8, 'Hücre numarası komşu kesite taşmamalı.')
        }
        assert.deepEqual(fast.cut.getContext('2d').getImageData(0, 0, w, h).data, expected)
        assert(fastSheet.paste(record.id, fast))
        assert(fullSheet.paste(record.id, full))
      }
    } finally {
      evidence.close()
      db.exec('ROLLBACK')
    }
    assert.deepEqual(fastSheet.cells, fullSheet.cells)
    const encoded = await fastSheet.encode()
    assert.deepEqual(encoded, await fullSheet.encode())
    assertLosslessPage(encoded)
    const lossless = encoded.indexOf('VP8L')
    assert(lossless >= 12)
    for (const offset of [0, 4, 8, 15, 16, 20, 21, 24, lossless, lossless + 4, lossless + 8, lossless + 10]) {
      const malformed = Buffer.from(encoded)
      malformed[offset] ^= 1
      assert.throws(() => assertLosslessPage(malformed))
    }
    assert.throws(() => assertLosslessPage(encoded.subarray(0, -1)))

    const [{ record, bytes }, { record: other, bytes: otherBytes }] = fixtures
    await assert.rejects(checkedFrame(source, row({ ...record, canonical: other.canonical })), /kimliği özetiyle/)
    await assert.rejects(checkedFrame(source, row({ ...record, status: ['pervane'] })), /SHA-256/)
    await assert.rejects(checkedFrame(source, row({ ...record, matrix: { start: 0, slots: [1] } })), /matrisle/)
    await assert.rejects(checkedFrame(source, row({ ...record, branch: 1 })), /tepki dalı/)
    await assert.rejects(checkedFrame(source, row({ ...record, box: [0, 0, 1, 1] })), /deep-equal/)
    await assert.rejects(checkedFrame(source, row({ ...record, changedPixels: record.changedPixels + 1 })), /piksel sayısı/)

    const replace = db.prepare('UPDATE recent SET bytes=? WHERE item=?')
    replace.run(zstdCompressSync(otherBytes), record.canonical)
    await assert.rejects(checkedFrame(source, row({ ...record, changedPixels: other.changedPixels })), /SHA-256/)

    const updateHash = db.prepare('UPDATE items SET hash=? WHERE id=?')
    async function checkMalformed(proof, message) {
      const hash = digest(record, proof)
      updateHash.run(Buffer.from(hash, 'hex'), record.canonical)
      replace.run(zstdCompressSync(proof), record.canonical)
      await assert.rejects(checkedFrame(source, row({ ...record, hash })), message)
    }
    await checkMalformed(bytes.subarray(0, -4), /RGBA boyutu/)
    const changed = Buffer.from(bytes)
    changed[12] ^= 1
    await checkMalformed(changed, /RGBA verisiyle/)
    updateHash.run(Buffer.from(record.hash, 'hex'), record.canonical)
    replace.run(zstdCompressSync(bytes), record.canonical)

    await mkdir(join(source, job))
    const packed = deflateRawSync(bytes)
    await writeFile(join(source, job, 'pikseller.deflate'), packed)
    const legacy = { ...record, offset: 0, size: packed.length }
    assert((await checkedFrame(source, row(legacy))).cut)
    await assert.rejects(checkedFrame(source, row({ ...legacy, size: legacy.size - 1 })))

    db.prepare('UPDATE config SET version=?').run('farkli-surum')
    await assert.rejects(checkedFrame(source, row(record)), /sürümü farklı/)
    db.prepare('UPDATE config SET version=?').run(bundleHash)
    db.prepare('DELETE FROM recent WHERE item=?').run(record.canonical)
    for (const [directory, sample] of [[source, record], [source, { ...record, canonical: undefined }],
      [source, { ...record, canonical: 209 }], [join(source, 'katalog-yok'), record]]) {
      const frame = await checkedFrame(directory, row(sample))
      assert(frame.after && !frame.cut)
    }
  } finally {
    db.close()
  }
} finally {
  await rm(source, { recursive: true, force: true })
}

console.log('Sentetik şapka ve kıyafet kesitlerinde RGBA, kayıpsız pafta, salt okunur sorgu ve yeniden çizim kontrolleri geçti.')
