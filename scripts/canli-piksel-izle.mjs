// Tamamlanmış parçaların ölçümünü okur. .partial dizinleri kanıt sayılmaz.
import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gunzipSync } from 'node:zlib'
const local = fileURLToPath(new URL('../.check/alanlar/', import.meta.url))
const path = resolve(local, process.argv[2] ?? '')
assert(path.startsWith(local), 'Kontrol yalnız .check/alanlar içinde.')
const progress = JSON.parse(await readFile(resolve(path, 'durum.json'), 'utf8'))
const plan = JSON.parse(await readFile(resolve(path, 'plan.json'), 'utf8'))
const completed = (await readdir(path)).filter(x => /^k\d+-s\d+$/.test(x)).sort()
const issues = []
let scenes = 0, branches = 0, seconds = 0, groups = 0
for (const chunk of completed) {
  const files = resolve(path, chunk)
  const summary = JSON.parse(await readFile(resolve(files, 'ozet.json'), 'utf8'))
  assert.equal(summary.bundleHash, plan.bundleHash)
  scenes += summary.counter.scenes
  branches += summary.counter.branches
  seconds += summary.seconds
  groups += summary.groups
  const lines = gunzipSync(await readFile(resolve(files, 'bulgular.ndjson.gz'))).toString().trim()
  if (lines) {
    const findings = lines.split('\n').map(JSON.parse)
    const counts = {}
    for (const finding of findings) counts[finding.reason] = (counts[finding.reason] ?? 0) + 1
    issues.push({ chunk, counts, path: resolve(files, 'bulgular.ndjson.gz') })
  }
}
const parallel = Math.max(1, Object.keys(progress.workers).length)
const etaSeconds = scenes && Math.round((plan.rows - scenes) * seconds / scenes / parallel)
console.log(JSON.stringify({ status: progress.active ? 'çalışıyor' : 'durdu', progress, expectedScenes: plan.rows,
  scenes, branches, completed: completed.length, localClassesBeforeMerge: groups, etaSeconds, issues }, null, 2))
