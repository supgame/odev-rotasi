import { useId, useRef, useState, type PointerEvent } from 'react'
import { createPortal } from 'react-dom'
import type { WinterItem } from './model'
import './Activity.css'
import { readable } from './readable'

type AnswerProps = {
  value?: number
  onPick: (index: number | undefined) => void
  disabled: boolean
}

function QuestionData({ data }: { data: string }) {
  const rows = data.trim().split('\n').map(line => line.split('|').map(cell => cell.trim()))
  const start = rows.findIndex(row => row.length > 1)
  if (start > 0) {
    const lines = data.trim().split('\n')
    return <><p className="winter-reading">{lines.slice(0,start).join('\n')}</p>
      <QuestionData data={lines.slice(start).join('\n')} /></>
  }
  const [head, ...body] = rows
  if (head.length < 2 || !rows.every(row => row.length === head.length)) {
    return <p className="winter-reading">{data}</p>
  }
  return (
    <table className="winter-data-table">
      <thead>
        <tr>{head.map((cell, index) => <th scope="col" key={index}>{cell}</th>)}</tr>
      </thead>
      <tbody>
        {body.map(([label, ...cells], index) => (
          <tr key={index}>
            <th scope="row">{label}</th>
            {cells.map((cell, column) => <td key={column}>{cell}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

type Drag = { id: number; index: number; x: number; y: number; moved: boolean }
type DragPreview = { x: number; y: number; index: number }

function Placement({ cards, target, slot, pair, value, onPick, disabled }: AnswerProps & {
  cards: string[]
  target: string
  slot: number
  pair?: number
}) {
  const [chosen, setChosen] = useState<number>()
  const [preview, setPreview] = useState<DragPreview>()
  const drag = useRef<Drag | null>(null)
  const skipClick = useRef(false)
  const destination = useRef<HTMLButtonElement>(null)
  const placed = value === undefined ? undefined : cards[value]

  function place(index: number | undefined) {
    if (disabled) return
    setChosen(undefined)
    onPick(index)
  }

  function startPointer(event: PointerEvent<HTMLButtonElement>, index: number) {
    if (disabled || !event.isPrimary || event.button !== 0) return
    skipClick.current = false
    drag.current = { id: event.pointerId, index, x: event.clientX, y: event.clientY, moved: false }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function movePointer(event: PointerEvent<HTMLButtonElement>) {
    const pointer = drag.current
    if (!pointer || pointer.id !== event.pointerId || disabled) return
    pointer.moved ||= Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y) >= 8
    if (pointer.moved) setPreview({ x: event.clientX, y: event.clientY, index: pointer.index })
  }

  function endPointer(event: PointerEvent<HTMLButtonElement>) {
    const pointer = drag.current
    if (!pointer || pointer.id !== event.pointerId) return
    drag.current = null
    setPreview(undefined)
    if (!pointer.moved) return
    skipClick.current = true
    const hit = document.elementFromPoint(event.clientX, event.clientY)
    if (hit && destination.current?.contains(hit)) place(pointer.index)
  }

  function cancelPointer(event: PointerEvent<HTMLButtonElement>) {
    if (drag.current?.id !== event.pointerId) return
    drag.current = null
    setPreview(undefined)
  }

  return (
    <div className="winter-placement" role="group" aria-label={target} data-pair={pair}>
      <div className="winter-cards">
        {cards.map((card, index) => (
          <button
            type="button"
            key={index}
            className="winter-card"
            data-option={index}
            disabled={disabled}
            aria-pressed={chosen === index}
            onClick={event => {
              if (event.detail !== 0 && skipClick.current) {
                skipClick.current = false
                return
              }
              setChosen(current => current === index ? undefined : index)
            }}
            onPointerDown={event => startPointer(event, index)}
            onPointerMove={movePointer}
            onPointerUp={endPointer}
            onPointerCancel={cancelPointer}
            onLostPointerCapture={cancelPointer}
          >{readable(card)}</button>
        ))}
      </div>
      <button
        type="button"
        ref={destination}
        className="winter-slot"
        data-slot={slot}
        data-ready={chosen !== undefined || preview !== undefined}
        data-filled={placed !== undefined}
        disabled={disabled}
        onClick={() => {
          if (chosen !== undefined || placed !== undefined) place(chosen)
        }}
      >
        <span className="winter-slot-label">{readable(target)}</span>
        <span className="winter-slot-value">
          {placed ? readable(placed) : 'Boş kutu'}
          {placed !== undefined && chosen === undefined && <span className="winter-remove" aria-hidden="true">×</span>}
        </span>
        {placed !== undefined && chosen === undefined && <span className="winter-sr-only">Kartı kaldır</span>}
      </button>
      {preview && createPortal(
        <div className="winter-card winter-drag-preview" aria-hidden="true" style={{ left: preview.x, top: preview.y }}>
          {cards[preview.index]}
        </div>,
        document.body,
      )}
    </div>
  )
}

type Pair = [number | undefined, number | undefined]

function Match({ item, value, onPick, disabled }: AnswerProps & { item: WinterItem }) {
  const [partial, setPartial] = useState<Pair>([undefined, undefined])
  const selected: Pair = value === undefined ? partial : [Math.floor(value / 2), value % 2]

  function change(row: 0 | 1, index: number | undefined) {
    const next: Pair = [...selected]
    next[row] = index
    const [first, second] = next
    if (first === undefined || second === undefined) {
      setPartial(next)
      onPick(undefined)
    } else {
      setPartial([undefined, undefined])
      onPick(first * 2 + second)
    }
  }

  return (
    <div className="winter-pairs">
      {([0, 1] as const).map(row => (
        <Placement
          key={row}
          cards={item.choices?.[row] ?? []}
          target={item.left?.[row] ?? `${row + 1}. kutu`}
          slot={row}
          pair={row}
          value={selected[row]}
          disabled={disabled}
          onPick={index => change(row, index)}
        />
      ))}
    </div>
  )
}

function Fill({ item, options, value, onPick, disabled }: AnswerProps & { item: WinterItem; options: string[] }) {
  const id = useId()
  const [draft, setDraft] = useState({ value, digits: value === undefined ? '' : options[value] ?? '' })
  const digits = draft.value === value ? draft.digits : value === undefined ? '' : options[value] ?? ''

  function enter(text: string) {
    const digits = text.replace(/[^0-9]/g, '')
    const index = digits === '' ? -1 : options.findIndex(option => Number(option) === Number(digits))
    const next = index < 0 ? undefined : index
    setDraft({ value: next, digits })
    onPick(next)
  }

  return (
    <div className="winter-fill">
      <ul className="winter-number-bank" aria-label="Kullanabileceğin sayılar">
        {options.map((option, index) => <li key={index} data-option={index}>{option}</li>)}
      </ul>
      <label htmlFor={id}>{item.slot ?? 'Cevabın'}</label>
      <div className="winter-fill-field">
        <input
          id={id}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          disabled={disabled}
          value={digits}
          onChange={event => enter(event.currentTarget.value)}
        />
        {item.labels?.[0] && <span>{item.labels[0]}</span>}
      </div>
      {digits && value === undefined && <small role="status">Yazdığın sayıyı listedeki sayılarla karşılaştır.</small>}
    </div>
  )
}

export function Activity({ item, options, value, onPick, disabled }: AnswerProps & { item: WinterItem; options: string[] }) {
  return (
    <div className="winter-item" data-item={item.id}>
      {item.data && <QuestionData data={readable(item.data)} />}
      <p className="q-text big">{readable(item.text)}</p>
      {item.kind === 'pick' && (
        <div className="options">
          {options.map((option, index) => (
            <button
              key={index}
              type="button"
              className={'option' + (value === index ? ' picked' : '')}
              data-option={index}
              aria-pressed={value === index}
              disabled={disabled}
              onClick={() => onPick(index)}
            >
              <span className="opt-letter">{'ABCD'[index]}</span>
              <span>{readable(option)}</span>
              <span className="selection-dot" aria-hidden="true" />
            </button>
          ))}
        </div>
      )}
      {(item.kind === 'move' || item.kind === 'match') && <p className="winter-guide">Bir kart seç, sonra kutuya dokun. İstersen kartı sürükle.</p>}
      {item.kind === 'fill' && <p className="winter-guide">Aşağıdaki sayılardan birini kutuya yaz.</p>}
      {item.kind === 'move' && (
        <Placement cards={item.labels ?? options} target={item.slot ?? 'Cevap kutusu'} slot={0} value={value} onPick={onPick} disabled={disabled} />
      )}
      {item.kind === 'match' && <Match item={item} value={value} onPick={onPick} disabled={disabled} />}
      {item.kind === 'fill' && <Fill item={item} options={options} value={value} onPick={onPick} disabled={disabled} />}
    </div>
  )
}


export function WinterReview({ item }: { item: WinterItem }) {
  return <>
    {item.data && <QuestionData data={readable(item.data)} />}
    <p className="q-text">{readable(item.text)}</p>
    {item.left && <p>{item.left.map(readable).join(' · ')}</p>}
  </>
}
