#!/bin/bash
# PORT=5213 ./grup_denetle.sh <grup> <out.json>
# PORT=5213 ./grup_denetle.sh ALL <çıktı-dizini>
set -euo pipefail

if [[ $# != 2 ]]; then
  echo "Kullanım: PORT=5213 $0 <grup> <out.json> veya ALL <çıktı-dizini>" >&2
  exit 2
fi

script_dir=$(cd -- "$(dirname -- "$0")" && pwd)
node --input-type=module - "${PORT:-5207}" "$1" "$2" "$script_dir/olc.mjs" <<'NODE'
import { mkdirSync, renameSync, rmSync, openSync, closeSync, writeSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { setTimeout as sleep } from 'node:timers/promises'

const [port, requested, path, browserScript] = process.argv.slice(2)
const { withChrome } = await import(pathToFileURL(browserScript))
const cfg = { url: `http://localhost:${port}/#/denetim?batch=1`, w: 1200, h: 900, flags: ['--disable-gpu'] }
const output = resolve(path)
const chunkSize = 192
const all = requested === 'ALL'
if (all) mkdirSync(output, { recursive: true })

await withChrome(cfg, async ({ ev }) => {
  let groups
  const deadline = Date.now() + 30000
  while (!groups && Date.now() < deadline) {
    groups = await ev('window.__denetim?.groups')
    if (!groups) await sleep(150)
  }
  if (!groups) throw new Error('Denetim sayfası açılmadı')
  const selected = all ? groups : groups.filter(({ id }) => id === requested)
  if (!selected.length) throw new Error(`Bilinmeyen denetim grubu: ${requested}`)

  for (const { id: group, count: total } of selected) {
    const target = all ? join(output, group + '.json') : output
    const pending = target + '.tmp-' + process.pid
    const started = performance.now()
    const keys = new Set()
    const byKind = {}
    let flagged = 0
    try {
      const file = openSync(pending, 'wx')
      try {
        writeSync(file, '[')
        for (let start = 0; start < total; start += chunkSize) {
          const end = Math.min(start + chunkSize, total)
          const results = await ev(`window.__denetim.run(${JSON.stringify(group)}, {start: ${start}, end: ${end}})`)
          if (results.length !== end - start) throw new Error(`${group}: ${start}–${end} aralığında eksik sonuç`)
          for (const result of results) {
            const { key, findings } = result
            if (keys.has(key)) throw new Error(`${group}: yinelenen birleşim: ${key}`)
            writeSync(file, (keys.size ? ',\n' : '\n') + JSON.stringify(result))
            keys.add(key)
            if (findings.length) flagged++
            for (const kind of new Set(findings.map(({ kind }) => kind))) byKind[kind] = (byKind[kind] ?? 0) + 1
          }
          if (end === total || end % (chunkSize * 8) === 0) console.error(`${group}: ${end}/${total}`)
        }
        writeSync(file, '\n]\n')
      } finally {
        closeSync(file)
      }
      renameSync(pending, target)
      console.log(JSON.stringify({ group, total, flagged, byKind, seconds: Math.round((performance.now() - started) / 1000) }))
      if (byKind.hata) process.exitCode = 1
    } finally {
      rmSync(pending, { force: true })
    }
  }
})
NODE
