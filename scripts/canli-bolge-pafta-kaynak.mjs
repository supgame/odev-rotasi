import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { access, open, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { pathToFileURL } from 'node:url'
import { createInterface } from 'node:readline'
import { createGunzip, deflateRawSync, inflateRawSync } from 'node:zlib'

export const sha256 = bytes => createHash('sha256').update(bytes).digest('hex')
export const pageWidth = 1536
export const pageHeight = 1408
export const pageFile = id => 'pafta-' + String(id).padStart(6, '0') + '.webp'
export const pageSchema = 5

// Aynı çizimin başka bir parçaya, satıra veya kesite sonradan bağlanmasını
// önle. global_id tam birleştirme aşamasında belirlenir ve orada doğrulanır.
export function pageMapping(db, id, planSHA, imageSHA) {
  const cells = db.prepare(`SELECT id, hex(hash) AS hash, job, source_id, sample, cell
    FROM regions WHERE page=? ORDER BY id`).all(id)
  assert(cells.length > 0 && cells.every(c => c.cell), 'Boş hücre kaydı.')
  return sha256(JSON.stringify([pageSchema, planSHA, id, imageSHA, cells]))
}

export async function verifyPage(db, path, page, planSHA) {
  const file = await readFile(join(path, pageFile(page.id)))
  assert.equal(file.length, page.size)
  assert.equal(sha256(file), page.sha256, pageFile(page.id) + ' dosyası değişmiş.')
  assertLosslessPage(file)
  assert.equal(pageMapping(db, page.id, planSHA, page.sha256), page.mapping, 'Paftanın hücre kaydı değişmiş.')
}

// Yalnız ürettiğimiz tek kareli, kayıpsız VP8L. Büyük arşivin doğrulamasında
// her resmi yeniden belleğe açmadan boyutu, türü ve dosya bütünlüğünü sına.
export function assertLosslessPage(file) {
  assert(file.length >= 25 && file.toString('latin1', 0, 4) === 'RIFF' &&
    file.toString('latin1', 8, 12) === 'WEBP', 'Kayıpsız WebP bekleniyor.')
  assert.equal(file.readUInt32LE(4), file.length - 8)
  // Skia çizimle birlikte sRGB renk profilini de kaydedebiliyor.
  let pos = 12
  if (file.toString('latin1', pos, pos + 4) === 'VP8X') {
    assert.equal(file.readUInt32LE(16), 10)
    assert.equal(file.readUInt32LE(20), 0x20)
    assert.equal(file.readUIntLE(24, 3) + 1, pageWidth)
    assert.equal(file.readUIntLE(27, 3) + 1, pageHeight)
    assert.equal(file.toString('latin1', 30, 34), 'ICCP')
    const profile = file.readUInt32LE(34)
    pos = 38 + profile + profile % 2
  }
  assert.equal(file.toString('latin1', pos, pos + 4), 'VP8L')
  assert.equal(file[pos + 8], 0x2f)
  const size = file.readUInt32LE(pos + 4)
  assert.equal(pos + 8 + size + size % 2, file.length)
  const dimensions = file.readUInt32LE(pos + 9)
  assert.equal((dimensions & 0x3fff) + 1, pageWidth)
  assert.equal(((dimensions >>> 14) & 0x3fff) + 1, pageHeight)
  assert.equal(dimensions >>> 29, 0)
}
const hashPattern = /^[a-f0-9]{64}$/

export async function readJson(path) {
  try {
    return JSON.parse(await readFile(path, 'utf8'))
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
}

async function* rows(path) {
  const compressed = createReadStream(path)
  const input = createGunzip()
  compressed.on('error', error => input.destroy(error))
  compressed.pipe(input)
  const reader = createInterface({ input, crlfDelay: Infinity })
  try {
    for await (const line of reader) yield JSON.parse(line)
  } finally {
    reader.close()
    compressed.destroy()
    input.destroy()
  }
}

const memberKey = eq => JSON.stringify(Object.entries(eq).sort(([a], [b]) => a.localeCompare(b)))

function vectorBytes(data) {
  const bytes = Buffer.from(data, 'base64')
  assert.equal(bytes.length % 4, 0, 'Matris vektörü bozuk.')
  return bytes
}

export async function mapSource(directory, records, { summary, check, inventory = records }) {
  assert.equal(inventory.length, summary.groups)
  const column = new Int8Array(inventory.length + 1).fill(-1)
  for (const record of inventory) {
    assert.equal(column[record.id], -1, 'Bölge numarası aralık dışında veya yineleniyor.')
    column[record.id] = ['hat', 'cloth', 'tap'].indexOf(record.kind)
    assert(column[record.id] >= 0, 'Bilinmeyen çizim kanalı.')
  }
  const byLayout = new Map()
  const linked = new Set()
  for (const record of records) {
    const { hair, hat, ...member } = record.eq
    const key = memberKey(member)
    const byMember = byLayout.get(record.descriptor) ?? new Map()
    const candidates = byMember.get(key) ?? []
    candidates.push({ hair, hat: hat ?? null, record })
    byMember.set(key, candidates)
    byLayout.set(record.descriptor, byMember)
  }

  let line = 0, scenes = 0, smiles = 0, branches = 0
  const used = new Uint8Array(summary.groups + 1)
  for await (const row of rows(join(directory, 'matris.ndjson.gz'))) {
    check()
    line++
    scenes += row.scenes
    smiles += row.smiles ?? 0
    branches += row.branches
    const channels = row.order[2] === 'hat/cloth/tap' ? 3 : 2
    assert.deepEqual(row.order, ['phase', 'single/split', channels === 3 ? 'hat/cloth/tap' : 'hat/cloth'])
    const states = vectorBytes(row.states)
    assert.equal(states.length / 4, row.hairs.length * row.hats.length)
    const multiplicity = new Uint32Array(row.vectors.length)
    for (let i = 0; i < states.length; i += 4) {
      const vector = states.readUInt32LE(i)
      assert(vector < row.vectors.length)
      multiplicity[vector]++
    }
    const selections = row.actors.reduce((sum, members) => sum + members.length, 0) * states.length / 4
    assert.equal(row.scenes + (row.smiles ?? 0), selections, 'Seçim sayısı matrisle uyuşmuyor.')
    let measured = 0
    const vectors = row.vectors.map(({ offsets, ids }, index) => {
      const offsetsBytes = vectorBytes(offsets)
      const idsBytes = vectorBytes(ids)
      assert.equal(idsBytes.length % (channels * 4), 0, 'Son çizim kanalı eksik.')
      assert(multiplicity[index] > 0, 'Kullanılmayan matris vektörü.')
      assert.equal(offsetsBytes.length / 4, row.actors.length)
      assert.equal(offsetsBytes.readUInt32LE(0), 0)
      let prior = -1
      for (let i = 0; i < offsetsBytes.length; i += 4) {
        const current = offsetsBytes.readUInt32LE(i)
        assert(current > prior && current * 4 < idsBytes.length && current % channels === 0, 'Matris aktör sırası bozuk.')
        const next = i + 4 < offsetsBytes.length ? offsetsBytes.readUInt32LE(i + 4) : idsBytes.length / 4
        measured += (next - current) / channels * row.actors[i / 4].length * multiplicity[index]
        prior = current
      }
      for (let i = 0; i < idsBytes.length; i += 4) {
        const id = idsBytes.readUInt32LE(i)
        assert(id <= summary.groups, 'Matris bilinmeyen bölgeye bağlanıyor.')
        if (id) assert.equal(column[id], (i / 4) % channels, 'Bölge yanlış çizim kanalına bağlandı.')
        used[id] = 1
      }
      return { offsetsBytes, idsBytes }
    })
    assert.equal(measured, row.branches, 'Tepki dallarının sayısı matrisle uyuşmuyor.')
    const byMember = byLayout.get(JSON.stringify(row.layout))
    if (!byMember) continue
    for (const [actor, members] of row.actors.entries()) {
      for (const [member, eq] of members.entries()) {
        for (const candidate of byMember.get(memberKey(eq)) ?? []) {
          const { record } = candidate
          if (linked.has(record.id)) continue
          const hair = row.hairs.indexOf(candidate.hair), hat = row.hats.indexOf(candidate.hat)
          if (hair < 0 || hat < 0) continue
          const state = hair * row.hats.length + hat
          const vector = states.readUInt32LE(state * 4)
          const { offsetsBytes, idsBytes } = vectors[vector]
          const start = offsetsBytes.readUInt32LE(actor * 4)
          const stop = actor + 1 < row.actors.length ? offsetsBytes.readUInt32LE((actor + 1) * 4) : idsBytes.length / 4
          const slots = []
          for (let i = start; i < stop; i++) if (idsBytes.readUInt32LE(i * 4) === record.id) slots.push(i)
          if (!slots.length) continue
          record.matrix = { file: 'matris.ndjson.gz', line, actor, member, hair, hat, state, vector, start, stop, slots, channels }
          linked.add(record.id)
        }
      }
    }
  }
  assert.equal(line, summary.counter.positions)
  assert.equal(scenes, summary.counter.scenes)
  assert.equal(smiles, summary.counter.smiles ?? 0)
  assert.equal(branches, summary.counter.branches)
  assert.equal(used.subarray(1).indexOf(0), -1, 'En az bir bölge matris tarafından kullanılmıyor.')
  assert.equal(linked.size, records.length, 'En az bir temsilcinin matris konumu bulunamadı.')
}

export async function readSource(directory, { summary, check }) {
  const records = []
  for await (const record of rows(join(directory, 'bolgeler.ndjson.gz'))) {
    check()
    assert.equal(record.id, records.length + 1, 'Yerel bölge numaraları sırasız.')
    assert(hashPattern.test(record.hash))
    assert(['hat', 'cloth', 'tap'].includes(record.kind))
    assert(Number.isSafeInteger(record.changedPixels) && record.changedPixels > 0 && record.changedPixels <= 320 ** 2)
    records.push(record)
  }
  assert.equal(records.length, summary.groups)
  return records
}

export async function assertStoredProof(directory, record, bytes) {
  if (record.offset === undefined) return
  assert(Number.isSafeInteger(record.offset) && record.offset >= 0)
  assert(Number.isSafeInteger(record.size) && record.size > 0)
  const handle = await open(join(directory, 'pikseller.deflate'), 'r')
  try {
    const packed = Buffer.alloc(record.size)
    assert.equal((await handle.read(packed, 0, packed.length, record.offset)).bytesRead, packed.length)
    assert(inflateRawSync(packed).equals(bytes), 'Kaydedilmiş RGBA baytları yeniden çizimle uyuşmuyor.')
  } finally {
    await handle.close()
  }
}

export function compactIds(ids) {
  const bytes = Buffer.alloc(ids.length * 4)
  for (const [index, id] of ids.entries()) bytes.writeUInt32LE(id, index * 4)
  return deflateRawSync(bytes)
}

// Çalışma sürerken hücrelerin katalog numarası henüz yoktur. Hazır bir
// numarayı gösterirken hem çizimi hem de parçadaki adresi kaynaktan doğrula.
export async function checkedGlobalId(source, row) {
  const id = row.global_id
  if (id === null) return null
  const merged = await readJson(join(source, 'birlestirme.json'))
  assert(merged && Number.isSafeInteger(id) && id > 0 && id <= merged.groups && id <= 0xffffffff,
    'Birleşik katalog veya hücre numarası geçersiz.')
  const original = new DatabaseSync(join(source, 'piksel-siniflari.sqlite'), { readOnly: true })
  try {
    assert.equal(original.prepare('SELECT id FROM regions WHERE hash=?').get(row.hash)?.id, id,
      'Hücrenin birleşik katalog numarası değişmiş.')
    const piece = original.prepare('SELECT ids FROM chunks WHERE job=?').get(row.job)
    assert(piece, 'Hücrenin kaynak parçası bulunamadı.')
    const bytes = inflateRawSync(piece.ids)
    const offset = row.source_id * 4
    assert(bytes.length % 4 === 0 && bytes.readUInt32LE(0) === 0 &&
      Number.isSafeInteger(row.source_id) && offset > 0 && offset < bytes.length &&
      bytes.readUInt32LE(offset) === id, 'Hücrenin katalogdaki parça bağlantısı değişmiş.')
    return id
  } finally {
    original.close()
  }
}

export async function verifyGlobal(db, source, jobs, { check, transaction }) {
  const merged = await readJson(join(source, 'birlestirme.json'))
  assert(merged, 'Asıl birleşik katalog hazır olduğunda tam doğrulama yapılabilir.')
  assert.equal(merged.chunks, jobs.length)
  const path = join(source, 'piksel-siniflari.sqlite')
  await access(path)
  db.prepare('ATTACH DATABASE ? AS original').run(pathToFileURL(path).href + '?mode=ro')
  const count = table => db.prepare('SELECT count(*) n FROM ' + table).get().n
  try {
    await transaction(() => {
      assert.equal(count('original.regions'), merged.groups)
      assert.equal(count('original.chunks'), merged.chunks)
      assert.equal(count('regions'), merged.groups, 'Benzersiz bölge sayıları farklı.')
      assert(Number.isSafeInteger(merged.groups) && merged.groups > 0 && merged.groups <= 0xffffffff)
      for (const table of ['regions', 'original.regions']) {
        // Sıfır başlığa ve çizilmeyen kanala ayrıldı. Her gerçek kimlik
        // 1'den başlayarak kesintisiz artar ve UInt32 vektörüne sığar.
        assert(!db.prepare('SELECT 1 FROM ' + table + ' WHERE id < 1 OR id > ? LIMIT 1').get(merged.groups),
          'Geçersiz bölge kimliği: ' + table)
      }
      assert(!db.prepare(`SELECT 1 FROM regions ours LEFT JOIN original.regions orig ON orig.hash=ours.hash
        WHERE orig.id IS NULL LIMIT 1`).get(), 'Asıl katalogda eşleşmeyen pafta SHA-256 kaydı var.')
      db.exec(`UPDATE regions AS ours SET global_id =
        (SELECT orig.id FROM original.regions AS orig WHERE orig.hash=ours.hash)`)
      const ownPiece = db.prepare('SELECT ids, local_count FROM pieces WHERE job=?')
      const origPiece = db.prepare('SELECT ids FROM original.chunks WHERE job=?')
      const localId = db.prepare('SELECT global_id FROM regions WHERE id=?')
      for (const { id: job } of jobs) {
        check()
        const own = ownPiece.get(job), original = origPiece.get(job)
        assert(own && original, 'Katalog parçası eksik: ' + job)
        const a = inflateRawSync(own.ids), b = inflateRawSync(original.ids)
        assert.equal(a.length, (own.local_count + 1) * 4)
        assert.equal(a.length, b.length)
        assert.equal(a.readUInt32LE(0), 0)
        assert.equal(b.readUInt32LE(0), 0)
        for (let i = 4; i < a.length; i += 4) {
          const from = a.readUInt32LE(i), to = b.readUInt32LE(i)
          assert(from > 0 && to > 0 && from <= merged.groups && to <= merged.groups,
            'Boş veya geçersiz bağlantı: ' + job + ':' + i / 4)
          assert.equal(localId.get(from)?.global_id, to, 'Yerel ve birleşik kimlikler farklı: ' + job + ':' + i / 4)
        }
      }
    })
  } finally {
    db.exec('DETACH DATABASE original')
  }
}
