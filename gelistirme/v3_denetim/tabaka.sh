#!/bin/bash
# PORT=5213 ./tabaka.sh 'g=G8&p=0' out.jpg
# Izgara iki satırlık dilimlerle kaydedilir: out.jpg, out_1.jpg, ...
set -euo pipefail

if [[ $# != 2 ]]; then
  echo "Kullanım: PORT=5213 $0 '<hash sorgusu>' <out.jpg>" >&2
  exit 2
fi

script_dir=$(cd -- "$(dirname -- "$0")" && pwd)
node --input-type=module - "${PORT:-5209}" "${W:-1300}" "$1" "$2" "$script_dir/olc.mjs" <<'NODE'
import { writeFileSync } from 'node:fs'
import { extname } from 'node:path'
import { pathToFileURL } from 'node:url'
import { setTimeout as sleep } from 'node:timers/promises'

const [port, width, query, output, browserScript] = process.argv.slice(2)
const { withChrome } = await import(pathToFileURL(browserScript))
const params = new URLSearchParams(query)
params.set('z', '240')
const url = `http://localhost:${port}/#/denetim?${params}`
const w = Number(width)
if (!Number.isSafeInteger(w) || w < 280 || w > 1600) throw new Error('W 280 ile 1600 arasında olmalı')
await withChrome({ url, w, h: 1000, dpr: 2, flags: ['--disable-gpu'] }, async ({ ev, send }) => {
  const waitFor = async (expression) => {
    const deadline = Date.now() + 30000
    for (;;) {
      const value = await ev(expression)
      if (value) return value
      if (Date.now() > deadline) throw new Error(`Izgara hazır değil: ${expression}`)
      await sleep(100)
    }
  }
  const cells = await waitFor(`(() => {
    const tiles = [...document.querySelectorAll('.dn-cell')]
    if (!tiles.length) return null
    const firstTop = tiles[0].offsetTop
    const columns = tiles.filter((cell) => cell.offsetTop === firstTop).length
    return { count: tiles.length, columns }
  })()`)
  const perShot = cells.columns * 2
  const suffix = extname(output) || '.jpg'
  const base = extname(output) ? output.slice(0, -suffix.length) : output
  for (let start = 0; start < cells.count; start += perShot) {
    const end = Math.min(start + perShot, cells.count)
    await ev(`document.querySelectorAll('.dn-cell')[${start}].scrollIntoView({ block: 'start' })`)
    const clip = await waitFor(`(() => {
      const visible = [...document.querySelectorAll('.dn-cell')].slice(${start}, ${end})
      if (!visible.every((cell) => {
        const kid = cell.querySelector('img.av-kid, img.dn-raw, .av-v2 img, .av-illustration img')
        return kid && kid.complete && kid.naturalWidth
      })) return null
      const bounds = visible.map((cell) => cell.getBoundingClientRect())
      const top = Math.floor(bounds[0].top + scrollY)
      const bottom = Math.ceil(Math.max(...bounds.map(({ bottom }) => bottom)) + scrollY)
      return { x: 0, y: top, width: document.documentElement.clientWidth, height: bottom - top, scale: 1 }
    })()`)
    const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 88, clip, captureBeyondViewport: true })
    const path = start ? base + '_' + start / perShot + suffix : base + suffix
    writeFileSync(path, Buffer.from(shot.data, 'base64'))
    console.log(`${start + 1}–${end}: ${path}`)
  }
})
NODE
