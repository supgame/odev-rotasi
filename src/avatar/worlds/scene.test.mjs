import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

test('bütün katalog arka planları durağan ve etkileşimli katmanları üretir', async () => {
  const server = await createServer({
    base: '/preview/',
    server: { middlewareMode: true, ws: false, watch: null },
  })

  try {
    const [{ BG }, { Scene }, css] = await Promise.all([
      server.ssrLoadModule('/src/avatar/bg.ts'),
      server.ssrLoadModule('/src/avatar/worlds/Scene.tsx'),
      readFile(new URL('./scene.css', import.meta.url), 'utf8'),
    ])
    const render = (props) => renderToStaticMarkup(createElement(Scene, props))
    const { Starter } = await server.ssrLoadModule('/src/avatar/worlds/Starter.tsx')
    const { SurpriseButton } = await server.ssrLoadModule('/src/avatar/motion/SurpriseButton.tsx')
    const tap = background => renderToStaticMarkup(createElement(SurpriseButton, { background, onPlay() {} }))
    const starter = (kite) => renderToStaticMarkup(createElement(Starter, { active: true, pulse: 2, kite }))
    assert.match(starter(false), /av-starter-flight/)
    assert.match(starter(false), /M72 69Q96/)
    assert.doesNotMatch(starter(true), /av-starter-flight|M72 69Q96|world-orbit/)
    assert.match(starter(true), /av-world__reaction/)
    assert.match(tap(), /Gökyüzünü süsle/)
    assert.match(tap('bg_constructor'), /Gökyüzünü süsle/)
    assert.equal(starter(true).match(/class="av-world__motion"/g)?.length, 2)
    const catalog = Object.keys(BG).filter((id) => id !== 'none')
    const painted = ['space', 'under', 'forest', 'snow', 'sunset', 'sea', 'sky', 'lava', 'night', 'autumn']
    assert.equal(catalog.length, 20)
    assert.equal(render({ active: true }), '')
    assert.equal(render({ id: 'none', active: false }), '')
    assert.equal(render({ id: 'bg_unknown', active: true }), '')
    assert.equal(render({ id: 'bg_constructor', active: true }), '')

    const allReactions = new Set()
    const actions = new Set()
    for (const id of catalog) {
      const button = tap(id)
      assert.doesNotMatch(button, /Gökyüzünü süsle|Hareketi|Durdur|Başlat/i, id)
      actions.add(button)
      const world = id.slice(3)
      const still = render({ id, active: false })
      const reacting = render({ id, active: true, pulse: 1 })
      assert.match(still, /aria-hidden="true"/, id)
      assert.match(still, /data-active="false"/, id)
      assert.match(still, /class="av-world__motion"/, id)
      assert.doesNotMatch(still, /class="av-world__reaction"/, id)
      assert.match(reacting, /data-active="true"/, id)
      assert.equal(reacting.match(/class="av-world__reaction"/g)?.length, 1, id)
      assert.equal(render({ id, active: true, pulse: 999 }).match(/class="av-world__reaction"/g)?.length, 1, id)

      if (painted.includes(world)) {
        assert.match(still, new RegExp(`<img[^>]*src="/preview/av/worlds/${world}\\.webp"`), id)
        assert.match(still, /loading="lazy"/, id)
      } else {
        assert.doesNotMatch(still, /<img/, id)
        assert.match(still, /<linearGradient /, id)
      }

      for (const [, motion] of reacting.matchAll(/--world-(?:motion|reaction):(world-[\w-]+)/g)) {
        assert.ok(css.includes(`@keyframes ${motion} {`), `${id} için ${motion}`)
      }
      allReactions.add(reacting.split('class="av-world__reaction"')[1])
    }
    assert.equal(allReactions.size, catalog.length)
    assert.equal(actions.size, catalog.length)

    const twoPatterns = renderToStaticMarkup(createElement('div', null,
      createElement(Scene, { id: 'bg_polka', active: false }),
      createElement(Scene, { id: 'bg_checker', active: false }),
    ))
    const ids = [...twoPatterns.matchAll(/\bid="([^"]+)"/g)].map(([, id]) => id)
    assert.equal(ids.length, 4)
    assert.equal(new Set(ids).size, ids.length)
    for (const id of ids) assert.ok(twoPatterns.includes(`url(#${id})`), id)
  } finally {
    await server.close()
  }
})
