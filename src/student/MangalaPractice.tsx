import { useEffect, useId, useReducer, useRef } from 'react'
import { Stones } from './Mangala'
import {
  canChoosePracticePit,
  initialPracticeState,
  practiceFeedback,
  practiceReducer,
  practiceRounds,
  type PracticeAttempt,
  type PracticeRound,
} from './mangalaPracticeRounds'
import './MangalaPractice.css'

const lowerPits = [0, 1, 2, 3, 4, 5]
const upperPits = [12, 11, 10, 9, 8, 7]
const taskCount = practiceRounds.length - 1

function PracticeBoard({ round, attempt, choose }: {
  round: PracticeRound
  attempt: PracticeAttempt | null
  choose: (pit: number) => void
}) {
  const board = attempt?.board ?? round.board

  function well(index: number, own: boolean) {
    const count = board[index]
    const changed = count !== round.board[index]
    const last = attempt?.lastPit === index
    const contents = <><span className="mangala-count">{count}</span><Stones count={count} /></>
    if (!own) {
      return (
        <div key={index} className="mangala-well mangala-opponent" role="group"
          aria-label={`Üst sırada soldan ${13 - index}. kuyu, ${count} taş${last ? ', son taşın yeri' : ''}`}
          data-changed={changed} data-last={last}>
          {contents}
        </div>
      )
    }
    const enabled = !attempt && canChoosePracticePit(round, index)
    return (
      <button key={index} type="button" className="mangala-well mangala-own"
        aria-label={`${index + 1}. kuyun, ${count} taş${last ? ', son taşın yeri' : ''}`}
        disabled={!enabled} data-active={enabled} data-changed={changed} data-last={last}
        onClick={() => choose(index)}>
        {contents}
        <span className="mangala-practice-pit-label" aria-hidden="true">{index + 1}</span>
      </button>
    )
  }

  function store(own: boolean) {
    const index = own ? 6 : 13
    const count = board[index]
    const label = own ? 'Hazinen' : 'Karşı hazine'
    const last = attempt?.lastPit === index
    return (
      <div className={`mangala-store ${own ? 'mangala-own' : 'mangala-opponent'}`} role="group"
        aria-label={`${label}, ${count} taş${last ? ', son taşın yeri' : ''}`}
        data-changed={count !== round.board[index]} data-last={last}>
        <span className="mangala-store-label">{label}</span>
        <span className="mangala-count">{count}</span>
        <Stones count={count} store />
      </div>
    )
  }

  return (
    <section className="mangala-board" aria-label="Mangala tahtası. Alt sıradaki kuyular senin.">
      {store(false)}
      <div className="mangala-pit-row mangala-upper" role="group" aria-label="Üst sıra">
        {upperPits.map(index => well(index, false))}
      </div>
      <div className="mangala-direction">
        <span className="mangala-direction-opponent" aria-hidden="true">←</span>
        <span>Üst sıra sola · Alt sıra sağa</span>
        <span className="mangala-direction-own" aria-hidden="true">→</span>
      </div>
      <div className="mangala-pit-row mangala-lower" role="group" aria-label="Alt sıra">
        {lowerPits.map(index => well(index, true))}
      </div>
      {store(true)}
    </section>
  )
}

export function MangalaPractice({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const nextButton = useRef<HTMLButtonElement>(null)
  const titleId = useId()
  const instructionId = useId()
  const feedbackId = useId()
  const [state, dispatch] = useReducer(practiceReducer, initialPracticeState)
  const round = practiceRounds[state.round]
  const { attempt } = state
  const warmup = round?.goal === 'practice'

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal()
  }, [])

  useEffect(() => {
    if (attempt) nextButton.current?.focus()
    else heading.current?.focus()
  }, [attempt, state.round])

  return (
    <dialog ref={dialog} className="mangala-dialog mangala-practice" aria-labelledby={titleId} onClose={onClose}>
      <header className="mangala-header">
        <h2 id={titleId}>
          <span aria-hidden="true" className="mangala-emblem"><i /><i /><i /></span>
          Mangala antrenmanı
        </h2>
        <button type="button" className="mangala-close" aria-label="Antrenmanı kapat" onClick={() => dialog.current?.close()}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
        </button>
      </header>
      <div className="mangala-content">
        {round ? (
          <>
            <div className="mangala-status mangala-practice-instruction" data-own-turn="true">
              <h3 ref={heading} tabIndex={-1} aria-describedby={instructionId}>
                {warmup ? 'Puansız deneme' : `Görev ${state.round} / ${taskCount}`}
              </h3>
              <p id={instructionId}>{round.instruction}</p>
              {!warmup && !attempt && <small>İlk denemede doğru hamle 1 puan. Tekrar deneyebilirsin.</small>}
            </div>
            <PracticeBoard round={round} attempt={attempt} choose={pit => dispatch({ type: 'choose', pit })} />
            {attempt ? (
              <div className="mangala-practice-result" data-correct={attempt.correct}>
                <div id={feedbackId}>
                  <strong>{warmup ? 'Deneme tamam!' : attempt.correct ? 'Hedefe ulaştın!' : 'Bir daha deneyebilirsin.'}</strong>
                  <p>{practiceFeedback(round, attempt)}</p>
                  <p className="mangala-practice-key">Halka son taşın bırakıldığı yeri gösteriyor.</p>
                </div>
                <button type="button" ref={nextButton} className="mangala-action mangala-primary"
                  aria-describedby={feedbackId} onClick={() => dispatch({ type: 'continue' })}>
                  {warmup ? 'Hazırım, görevleri başlat' : !attempt.correct ? 'Yeniden dene' :
                    state.round === taskCount ? 'Puanımı gör' : 'Sıradaki görev'}
                </button>
              </div>
            ) : (
              <p className="mangala-practice-tip">
                Kuyuda tek taş varsa sonraki yere koy. Birden çok taş varsa birini kuyuda bırak, kalanları birer birer dağıt.
              </p>
            )}
          </>
        ) : (
          <section className="mangala-practice-summary">
            <h3 ref={heading} tabIndex={-1} aria-describedby={instructionId}>Antrenmanı tamamladın!</h3>
            <p className="mangala-practice-score" aria-hidden="true">{state.score} / {taskCount}</p>
            <p id={instructionId}>İlk denemede {taskCount} görevden {state.score} tanesini çözdün.</p>
            <div className="mangala-actions">
              <button type="button" className="mangala-action mangala-primary" onClick={() => dispatch({ type: 'restart' })}>Yeniden antrenman yap</button>
              <button type="button" className="mangala-action" onClick={() => dialog.current?.close()}>Kapat</button>
            </div>
          </section>
        )}
      </div>
    </dialog>
  )
}
