import { useCallback, useEffect, useRef, useState } from 'react'
import { api, CLASS_CODE } from '../data/api'
import { errText, type Gender, type RosterStudent, type StudentHome, type SubmitResult } from '../data/types'
import { Avatar } from '../avatar/Avatar'
import { Icon, Logo, StarCount } from '../ui/Icon'
import { Quiz } from './Quiz'
import { topicsFor } from './topics'
import { Shop } from './Shop'
import { Confetti } from './Confetti'
import { IndividualTasks } from './IndividualTasks'
import { InitialsBadge } from '../ui/InitialsBadge'
import { CARD_COLORS, byName, initials, longestWord } from './SinifIsim'
import './student.css'

const TOKEN_KEY = 'odevrotasi_token'
const getToken = () => { try { return localStorage.getItem(TOKEN_KEY) } catch { return null } }
const setToken = (t: string | null) => {
  try { if (t) localStorage.setItem(TOKEN_KEY, t); else localStorage.removeItem(TOKEN_KEY) } catch { /* boş */ }
}

// İlk girişte (PIN yeni seçildiyse) cinsiyet sorulur; uygulama o arada kapanırsa bir dahaki girişte yine sorulsun.
const ASK_KEY = (id: string) => 'odevrotasi_ask_gender_' + id
const askLater = (id: string, on: boolean) => {
  try { if (on) localStorage.setItem(ASK_KEY(id), '1'); else localStorage.removeItem(ASK_KEY(id)) } catch { /* boş */ }
}
const mustAsk = (id: string) => { try { return localStorage.getItem(ASK_KEY(id)) === '1' } catch { return false } }

type Screen = 'pick' | 'pin' | 'home' | 'quiz' | 'result' | 'shop'

export function StudentApp() {
  const [token, setTok] = useState<string | null>(getToken())
  const [screen, setScreen] = useState<Screen>(token ? 'home' : 'pick')
  const [chosen, setChosen] = useState<RosterStudent | null>(null)
  const [home, setHome] = useState<StudentHome | null>(null)
  const [result, setResult] = useState<SubmitResult | null>(null)
  const [fresh, setFresh] = useState(false) // sonuç ekranı az önce mi gönderildi (konfeti + sayaç)
  const [err, setErr] = useState('')
  const [startIndex, setStartIndex] = useState(0)
  const [mediaDrafts] = useState(() => new Map<string, string>())

  const logout = useCallback(() => {
    mediaDrafts.clear()
    setToken(null); setTok(null); setHome(null); setChosen(null); setScreen('pick')
  }, [mediaDrafts])

  const refresh = useCallback(async () => {
    if (!token) return
    try {
      setHome(await api.home(token))
    } catch (e) {
      if (String(e).includes('OTURUM_YOK')) logout()
      else setErr(errText(e))
    }
  }, [token, logout])

  useEffect(() => { if (token) refresh() }, [token, refresh])
  useEffect(() => { window.scrollTo(0, 0) }, [screen])

  if (screen === 'pick') return <PickName onPick={(s) => { setChosen(s); setScreen('pin') }} />
  if (screen === 'pin' && chosen)
    return (
      <PinScreen
        student={chosen}
        onBack={() => setScreen('pick')}
        onDone={(t) => {
          if (!chosen.has_pin && !chosen.gender) askLater(chosen.id, true)
          setToken(t); setTok(t); setScreen('home')
        }}
      />
    )
  if (!home) return <Loading text={err} />
  if (!home.me.gender && mustAsk(home.me.id))
    return <GenderPick home={home} onPick={async (g) => {
      await api.setGender(token!, g)
      askLater(home.me.id, false)
      await refresh()
    }} />

  if (screen === 'quiz' && home.assignment)
    return (
      <Quiz
        assignment={home.assignment}
        startIndex={startIndex}
        animal={home.me.animal}
        equipped={home.me.equipped}
        seed={home.me.id}
        gender={home.me.gender}
        onCancel={() => setScreen('home')}
        onSubmit={async (answers) => {
          const r = await api.submit(token!, home.assignment!.id, answers)
          setResult(r); setFresh(true)
          setScreen('result')
          refresh()
        }}
      />
    )
  if (screen === 'result' && result && home.assignment)
    return <ResultScreen result={result} fresh={fresh} home={home} onHome={() => setScreen('home')} onShop={() => setScreen('shop')} />
  if (screen === 'shop')
    return <Shop home={home} token={token!} onBack={() => { refresh(); setScreen('home') }} onChange={refresh} />

  return (
    <HomeScreen
      home={home}
      mediaDrafts={mediaDrafts}
      onStart={(start) => { setStartIndex(start); setScreen('quiz') }}
      onShowResult={() => { setResult(home.my_result); setFresh(false); setScreen('result') }}
      onShop={() => setScreen('shop')}
      onLogout={logout}
      token={token!}
    />
  )
}

function Loading({ text }: { text?: string }) {
  return <div className="center">{text ? <p className="panel err">{text}</p> : <span className="loading">Yükleniyor…</span>}</div>
}

/** 1-3 yıldız: hepsi doğru 3, yarısı ve fazlası 2, bitirdiysen 1. */
function rating(correct: number, total: number) {
  if (total > 0 && correct === total) return 3
  return total > 0 && correct / total >= 0.5 ? 2 : 1
}
function MiniStars({ n, size = 16 }: { n: number; size?: number }) {
  return <span className="mini-stars">{[0, 1, 2].map((i) => <Icon key={i} name="star" size={size} className={i < n ? '' : 'off'} />)}</span>
}

// ---------- 1) Oyuncu seç ----------
function CampusHeader({ className }: { className?: string }) {
  return (
    <header className="album-head kampus-bar">
      <div className="kampus-bar-inner">
        <Logo />
        {className && <span className="album-class">{className}</span>}
      </div>
    </header>
  )
}

function PickName({ onPick }: { onPick: (s: RosterStudent) => void }) {
  const [list, setList] = useState<RosterStudent[] | null>(null)
  const [cls, setCls] = useState('')
  const [err, setErr] = useState('')
  useEffect(() => {
    api.roster(CLASS_CODE).then((r) => { setList(r.students); setCls(r.className) }).catch((e) => setErr(errText(e)))
  }, [])
  if (err) return <Loading text={err} />
  if (!list) return <Loading />
  const portraits = [...list].sort(byName).map((student, index) => ({ student, color: CARD_COLORS[index % CARD_COLORS.length] }))
  return (
    <main className="page album kampus">
      <CampusHeader className={cls} />
      <section className="album-intro" aria-labelledby="kampus-title">
        <div className="cover-copy kampus-inner">
          <h1 id="kampus-title">Adını seç</h1>
          <p>Sınıfını bul, adına dokun.</p>
        </div>
      </section>
      <div className="kampus-inner kampus-roster-list">
        {!list.length && <p className="panel center-text">Henüz öğrenci eklenmedi. Öğretmenine haber ver.</p>}
        {[3, 4].filter(g => list.some(s => s.grade === g)).map((g) => (
          <section key={g} className={'class-group g' + g} aria-labelledby={'grade-' + g}>
            <h2 id={'grade-' + g}><span>{g}. sınıf</span></h2>
            <div className="name-grid">
              {portraits.filter(({ student }) => student.grade === g).map(({ student: s, color }) => (
                <button type="button" key={s.id} className="player-card" style={{ ['--pc' as string]: color }} onClick={() => onPick(s)}>
                  <span className="pc-stage">
                    <span className="kampus-initials" aria-hidden="true">{initials(s.display_name)}</span>
                  </span>
                  <span className="pc-name" style={{ ['--len' as string]: longestWord(s.display_name) }}>{s.display_name}</span>
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>
    </main>
  )
}

// ---------- 2) Şifre ----------
function PinScreen({ student, onBack, onDone }: { student: RosterStudent; onBack: () => void; onDone: (t: string) => void }) {
  const first = !student.has_pin
  const [pin, setPinState] = useState('')
  const pinRef = useRef('') // hızlı dokunuşlarda (aynı karede iki tuş) rakam kaybolmasın
  const setPin = (v: string) => { pinRef.current = v; setPinState(v) }
  const [firstPin, setFirstPin] = useState<string | null>(null)
  const [err, setErr] = useState('')
  const [shake, setShake] = useState(0)
  const [busy, setBusy] = useState(false)

  const title = first
    ? firstPin === null ? 'Kendine 4 rakamlı bir şifre seç' : 'Şifreni bir daha gir'
    : 'Şifreni gir'

  const timer = useRef<number | undefined>(undefined)
  function cancelPending() {
    window.clearTimeout(timer.current)
    timer.current = undefined
  }
  useEffect(() => cancelPending, [])
  function erase() {
    if (busy) return
    cancelPending()
    setPin(pinRef.current.slice(0, -1))
  }

  function fail(m: string) { setErr(m); setPin(''); setShake((n) => n + 1) }
  async function full(p: string) {
    if (first && firstPin === null) { setFirstPin(p); setPin(''); return }
    if (first && firstPin !== p) { setFirstPin(null); fail('İki şifre aynı değil. Baştan seç.'); return }
    setBusy(true)
    try { onDone(await api.login(CLASS_CODE, student.id, p)) } catch (e) { fail(errText(e)) } finally { setBusy(false) }
  }
  function press(d: string) {
    if (busy) return
    setErr('')
    if (pinRef.current.length >= 4) return
    const p = pinRef.current + d
    setPin(p)
    if (p.length === 4) timer.current = window.setTimeout(() => full(p), 160) // son yıldız görünsün
  }
  // klavyeyle de girilebilsin (bilgisayardan açan olursa)
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return
      if (/^\d$/.test(e.key)) press(e.key)
      else if (e.key === 'Backspace') erase()
    }
    addEventListener('keydown', f)
    return () => removeEventListener('keydown', f)
  })

  return (
    <main className="page narrow pin-page kampus">
      <CampusHeader />
      <div className="kampus-inner kampus-gate">
        <button className="icon-btn kampus-back" disabled={busy} onClick={() => { cancelPending(); onBack() }} aria-label="Ben değilim"><Icon name="back" size={20} /> Ben değilim</button>
        <section className={'panel pin-panel' + (shake ? ' shake' : '')} key={shake} aria-labelledby="kampus-pin-title">
          <div className="kampus-pin-identity">
            <span className="kampus-pin-portrait">
              <span className="kampus-initials" aria-hidden="true">{initials(student.display_name)}</span>
            </span>
            <h2 style={{ ['--len' as string]: longestWord(student.display_name) }}>{student.display_name}</h2>
          </div>
          <div className="kampus-pin-entry">
            <h1 className="say" id="kampus-pin-title">{title}</h1>
            <p className="hint pin-hint">
              {first ? (firstPin === null ? 'Bu şifreyi başka yerde kullanma. Unutursan öğretmenine sor.' : 'Aynı şifreyi tekrar yaz.') : 'Unuttuysan öğretmenine sor.'}
            </p>
            <div className="pin-slots" role="status" aria-label={`4 rakamdan ${pin.length} tanesi girildi`}>
              {[0, 1, 2, 3].map((i) => <span key={i} className={i < pin.length ? 'on' : ''}>{i < pin.length && <Icon name="star" size={26} />}</span>)}
            </div>
            <p className={'err pin-err' + (err ? ' has-error' : '')} aria-live="polite">{err}</p>
            <div className="pinpad">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'].map((k, i) =>
                k === '' ? <span key={i} /> : k === 'del' ? (
                  <button key={i} className="del" disabled={busy} onClick={erase} aria-label="Sil"><Icon name="backspace" size={28} /></button>
                ) : (
                  <button key={i} disabled={busy} onClick={() => press(k)}>{k}</button>
                ),
              )}
            </div>
          </div>
        </section>
      </div>
    </main>
  )
}

// ---------- 2b) İlk girişte: kız mı erkek mi ----------
function GenderPick({ home, onPick }: { home: StudentHome; onPick: (g: Gender) => Promise<void> }) {
  const [busy, setBusy] = useState<Gender | null>(null)
  const [err, setErr] = useState('')
  const { me } = home
  const choose = async (g: Gender) => {
    if (busy) return
    setBusy(g); setErr('')
    try { await onPick(g) } catch (e) { setErr(errText(e)); setBusy(null) }
  }
  return (
    <main className="page narrow gender-page kampus">
      <CampusHeader />
      <div className="kampus-inner kampus-avatar-choice">
        <header className="gender-head">
          <h1 className="choose">Merhaba {me.display_name}!</h1>
          <p className="say">Kız mısın, erkek mi? Kartına dokun.</p>
        </header>
        <div className="gender-cards">
          {(['kiz', 'erkek'] as Gender[]).map((g) => (
            <button key={g} type="button" className={'gender-card ' + g + (busy === g ? ' picked' : '')} disabled={!!busy} onClick={() => choose(g)}>
              <span className="gender-stage"><Avatar animal={me.animal} equipped={me.equipped} seed={me.id} gender={g} size={160} frame={false} alive={false} bounce={busy === g} /></span>
              <span className="gender-name">{g === 'kiz' ? 'Kızım' : 'Erkeğim'}</span>
            </button>
          ))}
        </div>
        <p className="hint gender-hint">Saçını ve kıyafetini daha sonra dükkândan değiştirebilirsin.</p>
        {err && <p className="err" aria-live="polite">{err}</p>}
      </div>
    </main>
  )
}

// ---------- 3) Ana sayfa ----------
function HomeScreen({ home, onStart, onShowResult, onShop, onLogout, token, mediaDrafts }: {
  mediaDrafts: Map<string, string>
  token: string
  home: StudentHome; onStart: (start: number) => void; onShowResult: () => void; onShop: () => void; onLogout: () => void
}) {
  const { me, assignment: a, my_result: r } = home
  const [locked, setLocked] = useState(false) // ses kaydı / fotoğraf hazırlanırken ekrandan çıkılmasın
  const topics = a && !r ? topicsFor(a) : []
  return (
    <div className="page student-home">
      <div className="hud">
        <span className="hud-me"><Avatar animal={me.animal} equipped={me.equipped} seed={me.id} gender={me.gender} size={40} pet={false} alive={false} /><b>{me.display_name}</b></span>
        <span className="grow" />
        <StarCount n={me.stars} />
        <button className="icon-btn pink" disabled={locked} onClick={onShop} aria-label="Dükkan"><Icon name="bag" size={30} /></button>
      </div>

      <div className="student-columns">
        <div className="student-main">
          <IndividualTasks key={token} token={token} drafts={mediaDrafts} onSessionExpired={onLogout} onLock={setLocked}>
            {a && r ? (
              <div className="hw-row">
                <span id="hw-done">{topicsFor(a).map(topic => topic.title).join(' / ')}</span>
                <button type="button" className="btn blue" aria-describedby="hw-done" onClick={onShowResult}>Cevaplarıma bak</button>
              </div>
            ) : topics.length > 0 ? topics.map((topic) => (
              <div className="hw-row" key={topic.start}>
                <span id={'hw-topic-' + topic.start}>{topic.title}</span>
                <button type="button" className="btn" aria-describedby={'hw-topic-' + topic.start} onClick={() => onStart(topic.start)}>Başla</button>
              </div>
            )) : null}
          </IndividualTasks>
          <div className="student-profile">
            <Avatar animal={me.animal} equipped={me.equipped} seed={me.id} gender={me.gender} size={240} pet interactive />
          </div>
        </div>

        <div className="student-side">
          <Route home={home} onShowResult={locked ? () => {} : onShowResult} />

          {home.classmates.length > 0 && (
            <section className="panel">
              <span className="ribbon blue"><Icon name="users" size={24} />Takım arkadaşların</span>
              <div className="mates">
                {[...home.classmates].sort(byName).map((m) => (
                  <div key={m.id} className="mate">
                    {m.gender
                      ? <Avatar animal={m.animal} equipped={m.equipped} seed={m.id} gender={m.gender} size={62} />
                      : <InitialsBadge name={m.display_name} size={62} />}
                    <span>{m.display_name}</span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>

      <button className="btn ghost small leave" disabled={locked} onClick={onLogout}><Icon name="door" size={22} />Ben {me.display_name} değilim</button>
    </div>
  )
}

// Rota: haftalar bir harita yolunda seviye düğümleri. Üstte kilitli gelecek hafta, sonra bu hafta, aşağı doğru geçmiş haftalar.
type Node =
  | { kind: 'locked' }
  | { kind: 'play' | 'done' | 'wait'; title: string; sub: string; stars?: number }
  | { kind: 'past'; title: string; sub: string; stars: number }
  | { kind: 'start' }
const XS = [50, 72, 30, 66, 34, 62, 40]
const ROW = 118

function Route({ home, onShowResult }: { home: StudentHome; onShowResult: () => void }) {
  const { assignment: a, my_result: r, goal: g } = home
  const pct = Math.min(100, Math.round((g.current / Math.max(1, g.target)) * 100))
  // canlıda "past" bu haftayı içermez, demoda içerir: bu haftayı bir kez göster
  const past = [...home.past].sort((x, y) => Date.parse(y.created_at) - Date.parse(x.created_at))
  if (a && r) { const k = past.findIndex((p) => p.title === a.title); if (k >= 0) past.splice(k, 1) }
  const nodes: Node[] = [
    { kind: 'locked' },
      a ? r ? { kind: 'done', title: 'Bu hafta', sub: `${r.correct}/${r.total} doğru`, stars: rating(r.correct, r.total) }
      : { kind: 'play', title: 'Bu hafta', sub: 'Görev hazır' }
      : { kind: 'wait', title: 'Bu hafta', sub: 'Cuma açılır' },
    ...past.slice(0, 5).map((p): Node => ({ kind: 'past', title: p.title, sub: `${p.correct}/${p.total} doğru · +${p.stars_earned}`, stars: rating(p.correct, p.total) })),
    { kind: 'start' },
  ]
  const done = past.length + (a && r ? 1 : 0)
  const pts = nodes.map((_, i) => ({ x: XS[i % XS.length], y: ROW / 2 + i * ROW }))
  const H = nodes.length * ROW
  let d = `M ${pts[0].x} ${pts[0].y}`
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i - 1], q = pts[i], my = (p.y + q.y) / 2
    d += ` C ${p.x} ${my}, ${q.x} ${my}, ${q.x} ${q.y}`
  }
  return (
    <section className="panel">
      <span className="ribbon green"><Icon name="map" size={24} />Rotam</span>
      <div className="route" style={{ height: H }}>
        <svg className="path" viewBox={`0 0 100 ${H}`} preserveAspectRatio="none" aria-hidden>
          <path className="road" d={d} /><path className="road-in" d={d} /><path className="dash" d={d} />
        </svg>
        {nodes.map((n, i) => {
          const { x, y } = pts[i]
          const cur = n.kind === 'play' || n.kind === 'done' || n.kind === 'wait'
          const gap = cur ? 60 : 48
          const side = x > 52 ? { right: `calc(${100 - x}% + ${gap}px)` } : { left: `calc(${x}% + ${gap}px)` }
          const cls = 'node' + (n.kind === 'locked' ? ' locked' : '') + (n.kind === 'start' ? ' start' : '') + (cur ? ' current' : '') + (n.kind === 'play' ? ' go' : '') + (n.kind === 'wait' ? ' wait' : '') + (n.kind === 'done' ? ' done-now' : '')
          const click = n.kind === 'done' ? onShowResult : undefined
          const Tag = click ? 'button' : 'div'
          return (
            <div key={i}>
              <Tag className={cls} style={{ left: x + '%', top: y }} onClick={click} aria-label={'title' in n ? n.title : n.kind === 'start' ? 'Başlangıç' : 'Kilitli'}>
                {n.kind === 'locked' ? <Icon name="lock" size={34} />
                  : n.kind === 'start' ? <Icon name="flag" size={32} />
                  : cur ? <Avatar animal={home.me.animal} equipped={home.me.equipped} seed={home.me.id} gender={home.me.gender} size={56} pet={false} alive={false} />
                  : <Icon name="check" size={32} />}
                {'stars' in n && n.stars !== undefined && <MiniStars n={n.stars} size={14} />}
              </Tag>
              <span className={'node-label' + (cur ? ' cur' : '') + (n.kind === 'locked' || n.kind === 'start' ? ' dim' : '')} style={{ top: y, ...side }}>
                {n.kind === 'locked' ? <>Gelecek hafta<small>Kilitli</small></> : n.kind === 'start' ? <>Başlangıç<small>{done ? `${done} görev bitti` : 'Rota buradan başlar'}</small></> : <>{n.title}<small>{n.sub}</small></>}
              </span>
            </div>
          )
        })}
      </div>
      <div className={'route-chest' + (pct >= 100 ? ' full' : '')}>
        <Icon name={pct >= 100 ? 'chest-open' : 'chest'} size={42} className="chest-ic" />
        <div className="route-chest-copy">
          <b>{pct >= 100 ? 'Sınıf sandığı açıldı!' : 'Sınıf sandığı'}</b>
          <span className="reward"><strong>{g.reward}</strong></span>
          <div className="meter"><div style={{ width: pct + '%' }} /><span>{g.current} / {g.target}</span></div>
        </div>
      </div>
    </section>
  )
}

// ---------- 5) Sonuç ----------
function ResultScreen({ result, fresh, home, onHome, onShop }: {
  result: SubmitResult; fresh: boolean; home: StudentHome; onHome: () => void; onShop: () => void
}) {
  const assignment = home.assignment!
  const n = rating(result.correct, result.total)
  const msg = n === 3 ? 'Hepsi doğru, süpersin!' : n === 2 ? 'Çok iyi gidiyorsun!' : 'Görevi bitirdin, aferin!'
  const [shown, setShown] = useState(fresh ? 0 : result.stars_earned)
  const [shownAnswers, setShownAnswers] = useState(false)
  useEffect(() => {
    if (!fresh) return
    let v = 0
    const step = Math.max(1, Math.ceil(result.stars_earned / 20))
    let t: number | undefined
    const start = window.setTimeout(() => {
      t = window.setInterval(() => { v = Math.min(result.stars_earned, v + step); setShown(v); if (v >= result.stars_earned) window.clearInterval(t) }, 45)
    }, 1100)
    return () => { window.clearTimeout(start); window.clearInterval(t) }
  }, [fresh, result.stars_earned])
  return (
    <div className="page">
      {fresh && <Confetti n={24} />}
      <div className="hud">
        <button className="icon-btn" onClick={onHome} aria-label="Ana sayfa"><Icon name="home" size={30} /></button>
        <span className="grow" />
        {!fresh && <StarCount n={home.me.stars} />}
      </div>
      <section className="panel result">
        <span className="ribbon gold"><Icon name="trophy" size={28} />Görev tamam!</span>
        <div className="big-stars3">
          {[0, 1, 2].map((i) => <Icon key={i} name="star" size={i === 1 ? 65 : 48} className={i < n ? 'on' : 'off'} />)}
        </div>
        <h1 className="result-score"><b>{result.correct}</b> / {result.total} doğru</h1>
        <p className="result-cheer">{msg}</p>
        <Avatar animal={home.me.animal} equipped={home.me.equipped} seed={home.me.id} gender={home.me.gender} size={120} mood="happy" />
        <div className="earned"><StarCount n={shown} big plus /></div>
        <p className="muted">yıldız kazandın</p>
        <div className="row result-actions">
          {result.items.length > 0 && <button className="btn blue" onClick={() => { setShownAnswers(true); document.getElementById('answer-review')?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }}><Icon name="eye" size={24} />Cevaplarıma bak</button>}
          <button className="btn ghost" onClick={onHome}><Icon name="home" size={24} />Ana sayfa</button>
          <button className="shop-quiet" onClick={onShop}><Icon name="bag" size={22} />Dükkân</button>
        </div>
      </section>
      {result.items.length > 0 && (
        <section id="answer-review" className={'panel answer-review' + (shownAnswers ? ' answer-highlight' : '')}>
          <span className="ribbon blue"><Icon name="eye" size={24} />Cevapların</span>
          <div className="review-list">
            {assignment.questions.map((q, i) => {
              const it = result.items.find((x) => x.id === q.id)
              if (!it) return null
              return (
                <div key={q.id} className={'review ' + (it.ok ? 'ok' : 'no')}>
                  <span className="mark"><Icon name={it.ok ? 'check' : 'x'} size={20} /></span>
                  <div>
                    <p className="q-no">{i + 1}. soru · {it.ok ? 'doğru' : 'yanlış'}</p>
                    <p className="q-text">{q.text}</p>
                    {!it.ok && <p>Senin cevabın: <s>{it.given === null ? 'boş' : q.options[it.given]}</s></p>}
                    {!it.ok && <p>Doğru cevap <strong className="correct-answer">{q.options[it.answer]}</strong></p>}
                    {it.explanation && <p className="explain">{it.explanation}</p>}
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      )}
    </div>
  )
}
