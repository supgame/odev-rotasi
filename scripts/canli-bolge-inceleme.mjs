// Kabul yalnız bağımsız inceleyicinin açık GEÇER yanıtından sonra elle kaydedilir.
// Bu araç görüntüyü değerlendirmez. Yalnız raporlanan aralık ve dosyaları denetler.
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { promisify } from 'node:util'
import { pageSchema, sha256, verifyPage } from './canli-bolge-pafta-kaynak.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const table = join(root, 'gelistirme/v3_denetim/canli-atolye/bolge-kontrolleri.tsv')
const header = 'İnceleme\tİlk pafta\tSon pafta\tİlk hücre\tSon hücre\tHücre sayısı\tKarar\tPafta özeti\tGözlem'
const integer = n => Number.isSafeInteger(n) && n > 0
const run = promisify(execFile)

// Kayıtlı global_id sayısı, sonradan değişmiş ya da kaybolmuş kaynaklar
// hakkında bilgi vermez. Tam raporda gerçek kaynakları yeniden bağla.
export async function revalidate(sourceName, out, plan, accepted) {
  const { stdout } = await run(process.execPath, [
    join(root, 'scripts/canli-bolge-pafta.mjs'), 'dogrula', '--source=' + sourceName, '--out=' + out,
  ])
  const actual = JSON.parse(stdout)
  assert.equal(actual.pilot, null)
  assert.equal(actual.jobs, plan.jobs.length)
  assert.equal(actual.scenes, plan.rows)
  assert.equal(actual.groups, accepted)
  assert.equal(actual.linked, accepted)
  assert.equal(actual.pending, 0)
}

export function interval(pages, from, to, first, last) {
  assert([from, to, first, last].every(integer) && first <= last && from <= to && to <= pages.length,
    'Denetim aralığı geçersiz.')
  const subset = pages.slice(from - 1, to)
  assert.equal(subset[0].first, first, 'İlk hücre uyuşmuyor.')
  assert.equal(subset.at(-1).last, last, 'Son hücre uyuşmuyor.')
  let count = 0
  for (const [i, p] of subset.entries()) {
    assert.equal(p.id, from + i)
    assert.equal(p.first, first + count)
    assert.equal(p.last - p.first + 1, p.tiles)
    assert.equal(p.total, p.tiles)
    assert(/^[0-9a-f]{64}$/.test(p.sha256))
    assert(/^[0-9a-f]{64}$/.test(p.mapping))
    count += p.tiles
  }
  return [count, sha256(subset.map(p => p.id + '/' + p.sha256 + '/' + p.mapping).join('\n'))]
}

export function coverage(pages, records, complete) {
  const byPage = new Set(), reviewers = new Set()
  let accepted = 0
  for (const row of records) {
    assert.equal(row.length, 9)
    const [name, start, end, first, last, amount, result, fingerprint, note] = row
    assert(/^[a-z][a-z0-9_]*$/.test(name) && !reviewers.has(name), 'Geçersiz veya tekrarlanan inceleme kaydı.')
    reviewers.add(name)
    assert.equal(result, 'GEÇER')
    assert(note.trim().length > 5 && !/[\r\n\t]/.test(note))
    const [count, digest] = interval(pages, +start, +end, +first, +last)
    assert.equal(count, +amount)
    assert.equal(digest, fingerprint, name + ' için paftalar değişmiş.')
    for (let page = +start; page <= +end; page++) {
      assert(!byPage.has(page), 'Aynı pafta iki kez sayılamaz.')
      byPage.add(page)
    }
    accepted += count
  }
  const gaps = pages.filter(p => !byPage.has(p.id))
  if (complete) {
    assert(pages.length && !gaps.length, 'İnceleme kaydı eksik.')
    assert.equal(accepted, pages.at(-1).last)
  }
  return { reviews: records.length, accepted, pages: byPage.size, waiting: gaps.length, next: gaps[0]?.id }
}

// Bütün çıktı klasörleri tek inceleme tablosunu paylaşır. Süreç yarıda
// kesilirse SQLite kilidi kendiliğinden bırakır, eski tablo geçerli kalır.
export async function serializeReview(lockFile, action) {
  const mutex = new DatabaseSync(lockFile, { timeout: 30_000 })
  try {
    mutex.exec('BEGIN IMMEDIATE')
    const result = await action()
    mutex.exec('COMMIT')
    return result
  } finally { mutex.close() }
}

export async function replaceTable(path, previous, contents) {
  const temporary = path + '.' + randomUUID() + '.yeni'
  try {
    await writeFile(temporary, contents, { flag: 'wx', flush: true })
    assert.equal(await readFile(path, 'utf8'), previous, 'Kayıt eşzamanlı değişmiş.')
    await rename(temporary, path)
  } finally { await rm(temporary, { force: true }) }
}

async function main([out, action = 'dogrula', ...args]) {
  assert(/^[a-z0-9][a-z0-9-]*$/.test(out ?? ''))
  assert(['durum', 'kaydet', 'dogrula'].includes(action))
  const update = () => review(out, action, args)
  if (action !== 'kaydet') return update()
  return serializeReview(join(root, '.check/kesit/inceleme-kilidi.sqlite'), update)
}

async function review(out, action, args) {
  const path = join(root, '.check/kesit', out)
  const db = new DatabaseSync(join(path, 'indeks.sqlite'), { readOnly: true, timeout: 5_000 })
  try {
    const { config, pilot } = db.prepare('SELECT * FROM settings').get()
    const { sourceName, planSHA, schema } = JSON.parse(config)
    assert.equal(pilot, null)
    assert.equal(schema, pageSchema)
    const plan = await readFile(join(root, '.check/alanlar', sourceName, 'plan.json'))
    assert.equal(sha256(plan), planSHA)
    assert.equal(JSON.parse(plan).pilot, false)
    const pages = db.prepare(`SELECT p.id, p.sha256, p.mapping, p.size, p.tiles, min(r.id) AS first, max(r.id) AS last, count(r.id) AS total
      FROM pages AS p LEFT JOIN regions AS r ON r.page=p.id GROUP BY p.id ORDER BY p.id`).all()
    const lines = await readFile(table, 'utf8')
    const [title, ...entries] = lines.trimEnd().split('\n')
    assert.equal(title, header)
    const records = entries.map(line => line.split('\t'))
    if (action === 'kaydet') {
      assert.equal(args.length, 7, 'İnceleme kodu, ilk ve son pafta, ilk ve son hücre, karar ve gözlem belirtin.')
      const [name, start, end, first, last, decision, note] = args
      const [count, sha] = interval(pages, +start, +end, +first, +last)
      for (const p of pages.slice(start - 1, +end)) await verifyPage(db, path, p, planSHA)
      records.push([name, start, end, first, last, String(count), decision, sha, note])
      records.sort((a, b) => a[1] - b[1])
    } else assert.equal(args.length, 0)
    const report = coverage(pages, records, action === 'dogrula')
    if (action === 'kaydet') {
      await replaceTable(table, lines, header + '\n' + records.map(row => row.join('\t') + '\n').join(''))
    }
    if (action === 'dogrula') {
      await revalidate(sourceName, out, JSON.parse(plan), report.accepted)
      const inventory = db.prepare('SELECT count(*) n, count(global_id) linked FROM regions').get()
      assert.equal(report.accepted, inventory.n)
      assert.equal(report.accepted, inventory.linked)
      assert.equal(sha256(await readFile(join(root, '.check/alanlar', sourceName, 'plan.json'))), planSHA)
      assert.equal(await readFile(table, 'utf8'), lines, 'Denetim sırasında inceleme tablosu değişmiş.')
    }
    console.log(JSON.stringify({ ...report, available: pages.length, planSHA }))
  } finally { db.close() }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv.slice(2))
