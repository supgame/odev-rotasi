import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import { mkdir } from 'node:fs/promises'
import { checkedGlobalId, compactIds, verifyGlobal } from './canli-bolge-pafta-kaynak.mjs'

const local = fileURLToPath(new URL('../.check/kesit/', import.meta.url))
await mkdir(local, { recursive: true })
const fixture = await mkdtemp(join(local, 'sinama-'))
const ours = new DatabaseSync(':memory:')
const original = new DatabaseSync(join(fixture, 'piksel-siniflari.sqlite'))
try {
  original.exec('CREATE TABLE regions(id INTEGER PRIMARY KEY, hash BLOB UNIQUE); CREATE TABLE chunks(job TEXT PRIMARY KEY, ids BLOB)')
  ours.exec(`CREATE TABLE regions(id INTEGER PRIMARY KEY, hash BLOB UNIQUE, global_id INTEGER);
    CREATE TABLE pieces(job TEXT PRIMARY KEY, ids BLOB, local_count INTEGER)`)
  const first = Buffer.alloc(32, 3), second = Buffer.alloc(32, 7)
  const addSource = original.prepare('INSERT INTO regions VALUES (?, ?)')
  addSource.run(1, second)
  addSource.run(2, first)
  const add = ours.prepare('INSERT INTO regions(id, hash) VALUES (?, ?)')
  add.run(1, first)
  add.run(2, second)
  const srcPiece = original.prepare('INSERT INTO chunks VALUES (?, ?)')
  const ownPiece = ours.prepare('INSERT INTO pieces VALUES (?, ?, ?)')
  srcPiece.run('a', compactIds([0, 1, 2]))
  srcPiece.run('b', compactIds([0, 2]))
  ownPiece.run('a', compactIds([0, 2, 1]), 2)
  ownPiece.run('b', compactIds([0, 1]), 1)
  await writeFile(join(fixture, 'birlestirme.json'), JSON.stringify({ groups: 2, chunks: 2 }))
  const jobs = [{ id: 'a' }, { id: 'b' }]
  const transaction = async action => {
    ours.exec('BEGIN IMMEDIATE')
    try {
      await action()
      ours.exec('COMMIT')
    } catch (error) {
      ours.exec('ROLLBACK')
      throw error
    }
  }
  const verify = () => verifyGlobal(ours, fixture, jobs, { check() {}, transaction })
  const numbers = () => ours.prepare('SELECT global_id FROM regions ORDER BY id').all().map(row => row.global_id)
  await verify()
  assert.deepEqual(numbers(), [2, 1])
  const record = { job: 'a', source_id: 2, hash: first, global_id: 2 }
  const linked = values => checkedGlobalId(fixture, { ...record, ...values })
  assert.equal(await linked(), 2)
  assert.equal(await linked({ global_id: null }), null)
  await assert.rejects(linked({ global_id: 0 }), /numarası geçersiz/)
  await assert.rejects(linked({ global_id: 1 }), /numarası değişmiş/)
  await assert.rejects(linked({ job: 'c' }), /kaynak parçası bulunamadı/)
  await assert.rejects(linked({ source_id: 1 }), /parça bağlantısı değişmiş/)
  await assert.rejects(linked({ source_id: 3 }), /parça bağlantısı değişmiş/)
  ours.exec('UPDATE regions SET global_id=NULL')
  const modify = ours.prepare('UPDATE pieces SET ids=? WHERE job=?')
  const changeGlobal = original.prepare('UPDATE chunks SET ids=? WHERE job=?')
  original.exec('UPDATE regions SET id=0 WHERE id=1')
  changeGlobal.run(compactIds([0, 0, 2]), 'a')
  await assert.rejects(verify, /Geçersiz bölge kimliği/)
  assert.deepEqual(numbers(), [null, null])
  original.exec('UPDATE regions SET id=4294967296 WHERE id=0')
  await assert.rejects(verify, /Geçersiz bölge kimliği/)
  original.exec('UPDATE regions SET id=1 WHERE id=4294967296')
  await assert.rejects(verify, /Boş veya geçersiz bağlantı/)
  changeGlobal.run(compactIds([0, 1, 2]), 'a')
  modify.run(compactIds([0, 0, 1]), 'a')
  await assert.rejects(verify, /Boş veya geçersiz bağlantı/)
  assert.deepEqual(numbers(), [null, null])
  modify.run(compactIds([0, 1, 2]), 'a')
  await assert.rejects(verify, /Yerel ve birleşik kimlikler farklı: a:1/)
  assert.deepEqual(numbers(), [null, null], 'Başarısız doğrulama global kimlik bırakmamalı.')
  modify.run(compactIds([0, 2, 1]), 'a')
  ours.prepare('UPDATE regions SET hash=? WHERE id=1').run(Buffer.alloc(32, 9))
  await assert.rejects(verify, /eşleşmeyen pafta SHA-256/)
  assert.deepEqual(numbers(), [null, null])
  console.log('Ters global kimlikler, parçalar arası ortak SHA, yanlış yerel kimlik ve yanlış SHA kontrolleri geçti.')
} finally {
  original.close()
  ours.close()
  await rm(fixture, { recursive: true, force: true })
}
