// #/denetim: şekli etkileyen bütün birleşimleri gruplar halinde çizer, otomatik kontrollerle şüphelileri işaretler.
// Adres: #/denetim?g=G1&f=1&p=0  (g grup, f=1 yalnız şüpheliler, p sayfa). Başsız tarayıcı: window.__denetim.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Avatar, sceneParts } from './Avatar'
import { compose } from './render'
import { BASE, GROUPS, KINDS, SCENES, check, checkMask, makeCombo, maskJobs, summarize, type Combo, type Result } from './audit'
import type { Equipped } from '../data/types'
import { ITEMS } from './catalog'
import './denetim.css'

const PAGE = 120
const groupCounts = new Map(GROUPS.map((g) => [g.id, g.count ?? g.combos().length]))
const jobs = maskJobs()
const SC = new Map(SCENES.map((s) => [s.id, s]))
const slots = new Map(ITEMS.map(({ id, slot }) => [id, slot]))
const results = new Map<string, Result>()
const batch = new URLSearchParams(location.hash.split('?')[1]).get('batch') === '1'

interface AuditRange { start: number; end: number }

async function runGroup(id: string, onStep?: (done: number, total: number) => void, range?: AuditRange) {
  const collect = (r: Result) => {
    if (!batch) results.set(id + '|' + r.key, r)
    return r
  }
  const found: Result[] = []
  if (id === 'G7') {
    const selected = range ? jobs.slice(range.start, range.end) : jobs
    for (const [i, job] of selected.entries()) {
      const r = await checkMask(job).catch((error): Result => ({
        key: job.key, group: id, label: job.label, scene: 'portre', mode: 'hata', eq: {},
        findings: [{ kind: 'hata', value: 1, note: String(error) }],
      }))
      found.push(collect(r))
      onStep?.(i + 1, selected.length)
    }
    return found
  }
  const g = GROUPS.find((x) => x.id === id)
  if (!g) throw new Error(`Bilinmeyen denetim grubu: ${id}`)
  const combos = g.combos()
  const cs = range ? combos.slice(range.start, range.end) : combos
  for (let i = 0; i < cs.length; i++) {
    const r = await check(cs[i], id).catch((e) => ({ key: cs[i].key, group: id, label: cs[i].label, scene: cs[i].scene, mode: 'hata', eq: cs[i].eq, findings: [{ kind: 'hata', value: 1, note: String(e) }] }))
    found.push(collect(r))
    if (i % 8 === 7) { onStep?.(i + 1, cs.length); await new Promise((ok) => setTimeout(ok)) }
  }
  onStep?.(cs.length, cs.length)
  return found
}
export interface ProbeInput { group?: string; scene?: string; eq?: Partial<Equipped>; label?: string; maskKey?: string }
declare global { interface Window { __denetim?: { groups: unknown[]; run: (id: string, range?: AuditRange) => Promise<Result[]>; results: () => Result[]; probe: (items: ProbeInput[]) => Promise<Result[]> } } }
async function probe(items: ProbeInput[]) {
  const found: Result[] = []
  for (const [i, item] of items.entries()) {
    const label = item.label ?? `probe ${i + 1}`
    const group = item.group ?? 'PROBE'
    let result: Result
    try {
      if (group === 'G7') {
        const job = jobs.find((candidate) => candidate.key === item.maskKey || candidate.label === item.maskKey || candidate.label === label)
        if (!job) throw new Error(`G7 mask not found: ${item.maskKey ?? label}`)
        result = await checkMask(job)
      } else {
        if (!item.scene || !SC.has(item.scene)) throw new Error(`Bilinmeyen sahne: ${item.scene ?? label}`)
        for (const [slot, id] of Object.entries(item.eq ?? {})) {
          if (id && slots.get(id) !== slot) throw new Error(`Bilinmeyen katalog değeri: ${slot}=${id}`)
        }
        const combo = makeCombo(item.scene, { ...BASE, ...item.eq }, label)
        result = await check(combo, group)
      }
    } catch (error) {
      result = { key: `probe|${i}|${label}`, group, label, scene: item.scene ?? 'portre', mode: 'hata', eq: { ...BASE, ...item.eq }, findings: [{ kind: 'hata', value: 1, note: String(error) }], m: {} }
    }
    found.push(result)
  }
  return found
}
window.__denetim = {
  groups: [...GROUPS.map((g) => ({ id: g.id, name: g.name, axes: g.axes, count: groupCounts.get(g.id) ?? 0 })), { id: 'G7', name: 'Maskeler × renkler', axes: 'her maske × yuvanın bütün renkleri', count: jobs.length }],
  run: (id: string, range?: AuditRange) => runGroup(id, undefined, range),
  results: () => [...results.values()],
  probe,
}

function params() {
  const q = new URLSearchParams(location.hash.split('?')[1] ?? '')
  return { g: q.get('g') ?? 'G1', f: q.get('f') === '1', p: Number(q.get('p') ?? 0), k: q.get('k') ?? '', x: q.get('x') ?? '', v: q.get('v') ?? '', z: Number(q.get('z') ?? 190) }
}
function go(next: Partial<ReturnType<typeof params>>) {
  const cur = { ...params(), ...next }
  location.hash = `#/denetim?g=${cur.g}&f=${cur.f ? 1 : 0}&p=${cur.p}${cur.k ? `&k=${encodeURIComponent(cur.k)}` : ''}${cur.x ? `&x=${encodeURIComponent(cur.x)}` : ''}${cur.v ? `&v=${cur.v}` : ''}${cur.z !== 190 ? `&z=${cur.z}` : ''}`
}

/** Görünür olunca çizer: binlerce avatar aynı anda kurulmasın. */
function Lazy({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [on, setOn] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { setOn(true); io.disconnect() } }, { rootMargin: '300px' })
    io.observe(el)
    return () => io.disconnect()
  }, [])
  return <div ref={ref} className="dn-slot">{on ? children : null}</div>
}

/** Çerçevesiz ham birleşim: daire çerçevenin sakladığı taşmalar da görünsün. */
function Raw({ c }: { c: Combo }) {
  const s = SC.get(c.scene)!
  const [uri, setUri] = useState<string>()
  useEffect(() => { compose(sceneParts(s.animal, c.eq, 'denetim', null, s.pet).kid, 256).then(setUri).catch(() => {}) }, [c, s])
  return uri ? <img className="dn-raw" src={uri} alt="" /> : null
}

function Cell({ c, r, raw, z }: { c: Combo; r?: Result; raw: boolean; z: number }) {
  const s = SC.get(c.scene)!
  const bad = !!r?.findings.length
  return (
    <div className={`dn-cell${bad ? ' dn-bad' : ''}`} data-key={c.key} style={{ ['--z' as string]: z + 'px' }}>
      <Lazy>{raw ? <Raw c={c} /> : <Avatar animal={s.animal} equipped={c.eq} seed="denetim" size={z} pet={s.pet} alive={false} />}</Lazy>
      <span className="dn-label">{c.label}</span>
      {r && <span className="dn-mode">{r.mode}</span>}
      {r?.findings.map((f) => <span key={f.kind + f.note} className="dn-flag" title={f.note}>{f.kind} {f.value}</span>)}
    </div>
  )
}

/** Tek kombin, gerçek boyutta: #/denetim?tek=kucak-tavsan&z=240&eq={"hair":...} (gözle bakmak için). */
function Tek() {
  const q = new URLSearchParams(location.hash.split('?')[1] ?? '')
  const s = SC.get(q.get('tek')!) ?? SCENES[0]
  const eq = { ...BASE, ...JSON.parse(q.get('eq') ?? '{}'), pose: s.pose, pet: s.pet ? 'pet_' + s.animal : undefined }
  return <div className="dn-tek" style={{ padding: 16 }}><Avatar animal={s.animal} equipped={eq} seed="denetim" size={Number(q.get('z') ?? 240)} pet={s.pet} interactive /></div>
}

export function Denetim() {
  const query = new URLSearchParams(location.hash.split('?')[1])
  if (query.get('batch') === '1') return null
  return query.has('tek') ? <Tek key={location.hash} /> : <Grid />
}

function Grid() {
  const [q, setQ] = useState(params())
  const [snapshot, setSnapshot] = useState(() => new Map(results))
  const [progress, setProgress] = useState('')
  const [running, setRunning] = useState(false)
  useEffect(() => {
    const f = () => setQ(params())
    addEventListener('hashchange', f)
    return () => removeEventListener('hashchange', f)
  }, [])
  const group = GROUPS.find((g) => g.id === q.g)
  const combos = useMemo(() => group?.combos() ?? [], [group])
  const shown = useMemo(() => combos.filter((c) => {
    const r = snapshot.get(q.g + '|' + c.key)
    return (!q.f || r?.findings.length) && (!q.x || r?.findings.some((finding) => finding.kind === q.x)) && (!q.k || q.k.split('+').every((w) => c.label.includes(w)))
  }), [combos, q.g, q.f, q.x, q.k, snapshot])
  const page = shown.slice(q.p * PAGE, (q.p + 1) * PAGE)
  const run = useCallback(async () => {
    setRunning(true)
    try {
      await runGroup(q.g, (d, t) => setProgress(`${d}/${t}`))
      setProgress('Tarama bitti')
    } catch (error) {
      setProgress(String(error))
    } finally {
      setRunning(false)
      setSnapshot(new Map(results))
    }
  }, [q.g])
  useEffect(() => {
    if (new URLSearchParams(location.hash.split('?')[1] ?? '').get('run') !== '1') return
    const timer = setTimeout(() => void run(), 0)
    return () => clearTimeout(timer)
  }, [run])
  const allSummary = useMemo(() => {
    const byGroup = new Map<string, Result[]>()
    for (const r of snapshot.values()) {
      if (!byGroup.has(r.group)) byGroup.set(r.group, [])
      byGroup.get(r.group)!.push(r)
    }
    return [...GROUPS.map((g) => [g.id, g.name] as const), ['G7', 'Maskeler × renkler'] as const]
      .map(([id, name]) => ({ id, name, ...summarize(byGroup.get(id) ?? []) }))
  }, [snapshot])
  const summary = (id: string) => {
    const row = allSummary.find((item) => item.id === id)
    return row?.total ? `${row.total - row.flagged} bulgusuz · ${row.flagged} şüpheli` : 'denetlenmedi'
  }
  const masks = q.g === 'G7' ? [...snapshot.values()].filter((r) => r.group === 'G7' && (!q.f || r.findings.length) && (!q.x || r.findings.some((finding) => finding.kind === q.x))) : []
  return (
    <div className="page wide denetim">
      <h1>Avatar denetimi</h1>
      <p className="muted">Otomatik tarama olası kusurları işaretler. Görsel onay için kombinleri inceleyin. Kırmızı kenar şüpheli birleşimi gösterir.</p>
      <nav className="dn-groups">
        {[...GROUPS, { id: 'G7', name: 'Maskeler × renkler', axes: 'her maske × bütün renkler', combos: () => [] }].map((g) => (
          <button key={g.id} type="button" className={g.id === q.g ? 'on' : ''} onClick={() => go({ g: g.id, p: 0, x: '' })}>
            <b>{g.id}</b> {g.name}<small>{g.axes} · {g.id === 'G7' ? jobs.length + ' maske' : groupCounts.get(g.id) + ' birleşim'} · {summary(g.id)}</small>
          </button>
        ))}
      </nav>
      <details className="dn-summary" open>
        <summary>Otomatik denetim dökümü · şüpheli sonuçlar</summary>
        <div className="dn-summary-scroll"><table className="dn-table"><thead><tr><th>Grup</th><th>Taranan</th><th>Şüpheli</th>{Object.keys(KINDS).map((kind) => <th key={kind} title={KINDS[kind]}>{kind}</th>)}</tr></thead>
          <tbody>{allSummary.map((row) => <tr key={row.id}><th>{row.id} · {row.name}</th><td>{row.total}</td><td>{row.flagged}</td>{Object.keys(KINDS).map((kind) => <td key={kind}>{row.by[kind] ?? 0}</td>)}</tr>)}</tbody>
        </table></div>
      </details>
      <div className="dn-bar">
        <button type="button" onClick={run} disabled={running}>Bu grubu denetle</button>
        <label><input type="checkbox" checked={q.v === 'ham'} onChange={(e) => go({ v: e.target.checked ? 'ham' : '' })} /> çerçevesiz ham çizim</label>
        <label><input type="checkbox" checked={q.f} onChange={(e) => go({ f: e.target.checked, p: 0 })} /> yalnız şüpheliler</label>
        <label>Bulgu sınıfı <select value={q.x} onChange={(e) => go({ x: e.target.value, f: e.target.value ? true : q.f, p: 0 })}><option value="">tümü</option>{Object.keys(KINDS).map((kind) => <option key={kind} value={kind}>{kind}</option>)}</select></label>
        <span>{progress}</span>
        {q.g !== 'G7' && <span>{shown.length} gösteriliyor · sayfa {q.p + 1}/{Math.max(1, Math.ceil(shown.length / PAGE))}</span>}
        {q.p > 0 && <button type="button" onClick={() => go({ p: q.p - 1 })}>‹</button>}
        {(q.p + 1) * PAGE < shown.length && <button type="button" onClick={() => go({ p: q.p + 1 })}>›</button>}
      </div>
      {q.g === 'G7' ? (
        <table className="dn-table"><tbody>
          {masks.map((r) => <tr key={r.key} className={r.findings.length ? 'dn-bad' : ''}><td>{r.label}</td><td>{r.findings.map((f) => `${f.kind}: ${f.note}`).join(' · ') || 'Bulgu yok'}</td></tr>)}
        </tbody></table>
      ) : (
        <div className="dn-grid" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${q.z + 10}px, 1fr))` }}>{page.map((c) => <Cell key={c.key} c={c} r={snapshot.get(q.g + '|' + c.key)} raw={q.v === 'ham'} z={q.z} />)}</div>
      )}
    </div>
  )
}
