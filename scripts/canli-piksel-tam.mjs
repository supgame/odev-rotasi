// Tek komut, devam edilebilir iki yerel süreç:
// taskset -c 0,1 node scripts/canli-piksel-tam.mjs --out=tam-2026-12-26
// Aynı komut yalnız tamamlanmamış parçaları yeniden çalıştırır.
// --spread verilirse taskset'in izin verdiği ek çekirdekler de yardımcı
// iş parçacıkları için süreçlere paylaştırılır. Görsel iş sayısı değişmez.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { spawn, execFile } from 'node:child_process'
import { createReadStream } from 'node:fs'
import { access, mkdir, open, readFile, readdir, rename, rm, unlink, writeFile } from 'node:fs/promises'
import { join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { sharedProof } from './canli-piksel-kanit.mjs'

const exec = promisify(execFile)
const root = fileURLToPath(new URL('..', import.meta.url))
const args = new Map(process.argv.slice(2).map(arg => {
  const [name, value = 'true'] = arg.slice(2).split('=')
  assert(['out', 'pilot', 'piece', 'workers', 'spread'].includes(name), 'Bilinmeyen seçenek: ' + name)
  return [name, value]
}))
const pilot = args.has('pilot')
const local = resolve(root, '.check/alanlar')
const name = args.get('out') ?? (pilot ? 'tam-is-akisi-pilot' : 'tam-matris')
assert(/^[a-z0-9][a-z0-9-]*$/.test(name), 'Sağlam bir göreli çıktı klasörü adı kullanın.')
const out = resolve(local, name)
const lock = join(out, 'calisan.pid')
await mkdir(out, { recursive: true })
const armScript = fileURLToPath(new URL('./canli-piksel-matris.mjs', import.meta.url))
const alive = new Map()
const started = new Date()
let active = true, interrupted = false

async function json(path, value) {
  const tmp = path + '.yeni'
  await writeFile(tmp, JSON.stringify(value, null, 2) + '\n')
  await rename(tmp, path)
}

async function digestInputs() {
  const directories = ['base', 'bond', 'cheeks', 'clothes', 'ears', 'face', 'features', 'glasses', 'goal', 'hair', 'hat', 'held', 'mouths', 'pet', 'pose']
  const source = resolve(root, 'public/av')
  const files = [resolve(source, 'manifest.json')]
  for (const dir of directories) {
    for (const item of await readdir(resolve(source, dir), { withFileTypes: true, recursive: true })) {
      if (item.isFile()) files.push(join(item.parentPath, item.name))
    }
  }
  const hash = createHash('sha256')
  for (const path of files.sort()) {
    hash.update(relative(source, path)).update('\0')
    for await (const chunk of createReadStream(path)) hash.update(chunk)
  }
  return { files: files.length, sha256: hash.digest('hex') }
}

async function ensureLock() {
  try {
    const fd = await open(lock, 'wx')
    await fd.writeFile(String(process.pid) + '\n')
    await fd.close()
  } catch (e) {
    if (e.code !== 'EEXIST') throw e
    const pid = Number((await readFile(lock, 'utf8')).trim())
    const cmd = await readFile('/proc/' + pid + '/cmdline', 'utf8').catch(() => '')
    assert(!cmd.includes('canli-piksel-tam.mjs'), 'Bu katalog için süren bir tarama var. PID ' + pid)
    await unlink(lock)
    await ensureLock()
  }
}

async function used() {
  return Number((await exec('du', ['-sb', local])).stdout.trim().split(/\s+/)[0])
}

function rejectRun(message) {
  if (!interrupted) console.error(message)
  interrupted = true
  for (const child of alive.values()) child.kill('SIGTERM')
}
process.on('SIGTERM', () => rejectRun('Kesildi. Biten parçalar saklandı.'))
process.on('SIGINT', () => rejectRun('Durduruldu. Biten parçalar saklandı.'))

await ensureLock()
try {
  const assets = await digestInputs()
  const planFlags = pilot ? ['--plan', '--pilot'] : ['--plan']
  const { stdout: selection } = await exec(process.execPath, [armScript, ...planFlags])
  const { bundleHash, options: { clothes, hairs }, rows } = JSON.parse(selection)

  const piece = Number(args.get('piece') ?? (pilot ? 2 : 1))
  assert(Number.isInteger(piece) && piece > 0 && piece <= 3, 'Her parça 1–3 saç seçimi içermeli.')
  const jobs = []
  for (const [index, garment] of clothes.entries()) for (let h = 0; h < hairs.length; h += piece) {
    const id = 'k' + String(index + 1).padStart(2, '0') + '-s' + String(h + 1).padStart(2, '0')
    jobs.push({ id, garment, hairs: hairs.slice(h, h + piece) })
  }
  // Aynı saçla üretilen şapka kesitlerini hemen karşılaştır. Her işin
  // kimliği sabit, hesaplama sırası farklı aygıtlarda değişebilir.
  jobs.sort((a, b) => a.id.slice(4).localeCompare(b.id.slice(4)) || a.id.localeCompare(b.id))
  const plan = { bundleHash, assets, pilot, rows, jobs }
  const workers = Number(args.get('workers') ?? 2)
  assert(Number.isInteger(workers) && workers >= 1 && workers <= 4, 'Bir ile dört arasında süreç kullanın.')
  const planPath = join(out, 'plan.json')
  if (await access(planPath).then(() => true, () => false)) {
    assert.deepEqual(JSON.parse(await readFile(planPath, 'utf8')), plan, 'Önceki tarama başka veri veya çizici sürümüne ait. Yeni çıktı adı gerekli.')
  } else await json(planPath, plan)

  sharedProof(join(out, 'kanit.sqlite'), bundleHash).close()
  const cgroup = await readFile('/proc/self/status', 'utf8')
  const spec = /^Cpus_allowed_list:\s*(.+)$/m.exec(cgroup)?.[1] ?? '0,1'
  const allowed = spec.split(',').flatMap(range => {
    const [lo, hi = lo] = range.split('-').map(Number)
    return Array.from({ length: hi - lo + 1 }, (_, i) => lo + i)
  })
  const cpus = allowed.slice(0, workers)
  assert(cpus.length, 'Etkin CPU bulunamadı.')
  const startFile = join(out, 'ilk-baslangic.txt')
  const first = await readFile(startFile, 'utf8').catch(e => {
    if (e.code !== 'ENOENT') throw e
    return ''
  })
  if (!first) await writeFile(startFile, started.toISOString() + '\n')
  const state = { active: true, firstStarted: first.trim() || started.toISOString(), started: started.toISOString(),
    pid: process.pid, jobs: jobs.length, completed: 0, rows: 0, branches: 0, workers: {},
    elapsedSeconds: 0, totalElapsedSeconds: 0, completedWorkerSeconds: 0, diskBytes: await used() }
  const sessions = join(out, 'durum.json')
  const status = async () => {
    state.elapsedSeconds = Math.round((Date.now() - started.getTime()) / 1_000)
    state.totalElapsedSeconds = Math.round((Date.now() - Date.parse(state.firstStarted)) / 1_000)
    state.active = active
    await json(sessions, state)
  }
  const finished = new Set()
  for (const job of jobs) {
    const existing = await readFile(join(out, job.id, 'ozet.json'), 'utf8').catch(e => {
      if (e.code !== 'ENOENT') throw e
      return ''
    })
    if (!existing) continue
    const summary = JSON.parse(existing)
    assert.equal(summary.bundleHash, bundleHash)
    finished.add(job.id)
    state.completed++
    state.rows += summary.counter.scenes
    state.branches += summary.counter.branches
    state.completedWorkerSeconds += summary.seconds
  }
  await status()

  let measuring
  let diskAt = Date.now()
  const measure = async () => {
    try {
      let rss = process.memoryUsage().rss
      for (const child of alive.values()) {
        const info = await readFile('/proc/' + child.pid + '/status', 'utf8').catch(() => '')
        rss += Number(/^VmRSS:\s+(\d+)/m.exec(info)?.[1] ?? 0) * 1024
      }
      state.rss = rss
      const available = Number(/^MemAvailable:\s+(\d+)/m.exec(await readFile('/proc/meminfo', 'utf8'))?.[1] ?? 0) * 1024
      if (rss > Math.max(3_600_000_000, workers * 1_950_000_000) || available < 1_300_000_000) rejectRun('Bellek sınırı. Bitmiş parçalar yazıldı, aynı komutla devam edin.')
      if (Date.now() - diskAt >= 15_000) {
        state.diskBytes = await used()
        diskAt = Date.now()
      }
      if (state.diskBytes > 4_300_000_000) rejectRun('Disk sınırı. Bitmiş parçalar yazıldı, aynı komutla devam edin.')
      await status()
    } catch (error) {
      rejectRun(error.message)
    }
  }
  const detector = setInterval(() => {
    if (active && !measuring) measuring = measure().finally(() => { measuring = undefined })
  }, 2_000)
  const todo = jobs.filter(job => !finished.has(job.id))
  async function work(cpu, index) {
    const pool = args.has('spread')
      ? allowed.filter((_, i) => i % cpus.length === index).join(',')
      : String(cpu)
    for (let job; !interrupted && (job = todo.shift()); ) {
      const partial = join(out, job.id + '.partial')
      const complete = join(out, job.id)
      await rm(partial, { recursive: true, force: true })
      const stdout = await open(join(out, job.id + '.log'), 'a')
      const flags = ['--max-old-space-size=' + (piece === 1 ? 440 : 720), '--expose-gc', armScript, '--shared',
        '--out=' + name + '/' + job.id + '.partial', '--clothes=' + job.garment,
        '--hair=' + job.hairs.join(','), '--budget-mb=' + (piece === 1 ? '.35' : '.55')]
      if (pilot) flags.push('--pilot', '--verify')
      const child = spawn('nice', ['-n', '15', 'taskset', '-c', pool, process.execPath, ...flags],
        { env: {
          // Yalnız bu işçide 320 ve 512 px RGBA çalışma alanlarını tekrar
          // kullan. Her karede sistemden yeni bir eşleme yapma.
          MALLOC_ARENA_MAX: '2', MALLOC_MMAP_THRESHOLD_: '1572864',
          RAYON_NUM_THREADS: '1', UV_THREADPOOL_SIZE: '1',
          ...process.env, UYUM_AUDIT_MEMORY: 'bounded',
        }, stdio: ['ignore', stdout.fd, stdout.fd] })
      alive.set(cpu, child)
      state.workers[cpu] = { pid: child.pid, job: job.id, garment: job.garment, hairs: job.hairs, started: new Date().toISOString() }
      console.log(JSON.stringify({ worker: child.pid, ...job, cpu, pool }))
      const done = await new Promise((yes, no) => {
        child.once('exit', (code, signal) => yes({ code, signal }))
        child.once('error', no)
      })
      alive.delete(cpu)
      delete state.workers[cpu]
      await stdout.close()
      if (done.code !== 0) {
        rejectRun(job.id + ' tamamlanmadı: ' + (done.signal ?? done.code))
        return
      }
      const summary = JSON.parse(await readFile(join(partial, 'ozet.json'), 'utf8'))
      assert.equal(summary.bundleHash, bundleHash, 'Denetim sürüyor iken üretim çizicisi değişti.')
      await rename(partial, complete)
      state.completed++
      state.rows += summary.counter.scenes
      state.branches += summary.counter.branches
      state.completedWorkerSeconds += summary.seconds
      console.log(JSON.stringify({ completed: state.completed, jobs: jobs.length, rows: state.rows, elapsed: summary.seconds }))
    }
  }
  let merged
  try {
    await Promise.all(cpus.map(work))
    if (!interrupted) {
      assert.equal(state.completed, jobs.length)
      assert.equal(state.rows, plan.rows, 'Birleştirmede katalog seçimleri eksik.')
      const { bundleHash: current } = await import('./canli-piksel-node.mjs')
      assert.equal(current, bundleHash, 'Çizici başlama anından sonra değişti.')
      assert.deepEqual(await digestInputs(), assets, 'Tarama sırasında varlıklar değişti.')
      const { mergeCatalog } = await import('./canli-piksel-birlestir.mjs')
      merged = await mergeCatalog(out, jobs, reason => {
        if (interrupted) throw Error(reason)
      })
    }
  } catch (error) {
    rejectRun(error.message)
    throw error
  } finally {
    clearInterval(detector)
    if (measuring) await measuring
    active = false
    state.finished = new Date().toISOString()
    state.merged = merged
    state.diskBytes = await used()
    await status()
  }
  process.exitCode = interrupted ? 1 : 0
} finally {
  await unlink(lock)
}
