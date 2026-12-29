import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import type { FormEvent, KeyboardEvent } from 'react'
import { Icon } from '../ui/Icon'
import { previewRace, rankForPoints } from './model'
import type { RaceClient, RaceScore, RaceState, Rank } from './model'
import { starsForRank } from './prizes'
import { useRace } from './useRace'
import './race.css'

const TOTAL = 20
const digits = ['1', '2', '3', '4', '5', '6', '7', '8', '9']
const scoreFormat = new Intl.NumberFormat('tr-TR')

function timeLabel(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

function PrizeRules({ busy, refresh }: { busy?: boolean; refresh?: () => void }) {
  return (
    <div className="race-prize-rules">
      <div className="race-prize-heading">
        <strong><Icon name="star" size={22} /> Sıraya göre yıldız ödülü</strong>
        {refresh && <button className="race-button race-button-secondary" type="button" onClick={refresh} disabled={busy}>Yenile</button>}
      </div>
      <dl className="race-prize-tiers">
        {[1, 2, 3, 4].map(rank => (
          <div key={rank}>
            <dt>{rank === 4 ? '4. ve sonrası' : `${rank}. sıra`}</dt>
            <dd>{starsForRank(rank)} yıldız</dd>
          </div>
        ))}
      </dl>
      <p>Aynı sıradakilerin yıldız sayısı eşittir. Örneğin iki kişi 1. olursa sonraki kişi 3. olur.</p>
      <p>Sıralama değişirse ödül de değişebilir.</p>
    </div>
  )
}

function Standings({ rows, busy, error, refresh }: { rows: Rank[] | undefined; busy: boolean; error: string; refresh: () => void }) {
  return (
    <section className="race-standings" aria-label="Yarışma sıralaması">
      <PrizeRules busy={busy} refresh={refresh} />
      {error && <p className="race-error" role="alert">{error}</p>}
      {rows && rows.length > 0 ? (
        <table className="race-rank-table" aria-label="Sıralama, puanlar ve anlık yıldız ödülleri">
          <colgroup>
            <col className="race-rank-col" /><col /><col className="race-correct-col" />
            <col className="race-time-col" /><col className="race-points-col" /><col className="race-stars-col" />
          </colgroup>
          <thead><tr>
            <th scope="col">Sıra</th><th scope="col">Öğrenci</th><th scope="col">Doğru</th>
            <th scope="col">Süre</th><th scope="col">Puan</th><th scope="col">Yıldız</th>
          </tr></thead>
          <tbody>
            {rows.map((row, index) => {
              const stars = starsForRank(row.rank)
              return (
                <tr key={`${row.rank}-${row.name}-${index}`} className={`${row.rank === 1 ? 'race-first' : ''}${row.mine ? ' race-mine' : ''}`}>
                  <td><span className="race-rank-number">{row.rank}</span></td>
                  <th scope="row">{row.name}{row.mine && <span className="race-mine-badge">Sen</span>}</th>
                  <td>{row.correct}/{TOTAL}</td><td>{timeLabel(row.seconds)}</td><td><strong>{scoreFormat.format(row.points)}</strong></td>
                  <td><span className={`race-star-count${stars === 0 ? ' race-star-zero' : ''}`}><Icon name="star" size={15} />{stars}</span></td>
                </tr>
              )
            })}
          </tbody>
        </table>
      ) : rows && !busy && !error ? (
        <div className="race-empty"><Icon name="chart" size={34} /><p>Henüz kimse yarışı bitirmedi.</p></div>
      ) : null}
      {busy && <p className="race-status" role="status">Sıralama yükleniyor…</p>}
    </section>
  )
}

function StartRules({ busy, start }: { busy: boolean; start: () => void }) {
  return (
    <div className="race-rules">
      <div className="race-facts"><span><b>20</b> işlem</span><span><b>5</b> dakika</span><span><b>1</b> hak</span></div>
      <ul>
        <li>Başla’ya basınca süre işler. Bu ekranı kapatsan da süre devam eder.</li>
        <li>Süre dolunca o ana kadar gönderdiğin cevaplar sayılır.</li>
        <li>Her doğru cevap <strong>1.000 puan</strong>. Kalan her tam saniye <strong>1 puan</strong>.</li>
        <li>Daha çok doğrusu olan öne geçer. Doğru sayısı eşitse hızlı olan öne geçer. Süre de eşitse aynı sırayı paylaşırlar.</li>
      </ul>
      <PrizeRules />
      <button type="button" className="race-button race-button-primary race-wide" onClick={start} disabled={busy}>
        {busy ? 'Açılıyor…' : 'Başla'}
        <Icon name="play" size={20} />
      </button>
    </div>
  )
}

function RacePlay({ data, answer, visible }: { data: RaceState; answer: (n: number) => void; visible: boolean }) {
  const index = data.answers.length
  const question = data.questions[index]
  const [draft, setDraft] = useState('')
  const submittedIndex = useRef(-1)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (visible) input.current?.focus({ preventScroll: true })
  }, [visible])

  function editDraft(key: string, fromPointer = false) {
    setDraft(value => key === 'Backspace' ? value.slice(0, -1) : (value + key).slice(0, 4))
    if (fromPointer) input.current?.focus({ preventScroll: true })
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!question || !/^\d{1,4}$/.test(draft) || submittedIndex.current === index) return
    submittedIndex.current = index
    setDraft('')
    answer(Number(draft))
    input.current?.focus({ preventScroll: true })
  }

  function onKeyDown(event: KeyboardEvent<HTMLFormElement>) {
    if (event.key === 'Enter' && event.repeat) {
      event.preventDefault()
      return
    }
    if (event.target === input.current || event.ctrlKey || event.altKey || event.metaKey) return
    if (/^\d$/.test(event.key) || event.key === 'Backspace') {
      event.preventDefault()
      editDraft(event.key)
    }
  }

  if (!question) return null
  const [left, right] = question
  return (
    <form className="race-play" onSubmit={submit} onKeyDown={onKeyDown} aria-label="Çarpma işlemi">
      <div className="race-progress-label"><span>{index + 1}. işlem / {TOTAL}</span><span>{index} cevap</span></div>
      <progress max={TOTAL} value={index} aria-label="Gönderilen cevaplar" />
      <div className="race-problem">
        <p>Sonucu kutuya yaz.</p>
        <label className="race-equation">
          <span>{left} × {right} =</span>
          <input ref={input} aria-label={`${left} çarpı ${right} sonucu`} type="text" inputMode="none" autoComplete="off" maxLength={4} value={draft} onChange={event => setDraft(event.target.value.replace(/\D/g, '').slice(0, 4))} />
        </label>
      </div>
      <div className="race-keys" aria-label="Sayı tuşları">
        {digits.map(digit => <button type="button" className="race-key" key={digit} onClick={event => editDraft(digit, event.detail > 0)}>{digit}</button>)}
        <button type="button" className="race-key race-erase" onClick={event => editDraft('Backspace', event.detail > 0)} aria-label="Sil"><Icon name="backspace" size={23} /><span>Sil</span></button>
        <button type="button" className="race-key" onClick={event => editDraft('0', event.detail > 0)}>0</button>
        <button type="submit" className="race-key race-button-primary race-next" disabled={!draft}>
          {index === TOTAL - 1 ? 'Bitir' : 'Sonraki'}
          <Icon name={index === TOTAL - 1 ? 'check' : 'next'} size={15} />
        </button>
      </div>
    </form>
  )
}

type ClassRanks = { rows?: Rank[]; error?: string }
type ClassRanksRead = {
  source: NonNullable<RaceClient['readRanks']>
  version: number
  finished: boolean
  result: ClassRanks
}

function MyResult({ score, rank, preview, comparison, refresh }: {
  score: RaceScore | undefined
  rank: number | undefined
  preview: boolean
  comparison?: ClassRanks | null
  refresh: () => void
}) {
  const comparesWithClass = comparison !== undefined
  return (
    <div className="race-result">
      <Icon name="trophy" size={66} />
      <h3 tabIndex={-1} aria-label={score ? `Yarışma tamamlandı. ${TOTAL} işlemde ${score.correct} doğru.` : undefined}>Yarışma tamamlandı</h3>
      {score ? (
        <>
          <dl className="race-result-stats">
            <div><dt>{comparesWithClass ? 'Bu puanla sıran' : 'Sıran'}</dt><dd>{rank === undefined ? '—' : `${rank}.`}</dd></div>
            <div><dt>Doğrun</dt><dd>{score.correct}/{TOTAL}</dd></div>
            <div><dt>Süren</dt><dd>{timeLabel(score.seconds)}</dd></div>
            <div><dt>Puanın</dt><dd>{scoreFormat.format(score.points)}</dd></div>
            {rank !== undefined && (
              <div className="race-result-prize">
                <dt>{comparesWithClass ? 'Bu sıranın yıldız karşılığı' : preview ? 'Bu sıranın örnek ödülü' : 'Şu anki ödülün'}</dt>
                <dd><Icon name="star" size={21} /> {starsForRank(rank)} yıldız</dd>
              </div>
            )}
          </dl>
          {!preview && <p className="race-result-note">Sıralama değişirse yıldız sayın da değişebilir.</p>}
          {comparison === null && <p className="race-status" role="status">Sınıf sıralaması yükleniyor…</p>}
          {comparison?.error && (
            <div className="race-result-comparison">
              <p className="race-error" role="alert">{comparison.error}</p>
              <button type="button" className="race-button race-button-secondary" onClick={refresh}>Yenile</button>
            </div>
          )}
        </>
      ) : <p>Derecen sıralamada göründüğünde burada da yer alacak.</p>}
    </div>
  )
}

function RaceDialog({ client, initialBoard, locked, preview, onClose, onReset }: { onReset?: () => void; client: RaceClient; initialBoard: boolean; locked: boolean; preview: boolean; onClose: () => void }) {
  const { data, secondsLeft, busy, error, pending, refresh, start, answer } = useRace(client)
  const [board, setBoard] = useState(initialBoard)
  const [classRanksRead, setClassRanksRead] = useState<ClassRanksRead | null>(null)
  const [classRanksVersion, setClassRanksVersion] = useState(0)
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const headingId = useId()
  const playing = data?.state === 'playing'
  const live = playing && secondsLeft > 0 && data.answers.length < TOTAL
  const finished = data?.state === 'finished'
  const isBoard = board || locked
  const readRanks = preview ? client.readRanks : undefined
  const showClassRanks = isBoard || finished
  const classRanks = classRanksRead && classRanksRead.source === readRanks &&
    classRanksRead.version === classRanksVersion && classRanksRead.finished === finished ? classRanksRead.result : null
  const refreshClassRanks = () => setClassRanksVersion(version => version + 1)
  const ownRow = data?.rows.find(row => row.mine)
  const score = readRanks ? data?.practiceScore : ownRow
  const rank = readRanks && score && classRanks?.rows ? rankForPoints(classRanks.rows, score.points) : ownRow?.rank

  useEffect(() => {
    if (!readRanks || !showClassRanks) return
    let active = true
    async function load(read: () => Promise<Rank[]>) {
      let result: ClassRanks
      try {
        result = { rows: await read() }
      } catch {
        result = { error: 'Sınıf sıralaması yüklenemedi.' }
      }
      if (active) setClassRanksRead({ source: read, version: classRanksVersion, finished, result })
    }
    void load(readRanks)
    return () => { active = false }
  }, [readRanks, showClassRanks, classRanksVersion, finished])

  useLayoutEffect(() => {
    const element = dialog.current
    if (element && !element.open) {
      element.showModal()
      heading.current?.focus()
    }
  }, [])

  useEffect(() => {
    if (finished && !isBoard) dialog.current?.querySelector('h3')?.focus()
    else if (isBoard || !live) heading.current?.focus({ preventScroll: true })
  }, [isBoard, live, finished])

  return (
    <dialog ref={dialog} className="race-dialog" aria-labelledby={headingId} onClose={onClose}>
      <div className="race-dialog-inner">
        <header className="race-dialog-header">
          <span className="race-dialog-emblem"><Icon name={isBoard ? 'chart' : 'trophy'} size={27} /></span>
          <h2 id={headingId} ref={heading} tabIndex={-1}>{isBoard ? preview && !readRanks ? 'Örnek sıralama' : 'Çarpma Kupası Sıralaması' : 'Çarpma Kupası'}</h2>
          <button type="button" className="race-close" onClick={() => dialog.current?.close()} aria-label="Kapat"><Icon name="x" size={21} /></button>
        </header>
        {preview && <p className="race-preview">{readRanks
          ? isBoard ? 'Sınıfın güncel sıralaması. Deneme puanın bu listede görünmez.'
            : 'Deneme sonucun sınıf sıralamasını ve yıldızları değiştirmez.'
          : client.practice
          ? 'Deneme · Sıralama ve yıldızlar örnektir. Hesabına puan veya yıldız eklenmez.'
          : 'Öğretmen önizlemesi · puanın kaydedilmez.'}</p>}
        {playing && (
          <div className="race-clock-bar">
            <span className={`race-clock${secondsLeft <= 30 ? ' race-clock-low' : ''}`}>
              <Icon name="clock" size={23} /> Kalan süre <strong>{timeLabel(secondsLeft)}</strong>
            </span>
            {isBoard && live && <span>Süre devam ediyor.</span>}
          </div>
        )}
        {isBoard && (
          <>
            {readRanks
              ? <Standings rows={classRanks?.rows} busy={classRanks === null} error={classRanks?.error ?? ''} refresh={refreshClassRanks} />
              : <Standings rows={data?.rows} busy={busy} error={error} refresh={refresh} />}
            {!locked && <button type="button" className="race-button race-button-secondary race-wide" onClick={() => setBoard(false)}>
              <Icon name="back" size={16} /> {finished ? 'Dereceme dön' : playing ? 'Yarışmaya dön' : 'Yarışmaya gir'}
            </button>}
          </>
        )}
        <div hidden={isBoard}>
          {error && <div className="race-feedback"><p className="race-error" role={isBoard ? undefined : 'alert'}>{error}</p><button type="button" className="race-button race-button-secondary" onClick={refresh} disabled={busy}>Yenile</button></div>}
          {!data && !error && <p className="race-status" role="status">Çarpma Kupası yükleniyor…</p>}
          {preview && client.practice && data && !finished && (
            <button type="button" className="race-button race-test race-wide" disabled={busy || pending} onClick={() => { client.practice?.fill(); refresh() }}>
              <Icon name="check" size={18} /> Testi fulle
            </button>
          )}
          {data?.state === 'ready' && <StartRules busy={busy} start={start} />}
          {live && <RacePlay key={data.answers.length} data={data} answer={answer} visible={!isBoard} />}
          {playing && !live && !error && <p className="race-status" role="status">Kaydediliyor…</p>}
          {live && pending && !error && <p className="race-saving">Cevaplar kaydediliyor…</p>}
          {finished && <MyResult score={score} rank={rank} preview={preview} comparison={readRanks ? classRanks : undefined} refresh={refreshClassRanks} />}
          {finished && onReset && <button type="button" className="race-button race-button-primary race-wide" onClick={onReset}>Yeniden dene</button>}
          <button type="button" className="race-button race-button-secondary race-wide race-view-board" onClick={() => {
            if (readRanks && !finished) refreshClassRanks()
            setBoard(true)
          }}>
            <Icon name="chart" size={19} /> Sıralama
          </button>
        </div>
      </div>
    </dialog>
  )
}

export function RaceCard({ client, locked, preview }: { client: RaceClient; locked: boolean; preview: boolean }) {
  const [entry, setEntry] = useState<'race' | 'board' | null>(null)
  const headingId = useId()
  const [attempt, setAttempt] = useState(0)
  return (
    <section className="race-card" aria-labelledby={headingId}>
      <div className="race-card-emblem"><Icon name="trophy" size={84} /></div>
      <div className="race-card-copy">
        <h2 id={headingId}>Çarpma Kupası</h2>
        <p>20 çarpma işlemi, 5 dakika. {preview && !client.readRanks ? 'Örnek sıralamayı ve ödülleri gör.' : 'İlk üç sıraya yıldız ödülü.'}</p>
      </div>
      <div className="race-card-actions">
        {preview && client.practice && <button type="button" className="race-button race-test" disabled={locked} aria-haspopup="dialog"
          onClick={() => { client.practice?.fill(); setEntry('race') }}><Icon name="check" size={19} /> Testi fulle</button>}
        <button type="button" className="race-button race-button-primary" onClick={() => setEntry('race')} disabled={locked} aria-haspopup="dialog">
          <Icon name={locked ? 'lock' : 'play'} size={21} /> Yarışmaya gir
        </button>
        <button type="button" className="race-button race-button-secondary" onClick={() => setEntry('board')} disabled={locked} aria-haspopup="dialog">
          <Icon name="chart" size={21} /> Sıralama
        </button>
      </div>
      {entry && <RaceDialog key={attempt} onReset={preview && client.practice ? () => {
        client.practice?.reset()
        setEntry('race')
        setAttempt(n => n + 1)
      } : undefined} client={client} initialBoard={entry === 'board'} locked={locked} preview={preview} onClose={() => setEntry(null)} />}
    </section>
  )
}

export function RacePanel({ client }: { client: RaceClient }) {
  const { data, busy, error, refresh } = useRace(client)
  const headingId = useId()
  const [sample] = useState(() => previewRace('Deneme'))
  const [showPreview, setShowPreview] = useState(false)
  return (
    <section className="race-panel" aria-labelledby={headingId}>
      <div className="race-panel-title"><Icon name="trophy" size={38} /><h2 id={headingId}>Çarpma Kupası Sıralaması</h2></div>
      <Standings rows={data?.rows} busy={busy} error={error} refresh={refresh} />
      <button type="button" className="race-button race-button-secondary race-panel-preview" aria-haspopup="dialog" onClick={() => setShowPreview(true)}>Örnek yarışmayı aç</button>
      {showPreview && <RaceDialog client={sample} initialBoard={false} locked={false} preview onClose={() => setShowPreview(false)} />}
    </section>
  )
}
