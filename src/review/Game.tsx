import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Avatar } from '../avatar/Avatar'
import type { StudentHome } from '../data/types'
import { ANSWER_KEY, DEMO_MATES, ROUNDS, WARMUP, buildSession, freshOrder, scoreOf, type Plan } from './gameData'
import { saveRound, type RankRow } from './scores'
import './game.css'

type Me = StudentHome['me']
type Phase = 'warm' | 'play' | 'done'

const KITE_COLORS = [
  { body: '#ff6b6b', light: '#ffa3a3', dark: '#c93a4a' },
  { body: '#ffc93c', light: '#ffe58a', dark: '#c98f00' },
  { body: '#38b6ff', light: '#8fd7ff', dark: '#1b78c8' },
] as const

/** Eşit puan eşit sıra (1, 1, 3 …). Önce yüksek puan; eşitlikte öğrencinin kendisi üstte. */
function rankRows<T extends { score: number; mine: boolean }>(rows: T[]): (T & { rank: number })[] {
  const sorted = [...rows].sort((a, b) => b.score - a.score || Number(b.mine) - Number(a.mine))
  return sorted.map((r) => ({ ...r, rank: sorted.findIndex((x) => x.score === r.score) + 1 }))
}

function demoRows(me: Me, myScore: number): RankRow[] {
  const mates = DEMO_MATES.map((m, index) => ({
    rank: 0, score: [6, 4, 4, 2][index], mine: false, display_name: m.name, animal: m.animal, equipped: m.equipped, gender: null, seed: m.seed,
  }))
  const mine: RankRow = { rank: 0, score: myScore, mine: true, display_name: me.display_name, animal: me.animal, equipped: me.equipped, gender: me.gender ?? null, seed: me.id }
  return rankRows<RankRow>([...mates, mine])
}

/** Uçurtma: kendi etiketini taşıyan düğme. Şerit içinde yavaşça salınır; şeritler ayrı olduğu için hiçbiri bir diğerine değmez. */
function KiteField({ labels, disabled, mark, onPick, seed }: {
  labels: string[]
  disabled: boolean
  /** Her yer için: 'ok' doğru yakalandı, 'no' yanlış seçildi, 'show' doğru olan gösteriliyor. */
  mark: (('ok' | 'no' | 'show') | null)[]
  onPick: (slot: number) => void
  seed: number
}) {
  return (
    <div className="ukg-sky">
      <Scenery />
      <ol className="ukg-lanes">
        {labels.map((label, slot) => {
          const c = KITE_COLORS[slot]
          const m = mark[slot]
          return (
            <li className="ukg-lane" key={slot}>
              <div className="ukg-drift" style={{ animationDelay: `${-((seed * 3 + slot * 5) % 11)}s`, animationDuration: `${9 + ((seed + slot * 2) % 4)}s` }}>
                <button
                  type="button"
                  className={`ukg-kite${m ? ` ukg-${m}` : ''}`}
                  disabled={disabled}
                  aria-keyshortcuts={String(slot + 1)}
                  aria-label={`${slot + 1}. uçurtma: ${label}`}
                  onClick={() => onPick(slot)}
                  style={{ ['--k' as string]: c.body, ['--kl' as string]: c.light, ['--kd' as string]: c.dark }}
                >
                  <svg className="ukg-kite-art" viewBox="0 0 200 110" preserveAspectRatio="none" aria-hidden="true">
                    <path d="M100 3 L197 46 L100 107 L3 46Z" fill="var(--k)" stroke="var(--kd)" strokeWidth="3" vectorEffect="non-scaling-stroke" />
                    <path d="M100 3 L197 46 L100 46Z" fill="var(--kl)" opacity=".55" />
                    <path d="M100 107 L3 46 L100 46Z" fill="var(--kd)" opacity=".16" />
                    <path d="M100 3 L100 107 M3 46 L197 46" stroke="var(--kd)" strokeWidth="1.5" opacity=".35" vectorEffect="non-scaling-stroke" fill="none" />
                  </svg>
                  <span className={'ukg-kite-text' + (label.length <= 4 ? ' short' : '')}><span>{label}</span></span>

                </button>
                <svg className="ukg-rig" viewBox="-40 0 120 110" aria-hidden="true">
                  <path className="ukg-tail" d="M0 0 C-12 10 10 18 -2 30 S-12 48 -4 60" fill="none" stroke={c.dark} strokeWidth="2" strokeLinecap="round" />
                  <path d="M-6 14 L2 10 L2 18Z M2 14 L-6 10 L-6 18Z" transform="translate(1 2)" fill={c.body} />
                  <path d="M-6 30 L2 26 L2 34Z M2 30 L-6 26 L-6 34Z" transform="translate(-6 4)" fill={c.light} />
                  <path d="M-6 46 L2 42 L2 50Z M2 46 L-6 42 L-6 50Z" transform="translate(-8 6)" fill={c.body} />
                </svg>
              </div>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

function Scenery() {
  return (
    <svg className="ukg-scene" viewBox="0 0 400 300" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="ukg-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5cc3ff" /><stop offset=".7" stopColor="#bfeaff" /><stop offset="1" stopColor="#fff3cf" />
        </linearGradient>
      </defs>
      <rect width="400" height="300" fill="url(#ukg-sky)" />
      <circle cx="338" cy="48" r="26" fill="#ffe27a" /><circle cx="338" cy="48" r="38" fill="#ffe27a" opacity=".3" />
      <g className="ukg-cloud ukg-c1" fill="#fff"><ellipse cx="70" cy="62" rx="34" ry="12" /><ellipse cx="92" cy="54" rx="22" ry="12" /><ellipse cx="52" cy="56" rx="18" ry="9" /></g>
      <g className="ukg-cloud ukg-c2" fill="#fff" opacity=".85"><ellipse cx="250" cy="120" rx="28" ry="9" /><ellipse cx="268" cy="113" rx="18" ry="9" /></g>
      <path d="M0 238 C60 205 110 215 170 232 C230 248 300 205 400 226 L400 300 L0 300Z" fill="#9adf86" />
      <path d="M0 262 C80 240 150 266 240 252 C310 242 360 250 400 246 L400 300 L0 300Z" fill="#5fc56b" />
      <g fill="#2f8f4e"><rect x="44" y="236" width="5" height="18" fill="#7a4b2a" /><circle cx="46" cy="230" r="15" /><rect x="352" y="238" width="5" height="16" fill="#7a4b2a" /><circle cx="354" cy="232" r="13" /></g>
      <g fill="#ff93c6"><circle cx="110" cy="272" r="3" /><circle cx="130" cy="278" r="3" /><circle cx="300" cy="274" r="3" /></g>
    </svg>
  )
}

export function ReviewGame({ me, assignmentId, token, onExit, week = false }: { week?: boolean; me: Me; assignmentId: string; token: string | null; onExit: () => void }) {
  const grade = me.grade
  const [stage, setPhase] = useState<Phase>('warm')
  const [st, setSt] = useState<{ round: number; picks: number[]; slot: number | null }>({ round: 0, picks: [], slot: null })
  const phase: Phase = stage === 'play' && st.round >= ROUNDS ? 'done' : stage
  useEffect(() => { window.scrollTo(0, 0) }, [phase, st.round])
  const [session, setSession] = useState(0)
  const [plans, setPlans] = useState<Plan[]>(() => buildSession(grade, [], week))
  // Tur durumu tek parçada: ikinci tıklama aynı turu iki kez geçemez.
  const lastIds = useRef<string[]>([])
  const nextBtn = useRef<HTMLButtonElement>(null)

  // Isınma: puan ve süre yok, yalnız hareketi dene.
  const [warm, setWarm] = useState(() => ({ order: freshOrder(WARMUP.answer, null), slot: null as number | null, wrong: 0 }))
  const warmDone = warm.slot !== null && warm.order[warm.slot] === WARMUP.answer

  const pickWarm = useCallback((slot: number) => {
    setWarm((w) => (w.slot !== null && w.order[w.slot] === WARMUP.answer ? w : { ...w, slot, wrong: w.order[slot] === WARMUP.answer ? w.wrong : w.wrong + 1 }))
  }, [])

  const plan = plans[Math.min(st.round, ROUNDS - 1)]
  const answered = st.slot !== null

  const pickRound = useCallback((slot: number) => {
    setSt((s) => (s.slot !== null || s.round >= ROUNDS ? s : { ...s, slot, picks: [...s.picks, plans[s.round].order[slot]] }))
  }, [plans])

  const advance = useCallback((from: number) => {
    setSt((s) => (s.round !== from || s.slot === null ? s : { round: s.round + 1, picks: s.picks, slot: null }))
  }, [])

  useEffect(() => { if (answered) nextBtn.current?.focus({ preventScroll: true }) }, [answered, st.round])

  // Klavye: 1-2-3 ile uçurtma seç.
  useEffect(() => {
    if (phase === 'done') return
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const n = ['1', '2', '3'].indexOf(e.key)
      if (n < 0) return
      if (phase === 'warm') pickWarm(n); else pickRound(n)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [phase, pickWarm, pickRound])

  const start = () => { setPhase('play'); setSt({ round: 0, picks: [], slot: null }) }
  const [priorBest, setPriorBest] = useState(0)
  const replay = () => {
    setPriorBest((best) => Math.max(best, scoreOf(st.picks)))
    lastIds.current = plans.map((p) => p.q.id)
    setPlans(buildSession(grade, lastIds.current, week))
    setSession((n) => n + 1)
    setSt({ round: 0, picks: [], slot: null })
    setPhase('play')
  }

  // ---- Bitiş: sıralama ----
  const score = useMemo(() => scoreOf(st.picks), [st.picks])
  const demo = useMemo(() => (phase === 'done' && !token ? demoRows(me, Math.max(score, priorBest)) : null), [phase, token, me, score, priorBest]) // eslint-disable-line react-hooks/exhaustive-deps
  const [res, setRes] = useState<{ key: string; ok: boolean; rows: RankRow[]; reason?: string } | null>(null)
  const [attempt, setAttempt] = useState(0)
  const netKey = `${session}:${attempt}`
  const net = { state: res?.key !== netKey ? 'saving' : res.ok ? 'ok' : 'error', rows: res?.key === netKey ? res.rows : [] } as { state: 'saving' | 'ok' | 'error'; rows: RankRow[] }
  const inflight = useRef<{ key: string; p: Promise<RankRow[]> } | null>(null)
  useEffect(() => {
    if (phase !== 'done' || !token) return
    let live = true
    const key = netKey
    if (inflight.current?.key !== key) inflight.current = { key, p: saveRound(token, assignmentId, st.picks) }
    inflight.current.p.then((rows) => { if (live) setRes({ key, ok: true, rows }) }, (e: unknown) => {
      if (live) setRes({ key, ok: false, rows: [], reason: e instanceof Error ? e.message : '' })
    })
    return () => { live = false }
  }, [phase, token, netKey, assignmentId, st.picks])

  const rows: RankRow[] = token ? net.rows : demo ?? []
  const myRow = rows.find((r) => r.mine)
  const reason = res?.key === netKey ? res.reason : undefined
  const closed = reason === 'SET_KAPALI' ? 'Ödevin süresi bitti. Bu oyun sıralamaya eklenmedi.'
    : reason === 'OTURUM_YOK' ? 'Sıralama için tekrar giriş yapmalısın.'
    : reason === 'TESLIM_YOK' ? 'Sıralamaya girmek için önce ödevini teslim et.'
    : reason === 'OYUN_YOK' || reason === 'CEVAP_GECERSIZ' ? 'Bu oyun sıralamaya eklenemedi.' : null

  // ---- Ekranlar ----
  if (phase === 'warm') {
    const labels = warm.order.map((i) => WARMUP.options[i])
    const marks = warm.order.map((orig, slot) => (warm.slot === slot ? (orig === WARMUP.answer ? 'ok' : 'no') : null)) as ('ok' | 'no' | null)[]
    return (
      <section className="ukg" aria-label="Uçurtma Şenliği">
        <header className="ukg-top"><h2 className="ukg-title">Uçurtma Şenliği</h2><button type="button" className="ukg-link" onClick={onExit}>Çık</button></header>
        <div className="ukg-card">
          <p className="ukg-tag">Isınma turu · puan yok, süre yok</p>
          <p className="ukg-q">1 + 1 = ?</p>
          <p className="ukg-hint">Cevabı taşıyan uçurtmaya dokun.</p>
        </div>
        <KiteField labels={labels} disabled={warmDone} mark={marks} onPick={pickWarm} seed={7} />
        <div className="ukg-panel" role="status" aria-live="polite">
          {warmDone ? (
            <>
              <p className="ukg-say ukg-good">Yakaladın. Oyuna başlayabilirsin.</p>
              <button type="button" className="ukg-btn" onClick={start} autoFocus>Hazırım</button>
            </>
          ) : warm.slot !== null ? (
            <p className="ukg-say ukg-bad">Bu uçurtma olmadı. 1 + 1’i düşün, başka uçurtmaya dokun.</p>
          ) : (
            <p className="ukg-say">Hazır olunca doğru uçurtmayı yakala.</p>
          )}
        </div>
      </section>
    )
  }

  if (phase === 'done') {
    return (
      <section className="ukg" aria-label="Uçurtma Şenliği sonuç">
        <header className="ukg-top"><h2 className="ukg-title">Uçurtma Şenliği</h2></header>
        <div className="ukg-card ukg-final">
          <p className="ukg-tag">Oyun puanın</p>
          <p className="ukg-score"><b>{score}</b> / {ROUNDS}</p>
          <p className="ukg-hint">Bu puan yalnızca oyun için.</p>
        </div>
        {token && net.state === 'saving' && <p className="ukg-say" role="status">Sıralama hazırlanıyor…</p>}
        {token && net.state === 'error' && (
          <div className="ukg-panel" role="alert">
            <p className="ukg-say ukg-bad">{closed ?? 'Sıralama şimdi alınamadı. Bağlantıyı kontrol edip tekrar dene.'}</p>
            {!closed && <button type="button" className="ukg-btn" onClick={() => setAttempt((a) => a + 1)}>Tekrar dene</button>}
          </div>
        )}
        {token && net.state === 'ok' && rows.length === 0 && <p className="ukg-say" role="status">Bu denemede sıralama kaydedilmez. Gerçek öğrenci girişinde sıran burada görünür.</p>}
        {rows.length > 0 && (
          <div className="ukg-rank">
            <h3 className="ukg-h3">{token ? 'Sıralama' : 'Örnek sıralama'}</h3>
            <p className="ukg-hint">{token ? 'Sıralamada en iyi oyun puanın görünür.' : 'Örnek oyuncular ve bu oyundaki en iyi puanın.'}</p>
            {myRow && <p className="ukg-mine">{myRow.rank}. sıradasın.</p>}
            <ol className="ukg-rows">
              {rows.map((r, i) => (
                <li key={`${r.seed}-${i}`} className={`ukg-row${r.mine ? ' ukg-me' : ''}`}>
                  <span className="ukg-rk">{r.rank}</span>
                  <span className="ukg-av"><Avatar animal={r.animal} equipped={r.equipped} seed={r.seed} gender={r.gender} size={44} /></span>
                  <span className="ukg-nm">{r.display_name}{r.mine ? ' (sen)' : ''}</span>
                  <span className="ukg-pt">{r.score}</span>
                </li>
              ))}
            </ol>
          </div>
        )}
        <div className="ukg-actions">
          {!closed && <button type="button" className="ukg-btn" onClick={replay}>Yeniden oyna</button>}
          <button type="button" className="ukg-btn ukg-ghost" onClick={onExit}>Çık</button>
        </div>
      </section>
    )
  }

  // Tur
  const q = plan.q
  const labels = plan.order.map((i) => q.options[i])
  const correctSlot = plan.order.indexOf(ANSWER_KEY[st.round] ?? q.answer)
  const right = answered && st.slot === correctSlot
  const marks = plan.order.map((_, slot) => {
    if (!answered) return null
    if (slot === st.slot) return right ? 'ok' : 'no'
    if (slot === correctSlot) return 'show'
    return null
  }) as ('ok' | 'no' | 'show' | null)[]
  const last = st.round === ROUNDS - 1

  return (
    <section className="ukg" aria-label="Uçurtma Şenliği">
      <header className="ukg-top">
        <h2 className="ukg-title">Uçurtma Şenliği</h2>
        <span className="ukg-step" aria-label={`${ROUNDS} turdan ${st.round + 1}. tur`}>{st.round + 1} / {ROUNDS}</span>
        <button type="button" className="ukg-link" onClick={onExit}>Çık</button>
      </header>
      <div className="ukg-card">
        <p className="ukg-tag">Doğru cevabı taşıyan uçurtmayı yakala</p>
        <p className="ukg-q">{q.text}</p>
      </div>
      <KiteField key={`${session}-${st.round}`} labels={labels} disabled={answered} mark={marks} onPick={pickRound} seed={st.round + session * 3} />
      <div className="ukg-panel" role="status" aria-live="polite">
        {answered && (
          <>
            {right
              ? <p className="ukg-say ukg-good">Doğru. {q.why}</p>
              : <p className="ukg-say ukg-bad">Doğru yanıt “{q.options[q.answer]}” olacaktı. {q.why}</p>}
            <button type="button" ref={nextBtn} className="ukg-btn" onClick={() => advance(st.round)}>{last ? 'Sonucu gör' : 'Devam'}</button>
          </>
        )}
      </div>
    </section>
  )
}
