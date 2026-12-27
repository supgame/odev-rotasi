import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Color, PieceSymbol } from 'chess.js'
import { fx } from '../avatar/catalog'
import type { StudentHome } from '../data/types'
import { GuideBoard, MiniPlay, Play } from './Play'
import { miniNames, miniPieces, nextMini, type Mini } from './mini'
import { Piece } from './Piece'
import { Mark } from './Symbol'
import { chapters, lessons } from './lessons'
import { newMatch, outcome, position, rivals, sideName, type Level, type Match, type Mode } from './match'
import { advanceBadges, changedMatchNotice, dailyCompletionDay, dailyIndex, dailyRefreshDelay, dailyVisitAt, istanbulDay, notebookStore, sameMatch, saveFeedback, type DailyVisit, type Shelf, type Notebook, type NotebookPatch } from './save'
import { createPieceAudio } from './sound'
import './club.css'

const slots = Object.keys(rivals) as Level[]
const pieces: PieceSymbol[] = ['p', 'r', 'n', 'b', 'q', 'k']
type Place = 'start' | 'map' | 'guide' | 'match' | 'lesson' | 'mini'
type PendingAction = 'close' | 'resume' | 'daily' | 'unsaved'

export default function ChessClub({ me, preview, onClose }: {
  me: StudentHome['me']; preview?: Shelf; onClose: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const [store] = useState(() => notebookStore(me.id, preview))
  const [book, setBook] = useState(() => store.read())
  const [place, setPlace] = useState<Place>('start')
  const currentBook = useRef(book)
  const currentPlace = useRef(place)
  const lastWrite = useRef(0)
  const settled = useRef(0)
  const lostMove = useRef(false)
  const failed = useRef(false)
  const intent = useRef<PendingAction | null>(null)
  const resumeFrom = useRef<Match | undefined>(undefined)
  const [waiting, setWaiting] = useState<PendingAction | null>(null)
  const cancelWait = useRef<HTMLButtonElement>(null)
  const returnFocus = useRef<HTMLElement | null>(null)
  const [lesson, setLesson] = useState(0)
  const [mini, setMini] = useState<Mini>({ piece: 'q', target: 2 })
  const miniButton = useRef<HTMLButtonElement>(null)
  const returnToMini = useRef(false)
  const [mode, setMode] = useState<Mode>(book.match?.mode ?? 'computer')
  const [level, setLevel] = useState<Level>(book.match?.level ?? 'easy')
  const [side, setSide] = useState<Color>(book.match?.side ?? 'w')
  const [audio] = useState(createPieceAudio)
  const [notice, setNotice] = useState('')
  const [dailyVisit, setDailyVisit] = useState<DailyVisit>()
  const daily = !!dailyVisit
  const [requested, setReplace] = useState<Match | false>(false)
  const replace = !!requested && sameMatch(requested, book.match)
  const startButton = useRef<HTMLButtonElement>(null)
  const replaced = useRef(false)
  useEffect(() => {
    if (!replace && replaced.current && place === 'start') startButton.current?.focus()
    replaced.current = replace
  }, [replace, place])
  const [day, setDay] = useState(istanbulDay)
  useEffect(() => {
    // Açık ders kendi dizininde kalır. Yalnız menüde sunulan gün değişir.
    let timer: number
    function refresh() {
      window.clearTimeout(timer)
      const now = new Date()
      setDay(istanbulDay(now))
      timer = window.setTimeout(refresh, dailyRefreshDelay(now))
    }
    refresh()
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('pageshow', refresh)
    window.addEventListener('focus', refresh)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('pageshow', refresh)
      window.removeEventListener('focus', refresh)
    }
  }, [])
  // Satranç tahtası açıkken öbür sekme tahtayı gözümüzün önünde oynatmaz.
  // Menüye döndüğümüzde ve devam ederken en yeni yerel defteri alırız.
  const readMenu = useCallback(() => {
    if (settled.current !== lastWrite.current || currentPlace.current === 'match') return currentBook.current
    const saved = store.read()
    const previous = currentBook.current
    if (!sameMatch(saved.match, previous.match)) setReplace(false)
    else if (previous.sound === saved.sound && previous.pinnedDay === saved.pinnedDay &&
      previous.badges.join() === saved.badges.join()) return previous
    currentBook.current = saved
    setBook(saved)
    return saved
  }, [store])
  useEffect(() => {
    if (place === 'match' || preview) return
    function sync(event: StorageEvent) {
      if (event.key === null || event.key === store.key) readMenu()
    }
    readMenu()
    window.addEventListener('storage', sync)
    window.addEventListener('focus', readMenu)
    window.addEventListener('pageshow', readMenu)
    return () => {
      window.removeEventListener('storage', sync)
      window.removeEventListener('focus', readMenu)
      window.removeEventListener('pageshow', readMenu)
    }
  }, [place, preview, store, readMenu])
  const hasMatch = !!book.match
  const finished = useMemo(() => book.match && place === 'start' ? outcome(position(book.match.moves)) : null, [book.match, place])
  const changedLastMove = notice.includes(changedMatchNotice) ? book.match?.moves.at(-1) : undefined
  const playing = place === 'lesson' || place === 'match'
  const progress = book.badges.length
  const beginning = !hasMatch && !progress
  const today = dailyIndex(day, book.badges, book.pinnedDay)
  const dayGroup = ['İlk adımlar', 'Şahı koru', 'Usta hamleler'][Math.floor(today / 6)]
  const next = lessons.findIndex(l => !book.badges.includes(l.id))

  useEffect(() => {
    const modal = dialog.current!
    if (!modal.open) modal.showModal()
    return () => audio.close()
  }, [audio])
  useEffect(() => {
    if (place === 'map' && returnToMini.current) {
      returnToMini.current = false
      miniButton.current?.focus({ preventScroll: true })
      miniButton.current?.scrollIntoView({ block: 'nearest' })
      return
    }
    panel.current?.scrollTo(0, 0)
    title.current?.focus({ preventScroll: true })
  }, [place, lesson, mini])
  useEffect(() => {
    if (waiting) cancelWait.current?.focus({ preventScroll: true })
    else if (returnFocus.current) {
      const previous = returnFocus.current
      returnFocus.current = null
      const modal = dialog.current
      if (modal?.open) {
        const target = previous.isConnected && modal.contains(previous) ? previous : title.current
        target?.focus({ preventScroll: true })
      }
    }
  }, [waiting])

  function waitFor(action: PendingAction | null, trigger?: HTMLElement) {
    if (action && !intent.current) {
      const element = trigger ?? document.activeElement
      returnFocus.current = element instanceof HTMLElement && dialog.current?.contains(element) ? element : title.current
    }
    intent.current = action
    setWaiting(action)
  }
  function request(action: Exclude<PendingAction, 'unsaved'>, trigger?: HTMLElement) {
    if (intent.current) return
    if (action === 'resume') resumeFrom.current = book.match
    if (settled.current !== lastWrite.current) { waitFor(action, trigger); return }
    if (action === 'resume') {
      resume(readMenu())
    } else if (action === 'daily') enterDaily(readMenu())
    else if (failed.current) waitFor('unsaved', trigger)
    else if (store.needsRepair()) {
      waitFor('close', trigger)
      write({}, true)
    } else dialog.current?.close()
  }

  function resume(latest: Notebook) {
    if (!latest.match) return
    // Farklı bir bilgisayar maçını açmak rakibin otomatik hamlesini başlatabilir.
    if (latest.match.mode === 'computer' && !sameMatch(resumeFrom.current, latest.match)) {
      const writeFailed = failed.current
      setNotice(previous => previous.includes(changedMatchNotice) ? previous :
        [changedMatchNotice, writeFailed && previous].filter(Boolean).join(' '))
      return
    }
    open('match')
  }

  function write(update: NotebookPatch, repairingClose = false, dailyDay?: number) {
    if (!dialog.current?.open) return
    const before = currentBook.current
    const progress = update.badges && advanceBadges(before, update.badges, dailyDay)
    const optimistic = { ...before, ...update, ...progress }
    const id = ++lastWrite.current
    // Oyuncu ve bilgisayar kilidi beklemeden güncel konumdan devam edebilir.
    currentBook.current = optimistic
    setBook(optimistic)
    void store.update(update, before, dailyDay).then(result => {
      if (!dialog.current?.open) return
      // Hamle reddedilirse onu hemen izleyen ses veya rozet kaydı,
      // beklerken menüye dönülmüş olsa bile uyarıyı yutmasın.
      if (result.status === 'conflict') lostMove.current = true
      if (id !== lastWrite.current) return
      settled.current = id
      const updated = result.book
      const { conflict, message, writeFailed } = saveFeedback(result, currentPlace.current === 'match' ? optimistic.match : undefined, lostMove.current)
      failed.current = writeFailed
      lostMove.current = false
      // Ses veya rozet kaydı sürmekte olan bilgisayar hamlesini başa sarmasın.
      if (optimistic.match && sameMatch(optimistic.match, updated.match)) updated.match = optimistic.match
      else if (!sameMatch(optimistic.match, updated.match)) setReplace(false)
      currentBook.current = updated
      setBook(updated)
      setNotice(message)
      const action = intent.current
      const damaged = action === 'close' && !writeFailed && !conflict && store.needsRepair()
      if (damaged && !repairingClose) { write({}, true); return }
      if (damaged) {
        failed.current = true
        setNotice(saveFeedback({ ...result, writeFailed: true }, undefined).message)
      }
      if (action === 'close' && (writeFailed || damaged)) waitFor('unsaved')
      else if (action) waitFor(null)
      if (currentPlace.current === 'match' && conflict) open('start')
      // Kilidin bırakılmasıyla bu sonucun gelişi arasında başka bir sekme
      // yazmış olabilir. Beklerken gelen tek bildirimi de bu okuma yakalar.
      const latest = readMenu()
      if (action === 'close' && !writeFailed && !damaged && !conflict) dialog.current?.close()
      else if (action === 'resume' && !conflict) resume(latest)
      else if (action === 'daily') enterDaily(latest)
    })
  }
  function open(to: Place) { currentPlace.current = to; setReplace(false); setPlace(to) }
  function enter(index: number, dailyDay?: number) {
    setDailyVisit(dailyDay === undefined ? undefined : { day: dailyDay, index })
    setLesson(index)
    open('lesson')
  }
  function enterDaily(latest: Notebook) {
    const { day, index } = dailyVisitAt(latest)
    setDay(day)
    enter(index, day)
  }
  function solved(id: string) {
    const { badges } = currentBook.current
    if (badges.includes(id)) return
    const dailyDay = dailyCompletionDay(dailyVisit, istanbulDay(), id)
    write({ badges: [id] }, false, dailyDay)
  }
  function start() {
    const latest = readMenu()
    if (!sameMatch(latest.match, book.match)) return
    if (book.match?.moves.length && !finished && !replace) { setReplace(book.match); return }
    write({ match: newMatch({ mode, side, level }) })
    open('match')
  }
  function back() {
    if (replace) setReplace(false)
    else if (place === 'mini') { returnToMini.current = true; open('map') }
    else if (place === 'lesson') open(daily ? 'start' : 'map')
    else if (place !== 'start') open('start')
    else request('close')
  }
  const heading = { start: 'Satranç Kulübü', map: 'Görev yolu', guide: 'Taşları tanı', match: 'Satranç maçı',
    lesson: lessons[lesson].title, mini: miniNames[mini.piece] }[place]

  return (
    <dialog ref={dialog} className="or-club" data-board={playing || place === 'guide' || place === 'mini'}
      aria-labelledby="or-club-title" onClose={e => { if (e.target === e.currentTarget) onClose() }}
      onCancel={e => {
        if (e.target !== e.currentTarget) return
        e.preventDefault()
        if (intent.current) waitFor(null)
        else back()
      }}
      onPointerDown={() => { if (book.sound) audio.unlock() }} onKeyDown={() => { if (book.sound) audio.unlock() }}>
      <header className="or-club-head" inert={!!waiting}>
        {place !== 'start' && <button type="button" className="or-small" aria-label={place === 'mini' || (place === 'lesson' && !daily) ? 'Görev yoluna dön' : 'Kulübe dön'} onClick={back}><Mark name="back" /></button>}
        <h2 tabIndex={-1} ref={title} id="or-club-title">{heading}</h2>
        <button type="button" className="or-small" aria-pressed={book.sound} aria-label="Taş sesi"
          title={book.sound ? 'Sesi kapat' : 'Sesi aç'} onClick={() => {
            if (!book.sound) { audio.unlock(); audio.play('move') }
            write({ sound: !book.sound })
          }}><Mark name={book.sound ? 'sound' : 'quiet'} /></button>
        <button type="button" className="or-small" aria-label="Satrancı kapat" onClick={e => request('close', e.currentTarget)}><Mark name="close" /></button>
      </header>
      {waiting ? <div className="or-save-wait" role="group" aria-label={waiting === 'daily' ? 'Günün hamlesi' : 'Maç kaydı'}>
        {waiting === 'unsaved' ? <p role="alert">{notice}</p>
          : <p role="status">{waiting === 'daily' ? 'Günün hamlesi hazırlanıyor…' : waiting === 'close' ? 'Kaydın tamamlanıyor…' : 'Son konum alınıyor…'}</p>}
        <div>
          <button type="button" ref={cancelWait} className="or-secondary" onClick={() => waitFor(null)}>Vazgeç</button>
          {waiting === 'unsaved' && <>
            <button type="button" className="or-primary" onClick={() => { waitFor('close'); write({}, true) }}>Yeniden dene</button>
            <button type="button" className="or-text" onClick={() => dialog.current?.close()}>Kaydetmeden kapat</button>
          </>}
        </div>
      </div> : notice && <p className="or-warning" role="alert">{notice}</p>}
      <div className="or-content" ref={panel} inert={!!waiting}>
        {place === 'start' && <>
          {beginning && <div className="or-first-game">
            <strong>İlk oyunun mu?</strong> Önce taşları tanı. Rakibinin şahını tehdit et. Rakibin şahını kurtaramazsa mat olur ve kazanırsın.
          </div>}
          {hasMatch && book.match && <div className="or-resume">
            <span><strong>{finished ? 'Son maçın' : 'Yarım kalan maçın'}</strong>
              <small>{book.match.mode === 'pair' ? 'İki kişi' : rivals[book.match.level].title + ' ile'} · {book.match.moves.length ? book.match.moves.length + ' hamle' : 'İlk hamle'}
                {changedLastMove && <> · Son hamle {changedLastMove.slice(0, 2)} → {changedLastMove.slice(2, 4)}</>}
              </small>
            </span>
            <button type="button" className="or-primary" onClick={e => request('resume', e.currentTarget)}>{finished ? 'İncele' : 'Devam et'} <Mark name="play" size={17} /></button>
          </div>}
          <nav className="or-explore" data-intro={beginning} aria-label="Satranç alıştırmaları">
            <button type="button" onClick={() => open('guide')}><span><Piece color="w" type="n" /></span>Taşları tanı{beginning && <small>Buradan başla</small>}</button>
            <button type="button" onClick={() => open('map')}><span><Mark name="map" size={27} /></span>Görev yolu <small>{progress}/{lessons.length}</small></button>
            <button type="button" onClick={e => request('daily', e.currentTarget)}><span><Mark name="hint" size={28} /></span>Günün hamlesi
              <small>{book.badges.includes(lessons[today].id) ? 'Çözdün!' : dayGroup}</small></button>
          </nav>
          <div className="or-setup">
            <h3>Kimle oynayacaksın?</h3>
            <div className="or-toggle" role="group" aria-label="Oyun türü">
              <button type="button" aria-pressed={mode === 'computer'} onClick={() => { setMode('computer'); setReplace(false) }}>Bilgisayarla</button>
              <button type="button" aria-pressed={mode === 'pair'} onClick={() => { setMode('pair'); setReplace(false) }}><Mark name="two" />İki kişi</button>
            </div>
            {mode === 'computer' ? <>
              <div className="or-rivals" role="group" aria-label="Rakip seç">
                {slots.map(key => <button type="button" key={key} aria-pressed={key === level} onClick={() => { setLevel(key); setReplace(false) }}>
                  <img src={fx(rivals[key].animal)} alt="" draggable={false} />
                  <b>{rivals[key].title}</b><small>{rivals[key].level}</small>
                  {key === level && <span><Mark name="tick" size={14} /></span>}
                </button>)}
              </div>
              <p className="or-rival-note" aria-live="polite">{rivals[level].desc}</p>
              <div className="or-sides" role="group" aria-label="Taş rengin">
                <b>Rengin</b>
                {(['w', 'b'] as Color[]).map(c => <button type="button" key={c} aria-pressed={c === side}
                  onClick={() => { setSide(c); setReplace(false) }}><Piece type="p" color={c} />{sideName[c]}</button>)}
              </div>
            </> : <div className="or-pair">
              <div><Piece type="k" color="w" /><Piece type="k" color="b" /></div>
              <h3>Aynı cihazda iki oyuncu</h3>
              <p>Beyaz başlar. Hamleden sonra sırayı arkadaşına ver. İpucu yok. Geri almaya birlikte karar verin.</p>
            </div>}
            {replace ? <div className="or-replace" role="group" aria-label="Yeni maç onayı">
              <strong>Yeni maç başlarsa yarım kalan maçın silinir. Başlayalım mı?</strong>
              <div><button type="button" autoFocus className="or-secondary" onClick={() => setReplace(false)}>Vazgeç</button>
                <button type="button" className="or-primary" onClick={start}>Yeni maça başla</button></div>
            </div> : <button type="button" ref={startButton} className="or-primary or-start" onClick={start}>{hasMatch ? 'Yeni maç' : 'Maça başla'} <Mark name="play" /></button>}
          </div>
          <p className="or-fine">{preview ? 'Öğretmen denemesi. Maç ve görevler bu denemede kalır.' : 'Maçın ve görevlerin bu tarayıcıda saklanır.'} Satrançta yıldız harcanmaz.</p>
        </>}
        {place === 'map' && <div className="or-map">
          <div className="or-route-top">
            <div><b>{progress === lessons.length ? 'Tüm görevler tamam!' : 'Bir hamlede çöz'}</b><p>{progress} / {lessons.length} görev tamamlandı.</p></div>
            <button type="button" className="or-primary" onClick={() => enter(next >= 0 ? next : 0)}>{next < 0 ? 'Tekrar oyna' : progress ? 'Devam et' : 'Başla'}<Mark name="arrow" /></button>
          </div>
          {chapters.map((chapter, i) => {
            const group = lessons.slice(i * 6, i * 6 + 6)
            const complete = group.every(l => book.badges.includes(l.id))
            return <section key={chapter} className="or-chapter" data-done={complete}>
              <h3><Mark name="award" size={24} />{chapter}{complete && <small>Rozeti aldın!</small>}</h3>
              <div>
                {group.map(({ id, title }, j) => {
                  const n = i * 6 + j
                  const done = book.badges.includes(id)
                  return <button type="button" key={id} data-done={done} onClick={() => enter(n)}>
                    <span aria-label={done ? 'Tamamlandı' : undefined}>{done ? <Mark name="tick" size={16} /> : n + 1}</span>
                    {title}
                  </button>
                })}
              </div>
            </section>
          })}
          <section className="or-mini" aria-labelledby="or-mini-title">
            <h3 id="or-mini-title">Mini maçlar</h3>
            <p>Fındık’a karşı 2 ya da 3 hamlede matı dene. Kayıtlı maçın yerinde kalır.</p>
            <div>
              {miniPieces.map(piece => <button key={piece} type="button" ref={piece === mini.piece ? miniButton : undefined}
                onClick={() => { setMini({ piece, target: 2 }); open('mini') }}>
                <Piece color="w" type={piece} />{miniNames[piece]}
              </button>)}
            </div>
          </section>
        </div>}
        {place === 'mini' && <MiniPlay key={mini.piece + mini.target} mini={mini} me={me} suspended={!!waiting}
          onMenu={back} onNext={() => setMini(nextMini(mini))} audio={book.sound ? audio.play : undefined} />}
        {place === 'guide' && <GuideBoard pieces={pieces} onReady={() => enter(next >= 0 ? next : 0)} />}
        {playing && <Play key={place === 'match' ? 'match' : lessons[lesson].id} suspended={!!waiting}
          me={me} daily={place === 'lesson' && daily} match={place === 'match' ? book.match : undefined} lessonIndex={place === 'lesson' ? lesson : undefined}
          onMatch={match => {
            if (!intent.current && currentPlace.current === 'match' && book.match === currentBook.current.match) write({ match })
          }}
          onSolved={solved}
          onNext={() => lesson < lessons.length - 1 ? enter(lesson + 1) : open('map')}
          onMenu={back} audio={book.sound ? audio.play : undefined} />}
      </div>
    </dialog>
  )
}
