import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { gzipSync } from 'node:zlib'
import { mapSource } from './canli-bolge-pafta-kaynak.mjs'

function vector(...ids) {
  const buffer = Buffer.alloc(4 * ids.length)
  ids.forEach((id, i) => buffer.writeUInt32LE(id, i * 4))
  return buffer.toString('base64')
}

test('temsilci doğru kalsa bile başka bir tepki için hatalı kanal ve yarım üçlü reddedilir', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'bolge-kanali-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const member = { pose: 'pose_side', clothes: 'clothes_hoodie', pet: 'pet_cat', held: 'held_camera' }
  const eq = { ...member, hair: 'hair_short', hat: 'hat_propeller' }
  const inventory = ['hat', 'cloth', 'tap'].map((kind, i) => ({ id: i + 1, kind, eq, descriptor: '[]' }))
  const options = { summary: { groups: 3, counter: { scenes: 1, positions: 1, branches: 3 } },
    inventory, check() {} }
  async function verify(ids, selected = inventory) {
    const row = {
      scenes: 1, branches: 3, order: ['phase', 'single/split', 'hat/cloth/tap'],
      layout: [], actors: [[member]], hairs: [eq.hair], hats: [eq.hat],
      states: vector(0), vectors: [{ offsets: vector(0), ids: vector(1, 2, 3, 1, 2, 3, ...ids) }],
    }
    await writeFile(join(directory, 'matris.ndjson.gz'), gzipSync(JSON.stringify(row) + '\n'))
    return mapSource(directory, selected, options)
  }
  await verify([1, 2, 3])
  assert.deepEqual(inventory[2].matrix.slots, [2, 5, 8])
  assert.equal(inventory[2].matrix.channels, 3)
  await assert.rejects(verify([3, 2, 1]), /yanlış çizim kanalına/)
  await assert.rejects(verify([3, 2, 1], inventory.slice(1, 2)), /yanlış çizim kanalına/)
  await assert.rejects(verify([1, 2]), /Son çizim kanalı eksik/)
  await assert.rejects(verify([]), /Tepki dallarının sayısı/)
})
