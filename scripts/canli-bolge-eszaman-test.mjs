import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { copyFile, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { promisify } from 'node:util'
import { pageFile, pageHeight, pageMapping, pageSchema, pageWidth, sha256 } from './canli-bolge-pafta-kaynak.mjs'
import { replaceTable } from './canli-bolge-inceleme.mjs'

test('aynı anda kabul edilen paftalar kaybolmaz, tekrarı yalnız bir kez yazılır', async t => {
  // Sadece geçici örnek tablo. Gerçek incelemeye test kaydı yazılmaz.
  const root = await mkdtemp(join(tmpdir(), 'canli-denetim-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const path = join(root, '.check/kesit/test')
  const source = join(root, '.check/alanlar/test')
  const folder = join(root, 'gelistirme/v3_denetim/canli-atolye')
  const scripts = join(root, 'scripts')
  for (const dir of [folder, path, source, scripts]) await mkdir(dir, { recursive: true })
  const command = 'canli-bolge-inceleme.mjs'
  for (const name of [command, 'canli-bolge-pafta-kaynak.mjs']) {
    await copyFile(new URL(name, import.meta.url), join(scripts, name))
  }
  const table = join(folder, 'bolge-kontrolleri.tsv')
  const header = 'İnceleme\tİlk pafta\tSon pafta\tİlk hücre\tSon hücre\tHücre sayısı\tKarar\tPafta özeti\tGözlem\n'
  await writeFile(table, header)
  const plan = JSON.stringify({ pilot: false })
  const planSHA = sha256(plan)
  await writeFile(join(source, 'plan.json'), plan)
  const { createCanvas } = (await import(process.env.UYUM_CANVAS ?? '@napi-rs/canvas')).default
  const canvas = createCanvas(pageWidth, pageHeight)
  canvas.getContext('2d').fillRect(0, 0, pageWidth, pageHeight)
  const image = canvas.toBuffer('image/webp', 100)
  const hash = sha256(image)
  const ids = [1, 2, 3, 4, 5, 6, 7]
  const db = new DatabaseSync(join(path, 'indeks.sqlite'))
  try {
    db.exec(`CREATE TABLE settings(config TEXT, pilot INTEGER);
      CREATE TABLE pages(id INTEGER PRIMARY KEY, sha256 TEXT, mapping TEXT, size INTEGER, tiles INTEGER);
      CREATE TABLE regions(id INTEGER PRIMARY KEY, hash BLOB, page INTEGER, job TEXT, source_id INTEGER, sample TEXT, cell TEXT);`)
    db.prepare('INSERT INTO settings VALUES (?, NULL)').run(JSON.stringify({ schema: pageSchema, sourceName: 'test', planSHA }))
    for (const id of ids) {
      await writeFile(join(path, pageFile(id)), image)
      db.prepare('INSERT INTO regions VALUES (?, ?, ?, ?, ?, ?, ?)').run(id, Buffer.alloc(32, id), id, 'test', id, '{}', '{}')
      db.prepare('INSERT INTO pages VALUES (?, ?, ?, ?, 1)').run(id, hash, pageMapping(db, id, planSHA, hash), image.length)
    }
  } finally { db.close() }
  const run = promisify(execFile)
  const save = id => run(process.execPath, [join(scripts, command), 'test', 'kaydet', 'test' + id,
    ...Array(4).fill(String(id)), 'GEÇER', 'Yalıtılmış deneme ' + id], { timeout: 35_000 })
  const results = await Promise.allSettled([...ids, 3].map(save))
  const failures = results.filter(result => result.status === 'rejected')
  assert.equal(failures.length, 1, failures[0]?.reason)
  assert.match(failures[0].reason.stderr, /tekrarlanan inceleme/)
  const actual = await readFile(table, 'utf8')
  assert.deepEqual(actual.trimEnd().split('\n').slice(1).map(line => line.split('\t')[0]), ids.map(i => 'test' + i))
  await assert.rejects(replaceTable(table, header, 'eski kopya'), /eşzamanlı/)
  assert.equal(await readFile(table, 'utf8'), actual)
  assert.deepEqual(await readdir(folder), ['bolge-kontrolleri.tsv'])
})
