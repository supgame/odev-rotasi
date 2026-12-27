import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js'
import { fx } from '../avatar/catalog'
import { Avatar } from '../avatar/Avatar'
import type { StudentHome } from '../data/types'
import { Board } from './Board'
import { Piece } from './Piece'
import { Mark } from './Symbol'
import { askCoach } from './coach'
import type { Advice } from './engine'
import { lessons, solutions, solves } from './lessons'
import { miniProgress, miniStart, nextMini, type Mini } from './mini'
import { checkHint, describeMove, guide, guideReply, newMatch, outcome, pieceName, position, rivals, sideName, target, undoCount, undoMatch, type Match } from './match'
import './Play.css'

interface PlayProps {
  me: StudentHome['me']
  match?: Match
  mini?: Mini
  lessonIndex?: number
  daily?: boolean
  suspended?: boolean
  onMatch: (match: Match) => void
  onSolved?: (id: string) => void
  onNext: () => void
  onMenu: () => void
  audio?: (kind: 'move' | 'capture' | 'finish') => void
}

const none: string[] = []
const promotions: PieceSymbol[] = ['q', 'r', 'b', 'n']
type Confirmation = 'undo' | 'restart'

function focusBoard(region: HTMLDivElement | null, square?: Square, options?: FocusOptions) {
  const selector = square ? `[data-square="${square}"]` : '[data-square][tabindex="0"]'
  region?.querySelector<HTMLButtonElement>(selector)?.focus(options)
}

function Promotion({ options, onChoose }: { options: Move[]; onChoose: (move?: Move) => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal() }, [])
  function choose(move?: Move) {
    ref.current?.close()
    onChoose(move)
  }
  return <dialog className="or-promote" ref={ref} aria-label="Terfi için taş seç"
    onClose={e => e.stopPropagation()}
    onCancel={e => { e.preventDefault(); e.stopPropagation(); choose() }}>
    <h3>Piyonun hangi taş olsun?</h3>
    <div>{promotions.map(p => <button type="button" key={p} onClick={() => choose(options.find(m => m.promotion === p))}>
      <Piece type={p} color={options[0].color} />{pieceName[p]}
    </button>)}</div>
    <button className="or-secondary" type="button" onClick={() => choose()}>Vazgeç</button>
  </dialog>
}

function Player({ me, color, match, turn, captures }: {
  me: StudentHome['me']; color: Color; match: Match; turn: Color | null; captures: PieceSymbol[]
}) {
  const rival = match.mode === 'computer' && color !== match.side ? rivals[match.level] : undefined
  return <div className="or-player" data-current={turn === color}>
    {rival ? <img src={fx(rival.animal)} alt="" />
      : match.mode === 'pair' ? <Piece color={color} type="k" />
        : <Avatar animal={me.animal} seed={me.id} gender={me.gender} equipped={me.equipped} size={36} pet={false} alive={false} />}
    <b>{rival?.title ?? (match.mode === 'pair' ? sideName[color] : 'Sen')}</b>
    {match.mode === 'computer' && <small>{sideName[color]}</small>}
    {!!captures.length && <span className="or-taken" role="img" aria-label={'Aldığı taşlar ' + captures.map(p => pieceName[p]).join(', ')}>
      {captures.map((type, i) => <Piece key={i} type={type} color={color === 'w' ? 'b' : 'w'} />)}
    </span>}
    {turn === color && <>
      <span className="or-player-turn" aria-hidden="true" />
      <span className="or-chess-board-sr">Hamle sırası bu oyuncuda.</span>
    </>}
  </div>
}

function History({ moves, index, jump, mini }: { moves: Move[]; index: number; jump: (n: number) => void; mini?: Mini }) {
  const previous = useRef<HTMLButtonElement>(null)
  const next = useRef<HTMLButtonElement>(null)
  const edgeFocus = useRef<'previous' | 'next' | null>(null)
  useLayoutEffect(() => {
    const control = edgeFocus.current
    if (!control) return
    edgeFocus.current = null
    const button = control === 'previous' ? previous : next
    button.current?.focus()
  }, [index])
  if (!moves.length) return null
  const last = moves[index - 1]
  function go(to: number) {
    if (to === 0) edgeFocus.current = 'next'
    if (to === moves.length) edgeFocus.current = 'previous'
    jump(to)
  }
  return <div className="or-history">
    <div className="or-turn-line">
      <button ref={previous} type="button" aria-label="Önceki konum" disabled={!index} onClick={() => go(index - 1)}><Mark name="back" size={18} /></button>
      <div aria-live="polite"><small>{index === moves.length ? 'Son hamle' : 'İnceleme'}
        {mini ? last && ' · ' + sideName[last.color] : ` · ${index}/${moves.length}`}</small>
        <b>{last ? describeMove(last) : 'Başlangıç'}</b>
      </div>
      <button ref={next} type="button" aria-label="Sonraki konum" disabled={index === moves.length} onClick={() => go(index + 1)}><Mark name="next" size={18} /></button>
    </div>
    {index !== moves.length && <button className="or-secondary" type="button" onClick={() => go(moves.length)}>Son konuma dön</button>}
  </div>
}

// Mini maçın hamleleri sadece bu bileşende yaşar. Konum değiştiğinde
// üst bileşen anahtarı da değiştirir. Asıl maçın kaydına erişimi yoktur.
export function MiniPlay(props: Pick<PlayProps, 'me' | 'suspended' | 'onMenu' | 'onNext' | 'audio'> & { mini: Mini }) {
  const [round, setRound] = useState(() => newMatch({ mode: 'computer', level: 'steady', side: 'w' }))
  return <Play {...props} match={round} onMatch={setRound} />
}

export function Play({ me, match, mini, lessonIndex, daily = false, suspended, onMatch, onSolved, onNext, onMenu, audio }: PlayProps) {
  const lesson = lessonIndex === undefined ? null : lessons[lessonIndex]
  // Klavyeyle giriş, görevde sözü edilen taşın üstünde başlar. Hedef
  // kare ancak ikinci ipucu açıldığında işaretlenir.
  const lessonMove = useMemo(() => lesson && solutions(lesson)[0], [lesson])
  const objectiveId = useId()
  const [attempt, setAttempt] = useState<string[]>(none)
  const [review, setReview] = useState<number | null>(null)
  const [selected, select] = useState<Square | null>(null)
  const [promotion, setPromotion] = useState<Move[] | null>(null)
  const [message, setMessage] = useState('')
  const [noticeNumber, setNoticeNumber] = useState(0)
  const [advice, setAdvice] = useState<Advice | null>(null)
  const [thinking, setThinking] = useState(false)
  const [reveal, setReveal] = useState(false)
  const [flipped, setFlipped] = useState(match?.side === 'b')
  const [confirm, setConfirm] = useState<Confirmation | null>(null)
  const moves = match?.moves ?? attempt
  const start = mini ? miniStart(mini) : lesson?.fen
  const full = useMemo(() => position(moves, start), [moves, start])
  const game = useMemo(() => review === null ? full : position(moves.slice(0, review), start), [full, moves, review, start])
  const history = useMemo(() => full.history({ verbose: true }), [full])
  const index = review ?? history.length
  const last = history[index - 1] ?? null
  const result = useMemo(() => match ? outcome(full) : null, [full, match])
  const finished = !!result
  const solved = !!lesson && !!attempt.length
  const pair = match?.mode === 'pair'
  const computer = !!(match?.mode === 'computer' && game.turn() !== match.side && !result && review === null)
  const disabled = !!(result || promotion || solved || computer || review !== null || confirm)
  const hint = advice ? target(advice.code) : null
  const saveRef = useRef({ match, onMatch, audio })
  useEffect(() => { saveRef.current = { match, onMatch, audio } })
  const pendingHint = useRef<(() => void) | null>(null)
  const nextButton = useRef<HTMLButtonElement>(null)
  const feedback = useRef<HTMLDivElement>(null)
  const feedbackTitle = useRef<HTMLHeadingElement>(null)
  const wasFinished = useRef(finished)
  const boardRegion = useRef<HTMLDivElement>(null)
  const undoButton = useRef<HTMLButtonElement>(null)
  const restartButton = useRef<HTMLButtonElement>(null)
  const nextFocus = useRef<Square | Confirmation | 'board' | null>(null)
  const cancelConfirmation = useCallback(() => {
    nextFocus.current = confirm
    setConfirm(null)
  }, [confirm])
  useEffect(() => () => { pendingHint.current?.() }, [])
  useLayoutEffect(() => {
    if (!confirm || suspended) return
    const dialog = boardRegion.current?.closest('dialog')
    if (!dialog) return
    // Escape closes the confirmation even after focus moves to the club header.
    function cancel(event: Event) {
      if (event.target !== dialog) return
      event.preventDefault()
      event.stopImmediatePropagation()
      cancelConfirmation()
    }
    dialog.addEventListener('cancel', cancel, true)
    return () => dialog.removeEventListener('cancel', cancel, true)
  }, [confirm, cancelConfirmation, suspended])
  useLayoutEffect(() => {
    const focus = nextFocus.current
    nextFocus.current = null
    if (focus === 'undo') undoButton.current?.focus()
    else if (focus === 'restart') restartButton.current?.focus()
    else if (focus && !finished) focusBoard(boardRegion.current, focus === 'board' ? undefined : focus)
  })
  useLayoutEffect(() => {
    if (!solved) return
    nextButton.current?.focus({ preventScroll: true })
    nextButton.current?.scrollIntoView({ block: 'nearest' })
  }, [solved])
  // Kısa bir ekranda önce açıklama, hamleyi gösterince de tahta görülmeli.
  // Geçersiz denemede açıklama, klavyenin odaklandığı kareyi dışarı itmesin.
  useLayoutEffect(() => {
    if (!advice && !message) return
    const note = feedback.current
    const board = boardRegion.current
    const active = document.activeElement
    // Tab ile gelinen düğme, küçük ekranda tahtanın çoğunu yukarı
    // kaydırmış olabilir. Açıklamayı alta yaslayıp tahtaya yer bırak.
    note?.scrollIntoView({ block: advice && !message && !reveal ? 'end' : 'nearest' })
    if (reveal && !message) board?.querySelector('[role="grid"]')?.scrollIntoView({ block: 'nearest' })
    if (active && (board?.contains(active) || note?.parentElement?.contains(active))) {
      active.scrollIntoView({ block: 'nearest' })
    }
  }, [advice, reveal, message, noticeNumber])
  useLayoutEffect(() => {
    const justFinished = finished && !wasFinished.current
    wasFinished.current = finished
    if (!justFinished || suspended || review !== null) return
    const active = document.activeElement
    if (active !== document.body && !boardRegion.current?.contains(active)) return
    feedbackTitle.current?.focus({ preventScroll: true })
    feedback.current?.scrollIntoView({ block: 'nearest' })
  }, [finished, suspended, review])
  useEffect(() => {
    if (!computer || !match || suspended) return
    let abort: (() => void) | undefined
    const wait = window.setTimeout(() => {
      abort = askCoach(game, match.level, ({ code }) => {
        const current = saveRef.current
        if (!current.match || current.match.moves !== moves) return
        const choice = game.moves({ verbose: true }).find(m => m.lan === code)
        if (!choice) return
        current.audio?.(choice.san.endsWith('#') ? 'finish' : choice.captured ? 'capture' : 'move')
        current.onMatch({ ...current.match, moves: [...moves, choice.lan] })
      })
    }, 440)
    return () => { window.clearTimeout(wait); abort?.() }
  }, [computer, game, match, moves, suspended])

  function clear() {
    pendingHint.current?.()
    pendingHint.current = null
    select(null); setMessage(''); setPromotion(null); setAdvice(null); setThinking(false); setReveal(false); setConfirm(null)
  }
  function warn(text: string) {
    setNoticeNumber(n => n + 1)
    setMessage(text)
  }
  function commit(move: Move) {
    clear()
    if (lesson) {
      if (!solves(lesson, move)) {
        warn(lesson.retry ? 'Bu hamle yapılabilir. ' + lesson.retry
          : 'Bu hamle yapılabilir ama görev henüz çözülmedi. Başka bir yol dene.')
        return false
      }
      setAttempt([move.lan])
      onSolved?.(lesson.id)
      audio?.('finish')
    } else if (match) {
      onMatch({ ...match, moves: [...moves, move.lan] })
      audio?.(move.san.endsWith('#') ? 'finish' : move.captured ? 'capture' : 'move')
    }
    return true
  }
  function invalidMove(selection: Square | null) {
    select(selection)
    const fallback = selection ? 'Buraya gidemezsin. İşaretli karelerden birini seç.'
      : 'Bu taş şu anda oynayamıyor. Başka bir taş seç.'
    warn(lesson?.retry ? 'Bu hamleyi yapamazsın. ' + lesson.retry : checkHint(game) || fallback)
  }
  function moveTo(from: Square, to: Square) {
    if (disabled || game.get(from)?.color !== game.turn()) return
    const legal = game.moves({ verbose: true, square: from })
    if (!legal.length) { invalidMove(null); return }
    const options = legal.filter(m => m.to === to)
    if (!options.length) {
      invalidMove(from)
    } else if (options.some(m => m.promotion)) {
      select(from)
      setPromotion(options)
    } else commit(options[0])
  }
  function click(sq: Square) {
    if (disabled) return
    setMessage('')
    if (selected === sq) { select(null); return }
    const piece = game.get(sq)
    if (piece?.color === game.turn()) {
      if (!game.moves({ square: sq }).length) invalidMove(null)
      else select(sq)
    } else if (selected) moveTo(selected, sq)
    else warn('Önce ' + sideName[game.turn()].toLocaleLowerCase('tr-TR') + ' bir taş seç.')
  }
  function getHint() {
    if (pair || disabled || thinking) return
    if (advice && hint) {
      setMessage('')
      select(null)
      if (!reveal) nextFocus.current = hint.from
      setReveal(!reveal)
      return
    }
    if (pendingHint.current) return
    setMessage('')
    select(null)
    if (lesson && lessonMove) {
      setAdvice({ code: lessonMove.lan, why: lesson.hint })
    } else {
      setThinking(true)
      pendingHint.current = askCoach(game, 'steady', tip => { setAdvice(tip); setThinking(false) })
    }
  }
  function jump(n: number) {
    clear()
    setReview(n === moves.length ? null : n)
  }
  function choosePromotion(move?: Move) {
    if (!promotion) return
    const from = promotion[0].from
    const moved = !!move && commit(move)
    if (!moved || !lesson) nextFocus.current = moved ? move.to : from
    setPromotion(null)
  }
  const player = (color: Color) => match && <Player me={me} color={color} match={match}
    turn={review === null && !result ? game.turn() : null}
    captures={history.slice(0, index).flatMap(m => m.color === color && m.captured ? [m.captured] : [])} />
  const piece = selected && game.get(selected)
  const miniWin = mini && result?.winner === 'w'
  const title = review !== null ? 'Hamleleri inceliyorsun' : solved ? 'Buldun!'
    : miniWin ? `${Math.ceil(moves.length / 2)} hamlede mat ettin!` : result ? result.title : lesson ? ''
    : computer && match ? rivals[match.level].title + ' düşünüyor…'
      : game.inCheck() ? 'Şah! ' + sideName[game.turn()] + ' oynamalı.' : match?.mode === 'pair' ? 'Sıra ' + (game.turn() === 'w' ? 'beyazda' : 'siyahta') : 'Sıra sende'
  const explain = review !== null ? 'Maçın kaldığı yer değişmez.' : solved ? lesson!.why
    : mini && result && full.isInsufficientMaterial() ? `Fındık ${mini.piece === 'q' ? 'vezirini' : 'kaleni'} aldı. İki şah tek başına mat yapamaz.`
    : result?.why || message ||
    (advice && hint ? (reveal ? `${hint.from} → ${hint.to}${hint.promotion ? ' · ' + pieceName[hint.promotion] : ''}. ` : '') + advice.why
      : thinking ? 'Bir hamle arıyorum…'
        : computer ? '' : game.inCheck() && !lesson ? checkHint(game)
          : piece ? `${pieceName[piece.type]} · ${selected} seçildi. İşaretli bir kareye dokun.`
            : mini && !moves.length ? 'Önce beyaz bir taşa, sonra işaretli bir kareye dokun.'
            : mini && moves.length >= mini.target * 2 ? 'Matı bulana kadar oynayabilirsin. İstersen ipucu al.'
            : moves.length < 2 && !lesson ? 'Önce bir taşa, sonra işaretli bir kareye dokun.' : '')
  const backBy = match ? undoCount(match) : 0
  function undo() {
    if (!match || !backBy || (pair && confirm !== 'undo')) return
    nextFocus.current = 'board'
    clear()
    onMatch(undoMatch(match))
  }
  function restart() {
    if (!match) return
    nextFocus.current = 'board'
    clear()
    onMatch(newMatch(match))
  }

  return <div className="or-play or-game" data-aim={!!(mini || lesson)}>
    {lesson && <div className="or-feedback or-aim" id={objectiveId}>
      <small>{daily ? 'Günün hamlesi' : `Görev ${lessonIndex! + 1} / ${lessons.length}`} · Beyaz</small>
      <h3>{lesson.task}</h3>
    </div>}
    {mini && <div className="or-feedback or-aim or-mini-aim">
      <div id={objectiveId}><small>Hedefin</small><h3>{mini.target} hamlede mat</h3></div>
      <div><small>Senin hamlelerin</small><strong>{Math.ceil(index / 2)}</strong></div>
    </div>}
    <div className="or-table" ref={boardRegion}>
      {player(flipped ? 'w' : 'b')}
      <Board game={game} flipped={flipped} selected={selected} last={last}
        objectiveId={mini || lesson ? objectiveId : undefined}
        entrySquare={mini ? game.findPiece({ type: 'k', color: 'w' })[0] : solved ? last?.to : lessonMove?.from}
        hint={hint && (reveal ? hint : { from: hint.from })} disabled={disabled}
        onSquare={click} onDragMove={moveTo} onClearSelection={() => { select(null); setMessage('') }} />
      {player(flipped ? 'b' : 'w')}
    </div>
    <div className="or-actions">
      {!disabled && <p className="or-game-keys" aria-hidden="true">Ok tuşlarıyla git. Enter veya Boşluk ile seç.</p>}
      {!solved && review === null && !result && !confirm && <div className="or-tools">
        {!pair && <button type="button" aria-disabled={computer || thinking || undefined} onClick={getHint}>
          <Mark name="hint" /><span>{advice ? reveal ? 'Hamleyi gizle' : 'Hamleyi göster' : 'İpucu'}</span>
        </button>}
        {match && <button ref={undoButton} type="button" disabled={!backBy} onClick={() => {
          if (pair) { clear(); setConfirm('undo') }
          else undo()
        }}><Mark name="undo" />Geri al</button>}
        <button type="button" aria-pressed={flipped} onClick={() => setFlipped(!flipped)}><Mark name="flip" />Çevir</button>
      </div>}
      <div className="or-feedback or-response" ref={feedback} data-advice={!!advice && !message} data-good={solved || (!!result && review === null)}
        data-alert={!!message} data-empty={!title && !explain} role="status" aria-live="polite" aria-atomic="true">
        {mini && !result && review === null && <span className="or-chess-board-sr">{miniProgress(mini, moves.length)}</span>}
        {hint && !reveal && !message && <span className="or-chess-board-sr">İşaretli taş {hint.from} karesinde.</span>}
        {title && <h3 ref={feedbackTitle} tabIndex={result && review === null ? -1 : undefined}>{title}</h3>}
        {explain && <p key={noticeNumber}>{message && noticeNumber % 2 === 0 &&
          <span className="or-chess-board-sr">Bir daha dene. </span>}{explain}</p>}
      </div>
      {solved ? <>
        <button ref={nextButton} className="or-primary" type="button" onClick={daily ? onMenu : onNext}>
          {daily ? 'Kulübe dön' : lessonIndex === lessons.length - 1 ? 'Görev yoluna dön' : 'Sonraki görev'}
          <Mark name={daily ? 'back' : 'arrow'} />
        </button>
        <button className="or-secondary" type="button" onClick={() => { nextFocus.current = 'board'; clear(); setAttempt(none) }}><Mark name="restart" />Tekrar çöz</button>
      </> : <>
        {match && !confirm && <History moves={history} index={index} jump={jump} mini={mini} />}
        {mini && !moves.length && <button type="button" className="or-secondary" onClick={onNext}>
          {nextMini(mini).target} hamlede matı dene<Mark name="arrow" />
        </button>}
        {mini && result && review === null && (miniWin ? <button type="button" className="or-primary" onClick={onNext}>
          {nextMini(mini).target} hamlelik konumu dene<Mark name="arrow" />
        </button> : <button type="button" className="or-primary" onClick={undo}>
          <Mark name="undo" />Son hamleni geri al
        </button>)}
        {result && review === null && <button className={mini ? 'or-secondary' : 'or-primary'} type="button" onClick={restart}>
          <Mark name="restart" />{mini ? 'Tekrar oyna' : 'Bir maç daha'}
        </button>}
        {match && !!moves.length && !result && review === null && (confirm ? <div className="or-replace"
          role="group" aria-label={confirm === 'undo' ? 'Geri alma onayı' : 'Yeniden başlatma onayı'}>
          <b>{confirm === 'undo' ? 'İkiniz de son hamleyi geri almak istiyor musunuz?' : mini ? 'Bu alıştırmada taşlar başa dönsün mü?' : 'Bu maç silinsin ve taşlar başa dönsün mü?'}</b>
          <div><button autoFocus className="or-secondary" type="button" onClick={cancelConfirmation}>Vazgeç</button>
            {confirm === 'undo'
              ? <button className="or-primary" type="button" onClick={undo}>Evet, geri al</button>
              : <button className="or-primary" type="button" onClick={restart}>Baştan başla</button>}
          </div>
        </div> : <button ref={restartButton} type="button" className="or-text" disabled={computer} onClick={() => { clear(); setConfirm('restart') }}><Mark name="restart" size={17} />Yeniden başlat</button>)}
        {lesson && <button type="button" className="or-secondary" onClick={onMenu}>
          <Mark name={daily ? 'back' : 'map'} />{daily ? 'Kulübe dön' : 'Başka görev seç'}
        </button>}
      </>}
      {match && !confirm && <button type="button" className="or-secondary" onClick={onMenu}>
        <Mark name="back" />{mini ? 'Görev yoluna dön' : 'Kulübe dön'}
      </button>}
    </div>
    <span className="or-chess-board-sr" role="status">{flipped ? 'Siyah' : 'Beyaz'} taşlar altta.</span>
    {promotion && <Promotion options={promotion} onChoose={choosePromotion} />}
  </div>
}

const trainingFens: Record<PieceSymbol, string> = {
  p: '7k/8/8/8/8/2p1p3/3P4/K7 w - - 0 1',
  n: '7k/8/8/8/3N4/8/8/K7 w - - 0 1',
  b: '6k1/8/8/8/3B4/8/8/K7 w - - 0 1',
  r: '7k/8/8/8/3R4/8/8/K7 w - - 0 1',
  q: '6k1/8/8/8/3Q4/8/8/K7 w - - 0 1',
  k: '7k/8/8/8/3K4/8/8/8 w - - 0 1',
}
export function GuideBoard({ pieces, onReady }: { pieces: PieceSymbol[]; onReady: () => void }) {
  const [choice, choose] = useState<{ type: PieceSymbol; focus: 'keyboard' | 'pointer-reset' | null }>({ type: 'p', focus: null })
  const { type } = choice
  const [step, setStep] = useState<Move | null>(null)
  const [wrong, setWrong] = useState(false)
  const boardRegion = useRef<HTMLDivElement>(null)
  const before = useMemo(() => new Chess(trainingFens[type]), [type])
  const game = useMemo(() => step ? new Chess(step.after) : before, [before, step])
  const from = before.findPiece({ type, color: 'w' })[0]
  useLayoutEffect(() => {
    if (choice.focus) focusBoard(boardRegion.current, from, { preventScroll: choice.focus === 'pointer-reset' })
  }, [choice, from])
  function tryStep(start: Square, dest: Square) {
    if (start === from && dest === from) { setWrong(false); return }
    const move = before.moves({ square: from, verbose: true }).find(m => m.to === dest)
    if (step || start !== from || !move) { setWrong(true); return }
    setWrong(false)
    setStep(move)
  }
  function reset(piece: PieceSymbol, focus: typeof choice.focus) {
    choose({ type: piece, focus })
    setWrong(false)
    setStep(null)
  }
  return <div className="or-play or-guide">
    <div className="or-feedback">
      <div className="or-piece-row" role="group" aria-label="Hareketini öğrenmek istediğin taş">
        {pieces.map(p => <button key={p} type="button" aria-pressed={type === p}
          onClick={event => reset(p, event.detail === 0 ? 'keyboard' : null)}><Piece type={p} color="w" />{pieceName[p]}</button>)}
      </div>
      <div role="status" aria-live="polite">
        <h3>{pieceName[type]}</h3>
        <p>{guide[type]}</p>
        <p className="or-guide-call">{step ? guideReply(step) : wrong ? 'İşaretlenen karelerden birini dene.' : 'Seçili taşı işaretli bir kareye götür.'}</p>
      </div>
    </div>
    <div className="or-table" ref={boardRegion}>
      <Board game={game} selected={step ? null : from} last={step} hint={null} flipped={false} disabled={!!step}
        entrySquare={step?.to ?? from} onSquare={sq => tryStep(from, sq)} onDragMove={tryStep} />
      {!step && <p className="or-guide-keys" aria-hidden="true">Ok tuşlarıyla bir kareye git. Enter veya Boşluk tuşuna bas.</p>}
    </div>
    <div className="or-actions">
      {step && <button type="button" className="or-secondary"
        onClick={event => reset(type, event.detail === 0 ? 'keyboard' : 'pointer-reset')}><Mark name="restart" />Yeniden dene</button>}
      <button type="button" className="or-primary" onClick={onReady}>Görevleri dene<Mark name="arrow" /></button>
      <details>
        <summary>Oyunun amacı ne?</summary>
        <p>Beyaz başlar. Sırayla birer hamle yaparsınız. Rakibin şahını tehdit ettiğinde şah çekersin.</p>
        <p>Sırası gelen oyuncunun şahı tehdit altındaysa ve şahını kurtaracak hamlesi yoksa şah mat olur. Rakibi kazanır.</p>
        <p>Şahı tehdit altında değilse ve yapabileceği hiçbir hamle yoksa pat olur. Pat, beraberliğin bir nedenidir. Beraberlikte kazanan olmaz.</p>
      </details>
    </div>
  </div>
}
