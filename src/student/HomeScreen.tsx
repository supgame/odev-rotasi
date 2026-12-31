import { api } from '../data/api'
import { RaceCard } from '../race/Race'
import { previewRace, type RaceClient } from '../race/model'
import { useEffect, useMemo, useRef, useState, type Ref } from 'react'
import type { IcePrizes, StudentHome } from '../data/types'
import { Avatar } from '../avatar/Avatar'
import { SurpriseButton } from '../avatar/motion/SurpriseButton'
import { useLargePortraitSize } from './portraitSize'
import { matchWinter } from '../winter/model'
import { Notes } from '../winter/Notes'
import { questionDisplay } from './questionDisplay'
import { report, useVisit } from './activity'
import { Icon, Logo, StarCount } from '../ui/Icon'
import { IndividualTasks } from './IndividualTasks'
import { IceHonours } from './IceHonours'
import { loadDraft } from './Quiz'
import { useSocial } from './useSocial'
import { GameNotice } from './GameNotice'
import { MangalaLobby } from './MangalaLobby'
import { ChessEntrance } from '../chess/ChessEntrance'
import { Classmates } from './Classmates'
import { topicsFor } from './topics'
import { customReward } from './reward'
import { openingReader, rememberOpening, RETRY, whenOpen, type Opening } from './assignmentOpening'
import { achievements, hasUnopened, rating, shortTitle, topicKey, workbookKey } from './homework'
import { hasOpenQuestion, workbookShape } from '../data/studentRules'
import { useStudentPreview } from './previewContext'
import './HomeScreen.css'

// Planlı ödevin saatini bekler; saat öğrenilemediyse seyrek yeniden sorar. Kayıt, fotoğraf ya da gönderim sürerken,
// sekme gizliyken ve önceki istek bitmeden istek atmaz.
function useOpening(home: StudentHome, saved: Opening | null, locked: boolean, onRetry: () => Promise<void>, live: boolean) {
  const open = !!home.assignment
  const opensAt = rememberOpening(saved, home.me.id, open, home.next_opens_at)?.at ?? null
  const unknown = !open && home.next_opens_at === undefined
  const known = useRef<string | null>(null)
  const [{ update, retry, idle }] = useState(openingReader)
  const [passed, setPassed] = useState<string | null>(null)
  useEffect(() => { update(locked, onRetry) })
  useEffect(() => {
    if (!live) return
    const check = () => { void retry() }
    const missed = known.current
    known.current = opensAt
    const stops: (() => void)[] = []
    // Ödev tam iki sorgunun arasında açıldıysa saat kaybolur ama ödev gelmez: bir kez daha bak.
    if (!open && missed && missed !== opensAt && Date.parse(missed) <= Date.now()) stops.push(whenOpen(Date.now() + 2_000, idle, check, true))
    // Bir saniye pay: sunucunun saati biraz geride olabilir.
    if (opensAt) stops.push(whenOpen(Date.parse(opensAt) + 1_000, idle, check))
    return () => stops.forEach((stop) => stop())
  }, [live, open, opensAt, idle, retry])
  // Ayrı etki: başarısız yanıtlar geldikçe bekleme aralığı baştan başlamasın.
  useEffect(() => {
    if (live && unknown) return whenOpen(Date.now() + RETRY, idle, () => { void retry() })
  }, [live, unknown, idle, retry])
  // Saat öğrenilemediyse ekranda yalnız henüz gelmemiş son bilinen saat gösterilir.
  useEffect(() => {
    if (live && unknown && opensAt) return whenOpen(Date.parse(opensAt), () => true, () => setPassed(opensAt), true)
  }, [live, unknown, opensAt])
  const shown = home.next_opens_at !== undefined ? home.next_opens_at
    : opensAt && opensAt !== passed ? opensAt : undefined
  return { shown, retry }
}

export function HomeScreen({ home, onBalance, error, onRetry, onStart, onShowResult, onPractice, onStarGame, onShop, shopButton, onLogout, token, mediaDrafts, icePrizes = null, icePending = false, lastOpening = null }: {
  home: StudentHome
  onBalance: (n: number) => void
  error: string
  onRetry: () => Promise<void>
  onStart: (start: number) => void
  onShowResult: () => void
  onPractice?: () => void
  onStarGame?: () => void
  onShop: () => void
  shopButton?: Ref<HTMLButtonElement>
  onLogout: () => void
  token: string
  mediaDrafts: Map<string, string>
  icePrizes?: IcePrizes | null
  icePending?: boolean
  lastOpening?: Opening | null // oturumda son öğrenilen açılış saati; ekran yeniden kurulunca kaybolmasın
}) {
  const { me } = home
  const preview = useStudentPreview(token)
  const greeting = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (preview?.testLogin) greeting.current?.focus({ preventScroll: true })
  }, [preview])
  const race = useMemo<RaceClient>(() => preview ? preview.testRace ?? previewRace(me.display_name) : {
    request: (action, answers) => api.race(token, action, answers),
    draftKey: 'carpma-29-' + api.mode + '-' + me.id,
  }, [preview, token, me.id, me.display_name])
  useVisit(token, ['home'])
  const [locked, setLocked] = useState(false) // ses kaydı / fotoğraf hazırlanırken ekrandan çıkılmasın
  const social = useSocial(preview ? null : token, locked, onBalance, onLogout)
  const { shown, retry } = useOpening(home, lastOpening, locked, onRetry, !preview)
  return (
    <main className="page kampus home-campus">
      <header className="kampus-bar">
        <div className="kampus-bar-inner">
          <Logo />
          <div className="home-bar-actions">
            {preview?.testLogin && <button type="button" className="home-shop" onClick={onLogout}><Icon name="door" size={20} />Çıkış</button>}
            <StarCount n={me.stars} />
            <button type="button" className="home-shop" ref={shopButton} disabled={locked} onClick={onShop}><Icon name="bag" size={24} />Dükkân</button>
          </div>
        </div>
      </header>

      <div className="kampus-inner home-grid">
        <div className="home-tasks">
          <h1 className="home-hello" ref={greeting} tabIndex={-1}>Merhaba {me.display_name}!</h1>
          {preview?.testLogin && <p className="race-preview">{me.grade}. sınıf · Yalnız sen görürsün.</p>}
          {(me.grade === 4 || preview?.testRace) && <RaceCard client={race} locked={locked} preview={!!preview} />}
          {!preview && <GameNotice home={home} social={social} locked={locked} />}
          <IndividualTasks key={token} token={token} studentId={me.id} drafts={mediaDrafts} onSessionExpired={onLogout} onLock={setLocked}>
            <CommonTasks token={token} home={{ ...home, next_opens_at: shown }} error={error} onRetry={retry} onStart={onStart} onShowResult={onShowResult} onPractice={onPractice} onStarGame={onStarGame} />
            {(!preview || preview.testLogin) && <IceHonours privatePlayer={preview?.testLogin} prizes={preview ? preview.testPrizes ?? null : icePrizes} pending={!preview && icePending} />}
            <ChessEntrance me={me} token={token} locked={locked} />
            {(!preview || preview.testLogin) && <MangalaLobby soloOnly={!!preview} onRefresh={onRetry} hasClassmates={home.classmates.length > 0} social={social} locked={locked} />}
          </IndividualTasks>
        </div>

        <Corner token={token} home={home} />

        <Classmates social={preview ? undefined : social} home={home} token={token} locked={locked} />
      </div>

      {!preview && <>
        <p className="home-privacy">Öğretmenin girişlerini ve burada yaptığın işlemleri görebilir. Sınıf arkadaşların son etkinliğini yaklaşık olarak görür.</p>
        <button type="button" className="home-leave" disabled={locked} onClick={onLogout}><Icon name="door" size={20} />Ben {me.display_name} değilim</button>
      </>}
    </main>
  )
}

export function CommonTasks({ token, home, error, onRetry, onStart, onShowResult, onPractice, onStarGame, hidePreparation }: {
  hidePreparation?: boolean
  token: string; home: StudentHome; error: string; onRetry: () => Promise<void>; onStart: (start: number) => void
  onShowResult: () => void; onPractice?: () => void; onStarGame?: () => void
}) {
  const { assignment: a, my_result: r, me } = home
  const preview = useStudentPreview(token)
  const [busy, setBusy] = useState(false)
  // Defter tek parça açılır; açık uçlu ama tanınmayan set eski teste düşmez.
  const book = a ? workbookShape(me.grade, a.questions) : null
  const broken = !!a && !book && hasOpenQuestion(a.questions)
  const winter = matchWinter(a, me.grade)
  const topics = a && !book && !broken ? topicsFor(winter ? { ...a, title: winter.title } : a) : []
  const preparation = a?.questions[0] && questionDisplay(a.questions[0].text, 0).preparation
  const answers = a && !r && !book && !broken ? loadDraft(me.id, a, preview?.drafts)?.answers : undefined
  const keys = a ? book ? [workbookKey(a.id)] : topics.map(t => topicKey(a.id, t.start)) : []
  const fresh = !!a && !r && !broken && (preview ? keys.some(key => !preview.opened.has(key)) : hasUnopened(me.id, keys))
  async function retry() {
    setBusy(true)
    try { await onRetry() } finally { setBusy(false) }
  }
  return (
    <section className="hw-group hw-common" aria-labelledby="hw-common-title">
      <h2 id="hw-common-title">Ortak ödevlerimiz{fresh && <span className="hw-alert" role="img" aria-label="Açılmamış ödev var">! Yeni</span>}</h2>
      {a && r ? (
        <div className={'hw-row hw-complete' + (onStarGame ? ' hw-playable' : '')}>
          <span id="hw-done">{book || broken ? shortTitle(a.title) : topics.map((t) => t.title).join(' / ')}<small>Tamamladın</small></span>
          {onStarGame && <button type="button" className="btn purple" aria-describedby="hw-done" onClick={onStarGame}><Icon name="play" size={22} />Buzda Gol</button>}
          <button type="button" className="btn blue" aria-describedby="hw-done" onClick={onShowResult}>Cevaplarıma bak</button>
        </div>
      ) : a && broken ? <p className="hw-problem" role="status">Bu ödev açılamadı. Öğretmenine haber ver.</p>
      : a && book ? <>
        <p className="hw-deadline">Son teslim <time dateTime={a.closes_at}>{assignmentDate(a.closes_at, { day: 'numeric', month: 'short' })} · {assignmentClock(a.closes_at)}</time></p>
        <div className="hw-row">
          <span id="hw-workbook">{shortTitle(a.title)}<small>{book.choices} seçenekli, {book.open} yazılı soru</small></span>
          <button type="button" className="btn" aria-describedby="hw-workbook" onClick={() => onStart(0)}>{fresh ? 'Başla' : 'Devam et'}</button>
        </div>
      </> : a ? <>
        <p className="hw-deadline">Son teslim <time dateTime={a.closes_at}>{assignmentDate(a.closes_at, { day: 'numeric', month: 'short' })} · {assignmentClock(a.closes_at)}</time></p>
        {preparation && !hidePreparation && (
          <div className="hw-preparation" role="note" aria-labelledby="hw-preparation-title">
            <h3 id="hw-preparation-title"><Icon name="pencil" size={24} />Başlamadan önce</h3>
            <p>{preparation}</p>
          </div>
        )}
        {winter && <>
          <p className="winter-begin">Önce bir örneğe bak. Sonra istediğin dersten başla.</p>
          <Notes notes={winter.notes} />
          <p className="winter-begin">Dersleri bitirince Kızak Postası ve Bilgi Kupası seni bekliyor.</p>
        </>}
        {topics.map((topic, index) => {
          const end = topics[index + 1]?.start ?? a.questions.length
          const total = end - topic.start
          const marked = answers ? a.questions.slice(topic.start, end).filter((q) => answers[q.id] !== undefined).length : 0
          const label = marked === 0 ? 'Başla' : marked === total ? 'Kontrol et' : 'Devam et'
          return (
            <div className="hw-row" key={topic.start}>
              <span id={'hw-topic-' + topic.start}>{topic.title}{winter && !marked && <small>{total} soru</small>}{marked > 0 && <small>{marked}/{total} soru işaretlendi</small>}</span>
              <button type="button" className="btn" aria-describedby={'hw-topic-' + topic.start}
                onClick={() => onStart(topic.start)}>{label}</button>
            </div>
          )
        })}
      </> : home.next_opens_at ? <Scheduled at={home.next_opens_at} topics={home.next_topics} />
        : !error && (home.next_opens_at === undefined
          ? <p className="hw-problem" role="status">Ödev takvimine ulaşılamadı.
            <button type="button" className="link hw-retry" disabled={busy} onClick={() => void retry()}>{busy ? 'Yükleniyor…' : 'Yeniden dene'}</button>
          </p>
          : <p className="hw-empty">Şu an açık ortak ödev yok.</p>)}
      {error && <p className="hw-problem" role="alert">{error}
        <button type="button" className="link hw-retry" disabled={busy} onClick={() => void retry()}>{busy ? 'Yükleniyor…' : 'Yeniden dene'}</button>
      </p>}
      {onPractice && <button type="button" className="btn small ghost preview-practice" onClick={onPractice}>Ortak ödevi dene</button>}
    </section>
  )
}

const assignmentDate = (at: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul', ...options }).format(new Date(at))
const assignmentClock = (at: string) =>
  assignmentDate(at, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).replace(':', '.')

function Scheduled({ at, topics }: { at: string; topics?: string[] }) {
  return (
    <>
      {topics?.length ? (
        <ul className="hw-soon-topics">
          {topics.map((topic, index) => <li className="hw-row" key={index}>{topic}</li>)}
        </ul>
      ) : null}
      <div className="hw-row hw-soon">
        <span>{!topics?.length && 'Haftalık tekrar'}
          <small>{assignmentDate(at, { day: 'numeric', month: 'long' })} {assignmentDate(at, { weekday: 'long' })} günü açılacak</small>
        </span>
        <time dateTime={at}>Saat {assignmentClock(at)}</time>
      </div>
    </>
  )
}

// Sandık sınıfın ilerlemesini her zaman gösterir. Ödül metnini öğretmen seçer.
function Corner({ home, token }: { home: StudentHome; token: string }) {
  const [pulse, setPulse] = useState(0)
  const portrait = useLargePortraitSize()
  const { me, goal: g, assignment: a, my_result: r } = home
  const [all, setAll] = useState(false)
  const reward = customReward(g.reward)
  const pct = Math.min(100, Math.floor((g.current / Math.max(1, g.target)) * 100))
  const done = achievements(home.past, a?.title, r, a ? workbookShape(me.grade, a.questions)?.choices : undefined)
  const earned = done.reduce((sum, p) => sum + p.stars_earned, 0)
  return (
    <section className="home-corner" aria-labelledby="home-corner-title">
      <div className="corner-stage">
        <h2 id="home-corner-title">Köşem</h2>
        <Avatar animal={me.animal} equipped={me.equipped} seed={me.id} gender={me.gender} size={portrait} pet interactive pulse={pulse} onPlay={(kind) => report(token, [kind])} />
        <SurpriseButton background={me.equipped.bg} onPlay={() => setPulse(n => n + 1)} />
      </div>

      <div className={'corner-goal' + (pct >= 100 ? ' full' : '')}>
        <Icon name={pct >= 100 ? 'chest-open' : 'chest'} size={48} />
        <div>
          <h3>{pct >= 100 ? 'Sınıf sandığı açıldı!' : 'Sınıf sandığı'}</h3>
          {reward && <p>{reward}</p>}
          <div className="corner-meter" role="progressbar" aria-label="Sınıfın yıldız hedefi" aria-valuemin={0} aria-valuemax={g.target} aria-valuenow={Math.min(g.current, g.target)}>
            <i style={{ width: pct + '%' }} />
          </div>
          <small>Sınıfça {g.current} / {g.target} yıldız</small>
        </div>
      </div>

      <div className="corner-done">
        <h3>Başardıklarım</h3>
        {done.length ? <>
          <p className="corner-total">{done.length} görev bitti, {earned} yıldız topladın.</p>
          <ul>
            {(all ? done : done.slice(0, 3)).map((p, i) => (
              <li key={i}>
                <span className="corner-stars" role="img" aria-label={`3 üzerinden ${rating(p.correct, p.total)} yıldız`}>
                  {[0, 1, 2].map((k) => <Icon key={k} name="star" size={16} className={k < rating(p.correct, p.total) ? '' : 'off'} />)}
                </span>
                <span className="corner-title">{shortTitle(p.title)}</span>
                <small>{p.correct}/{p.total} doğru</small>
              </li>
            ))}
          </ul>
          {done.length > 3 && <button type="button" className="corner-more" aria-expanded={all} onClick={() => { report(token, ['reward']); setAll(!all) }}>{all ? 'Daha az göster' : 'Hepsini göster'}</button>}
        </> : <p className="corner-total">Bitirdiğin ortak ödevler burada görünecek.</p>}
      </div>
    </section>
  )
}
