import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { zstdCompressSync } from 'node:zlib'
import { sharedProof } from './canli-piksel-kanit.mjs'
import { rendererVersion } from './canli-piksel-surum.mjs'

const testDir = dirname(fileURLToPath(import.meta.url))
const H1 = '1'.repeat(64)
const H2 = '2'.repeat(64)
const RAW = Buffer.from([0, 1, 2, 127, 128, 254, 255])
const KEY = 'sentetik-kanıt-1'
const VERSION = 'sentetik-sürüm-1'

async function temporaryDirectory(t) {
  const dir = await mkdtemp(join(tmpdir(), 'canli-piksel-test-'))
  t.after(async () => { await rm(dir, { recursive: true, force: true }) })
  return dir
}

function childRun(code, args = []) {
  return execFileSync(process.execPath, ['--input-type=module', '-e', code, ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 15_000,
  }).trim()
}

test('paylaşılan kanıtı iki bağlantı ve yeni Node süreci aynı kimlikle açar', async (t) => {
  const tempDir = await temporaryDirectory(t)
  let a
  let b
  const calls = []
  const replay = (recipe) => {
    calls.push(recipe)
    assert.deepEqual(recipe, { key: KEY })
    return Buffer.from(RAW)
  }

  await t.test('aynı özet ve baytlar kayıt kimliğini paylaşır; kapatıp açma da korur', async () => {
    const dbPath = join(tempDir, 'proof.sqlite')
    a = sharedProof(dbPath, VERSION, replay, 1024)
    b = sharedProof(dbPath, VERSION, replay, 1024)
    const id = await a.check(H1, RAW, { key: KEY })
    assert.equal(await b.check(H1, RAW, { key: KEY }), id)
    assert.equal(await a.check(H1, RAW, { key: KEY }), id)
    assert.deepEqual(a.stats, { new: 1, reused: 1, repainted: 0 })
    assert.deepEqual(b.stats, { new: 0, reused: 1, repainted: 0 })

    a.close()
    b.close()
    a = undefined
    b = undefined
    const reopened = sharedProof(dbPath, VERSION, replay, 1024)
    try {
      assert.equal(await reopened.check(H1, RAW, { key: KEY }), id)
      assert.equal(reopened.stats.reused, 1)
      const scriptUrl = pathToFileURL(join(testDir, 'canli-piksel-kanit.mjs')).href
      const child = `
        import { sharedProof } from ${JSON.stringify(scriptUrl)};
        const db = sharedProof(process.argv[1], process.argv[2], () => Buffer.from(process.argv[5], 'base64'), 1024);
        const id = await db.check(process.argv[3], Buffer.from(process.argv[5], 'base64'), { key: process.argv[4] });
        console.log(String(id));
        db.close();
      `
      const childId = childRun(child, [dbPath, VERSION, H1, KEY, RAW.toString('base64')])
      assert.equal(Number(childId), id)
    } finally {
      reopened.close()
    }
  })

  await t.test('aynı özet farklı baytları kabul etmez ve önceki kanıtı korur', async () => {
    const dbPath = join(tempDir, 'different-bytes.sqlite')
    const proof = sharedProof(dbPath, VERSION, replay, 1024)
    try {
      const id = await proof.check(H1, RAW, { key: KEY })
      const different = Buffer.from(RAW)
      different[3] ^= 1
      await assert.rejects(proof.check(H1, different, { key: KEY }), /aynı özet farklı RGBA/)
      assert.equal(await proof.check(H1, RAW, { key: KEY }), id)
      assert.deepEqual(proof.stats, { new: 1, reused: 1, repainted: 0 })
    } finally {
      proof.close()
    }
  })

  await t.test('katalog sürümü farklıysa yeni süreç reddeder', async () => {
    const dbPath = join(tempDir, 'version.sqlite')
    const proof = sharedProof(dbPath, VERSION, replay, 1024)
    try {
      await proof.check(H1, RAW, { key: KEY })
    } finally {
      proof.close()
    }
    const scriptUrl = pathToFileURL(join(testDir, 'canli-piksel-kanit.mjs')).href
    const child = `
      import { sharedProof } from ${JSON.stringify(scriptUrl)};
      sharedProof(process.argv[1], process.argv[2], () => Buffer.from(''), 1024);
    `
    assert.throws(
      () => childRun(child, [dbPath, 'sentetik-sürüm-2']),
      (error) => /Kanıt kataloğu sürümü farklı/.test(String(error.stderr)),
    )
  })

  t.after(() => {
    a?.close()
    b?.close()
  })
})

test('bütçe dışına atılan kanıt yeniden çizilir ve karşılaştırılır', async (t) => {
  const tempDir = await temporaryDirectory(t)
  const dbPath = join(tempDir, 'eviction.sqlite')
  const rawA = randomBytes(256)
  const rawB = randomBytes(256)
  const compressedA = zstdCompressSync(rawA).length
  const compressedB = zstdCompressSync(rawB).length
  const maximum = Math.max(compressedA, compressedB) + 1
  assert.ok(compressedA <= maximum && compressedB <= maximum)
  assert.ok(compressedA + compressedB > maximum)

  const recipes = new Map([['a', rawA], ['b', rawB]])
  const calls = []
  const replay = ({ key }) => {
    calls.push(key)
    return Buffer.from(recipes.get(key) ?? [])
  }
  const proof = sharedProof(dbPath, VERSION, replay, maximum)
  try {
    const idA = await proof.check(H1, rawA, { key: 'a' })
    await proof.check(H2, rawB, { key: 'b' })
    assert.equal(proof.stats.new, 2)

    assert.equal(await proof.check(H1, rawA, { key: 'a' }), idA)
    assert.deepEqual(calls, ['a'])
    assert.equal(proof.stats.reused, 1)
    assert.equal(proof.stats.repainted, 1)
  } finally {
    proof.close()
  }
})

test('renderer anahtarı src/index.css ve iç içe avatar CSS değişince değişir', async (t) => {
  const tempDir = await temporaryDirectory(t)
  const scriptNames = ['node', 'surum', 'sahne', 'raster', 'stil', 'daralt', 'matris', 'carpan', 'kanit']
  const nestedCss = 'src/avatar/deep/theme.css'
  async function makeTree(name, edits = {}) {
    const root = join(tempDir, name)
    for (const script of scriptNames) {
      const path = join(root, 'scripts', `canli-piksel-${script}.mjs`)
      await mkdir(dirname(path), { recursive: true })
      await writeFile(path, `// synthetic ${script}\n`)
    }
    for (const path of ['src/index.css', nestedCss]) {
      const full = join(root, path)
      await mkdir(dirname(full), { recursive: true })
      await writeFile(full, edits[path] ?? `/* synthetic ${path} */\n`)
    }
    return root
  }

  const baselineRoot = await makeTree('baseline')
  const indexRoot = await makeTree('index-css-edited', { 'src/index.css': '/* changed main css */\n' })
  const avatarRoot = await makeTree('avatar-css-edited', { [nestedCss]: '/* changed nested css */\n' })
  const baseline = await rendererVersion(baselineRoot, 'entry', 'canvas-v1')
  assert.notEqual(await rendererVersion(indexRoot, 'entry', 'canvas-v1'), baseline)
  assert.notEqual(await rendererVersion(avatarRoot, 'entry', 'canvas-v1'), baseline)
})
