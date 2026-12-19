import { useCallback, useEffect, useRef, useState } from 'react'
import { api, CLASS_CODE } from '../data/api'
import { report, useVisit } from './activity'
import { errText, type Equipped, type Gender, type RosterStudent, type StudentHome, type SubmitResult } from '../data/types'
import { Avatar } from '../avatar/Avatar'
import { Icon, Logo, StarCount } from '../ui/Icon'
import { Quiz } from './Quiz'
import { HomeScreen } from './HomeScreen'
import { markOpened, rating, workbookKey } from './homework'
import { hasOpenQuestion, workbookShape } from '../data/studentRules'
import { Workbook } from '../workbook/Workbook'
import { homeRequests } from './homeRequests'
import { rememberOpening, type Opening } from './assignmentOpening'
import { Shop } from './Shop'
import { Confetti } from './Confetti'
import { CARD_COLORS, byName, initials, longestWord } from './SinifIsim'
import { ReviewHomework } from '../review/ReviewHomework'
import { ReviewGame } from '../review/Game'
import { reviewItems } from '../review/ReviewBank'
import { PREVIEW_TOKEN, StudentPreviewContext, useStudentPreview, type PreviewContext } from './previewContext'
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

type Screen = 'pick' | 'pin' | 'home' | 'quiz' | 'result' | 'game' | 'shop'

export function StudentApp() {
  return <StudentScreens />
}

export function StudentPreview({ context, onExit, onPractice }: {
  context: PreviewContext; onExit: () => void; onPractice?: () => void
}) {
  return <StudentPreviewContext.Provider value={context}>
    <StudentScreens previewExit={onExit} onPractice={onPractice} />
  </StudentPreviewContext.Provider>
}

function StudentScreens({ previewExit, onPractice }: { previewExit?: () => void; onPractice?: () => void }) {
  const [token, setTok] = useState(() => previewExit ? PREVIEW_TOKEN : getToken())
  const preview = useStudentPreview(token)
  const studentApi = preview?.client ?? api
  const activeToken = useRef(token)
  const [requests] = useState(() => homeRequests(token))
  const [screen, setScreen] = useState<Screen>(token ? 'home' : 'pick')
  const [chosen, setChosen] = useState<RosterStudent | null>(null)
  const [home, setHome] = useState<StudentHome | null>(null)
  const [result, setResult] = useState<SubmitResult | null>(null)
  const [reviewHome, setReviewHome] = useState<StudentHome | null>(null)
  const [fresh, setFresh] = useState(false) // sonuç ekranı az önce mi gönderildi (konfeti + sayaç)
  const [err, setErr] = useState('')
  const [startIndex, setStartIndex] = useState(0)
  const [mediaDrafts] = useState(() => preview?.taskDrafts ?? new Map<string, string>())
  const [chatDrafts, setChatDrafts] = useState(() => preview?.chatDrafts ?? new Map<string, string>())
  const [messageAttempts, setMessageAttempts] = useState(() => new Map<string, string>())
  const [openChatId, setOpenChatId] = useState<string | null>(null)
  const [shopOutfit, setShopOutfit] = useState<Equipped>()
  const [opening, setOpening] = useState<Opening | null>(null)
  // Defter gönderimi: aynı anda ikinci istek gitmez, başarılı gönderimden sonra aynı oturumda yinelenmez.
  const workbookSending = useRef<Promise<void> | null>(null)
  const workbookSent = useRef<string | null>(null)

  const openShop = () => {
    setOpenChatId(null)
    setShopOutfit(undefined)
    setScreen('shop')
  }
  const tryOutfit = useCallback((outfit: Equipped) => {
    setShopOutfit(outfit)
    setScreen('shop')
  }, [])

  const showHome = useCallback((saved: StudentHome) => {
    setHome(saved)
    setOpening((last) => rememberOpening(last, saved.me.id, !!saved.assignment, saved.next_opens_at))
    setErr('')
  }, [])

  const clearSession = useCallback(() => {
    activeToken.current = null
    requests.reset(null)
    setResult(null); setReviewHome(null); setFresh(false)
    mediaDrafts.clear()
    setChatDrafts(new Map())
    setMessageAttempts(new Map())
    setOpenChatId(null)
    setShopOutfit(undefined)
    setOpening(null)
    setTok(null); setHome(null); setChosen(null); setErr(''); setScreen('pick')
  }, [mediaDrafts, requests])

  const logout = useCallback(() => {
    if (!token || !requests.current(token)) return
    if (previewExit) { previewExit(); return }
    if (getToken() === token) setToken(null)
    clearSession()
    void studentApi.studentLogout(token).catch(() => undefined)
  }, [clearSession, previewExit, requests, studentApi, token])

  const refresh = useCallback(async () => {
    if (!token) return
    await requests.read(token, studentApi.home, showHome, (e) => {
      if (String(e).includes('OTURUM_YOK')) logout()
      else setErr(errText(e))
    })
  }, [token, logout, requests, showHome, studentApi])

  useEffect(() => {
    if (previewExit) return
    const sync = () => {
      if (activeToken.current && getToken() !== activeToken.current) clearSession()
    }
    const onStorage = (event: StorageEvent) => {
      if ((event.key === TOKEN_KEY || event.key === null) && event.storageArea === localStorage) sync()
    }
    window.addEventListener('storage', onStorage)
    sync()
    return () => window.removeEventListener('storage', onStorage)
  }, [clearSession, previewExit])
  useEffect(() => {
    if (!previewExit) return
    requests.reset(PREVIEW_TOKEN)
    return () => requests.reset(null)
  }, [previewExit, requests])
  useEffect(() => { if (token) refresh() }, [token, refresh])
  useEffect(() => { window.scrollTo(0, 0) }, [screen])

  if (!previewExit && screen === 'pick') return <PickName onPick={(s) => { setChosen(s); setScreen('pin') }} />
  if (!previewExit && screen === 'pin' && chosen)
    return (
      <PinScreen
        student={chosen}
        onBack={() => setScreen('pick')}
        onDone={(t) => {
          if (!chosen.has_pin && !chosen.gender) askLater(chosen.id, true)
          activeToken.current = t
          requests.reset(t)
          setToken(t); setTok(t); setScreen('home')
        }}
      />
    )
  if (!home) return <Loading text={err} onRetry={() => { setErr(''); void refresh() }} />
  if (!previewExit && !home.me.gender && mustAsk(home.me.id))
    return <GenderPick home={home} onPick={async (g) => {
      await studentApi.setGender(token!, g)
      askLater(home.me.id, false)
      await refresh()
    }} />

  const review = home.assignment ? reviewItems(home.me.grade, home.assignment.questions) : null
  if (screen === 'quiz' && home.assignment && review) {
    const assignment = home.assignment
    return <ReviewHomework key={assignment.id} items={review} assignment={assignment} me={home.me}
      token={token} drafts={preview?.drafts} onCancel={() => setScreen('home')}
      onSubmit={async (answers) => {
        let r: SubmitResult
        let saved: StudentHome | null = null
        try {
          r = await studentApi.submit(token!, assignment.id, answers)
        } catch (error) {
          // Yanıt kaybolduysa ya da başka sekmede teslim edildiyse kayıtlı sonucu kullan.
          try { saved = await studentApi.home(token!) } catch { throw error }
          if (saved.me.id !== home.me.id || saved.assignment?.id !== assignment.id || !saved.my_result) throw error
          r = saved.my_result
        }
        if (!requests.current(token)) return
        requests.reset(token)
        const completed = saved ?? { ...home, my_result: r, me: { ...home.me, stars: home.me.stars + r.stars_earned } }
        showHome(completed)
        setReviewHome(completed)
        setResult(r); setFresh(true); setScreen('game')
        void refresh()
      }} />
  }
  const book = home.assignment ? workbookShape(home.me.grade, home.assignment.questions) : null
  if (screen === 'quiz' && home.assignment && book) {
    const id = home.assignment.id
    const submitWorkbook = (answers: Record<string, string | number>) => {
      if (workbookSending.current) return workbookSending.current
      const show = (r: SubmitResult) => {
        workbookSent.current = token + ':' + id
        if (!requests.current(token)) return
        setResult(r); setFresh(true)
        setScreen('result')
        refresh()
      }
      // Daha önce gönderilmişse ya da yanıt yolda kaybolduysa yeni teslim yapmadan kayıtlı sonucu oku.
      const saved = async () => {
        try {
          const current = await studentApi.home(token!)
          return current.assignment?.id === id && current.me.id === home.me.id ? current.my_result : null
        } catch { return null }
      }
      const sending = (async () => {
        try {
          if (workbookSent.current === token + ':' + id) {
            const r = await saved()
            if (r) return show(r)
            throw new Error('ZATEN_GONDERILDI')
          }
          let r: SubmitResult
          try {
            r = await studentApi.submitWorkbook(token!, id, answers)
          } catch (e) {
            const kayitli = await saved()
            if (!kayitli) throw e
            r = kayitli
          }
          show(r)
        } finally { workbookSending.current = null }
      })()
      workbookSending.current = sending
      return sending
    }
    return <WorkbookScreen key={id} token={token!} home={home} onCancel={() => setScreen('home')} onSubmit={submitWorkbook} />
  }
  if (screen === 'quiz' && home.assignment && !hasOpenQuestion(home.assignment.questions))
    return (
      <Quiz token={token!}
        assignment={home.assignment}
        startIndex={startIndex}
        animal={home.me.animal}
        equipped={home.me.equipped}
        seed={home.me.id}
        gender={home.me.gender}
        onCancel={() => setScreen('home')}
        onSubmit={async (answers) => {
          const r = await studentApi.submit(token!, home.assignment!.id, answers)
          if (!requests.current(token)) return
          setResult(r); setFresh(true)
          setScreen('result')
          refresh()
        }}
      />
    )
  if (screen === 'game' && reviewHome?.assignment)
    return <ReviewGame me={reviewHome.me} assignmentId={reviewHome.assignment.id} token={preview ? null : token}
      onExit={() => setScreen('result')} />
  if (screen === 'result' && result && (reviewHome?.assignment || home.assignment)) {
    const resultHome = reviewHome?.assignment?.id === home.assignment?.id ? home : reviewHome ?? home
    const replay = reviewItems(resultHome.me.grade, resultHome.assignment?.questions ?? [])
    return <ResultScreen token={token!} result={result} fresh={fresh} home={resultHome} onHome={() => { setReviewHome(null); setScreen('home') }} onShop={openShop}
      onGame={replay && resultHome.assignment?.id === home.assignment?.id ? () => { setReviewHome(resultHome); setFresh(false); setScreen('game') } : undefined} />
  }
  if (screen === 'shop')
    return <Shop home={home} token={token!} initialOutfit={shopOutfit} shareAttempts={messageAttempts} onBack={() => {
      setShopOutfit(undefined)
      refresh()
      setScreen('home')
    }}
      onChange={(saved) => {
        if (!requests.current(token)) return
        requests.reset(token)
        showHome(saved)
      }} onSessionExpired={logout} />

  return (
    <HomeScreen
      home={home}
      error={err}
      onRetry={refresh}
      mediaDrafts={mediaDrafts}
      chat={{ drafts: chatDrafts, attempts: messageAttempts, openId: openChatId, onOpen: setOpenChatId, onTryOutfit: tryOutfit }}
      lastOpening={opening}
      onStart={(start) => { setReviewHome(null); setStartIndex(start); setScreen('quiz') }}
      onShowResult={() => { setReviewHome(null); setResult(home.my_result); setFresh(false); setScreen('result') }}
      onPractice={onPractice}
      onShop={openShop}
      onLogout={logout}
      token={token!}
    />
  )
}

function Loading({ text, onRetry }: { text?: string; onRetry?: () => void }) {
  return <div className="center">{text
    ? <div className="panel"><p className="err" role="alert">{text}</p>{onRetry && <button type="button" className="btn" onClick={onRetry}>Yeniden dene</button>}</div>
    : <span className="loading" role="status">Yükleniyor…</span>}</div>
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

// ---------- 4b) Defter: tek parça, açılınca ünlem söner ve öğretmene "ödevi açtı" gider ----------
function WorkbookScreen({ token, home, onCancel, onSubmit }: {
  token: string; home: StudentHome; onCancel: () => void
  onSubmit: (answers: Record<string, string | number>) => Promise<void>
}) {
  const id = home.assignment!.id
  const studentId = home.me.id
  const preview = useStudentPreview(token)
  const studentApi = preview?.client ?? api
  useVisit(token, ['homework_open', id])
  useEffect(() => {
    const key = workbookKey(id)
    if (preview) preview.opened.add(key)
    else markOpened(studentId, key)
  }, [preview, studentId, id])
  const loadHtml = useCallback(() => studentApi.readWorkbook(token, id), [studentApi, token, id])
  return <Workbook grade={home.me.grade} loadHtml={loadHtml} studentId={studentId} assignmentId={id} preview={!!preview}
    token={preview ? null : token} name={home.me.display_name}
    avatar={{ animal: home.me.animal, equipped: home.me.equipped, seed: home.me.id, gender: home.me.gender }}
    onCancel={onCancel} onSubmit={onSubmit} />
}

// ---------- 5) Sonuç ----------
function ResultScreen({ token, result, fresh, home, onHome, onShop, onGame }: {
  token: string
  result: SubmitResult; fresh: boolean; home: StudentHome; onHome: () => void; onShop: () => void; onGame?: () => void
}) {
  const assignment = home.assignment!
  useVisit(token, ['result', assignment.id])
  // Defterde payda yalnız şıklılar; yazılı cevaplar yanlış sayılmaz, öğretmene gider.
  const review = reviewItems(home.me.grade, assignment.questions)
  const book = workbookShape(home.me.grade, assignment.questions)
  const total = book ? book.choices : result.total
  const written = book && result.items.length ? result.total - result.items.length : 0
  const n = rating(result.correct, total)
  const msg = n === 3 ? (book ? 'Seçenekli soruların hepsi doğru!' : 'Hepsi doğru, süpersin!') : n === 2 ? 'Çok iyi gidiyorsun!' : 'Görevi bitirdin, aferin!'
  const preview = useStudentPreview(token)
  const animateStars = fresh && !book
  const [shown, setShown] = useState(animateStars ? 0 : result.stars_earned)
  const [shownAnswers, setShownAnswers] = useState(false)
  useEffect(() => {
    if (!animateStars) return
    let v = 0
    const step = Math.max(1, Math.ceil(result.stars_earned / 20))
    let t: number | undefined
    const start = window.setTimeout(() => {
      t = window.setInterval(() => { v = Math.min(result.stars_earned, v + step); setShown(v); if (v >= result.stars_earned) window.clearInterval(t) }, 45)
    }, 1100)
    return () => { window.clearTimeout(start); window.clearInterval(t) }
  }, [animateStars, result.stars_earned])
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
        <h1 className="result-score"><b>{result.correct}</b> / {total} {book ? 'seçenekli soru doğru' : 'doğru'}</h1>
        {written > 0 && <p className="muted">{written} yazılı cevabın {preview ? 'yalnızca denemede kaldı.' : 'öğretmenine gitti.'}</p>}
        <p className="result-cheer">{msg}</p>
        <Avatar animal={home.me.animal} equipped={home.me.equipped} seed={home.me.id} gender={home.me.gender} size={120} mood="happy" onPlay={(kind) => report(token, [kind])} />
        <div className="earned"><StarCount n={shown} big plus /></div>
        <p className="muted">yıldız kazandın</p>
        <div className="row result-actions">
          {onGame && <button className="btn purple" onClick={onGame}><Icon name="play" size={24} />Oyunu tekrar oyna</button>}
          {result.items.length > 0 && <button className="btn blue" onClick={() => { report(token, ['answers_view', assignment.id]); setShownAnswers(true); document.getElementById('answer-review')?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }}><Icon name="eye" size={24} />Cevaplarıma bak</button>}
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
                    {review?.[i].scene && <p className="rv-result-scene">{review[i].scene}</p>}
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
