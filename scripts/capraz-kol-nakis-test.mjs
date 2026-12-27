import assert from 'node:assert/strict'
import test from 'node:test'
import { A, clearAllCache } from './canli-piksel-node.mjs'
import { scene } from './canli-piksel-sahne.mjs'
import { n } from './canli-piksel-raster.mjs'

test('çapraz kolda 23 saç ve 18 giysinin nakşı arkadaş değişince yerinden oynamaz', async () => {
  const hairItems = A.ITEMS.filter(item => item.slot === 'hair')
  assert.equal(hairItems.length, 23)
  assert.equal(Object.keys(A.FABRICS).length, 18)
  for (const clothes of Object.keys(A.FABRICS)) {
    for (const { id: hair } of hairItems) {
      const eq = { clothes, hair, pose: 'pose_goal_yamal' }
      const solo = scene(eq)
      const pair = scene({ ...eq, pet: 'pet_fox' })
      const plain = A.regionKey(solo.content, false, true, n, .945)
      const joined = A.regionKey(pair.content, false, true, n, .98)
      const where = clothes + '/' + hair
      assert.equal(JSON.parse(plain).bottom, .98)
      const { cloth } = await A.getRegions(plain)
      const { anchor } = cloth
      assert.deepEqual(anchor, (await A.getRegions(joined)).cloth.anchor, where)
      if (['clothes_hoodie', 'clothes_cosmos', 'clothes_vest'].includes(clothes)) {
        const top = (cloth.y + (anchor.y - anchor.h / 2) * cloth.h / 190) * 512
        const width = anchor.w * cloth.w / 280 * 512
        assert(top > 448, where + ' baskı bağcık veya yakadan uzak olmalı')
        assert(width > 26, where + ' roket, gezegen veya pusula dar aralıkta küçülmemeli')
      }
    }
    clearAllCache()
  }
})

test('çapraz kolun alt payı başka sahneye veya ürün kartına taşınmaz', () => {
  for (const pose of ['pose_goal_icardi', 'pose_goal_yildiz', 'pose_goal_trossard', 'pose_side', 'pose_goal_yamal']) {
    const frame = scene({ clothes: 'clothes_hoodie', pose, hair: 'hair_short' })
    const bottom = limit => JSON.parse(A.regionKey(frame.content, false, true, n, limit)).bottom
    if (pose !== 'pose_goal_yamal') assert.equal(bottom(.945), .945)
    assert.equal(bottom(1), 1)
  }
})
