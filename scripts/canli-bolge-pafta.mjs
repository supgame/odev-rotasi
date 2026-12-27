// node --expose-gc scripts/canli-bolge-pafta.mjs uret --out=final
// node scripts/canli-bolge-pafta.mjs dogrula --out=final
import assert from 'node:assert/strict'
import { mkdir, readFile, rename, stat, statfs, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import { checkedGlobalId, compactIds, mapSource, pageFile, pageMapping, pageSchema, readJson, readSource, sha256, verifyGlobal, verifyPage } from './canli-bolge-pafta-kaynak.mjs'

const [command = 'durum', ...flags] = process.argv.slice(2)
assert(['uret', 'durum', 'dogrula', 'bul', 'sahne'].includes(command), 'Komut: uret | durum | dogrula | bul | sahne')
const args = new Map()
for (const flag of flags) {
  const match = /^--([a-z]+)(?:=(.+))?$/.exec(flag)
  assert(match && ['source', 'out', 'pilot', 'jobs', 'tiles', 'id', 'local'].includes(match[1]), 'Bilinmeyen seçenek: ' + flag)
  assert(!args.has(match[1]), 'Seçenek yinelenmiş: ' + flag)
  args.set(match[1], match[2] ?? 'true')
}
function integer(name, fallback, max = Number.MAX_SAFE_INTEGER) {
  if (!args.has(name)) return fallback
  const raw = args.get(name)
  const value = Number(raw)
  assert(/^\d+$/.test(raw) && Number.isSafeInteger(value) && value >= 1 && value <= max, 'Geçersiz --' + name)
  return value
}
const sourceName = args.get('source') ?? 'tam-kadraj-26'
const outName = args.get('out') ?? 'final'
for (const value of [sourceName, outName]) assert(/^[a-z0-9][a-z0-9-]*$/.test(value), 'Geçersiz klasör adı.')
const root = fileURLToPath(new URL('..', import.meta.url))
const source = join(root, '.check/alanlar', sourceName)
const out = join(root, '.check/kesit', outName)
const database = join(out, 'indeks.sqlite')
const planBytes = await readFile(join(source, 'plan.json'))
const plan = JSON.parse(planBytes)
const pilot = integer('pilot', null, 120)
const maxJobs = integer('jobs', Infinity)
const maxTiles = integer('tiles', Infinity)
if (pilot !== null) assert(pilot >= 50 && command === 'uret', 'Pilot için uret --pilot=50…120 kullanın.')

let interrupted = false, sampledPeak = process.memoryUsage.rss()
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { interrupted = true })
function check() {
  assert(!interrupted, 'Kesildi. Tam işlemler saklandı ve aynı komutla sürdürülebilir.')
  sampledPeak = Math.max(sampledPeak, process.memoryUsage.rss())
  assert(sampledPeak < 740_000_000, 'RSS sınırı. Tam işlemler saklandı ve aynı komutla sürdürülebilir.')
}

const readonly = ['durum', 'bul', 'sahne'].includes(command) || command === 'dogrula' && args.has('local')
if (command === 'uret') await mkdir(out, { recursive: true })
const db = new DatabaseSync(database, { readOnly: readonly, timeout: 2_000 })
const select = (sql, ...bind) => db.prepare(sql).get(...bind)
const planSHA = sha256(planBytes)
const config = JSON.stringify({ schema: pageSchema, validation: 'every-channel-v1', sourceName, planSHA })

// Daha önce içe alınmış bir matrisi eski bir denetimle veya değişmiş bir
// girdiden sürdürme. Son doğrulamada her dosyanın özetini tekrar hesapla.
const inputs = ['ozet.json', 'matris.ndjson.gz', 'bolgeler.ndjson.gz', 'bulgular.ndjson.gz']
async function stamp(directory) {
  return JSON.stringify(await Promise.all(inputs.map(async file => {
    const info = await stat(join(directory, file), { bigint: true })
    return [info.dev, info.ino, info.size, info.ctimeNs, info.mtimeNs].map(String)
  })))
}
async function hashes(directory) {
  const result = []
  for (const file of inputs) result.push(sha256(await readFile(join(directory, file))))
  return result.join('/')
}
async function validatePiece(item, force) {
  check()
  assert(item, 'İncelenen paftanın kaynağı eksik.')
  const directory = join(source, item.job)
  if (force || item.stamp !== await stamp(directory)) {
    assert.equal(await hashes(directory), item.hashes, item.job + ' matrisi veya kaynak kaydı değişti. Yeni --out kullanın.')
  }
}
async function validateInputs(force) {
  for (const item of db.prepare('SELECT job, stamp, hashes FROM pieces').iterate()) await validatePiece(item, force)
}

async function transaction(action) {
  db.exec('BEGIN IMMEDIATE')
  try {
    const result = await action()
    db.exec('COMMIT')
    return result
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

async function atomicFile(path, bytes) {
  await writeFile(path + '.partial', bytes)
  await rename(path + '.partial', path)
}

function stats() {
  const { jobs, scenes } = select('SELECT count(*) jobs, coalesce(sum(scenes),0) scenes FROM pieces')
  const { groups, pending, linked } = select(`SELECT count(*) groups,
    count(*) FILTER (WHERE page IS NULL) pending, count(global_id) linked FROM regions`)
  return { out, pilot: select('SELECT pilot FROM settings').pilot, jobs, expectedJobs: plan.jobs.length,
    scenes, expectedScenes: plan.rows, groups, pending, linked, pages: select('SELECT count(*) pages FROM pages').pages,
    rssSamplePeakMiB: Math.round(Math.max(sampledPeak, process.memoryUsage.rss()) / 2 ** 20) }
}

function samplePilot(records, count) {
  const unique = [...new Map(records.map(record => [record.hash, record])).values()]
  const result = []
  const buckets = ['hat', 'cloth', 'tap'].map(kind => unique.filter(record => record.kind === kind))
  assert(unique.length >= count, 'İlk parçada pilot için yeterli bölge bulunamadı.')
  const quotas = buckets.map(() => 0)
  for (let i = 0, left = count; left; i = (i + 1) % buckets.length) {
    if (quotas[i] === buckets[i].length) continue
    quotas[i]++
    left--
  }
  for (const [index, candidates] of buckets.entries()) {
    const take = quotas[index]
    const chosen = new Set()
    if (index === 2 && take >= 2) {
      for (const rotor of [true, false]) {
        const example = candidates.find(record => (record.name === 'hat_propeller') === rotor)
        if (example) chosen.add(example)
      }
    }
    const others = candidates.filter(record => !chosen.has(record))
    const more = take - chosen.size
    for (let i = 0; i < more; i++) chosen.add(others[Math.floor(i * others.length / more)])
    result.push(...chosen)
  }
  return result.sort((a, b) => a.id - b.id)
}

async function ingest(mode) {
  let imported = 0
  const seen = db.prepare('SELECT 1 FROM pieces WHERE job = ?')
  const add = db.prepare('INSERT OR IGNORE INTO regions(hash, job, source_id, sample) VALUES (?, ?, ?, ?)')
  const has = db.prepare('SELECT id FROM regions WHERE hash = ?')
  const piece = db.prepare('INSERT INTO pieces(job, scenes, local_count, ids, stamp, hashes) VALUES (?, ?, ?, ?, ?, ?)')
  for (const job of plan.jobs) {
    if (imported >= maxJobs || mode && select('SELECT 1 FROM pieces LIMIT 1')) break
    check()
    if (seen.get(job.id)) continue
    const directory = join(source, job.id)
    const summary = await readJson(join(directory, 'ozet.json'))
    if (!summary) continue
    const initial = await stamp(directory)
    assert.deepEqual(await readJson(join(directory, 'ozet.json')), summary)
    assert.equal(summary.bundleHash, plan.bundleHash)
    assert(summary.visual, 'Renkli RGBA kanıtı gereklidir.')
    const full = await readSource(directory, { summary, check })
    for (const record of full) {
      assert.equal(record.eq.clothes, job.garment)
      assert(job.hairs.includes(record.eq.hair))
    }
    const selected = mode ? samplePilot(full, mode) : full
    await mapSource(directory, selected, { summary, check, inventory: full })
    const digests = await hashes(directory)
    assert.equal(await stamp(directory), initial, job.id + ' okunurken değişti.')
    await transaction(() => {
      if (seen.get(job.id)) return
      const ids = Array(full.length + 1).fill(0)
      for (const record of selected) {
        check()
        const hash = Buffer.from(record.hash, 'hex')
        add.run(hash, job.id, record.id, JSON.stringify(record))
        ids[record.id] = has.get(hash).id
      }
      piece.run(job.id, summary.counter.scenes, full.length, compactIds(ids), initial, digests)
      imported++
    })
  }
}

async function graphics() {
  process.env.UYUM_AUDIT_MEMORY = 'bounded'
  const render = await import('./canli-bolge-pafta-gorsel.mjs')
  assert.equal(render.bundleHash, plan.bundleHash, 'Yeniden çizim tarama paketinden farklı.')
  return render
}

async function produce() {
  await ingest(select('SELECT pilot FROM settings').pilot)
  if (!select('SELECT 1 FROM regions WHERE page IS NULL LIMIT 1')) return
  const render = await graphics()
  const evidence = render.openFrameEvidence(source)
  try {
    await drawPages(render, evidence)
  } finally {
    evidence.close()
  }
}

async function drawPages(render, evidence) {
  const pending = db.prepare('SELECT id, job, sample FROM regions WHERE page IS NULL ORDER BY id')
  const link = db.prepare('UPDATE regions SET page=?, cell=? WHERE id=? AND page IS NULL')
  const addPage = db.prepare("INSERT INTO pages(id, sha256, size, tiles, mapping) VALUES (?, ?, ?, ?, '')")
  const identify = db.prepare('UPDATE pages SET mapping=? WHERE id=?')
  let drawn = 0, carry, draws = 0, memoryBreak = false
  while (drawn < maxTiles && !interrupted && !memoryBreak) {
    const count = await transaction(async () => {
      const page = select('SELECT coalesce(max(id), 0) + 1 id FROM pages').id
      const sheet = render.newSheet()
      for (const row of pending.iterate()) {
        if (drawn + sheet.cells.length >= maxTiles || interrupted) break
        if (global.gc && (++draws % 10 === 0 || process.memoryUsage.rss() > 500_000_000)) {
          render.clearAllCache()
          global.gc()
        }
        // Bazı yerel Canvas tamponları ancak süreç kapanınca serbest kalır.
        // Katı sınıra varmadan son dolu sayfayı güvenle kapat ve devret.
        if (Number.isFinite(maxTiles) && (drawn || sheet.cells.length) && process.memoryUsage.rss() > 580_000_000) {
          memoryBreak = true
          break
        }
        check()
        const frame = carry?.id === row.id ? carry.frame : await render.checkedFrame(source, row, { evidence })
        if (!sheet.paste(row.id, frame)) {
          carry = { id: row.id, frame }
          assert(sheet.cells.length > 0, 'Tek bölge paftaya sığmadı.')
          break
        }
        carry = undefined
      }
      if (!sheet.cells.length) return 0
      const file = await sheet.encode()
      check()
      const { bavail, bsize } = await statfs(out)
      assert(bavail * bsize > file.length + 1_073_741_824, 'Diskte 1 GiB boşluk kaldı. Tam paftalar korundu.')
      await atomicFile(join(out, pageFile(page)), file)
      const imageSHA = sha256(file)
      addPage.run(page, imageSHA, file.length, sheet.cells.length)
      for (const cell of sheet.cells) {
        const changed = link.run(page, JSON.stringify(cell), cell.id).changes
        assert.equal(changed, 1)
      }
      identify.run(pageMapping(db, page, planSHA, imageSHA), page)
      console.log(JSON.stringify({ page, file: pageFile(page), cells: sheet.cells.length, first: sheet.cells[0].id,
        last: sheet.cells.at(-1).id, bytes: file.length, rssMiB: Math.round(process.memoryUsage.rss() / 2 ** 20) }))
      return sheet.cells.length
    })
    if (!count) break
    drawn += count
  }
}

async function verifyPages({ local }) {
  const info = stats()
  assert.equal(info.pending, 0, 'Paftası oluşmamış bölge var.')
  if (!local) {
    assert.equal(info.pilot, null, 'Tam doğrulama pilot çıktısına uygulanmaz.')
    assert.equal(info.jobs, info.expectedJobs, 'Planlanan parçalar eksik.')
    assert.equal(info.scenes, info.expectedScenes, 'Planlanan seçim sayısı uyuşmuyor.')
  }
  assert(info.groups > 0, 'Doğrulanacak pafta yok.')
  for (const page of db.prepare('SELECT * FROM pages ORDER BY id').iterate()) {
    check()
    await verifyPage(db, out, page, planSHA)
    assert.equal(select('SELECT count(*) n FROM regions WHERE page=?', page.id).n, page.tiles)
  }
  assert.equal(select('SELECT sum(tiles) tiles FROM pages').tiles, info.groups)
}

try {
  if (command === 'uret') {
    db.exec(`PRAGMA journal_mode=WAL;
      PRAGMA foreign_keys=ON;
      CREATE TABLE IF NOT EXISTS settings (id INTEGER PRIMARY KEY CHECK(id=1), config TEXT NOT NULL, pilot INTEGER);
      CREATE TABLE IF NOT EXISTS pieces (job TEXT PRIMARY KEY, scenes INTEGER NOT NULL, local_count INTEGER NOT NULL,
        ids BLOB NOT NULL, stamp TEXT NOT NULL, hashes TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS pages (id INTEGER PRIMARY KEY, sha256 TEXT NOT NULL, size INTEGER NOT NULL,
        tiles INTEGER NOT NULL, mapping TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS regions (id INTEGER PRIMARY KEY, hash BLOB NOT NULL UNIQUE, job TEXT NOT NULL,
        source_id INTEGER NOT NULL, sample TEXT NOT NULL, page INTEGER REFERENCES pages(id), cell TEXT, global_id INTEGER);
      CREATE INDEX IF NOT EXISTS regions_pending ON regions(id) WHERE page IS NULL;
      CREATE INDEX IF NOT EXISTS regions_page ON regions(page) WHERE page IS NOT NULL;
    `)
    db.prepare('INSERT OR IGNORE INTO settings VALUES (1, ?, ?)').run(config, pilot)
    assert.equal(select('SELECT pilot FROM settings').pilot, pilot, 'Bu klasörün pilot ayarı farklı.')
  }
  db.exec('PRAGMA cache_size=-14000')
  assert.equal(select('SELECT config FROM settings').config, config, 'Farklı kaynak taraması için yeni --out adı kullanın.')
  if (command === 'uret' || command === 'dogrula') await validateInputs(command === 'dogrula')
  if (command === 'uret') await produce()
  if (command === 'dogrula') {
    await verifyPages({ local: args.has('local') })
    if (!args.has('local')) await verifyGlobal(db, source, plan.jobs, { check, transaction })
  }
  if (command === 'bul' || command === 'sahne') {
    const id = integer('id', null)
    assert(id, '--id paftanın üzerindeki numaradır.')
    const row = select('SELECT * FROM regions WHERE id=?', id)
    assert(row?.page, 'Paftada böyle bir hücre bulunamadı.')
    await verifyPage(db, out, select('SELECT * FROM pages WHERE id=?', row.page), planSHA)
    await validatePiece(select('SELECT job, stamp, hashes FROM pieces WHERE job=?', row.job), true)
    const { matrix, ...sample } = JSON.parse(row.sample)
    const cell = JSON.parse(row.cell)
    const result = { id, page: join(out, pageFile(row.page)), ...cell, source: join(source, row.job),
      matrix: { ...cell.matrix, path: join(source, row.job, matrix.file) }, record: sample, globalId: await checkedGlobalId(source, row) }
    if (command === 'sahne') {
      const { checkedFrame } = await graphics()
      const frame = await checkedFrame(source, row, { fullScene: true })
      result.fullScene = join(out, 'sahne-' + id + '.png')
      await atomicFile(result.fullScene, frame.after.toBuffer('image/png', { compressionLevel: 9 }))
    }
    console.log(JSON.stringify(result, null, 2))
  } else {
    console.log(JSON.stringify(stats(), null, 2))
  }
  if (interrupted) process.exitCode = 130
} finally {
  db.close()
}
