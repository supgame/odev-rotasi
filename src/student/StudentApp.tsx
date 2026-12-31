import { useCallback, useEffect, useRef, useState } from 'react'
import { api, CLASS_CODE } from '../data/api'
import { questionDisplay } from './questionDisplay'
import { report, useVisit } from './activity'
import { errText, type Gender, type RosterStudent, type StudentHome, type SubmitResult } from '../data/types'
import { Avatar } from '../avatar/Avatar'
import { Icon, Logo, StarCount } from '../ui/Icon'
import { Quiz } from './Quiz'
import { usePresence } from './useSocial'
import { completeWinter, matchWinter } from '../winter/model'
import { WinterReview } from '../winter/Activity'
import { readable } from '../winter/readable'
import { WinterGame } from '../winter/WinterGame'
import { CommonTasks, HomeScreen } from './HomeScreen'
import { markOpened, rating, workbookKey } from './homework'
import { hasOpenQuestion, workbookShape } from '../data/studentRules'
import { Workbook } from '../workbook/Workbook'
import { homeRequests } from './homeRequests'
import { rememberOpening, type Opening } from './assignmentOpening'
import { Shop } from './Shop'
import { Confetti } from './Confetti'
import { CARD_COLORS, byName, initials, longestWord } from './SinifIsim'
import { WeekClock } from '../review/WeekClock'
import { ReviewHomework } from '../review/ReviewHomework'
import { ReviewGame } from '../review/Game'
import { StarGame } from '../review/StarGame'
import { useIceContest } from '../review/useGameClosing'
import { readIcePrizes } from '../review/scores'
import { completeStarResult, isStarSet, submitForStarGame } from '../review/starAccess'
import { reviewItems } from '../review/ReviewBank'
import { PREVIEW_TOKEN, StudentPreviewContext, useStudentPreview, type PreviewContext } from './previewContext'
import './student.css'

const TOKEN_KEY = 'odevrotasi_token'
const getToken = () => { try { return localStorage.getItem(TOKEN_KEY) } catch { return null } }
const setToken = (t: string | null) => {
  try { if (t) localStorage.setItem(TOKEN_KEY, t); else localStorage.removeItem(TOKEN_KEY) } catch { /* boş */ }
}

// Henüz seçim yapılmadıysa ilk girişte cinsiyet sorulur. Yarım kalan seçim sonraki girişte yeniden açılır.
const ASK_KEY = (id: string) => 'odevrotasi_ask_gender_' + id
const askLater = (id: string, on: boolean) => {
  try { if (on) localStorage.setItem(ASK_KEY(id), '1'); else localStorage.removeItem(ASK_KEY(id)) } catch { /* boş */ }
}
const mustAsk = (id: string) => { try { return localStorage.getItem(ASK_KEY(id)) === '1' } catch { return false } }

type Screen = 'pick' | 'pin' | 'home' | 'quiz' | 'result' | 'game' | 'star' | 'shop' | 'winter'

export function StudentApp() {
  return <StudentScreens />
}

export function StudentPreview({ context, onExit, onPractice, assignmentOnly }: {
  context: PreviewContext; assignmentOnly?: boolean; onExit: () => void; onPractice?: () => void
}) {
  return <StudentPreviewContext.Provider value={context}>
    <StudentScreens previewExit={onExit} assignmentOnly={assignmentOnly} onPractice={onPractice} />
  </StudentPreviewContext.Provider>
}

function StudentScreens({ previewExit, onPractice, assignmentOnly }: { assignmentOnly?: boolean; previewExit?: () => void; onPractice?: () => void }) {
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
  const [rejectedStarSet, setRejectedStarSet] = useState<string | null>(null)
  const [starSet, setStarSet] = useState<StudentHome['assignment']>(null)
  const currentSet = home?.assignment
  const currentGrade = home?.me.grade
  useEffect(() => {
    if (!currentSet || !currentGrade) return
    let current = true
    void isStarSet(currentGrade, currentSet.questions).then(matches => {
      if (current) setStarSet(matches ? currentSet : null)
    })
    return () => { current = false }
  }, [currentGrade, currentSet])
  const [fresh, setFresh] = useState(false) // sonuç ekranı az önce mi gönderildi (konfeti + sayaç)
  const [err, setErr] = useState('')
  const [startIndex, setStartIndex] = useState(0)
  const [mediaDrafts] = useState(() => preview?.taskDrafts ?? new Map<string, string>())
  const [opening, setOpening] = useState<Opening | null>(null)
  // Defter gönderimi: aynı anda ikinci istek gitmez, başarılı gönderimden sonra aynı oturumda yinelenmez.
  const workbookSending = useRef<Promise<void> | null>(null)
  const workbookSent = useRef<string | null>(null)

  const onBalance = useCallback((stars: number) => {
    if (token !== activeToken.current) return
    setHome(h => h && h.me.stars !== stars ? { ...h, me: { ...h.me, stars } } : h)
  }, [token])

  const shopButton = useRef<HTMLButtonElement>(null)
  const returnFromShop = useRef(false)
  const openShop = () => {
    returnFromShop.current = true
    setScreen('shop')
  }

  const showHome = useCallback((saved: StudentHome) => {
    setHome(saved)
    setOpening((last) => rememberOpening(last, saved.me.id, !!saved.assignment, saved.next_opens_at))
    setErr('')
  }, [])

  const clearSession = useCallback(() => {
    activeToken.current = null
    requests.reset(null)
    setResult(null); setReviewHome(null); setStarSet(null); setRejectedStarSet(null); setFresh(false)
    mediaDrafts.clear()
    returnFromShop.current = false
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

  const targetStarSet = screen === 'star' ? reviewHome?.assignment : starSet === currentSet ? currentSet : null
  const targetClosesAt = targetStarSet?.closes_at
  const liveIceToken = !preview && api.mode === 'canli' && api.icePrizes ? token : null
  const { prizes: icePrizes, closed: iceClosed, checking: iceChecking, resultsPending } = useIceContest({
    token: liveIceToken,
    read: readIcePrizes,
    active: !!home && (screen === 'home' || screen === 'star' || (screen === 'result' && !!targetClosesAt)),
    targetClosesAt,
    onSessionExpired: logout,
  })

  const starClosed = iceClosed || (!!rejectedStarSet && rejectedStarSet === targetStarSet?.id)
  const deadlineRejected = useCallback(() => {
    if (activeToken.current === token && reviewHome?.assignment) setRejectedStarSet(reviewHome.assignment.id)
  }, [reviewHome, token])

  usePresence(preview || !home ? null : token, logout)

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
  useEffect(() => {
    window.scrollTo(0, 0)
    if (screen !== 'home' || !returnFromShop.current) return
    returnFromShop.current = false
    shopButton.current?.focus()
  }, [screen])

  if (!previewExit && screen === 'pick') return <PickName onPick={(s) => { setChosen(s); setScreen('pin') }} />
  if (!previewExit && screen === 'pin' && chosen)
    return (
      <PinScreen
        student={chosen}
        onBack={() => setScreen('pick')}
        onDone={(t) => {
          if (!chosen.gender) askLater(chosen.id, true)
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
      token={token} drafts={preview?.drafts} topicStart={assignmentOnly ? startIndex : undefined} onCancel={() => setScreen('home')}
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
    return <WorkbookScreen key={id} isolatedPreview={assignmentOnly} token={token!} home={home}
      onCancel={assignmentOnly && previewExit ? previewExit : () => setScreen('home')} onSubmit={submitWorkbook} />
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
          const assignment = home.assignment!
          const star = starSet === assignment || await isStarSet(home.me.grade, assignment.questions)
          if (!requests.current(token)) return
          const send = () => studentApi.submit(token!, assignment.id, answers)
          if (star) {
            const completed = await submitForStarGame(home, send, () => studentApi.home(token!))
            if (!requests.current(token)) return
            requests.reset(token)
            showHome(completed)
            setReviewHome(completed)
            setResult(completed.my_result); setFresh(true)
            setScreen(!starClosed && completeStarResult(assignment.questions, completed.my_result) ? 'star' : 'result')
          } else {
            const winter = matchWinter(assignment, home.me.grade)
            let r: SubmitResult
            try { r = await send() } catch (error) {
              // Sunucuda tamamlanmış teslimi yeniden göndermeden kurtar.
              if (!winter || !requests.current(token)) throw error
              const saved = await studentApi.home(token!).catch(() => null)
              if (!saved || saved.me.id !== home.me.id || saved.me.grade !== home.me.grade ||
                  saved.assignment?.id !== assignment.id || !saved.my_result ||
                  !matchWinter(saved.assignment, saved.me.grade) || !completeWinter(saved.assignment, saved.my_result)) throw error
              r = saved.my_result
            }
            if (!requests.current(token)) return
            setResult(r); setFresh(true)
            if (winter && completeWinter(assignment, r)) {
              setReviewHome({ ...home, my_result: r }); setScreen('winter')
            } else setScreen('result')
          }
          void refresh()
        }}
      />
    )
  if (screen === 'winter' && reviewHome?.assignment) {
    const pack = matchWinter(reviewHome.assignment, reviewHome.me.grade)
    if (pack) return <WinterGame pack={pack} assignmentId={reviewHome.assignment.id}
      token={preview || api.mode === 'demo' ? null : token}
      onExit={() => { setFresh(false); setScreen('result') }} />
  }
  if (screen === 'star' && reviewHome?.assignment)
    return <StarGame key={reviewHome.assignment.id} me={reviewHome.me} assignmentId={reviewHome.assignment.id}
      closesAt={reviewHome.assignment.closes_at} token={preview || api.mode === 'demo' ? null : token}
      closed={starClosed} checking={iceChecking} icePrizes={icePrizes} onDeadlineRejected={deadlineRejected} onSessionExpired={logout} onExit={() => setScreen('result')} />
  const launchStar = !starClosed && !iceChecking && home.assignment && starSet === home.assignment && completeStarResult(home.assignment.questions, home.my_result)
    ? () => { setReviewHome(home); setResult(home.my_result); setFresh(false); setScreen('star') }
    : undefined
  if (screen === 'game' && reviewHome?.assignment)
    return <ReviewGame week={reviewHome.assignment.questions[0]?.id.startsWith('sunu2-')} me={reviewHome.me} assignmentId={reviewHome.assignment.id} token={preview ? null : token}
      onExit={() => setScreen('result')} />
  if (screen === 'result' && result && (reviewHome?.assignment || home.assignment)) {
    const resultHome = reviewHome?.assignment?.id === home.assignment?.id ? home : reviewHome ?? home
    const pack = matchWinter(resultHome.assignment, resultHome.me.grade)
    const launchWinter = pack && completeWinter(resultHome.assignment, result)
      ? () => { setReviewHome(resultHome); setFresh(false); setScreen('winter') } : undefined
    const replay = reviewItems(resultHome.me.grade, resultHome.assignment?.questions ?? [])
    return <ResultScreen fromStar={!!reviewHome && !replay} token={token!} result={result} fresh={fresh} home={resultHome} onHome={assignmentOnly && previewExit ? previewExit : () => { setReviewHome(null); setScreen('home') }} onShop={assignmentOnly ? undefined : openShop}
      onGame={resultHome.assignment?.id !== home.assignment?.id ? undefined : replay
        ? () => { setReviewHome(resultHome); setFresh(false); setScreen('game') } : launchWinter ?? launchStar} />
  }
  if (screen === 'shop')
    return <Shop key={home.me.id} home={home} token={token!} onBack={() => {
      refresh()
      setScreen('home')
    }}
      onChange={(saved) => {
        if (!requests.current(token)) return
        requests.reset(token)
        showHome(saved)
      }} onSessionExpired={logout} />

  const start = (index: number) => { setReviewHome(null); setStartIndex(index); setScreen('quiz') }
  const showResult = () => { setReviewHome(null); setResult(home.my_result); setFresh(false); setScreen('result') }
  if (assignmentOnly && preview) return (
    <main className="page kampus home-campus">
      <div className="kampus-inner teacher-assignment-topics">
        <h1>{home.assignment?.title}</h1>
        <CommonTasks hidePreparation={preview.opened.size > 0} token={token!} home={home} error={err} onRetry={refresh} onStart={start} onShowResult={showResult} onStarGame={launchStar} />
      </div>
    </main>
  )
  return (
    <HomeScreen key={token} onBalance={onBalance}
      home={home}
      error={err}
      onRetry={refresh}
      mediaDrafts={mediaDrafts}
      lastOpening={opening}
      icePrizes={icePrizes}
      icePending={resultsPending}
      onStarGame={launchStar}
      onStart={start}
      onShowResult={showResult}
      onPractice={onPractice}
      onShop={openShop} shopButton={shopButton}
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

function focusEntrance(title: HTMLHeadingElement | null) {
  if (!title) return
  window.scrollTo(0, 0)
  title.focus({ preventScroll: true })
}

export function PlayerLogin({ enter }: { enter: (student: RosterStudent, pin: string) => Promise<void> }) {
  const [chosen, setChosen] = useState<RosterStudent | null>(null)
  return chosen
    ? <PinScreen student={chosen} onBack={() => setChosen(null)} onPlayer={pin => enter(chosen, pin)} />
    : <PickName onPick={setChosen} privatePlayers />
}

function PickName({ onPick, privatePlayers = false }: { privatePlayers?: boolean; onPick: (s: RosterStudent) => void }) {
  const [list, setList] = useState<RosterStudent[] | null>(null)
  const [cls, setCls] = useState('')
  const [err, setErr] = useState('')
  useEffect(() => {
    const read = privatePlayers
      ? api.tTestProfiles().then(students => ({ className: 'Oyuncu girişi', students }))
      : api.roster(CLASS_CODE)
    read.then(r => {
      setList(r.students.filter(s => !!s.is_test === privatePlayers))
      setCls(r.className)
    }).catch(e => setErr(errText(e)))
  }, [privatePlayers])
  if (!privatePlayers && err) return <Loading text={err} onRetry={() => window.location.reload()} />
  if (err || (privatePlayers && list?.length === 0)) return <div className="center">
    <section className="panel"><p role="alert">{err || 'Bu sınıfta özel oyuncu yok.'}</p>
      <a className="btn ghost" href="#/ogretmen">Öğretmen paneline dön</a>
    </section>
  </div>
  if (!list) return <Loading />
  const portraits = [...list].sort(byName).map((student, index) => ({ student, color: CARD_COLORS[index % CARD_COLORS.length] }))
  return (
    <main className={'page album kampus' + (privatePlayers ? ' private-players' : '')}>
      <CampusHeader className={cls} />
      <section className="album-intro" aria-labelledby="kampus-title">
        <div className="cover-copy kampus-inner">
          <h1 id="kampus-title" tabIndex={-1} ref={privatePlayers ? focusEntrance : undefined}>{privatePlayers ? 'Sınıfını seç' : 'Adını seç'}</h1>
          {privatePlayers ? <>
            <p>Bu oyuncuları yalnız sen görürsün. Denemelerin sınıfın sonuçlarını değiştirmez.</p>
            <a className="link" href="#/ogretmen">Öğretmen paneline dön</a>
          </> : <p>Sınıfını bul, adına dokun.</p>}
        </div>
      </section>
      <div className="kampus-inner kampus-roster-list">
        {!list.length && <p className="panel center-text">Henüz öğrenci eklenmedi. Öğretmenine haber ver.</p>}
        {[3, 4].filter(g => list.some(s => s.grade === g)).map((g) => (
          <section key={g} className={'class-group g' + g} aria-labelledby={'grade-' + g}>
            <h2 id={'grade-' + g}><span>{g}. sınıf</span></h2>
            <div className="name-grid">
              {portraits.filter(({ student }) => student.grade === g).map(({ student: s, color }) => (
                <button type="button" key={s.id} className="player-card" aria-label={privatePlayers ? `${s.display_name}, ${s.grade}. sınıf` : undefined} style={{ ['--pc' as string]: color }} onClick={() => onPick(s)}>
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
function PinScreen({ student, onBack, onDone, onPlayer }: {
  student: RosterStudent; onBack: () => void
} & ({ onPlayer: (pin: string) => Promise<void>; onDone?: never } | { onPlayer?: never; onDone: (token: string) => void })) {
  const pinLength = onPlayer ? 4 : 5
  const [pin, setPinState] = useState('')
  const pinRef = useRef('') // hızlı dokunuşlarda (aynı karede iki tuş) rakam kaybolmasın
  const setPin = (v: string) => { pinRef.current = v; setPinState(v) }
  const [err, setErr] = useState('')
  const [shake, setShake] = useState(false)
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)

  function erase() {
    if (busyRef.current) return
    setPin(pinRef.current.slice(0, -1))
  }

  function fail(m: string) { setErr(m); setPin(''); setShake(true) }
  async function full(p: string) {
    busyRef.current = true
    setBusy(true)
    try {
      if (onPlayer) await onPlayer(p)
      else onDone(await api.login(CLASS_CODE, student.id, p))
    } catch (e) { fail(errText(e)) } finally { busyRef.current = false; setBusy(false) }
  }
  function press(d: string) {
    if (busyRef.current || pinRef.current.length >= pinLength) return
    setErr('')
    setShake(false)
    const p = pinRef.current + d
    setPin(p)
    if (p.length === pinLength) void full(p)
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
        <button className="icon-btn kampus-back" disabled={busy} onClick={onBack} aria-label="Ben değilim"><Icon name="back" size={20} /> Ben değilim</button>
        <section className={'panel pin-panel' + (shake ? ' shake' : '')} aria-labelledby="kampus-pin-title">
          <div className="kampus-pin-identity">
            <span className="kampus-pin-portrait">
              <span className="kampus-initials" aria-hidden="true">{initials(student.display_name)}</span>
            </span>
            <h2 style={{ ['--len' as string]: longestWord(student.display_name) }}>{student.display_name}</h2>
          </div>
          <div className="kampus-pin-entry">
            <h1 className="say" id="kampus-pin-title" tabIndex={-1} ref={focusEntrance} aria-describedby="pin-hint">Şifreni gir</h1>
            <p className="hint pin-hint" id="pin-hint">{onPlayer ? `${student.grade}. sınıf · 4 haneli oyuncu şifreni gir.` : `Öğretmeninin verdiği ${pinLength} haneli şifreyi kullan.`}</p>
            <div className="pin-slots" role="status" aria-label={`${pinLength} rakamdan ${pin.length} tanesi girildi`}>
              {Array.from({ length: pinLength }, (_, i) => <span key={i} className={i < pin.length ? 'on' : ''}>{i < pin.length && <Icon name="star" size={26} />}</span>)}
            </div>
            <p className={'err pin-err' + (err ? ' has-error' : '')} role="alert">{err}</p>
            <div className="pinpad" aria-busy={busy}>
              {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'].map((k, i) =>
                k === '' ? <span key={i} /> : k === 'del' ? (
                  <button key={i} type="button" className="del" aria-disabled={busy} onClick={erase} aria-label="Sil"><Icon name="backspace" size={28} /></button>
                ) : (
                  <button key={i} type="button" aria-disabled={busy} onClick={() => press(k)} aria-label={`Rakam ${k}`}>{k}</button>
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
function WorkbookScreen({ token, home, onCancel, onSubmit, isolatedPreview }: {
  isolatedPreview?: boolean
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
  return <Workbook isolatedPreview={isolatedPreview} grade={home.me.grade} loadHtml={loadHtml} studentId={studentId} assignmentId={id} preview={!!preview}
    token={preview ? null : token} name={home.me.display_name}
    avatar={{ animal: home.me.animal, equipped: home.me.equipped, seed: home.me.id, gender: home.me.gender }}
    onCancel={onCancel} onSubmit={onSubmit} />
}

// ---------- 5) Sonuç ----------
function ResultScreen({ token, result, fresh, home, onHome, onShop, onGame, fromStar }: {
  fromStar: boolean
  token: string
  result: SubmitResult; fresh: boolean; home: StudentHome; onHome: () => void; onShop?: () => void; onGame?: () => void
}) {
  const assignment = home.assignment!
  useVisit(token, ['result', assignment.id])
  const resultTitle = useRef<HTMLHeadingElement>(null)
  const canPlay = !!onGame
  const couldPlay = useRef(canPlay)
  useEffect(() => {
    if (fromStar) resultTitle.current?.focus({ preventScroll: true })
  }, [fromStar])
  useEffect(() => {
    if (couldPlay.current && !canPlay && document.activeElement === document.body) resultTitle.current?.focus()
    couldPlay.current = canPlay
  }, [canPlay])
  // Defterde payda yalnız şıklılar; yazılı cevaplar yanlış sayılmaz, öğretmene gider.
  const review = reviewItems(home.me.grade, assignment.questions)
  const book = workbookShape(home.me.grade, assignment.questions)
  const winter = matchWinter(assignment, home.me.grade)
  const showText = winter ? readable : (text: string) => text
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
        <button className="icon-btn" onClick={onHome} aria-label={onShop ? 'Ana sayfa' : 'Ödevlere dön'}><Icon name="home" size={30} /></button>
        <span className="grow" />
        {!fresh && <StarCount n={home.me.stars} />}
      </div>
      <section className="panel result">
        <span className="ribbon gold"><Icon name="trophy" size={28} />Görev tamam!</span>
        <div className="big-stars3">
          {[0, 1, 2].map((i) => <Icon key={i} name="star" size={i === 1 ? 65 : 48} className={i < n ? 'on' : 'off'} />)}
        </div>
        <h1 className="result-score" ref={resultTitle} tabIndex={-1}><b>{result.correct}</b> / {total} {book ? 'seçenekli soru doğru' : 'doğru'}</h1>
        {written > 0 && <p className="muted">{written} yazılı cevabın {preview ? 'yalnızca denemede kaldı.' : 'öğretmenine gitti.'}</p>}
        <p className="result-cheer">{msg}</p>
        <Avatar animal={home.me.animal} equipped={home.me.equipped} seed={home.me.id} gender={home.me.gender} size={120} mood="happy" onPlay={(kind) => report(token, [kind])} />
        <div className="earned"><StarCount n={shown} big plus /></div>
        <p className="muted">yıldız kazandın</p>
        <div className="row result-actions">
          {onGame && <button className="btn purple" onClick={onGame}><Icon name="play" size={24} />Oyunu tekrar oyna</button>}
          {result.items.length > 0 && <button className="btn blue" onClick={() => { report(token, ['answers_view', assignment.id]); setShownAnswers(true); document.getElementById('answer-review')?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }}><Icon name="eye" size={24} />Cevaplarıma bak</button>}
          <button className="btn ghost" onClick={onHome}><Icon name="home" size={24} />{onShop ? 'Ana sayfa' : 'Ödevlere dön'}</button>
          {onShop && <button className="shop-quiet" onClick={onShop}><Icon name="bag" size={22} />Dükkân</button>}
        </div>
      </section>
      {result.items.length > 0 && (
        <section id="answer-review" className={'panel answer-review' + (shownAnswers ? ' answer-highlight' : '')}>
          <span className="ribbon blue"><Icon name="eye" size={24} />Cevapların</span>
          <div className={'review-list' + (winter ? ' winter-reviews' : '')}>
            {assignment.questions.map((q, i) => {
              const it = result.items.find((x) => x.id === q.id)
              if (!it) return null
              return (
                <div key={q.id} className={'review ' + (it.ok ? 'ok' : 'no')}>
                  <span className="mark"><Icon name={it.ok ? 'check' : 'x'} size={20} /></span>
                  <div>
                    <p className="q-no">{i + 1}. soru · {it.ok ? 'doğru' : 'yanlış'}</p>
                    {winter ? <WinterReview item={winter.questions[i]} /> : <p className="q-text">{questionDisplay(q.text, i).text}</p>}
                    {review?.[i].clock && <WeekClock time={review[i].clock!} />}
                    {review?.[i].scene && <p className="rv-result-scene">{review[i].scene}</p>}
                    {!it.ok && <p>Senin cevabın: <s>{it.given === null ? 'boş' : showText(q.options[it.given])}</s></p>}
                    {!it.ok && <p>Doğru cevap <strong className="correct-answer">{showText(q.options[it.answer])}</strong></p>}
                    {it.explanation && <p className="explain">{showText(it.explanation)}</p>}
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
