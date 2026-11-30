#!/bin/bash
# PORT=5213 [AUDIT_JOBS=3] ./grup_denetle.sh <grup> <out.json>
set -euo pipefail

if [[ $# != 2 ]]; then
  echo "Kullanım: PORT=5213 $0 <grup> <out.json>" >&2
  exit 2
fi

script_dir=$(cd -- "$(dirname -- "$0")" && pwd)
node --input-type=module - "${PORT:-5207}" "$1" "$2" "$script_dir/olc.mjs" <<'NODE'
import { execFile } from 'node:child_process'
import { readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { promisify } from 'node:util'

const [port, group, path, browserScript] = process.argv.slice(2)
const workers = Number(process.env.AUDIT_JOBS ?? (group === 'G8' ? 3 : 1))
if (!Number.isSafeInteger(workers) || workers < 1) throw new Error('AUDIT_JOBS pozitif bir tam sayı olmalı')
const output = resolve(path)
const pending = output + '.tmp-' + process.pid
const planned = `window.__denetim.groups.find(({ id }) => id === ${JSON.stringify(group)})?.count`
const runBrowser = promisify(execFile)
async function scan(worker) {
  const part = pending + '.' + worker
  const config = {
    url: `http://localhost:${port}/#/denetim?g=${encodeURIComponent(group)}&batch=1`,
    w: 1200, h: 900, flags: [],
    steps: [
      { until: '!!window.__denetim' },
      { js: `(async () => {
        const expected = ${planned}
        if (expected === undefined) throw new Error('Bilinmeyen denetim grubu')
        const start = Math.floor(expected * ${worker} / ${workers})
        const end = Math.floor(expected * ${worker + 1} / ${workers})
        const results = await window.__denetim.run(${JSON.stringify(group)}, { start, end })
        if (results.length !== end - start) throw new Error('Eksik grup sonucu')
        return { expected, results }
      })()`, save: part },
    ],
  }
  try {
    await runBrowser(process.execPath, [browserScript, JSON.stringify(config)])
    const data = JSON.parse(readFileSync(part, 'utf8'))
    if (workers > 1) console.error(`${group}: bölüm ${worker + 1}/${workers}, ${data.results.length} birleşim`)
    return data
  } finally {
    rmSync(part, { force: true })
  }
}
const start = performance.now()
try {
  const scans = await Promise.allSettled(Array.from({ length: workers }, (_, i) => scan(i)))
  const parts = scans.map((scan) => {
    if (scan.status === 'rejected') throw scan.reason
    return scan.value
  })
  const results = parts.flatMap(({ results }) => results)
  if (parts.some(({ expected }) => expected !== results.length) || new Set(results.map(({ key }) => key)).size !== results.length) {
    throw new Error('Grup sonucu eksik veya yinelenen birleşim içeriyor')
  }
  const byKind = {}
  let flagged = 0
  for (const { findings } of results) {
    if (findings.length) flagged++
    for (const kind of new Set(findings.map(({ kind }) => kind))) byKind[kind] = (byKind[kind] ?? 0) + 1
  }
  writeFileSync(pending, JSON.stringify(results))
  renameSync(pending, output)
  console.log(JSON.stringify({ group, total: results.length, flagged, byKind, seconds: Math.round((performance.now() - start) / 1000) }))
  if (byKind.hata) process.exitCode = 1
} finally {
  rmSync(pending, { force: true })
}
NODE
