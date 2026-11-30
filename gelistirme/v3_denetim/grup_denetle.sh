#!/bin/bash
# PORT=5213 ./grup_denetle.sh <grup> <out.json>
set -euo pipefail

if [[ $# != 2 ]]; then
  echo "Kullanım: PORT=5213 $0 <grup> <out.json>" >&2
  exit 2
fi

script_dir=$(cd -- "$(dirname -- "$0")" && pwd)
node --input-type=module - "${PORT:-5207}" "$1" "$2" "$script_dir/olc.mjs" <<'NODE'
import { spawnSync } from 'node:child_process'
import { readFileSync, renameSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'

const [port, group, path, browserScript] = process.argv.slice(2)
const output = resolve(path)
const pending = output + '.tmp-' + process.pid
const config = {
  url: `http://localhost:${port}/#/denetim?g=${encodeURIComponent(group)}&batch=1`,
  w: 1200, h: 900, flags: [],
  steps: [
    { until: '!!window.__denetim' },
    { js: `window.__denetim.run(${JSON.stringify(group)})`, save: pending },
  ],
}
const start = performance.now()
try {
  const run = spawnSync(process.execPath, [browserScript, JSON.stringify(config)], { encoding: 'utf8' })
  if (run.error || run.status !== 0) throw run.error ?? new Error(run.stderr || run.stdout)
  const results = JSON.parse(readFileSync(pending, 'utf8'))
  const byKind = {}
  let flagged = 0
  for (const { findings } of results) {
    if (findings.length) flagged++
    for (const kind of new Set(findings.map(({ kind }) => kind))) byKind[kind] = (byKind[kind] ?? 0) + 1
  }
  renameSync(pending, output)
  console.log(JSON.stringify({ group, total: results.length, flagged, byKind, seconds: Math.round((performance.now() - start) / 1000) }))
  if (byKind.hata) process.exitCode = 1
} finally {
  rmSync(pending, { force: true })
}
NODE
