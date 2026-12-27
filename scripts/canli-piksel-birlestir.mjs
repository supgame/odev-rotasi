import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { open, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { DatabaseSync } from 'node:sqlite'
import { createGunzip, deflateRawSync, inflateRawSync } from 'node:zlib'
import { bundleHash } from './canli-piksel-node.mjs'
import { renderProof, relativePixels, proofPrefix, decodeDelta } from './canli-piksel-raster.mjs'

const cache = new Map()
async function pixels(out, job, record) {
  const key = job + ':' + record.id
  if (cache.has(key)) return cache.get(key)
  let bytes
  if (record.offset === undefined) bytes = (await renderProof(record)).bytes
  else {
    const fd = await open(join(out, job, 'pikseller.deflate'))
    try {
      const compressed = Buffer.alloc(record.size)
      const { bytesRead } = await fd.read(compressed, 0, record.size, record.offset)
      assert.equal(bytesRead, record.size)
      bytes = inflateRawSync(compressed)
    } finally {
      await fd.close()
    }
  }
  assert.equal(decodeDelta(bytes).length, record.changedPixels * 12)
  assert.equal(createHash('sha256').update(proofPrefix(record.kind, record.status)).update(bytes).digest('hex'), record.hash)
  cache.set(key, bytes)
  if (cache.size > 1024) cache.delete(cache.keys().next().value)
  return bytes
}

export async function mergeCatalog(out, jobs, check, { relative = false } = {}) {
  const plan = JSON.parse(await readFile(join(out, 'plan.json'), 'utf8'))
  assert.equal(plan.bundleHash, bundleHash, 'Farklı tarama sürümleri birleştirilemez.')
  const registry = new DatabaseSync(join(out, 'kanit.sqlite'), { readOnly: true })
  assert.equal(registry.prepare('SELECT version FROM config').get().version, bundleHash)
  const registered = registry.prepare('SELECT hash FROM items WHERE id=?')
  const db = new DatabaseSync(join(out, 'piksel-siniflari.sqlite'))
  db.exec(`
    PRAGMA journal_mode=WAL;
    PRAGMA cache_size=-20000;
    CREATE TABLE IF NOT EXISTS regions (id INTEGER PRIMARY KEY, hash BLOB UNIQUE, job TEXT, sample TEXT);
    CREATE TABLE IF NOT EXISTS chunks (job TEXT PRIMARY KEY, ids BLOB);
    CREATE TABLE IF NOT EXISTS visual (id INTEGER PRIMARY KEY, hash BLOB UNIQUE, representative INTEGER REFERENCES regions(id));
    CREATE TABLE IF NOT EXISTS locations (absolute INTEGER PRIMARY KEY REFERENCES regions(id), relative INTEGER REFERENCES visual(id));
  `)
  const oldChunk = db.prepare('SELECT 1 FROM chunks WHERE job = ?')
  const oldRegion = db.prepare('SELECT id, job, sample FROM regions WHERE hash = ?')
  const save = db.prepare('INSERT INTO regions (hash, job, sample) VALUES (?, ?, ?)')
  const savedChunk = db.prepare('INSERT INTO chunks VALUES (?, ?)')
  const previousVisual = db.prepare('SELECT visual.id, regions.job, regions.sample FROM visual JOIN regions ON visual.representative = regions.id WHERE visual.hash = ?')
  const saveVisual = db.prepare('INSERT INTO visual (hash, representative) VALUES (?, ?)')
  const link = db.prepare('INSERT INTO locations VALUES (?, ?)')

  async function linkVisual(absolute, job, record) {
    let normalize
    if (!record.relativeHash) normalize = relativePixels(decodeDelta(await pixels(out, job, record)))
    const token = record.relativeHash ?? createHash('sha256').update(proofPrefix(record.kind, record.status)).update(normalize.patch).digest('hex')
    const hash = Buffer.from(token, 'hex')
    const prior = previousVisual.get(hash)
    if (prior) {
      normalize ??= relativePixels(decodeDelta(await pixels(out, job, record)))
      const old = relativePixels(decodeDelta(await pixels(out, prior.job, JSON.parse(prior.sample))))
      assert.ok(old.patch.equals(normalize.patch), 'Göreli sınıfların gerçek piksel içeriği farklı.')
      link.run(absolute, prior.id)
      return
    }
    link.run(absolute, Number(saveVisual.run(hash, absolute).lastInsertRowid))
  }
  try {
    for (const { id: job } of jobs) {
      await check('Birleştirme durduruldu, biten parçalar korunuyor.')
      if (oldChunk.get(job)) continue
      const summary = JSON.parse(await readFile(join(out, job, 'ozet.json'), 'utf8'))
      assert.equal(summary.bundleHash, bundleHash)
      assert.equal(summary.canonical.new + summary.canonical.reused, summary.groups)
      const input = createReadStream(join(out, job, 'bolgeler.ndjson.gz')).pipe(createGunzip())
      const rows = createInterface({ input, crlfDelay: Infinity })
      const localIds = [0]
      db.exec('BEGIN')
      try {
        for await (const line of rows) {
          await check('Birleştirme durduruldu, biten parçalar korunuyor.')
          const record = JSON.parse(line)
          const hash = Buffer.from(record.hash, 'hex')
          const prior = oldRegion.get(hash)
          assert.equal(localIds.length, record.id)
          assert(Number.isSafeInteger(record.canonical) && record.canonical > 0)
          assert(hash.equals(registered.get(record.canonical)?.hash), 'Kaynak kanıt kimliği özetiyle uyuşmuyor.')
          if (prior) {
            // Farklı işlerdeki karşılaştırma ortak kayıt sırasında bayt bayt
            // yapıldı. Tekrar çizmeden iki işlemin aynı kayda gittiğini doğrula.
            assert.equal(JSON.parse(prior.sample).canonical, record.canonical)
            localIds.push(prior.id)
          } else {
            const absolute = Number(save.run(hash, job, line).lastInsertRowid)
            if (relative) await linkVisual(absolute, job, record)
            localIds.push(absolute)
          }
        }
        assert.equal(localIds.length, summary.groups + 1)
        const ids = Buffer.alloc(localIds.length * 4)
        for (const [i, id] of localIds.entries()) ids.writeUInt32LE(id, i * 4)
        savedChunk.run(job, deflateRawSync(ids))
        db.exec('COMMIT')
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
    }
    const missing = db.prepare('SELECT id, job, sample FROM regions LEFT JOIN locations ON regions.id = locations.absolute WHERE locations.absolute IS NULL LIMIT 500')
    for (let rows; relative && (rows = missing.all()).length; ) {
      await check('Göreli sınıf birleştirmesi durduruldu.')
      db.exec('BEGIN')
      try {
        for (const row of rows) await linkVisual(row.id, row.job, JSON.parse(row.sample))
        db.exec('COMMIT')
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
    }
    const { count: groups } = db.prepare('SELECT count(*) count FROM regions').get()
    const relativeGroups = relative ? db.prepare('SELECT count(*) count FROM visual').get().count : undefined
    const { count: chunks } = db.prepare('SELECT count(*) count FROM chunks').get()
    await writeFile(join(out, 'birlestirme.json'), JSON.stringify({ groups, relativeGroups, chunks, finished: new Date().toISOString() }, null, 2) + '\n')
    return { groups, relativeGroups, chunks }
  } finally {
    registry.close()
    db.close()
  }
}
