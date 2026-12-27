import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, rm, stat, utimes, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'
import { bundleHash } from './canli-bolge-pafta-gorsel.mjs'
import { compactIds, pageFile, sha256 } from './canli-bolge-pafta-kaynak.mjs'
import { revalidate } from './canli-bolge-inceleme.mjs'
import { proofPrefix, renderProof } from './canli-piksel-raster.mjs'

const root = fileURLToPath(new URL('../.check/', import.meta.url))
const command = fileURLToPath(new URL('./canli-bolge-pafta.mjs', import.meta.url))
const gzip = list => gzipSync(list.map(row => JSON.stringify(row) + '\n').join(''))
function vector(...ids) {
  const buffer = Buffer.alloc(4 * ids.length)
  ids.forEach((id, i) => buffer.writeUInt32LE(id, i * 4))
  return buffer.toString('base64')
}

test('pafta dizini içe alımdan sonra değişmiş kaynakları kabul etmez', async t => {
  const name = 'girdi-' + randomUUID()
  const source = join(root, 'alanlar', name)
  const output = join(root, 'kesit', name)
  const directory = join(source, 'ornek')
  t.after(async () => {
    for (const dir of [source, output, output + '-yeni']) await rm(dir, { recursive: true, force: true })
  })
  await mkdir(directory, { recursive: true })
  const member = { pose: 'pose_side', clothes: 'clothes_tshirt' }
  const eq = { ...member, hair: 'hair_short', hat: 'hat_wizard_purple' }
  const records = []
  for (const kind of ['hat', 'cloth', 'tap']) {
    const record = { id: records.length + 1, kind, name: kind === 'cloth' ? eq.clothes : eq.hat,
      eq, branch: 0, split: false, descriptor: '[]' }
    const { bytes, delta } = await renderProof(record)
    record.hash = sha256(Buffer.concat([Buffer.from(proofPrefix(kind, record.status)), bytes]))
    record.changedPixels = delta.length / 12
    records.push(record)
  }
  const job = { id: 'ornek', garment: eq.clothes, hairs: [eq.hair] }
  const summary = { visual: true, bundleHash, groups: records.length, counter: { scenes: 1, positions: 1, branches: 2 } }
  const row = {
    scenes: 1, branches: 2, order: ['phase', 'single/split', 'hat/cloth/tap'],
    layout: [], actors: [[member]], hairs: [eq.hair], hats: [eq.hat],
    states: vector(0), vectors: [{ offsets: vector(0), ids: vector(1, 2, 3, 1, 2, 3) }],
  }
  const plan = { bundleHash, rows: 1, jobs: [job], pilot: false }
  await writeFile(join(source, 'plan.json'), JSON.stringify(plan))
  const inputs = {
    'ozet.json': Buffer.from(JSON.stringify(summary)),
    'bolgeler.ndjson.gz': gzip(records),
    'bulgular.ndjson.gz': gzip([]),
    'matris.ndjson.gz': gzip([row]),
  }
  for (const [file, bytes] of Object.entries(inputs)) await writeFile(join(directory, file), bytes)

  function run(action, error, suffix = '') {
    const flags = [command, action, '--source=' + name, '--out=' + name + suffix]
    if (action === 'dogrula') flags.push('--local')
    if (['bul', 'sahne'].includes(action)) flags.push('--id=1')
    const result = spawnSync(process.execPath, flags, { encoding: 'utf8', timeout: 30_000 })
    assert.ifError(result.error)
    if (error) {
      assert.notEqual(result.status, 0)
      assert.match(result.stderr, error)
    } else assert.equal(result.status, 0, result.stderr)
  }
  run('uret')
  run('dogrula')
  run('bul')
  run('sahne')
  // Sayfa ve kesit resimleri aynı kalsa bile temsilci ve etiketin konumu
  // değiştirilirse doğru hücrenin doğrulanması mümkün değildir.
  const index = new DatabaseSync(join(output, 'indeks.sqlite'))
  try {
    const { cell, sample } = index.prepare('SELECT cell, sample FROM regions WHERE id=1').get()
    const misplaced = JSON.parse(cell)
    misplaced.cell[0] += 30
    const wrongSample = index.prepare('SELECT sample FROM regions WHERE id=2').get().sample
    const update = index.prepare('UPDATE regions SET cell=?, sample=? WHERE id=1')
    for (const altered of [[JSON.stringify(misplaced), sample], [cell, wrongSample]]) {
      update.run(...altered)
      for (const action of ['dogrula', 'bul', 'sahne']) run(action, /hücre kaydı değişmiş/)
    }
    update.run(cell, sample)
    run('dogrula')
  } finally { index.close() }
  const firstImage = join(output, pageFile(1))
  const originalImage = await readFile(firstImage)
  const alteredImage = Buffer.from(originalImage)
  alteredImage[alteredImage.length - 1] ^= 1
  await writeFile(firstImage, alteredImage)
  for (const action of ['dogrula', 'bul', 'sahne']) run(action, /dosyası değişmiş/)
  await rename(firstImage, firstImage + '.tmp')
  for (const action of ['dogrula', 'bul', 'sahne']) run(action, /ENOENT/)
  await writeFile(firstImage, originalImage)
  run('sahne')
  const changed = /matrisi veya kaynak kaydı değişti/
  for (const [file, original] of Object.entries(inputs)) {
    const path = join(directory, file)
    const corrupt = Buffer.from(original)
    corrupt[Math.floor(corrupt.length / 2)] ^= 1
    const { atime, mtime } = await stat(path)
    await writeFile(path, corrupt)
    await utimes(path, atime, mtime)
    run('uret', changed)
    run('dogrula', changed)
    await writeFile(path + '.tmp', original)
    await rename(path + '.tmp', path)
    run('uret')
  }
  const matrix = join(directory, 'matris.ndjson.gz')
  await rename(matrix, matrix + '.tmp')
  run('dogrula', /ENOENT/)
  await rename(matrix + '.tmp', matrix)
  const repacked = gzipSync(JSON.stringify(row) + '\n', { level: 0 })
  assert(!repacked.equals(await readFile(matrix)))
  await writeFile(matrix, repacked)
  run('dogrula', changed)
  row.vectors[0].ids = vector(1, 2, 3, 3, 2, 1)
  await writeFile(matrix, gzip([row]))
  run('uret', changed)
  run('bul', changed)
  run('sahne', changed)
  run('uret', /yanlış çizim kanalına/, '-yeni')
  await writeFile(matrix, inputs['matris.ndjson.gz'])
  run('dogrula')
  run('bul')

  // Önce geçerli tabloyu bağla. Bundan sonra önbellekte bütün kimlikler
  // dolu kalır, ama güncel asıl kaynak olmadan kabul verilemez.
  const merged = join(source, 'birlestirme.json')
  const file = join(source, 'piksel-siniflari.sqlite')
  const verify = () => revalidate(name, name, plan, records.length)
  const db = new DatabaseSync(file)
  try {
    db.exec('CREATE TABLE regions(id INTEGER PRIMARY KEY, hash BLOB UNIQUE); CREATE TABLE chunks(job TEXT PRIMARY KEY, ids BLOB)')
    for (const r of records) db.prepare('INSERT INTO regions VALUES (?,?)').run(r.id, Buffer.from(r.hash, 'hex'))
    db.prepare('INSERT INTO chunks VALUES (?, ?)').run(job.id, compactIds([0, 1, 2, 3]))
  } finally { db.close() }
  await writeFile(merged, JSON.stringify({ chunks: 1, groups: records.length }))
  await verify()
  const cache = new DatabaseSync(join(output, 'indeks.sqlite'))
  try {
    cache.exec('UPDATE regions SET global_id=2 WHERE id=1')
    for (const action of ['bul', 'sahne']) run(action, /katalog numarası değişmiş/)
    await verify()
    assert.equal(cache.prepare('SELECT global_id FROM regions WHERE id=1').get().global_id, 1)
    for (const action of ['bul', 'sahne']) run(action)
  } finally { cache.close() }
  for (const path of [merged, file]) {
    await rename(path, path + '.tmp')
    await assert.rejects(verify(), /katalog hazır olduğunda|ENOENT/)
    for (const action of ['bul', 'sahne']) run(action, /katalog veya hücre|unable to open/)
    await rename(path + '.tmp', path)
  }
  await writeFile(matrix, repacked)
  await assert.rejects(verify(), changed)
  await writeFile(matrix, inputs['matris.ndjson.gz'])
  await assert.rejects(revalidate(name, name, { ...plan, jobs: [job, { id: 'eksik' }] }, 3))
  await verify()
})
