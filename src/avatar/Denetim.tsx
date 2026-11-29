// #/denetim: şekli etkileyen bütün birleşimleri gruplar halinde çizer, otomatik kontrollerle şüphelileri işaretler.
// Adres: #/denetim?g=G1&f=1&p=0  (g grup, f=1 yalnız şüpheliler, p sayfa). Başsız tarayıcı: window.__denetim.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Avatar, sceneParts } from './Avatar'
import { compose } from './render'
import { BASE, GROUPS, SCENES, check, checkMask, maskJobs, type Combo, type Result } from './audit'
import './denetim.css'

const PAGE = 120
const SC = new Map(SCENES.map((s) => [s.id, s]))
const results = new Map<string, Result>()

async function runGroup(id: string, onStep?: (done: number, total: number) => void) {
  if (id === 'G7') {
    const jobs = maskJobs()
    for (let i = 0; i < jobs.length; i++) { const r = await checkMask(jobs[i]); results.set('G7|' + r.key, r); onStep?.(i + 1, jobs.length) }
    return [...results.values()].filter((r) => r.group === 'G7')
  }
  const g = GROUPS.find((x) => x.id === id)!
  const cs = g.combos()
  for (let i = 0; i < cs.length; i++) {
    const r = await check(cs[i], id).catch((e) => ({ key: cs[i].key, group: id, label: cs[i].label, scene: cs[i].scene, mode: 'hata', eq: cs[i].eq, findings: [{ kind: 'hata', value: 1, note: String(e) }] }))
    results.set(id + '|' + r.key, r)
    if (i % 8 === 7) { onStep?.(i + 1, cs.length); await new Promise((ok) => setTimeout(ok)) }
  }
  onStep?.(cs.length, cs.length)
  return cs.map((c) => results.get(id + '|' + c.key)!)
}
declare global { interface Window { __denetim?: unknown } }
window.__denetim = {
  groups: [...GROUPS.map((g) => ({ id: g.id, name: g.name, axes: g.axes, count: g.combos().length })), { id: 'G7', name: 'Maskeler × renkler', axes: 'her maske × yuvanın bütün renkleri', count: maskJobs().length }],
  run: (id: string) => runGroup(id),
  results: () => [...results.values()],
}

function params() {
  const q = new URLSearchParams(location.hash.split('?')[1] ?? '')
  return { g: q.get('g') ?? 'G1', f: q.get('f') === '1', p: Number(q.get('p') ?? 0), k: q.get('k') ?? '', v: q.get('v') ?? '', z: Number(q.get('z') ?? 190) }
}
function go(next: Partial<ReturnType<typeof params>>) {
  const cur = { ...params(), ...next }
  location.hash = `#/denetim?g=${cur.g}&f=${cur.f ? 1 : 0}&p=${cur.p}${cur.k ? `&k=${encodeURIComponent(cur.k)}` : ''}${cur.v ? `&v=${cur.v}` : ''}${cur.z !== 190 ? `&z=${cur.z}` : ''}`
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
    <div className={`dn-cell${bad ? ' dn-bad' : r ? ' dn-ok' : ''}`} data-key={c.key} style={{ ['--z' as string]: z + 'px' }}>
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
  const eq = { ...BASE, ...JSON.parse(q.get('eq') ?? '{}'), pose: s.pose }
  return <div className="dn-tek" style={{ padding: 16 }}><Avatar animal={s.animal} equipped={eq} seed="denetim" size={Number(q.get('z') ?? 240)} pet={s.pet} interactive /></div>
}

export function Denetim() {
  return location.hash.includes('tek=') ? <Tek key={location.hash} /> : <Grid />
}

function Grid() {
  const [q, setQ] = useState(params())
  const [, bump] = useState(0)
  const [progress, setProgress] = useState('')
  useEffect(() => { if (new URLSearchParams(location.hash.split('?')[1] ?? '').get('run') === '1') run() // eslint-disable-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    const f = () => setQ(params())
    addEventListener('hashchange', f)
    return () => removeEventListener('hashchange', f)
  }, [])
  const group = GROUPS.find((g) => g.id === q.g)
  const combos = useMemo(() => group?.combos() ?? [], [group])
  const shown = combos.filter((c) => (!q.f || results.get(q.g + '|' + c.key)?.findings.length) && (!q.k || q.k.split('+').every((w) => c.label.includes(w))))
  const page = shown.slice(q.p * PAGE, (q.p + 1) * PAGE)
  const run = async () => {
    await runGroup(q.g, (d, t) => setProgress(`${d}/${t}`))
    setProgress('bitti')
    bump((x) => x + 1)
  }
  const summary = (id: string) => {
    const rs = [...results.values()].filter((r) => r.group === id)
    return rs.length ? `${rs.length - rs.filter((r) => r.findings.length).length} temiz · ${rs.filter((r) => r.findings.length).length} şüpheli` : 'denetlenmedi'
  }
  const masks = q.g === 'G7' ? [...results.values()].filter((r) => r.group === 'G7') : []
  return (
    <div className="page wide denetim">
      <h1>Avatar denetimi</h1>
      <p className="muted">Şekli değiştiren eksenler eksiksiz; renkler G7'de her maskede bir kez. Kırmızı kenar = otomatik kontrol şüpheli buldu.</p>
      <nav className="dn-groups">
        {[...GROUPS, { id: 'G7', name: 'Maskeler × renkler', axes: 'her maske × bütün renkler', combos: () => [] }].map((g) => (
          <button key={g.id} type="button" className={g.id === q.g ? 'on' : ''} onClick={() => go({ g: g.id, p: 0 })}>
            <b>{g.id}</b> {g.name}<small>{g.axes} · {g.id === 'G7' ? maskJobs().length + ' maske' : g.combos().length + ' birleşim'} · {summary(g.id)}</small>
          </button>
        ))}
      </nav>
      <div className="dn-bar">
        <button type="button" onClick={run}>Bu grubu denetle</button>
        <label><input type="checkbox" checked={q.v === 'ham'} onChange={(e) => go({ v: e.target.checked ? 'ham' : '' })} /> çerçevesiz ham çizim</label>
        <label><input type="checkbox" checked={q.f} onChange={(e) => go({ f: e.target.checked, p: 0 })} /> yalnız şüpheliler</label>
        <span>{progress}</span>
        {q.g !== 'G7' && <span>{shown.length} gösteriliyor · sayfa {q.p + 1}/{Math.max(1, Math.ceil(shown.length / PAGE))}</span>}
        {q.p > 0 && <button type="button" onClick={() => go({ p: q.p - 1 })}>‹</button>}
        {(q.p + 1) * PAGE < shown.length && <button type="button" onClick={() => go({ p: q.p + 1 })}>›</button>}
      </div>
      {q.g === 'G7' ? (
        <table className="dn-table"><tbody>
          {masks.map((r) => <tr key={r.key} className={r.findings.length ? 'dn-bad' : ''}><td>{r.label}</td><td>{r.findings.map((f) => `${f.kind}: ${f.note}`).join(' · ') || 'temiz'}</td></tr>)}
        </tbody></table>
      ) : (
        <div className="dn-grid" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${q.z + 10}px, 1fr))` }}>{page.map((c) => <Cell key={c.key} c={c} r={results.get(q.g + '|' + c.key)} raw={q.v === 'ham'} z={q.z} />)}</div>
      )}
    </div>
  )
}
