// Tekrar sorularının etkileşimleri: seçenek, boşluk doldurma, taşıma ve eşleştirme.
// Hiçbiri doğru/yanlış bilmez; yalnız öğrencinin seçimini bildirir.
import { useCallback, useLayoutEffect, useRef, useState, type PointerEvent as RPointerEvent, type MouseEvent as RMouseEvent } from 'react'
import { REVIEW_PERMS, SLOT, permIndex, type ReviewItem } from './ReviewBank'

const LETTERS = 'ABCDEF'

// ---------- Sürükle-bırak (fare, dokunma, kalem) ----------
type Drag = { payload: string; label: string; x: number; y: number; over: string | null }
function useDrag(onDrop: (payload: string, target: string) => void) {
  const [drag, setDrag] = useState<Drag | null>(null)
  const start = useRef<{ payload: string; label: string; x: number; y: number; id: number; moved: boolean } | null>(null)
  const quietUntil = useRef(0)
  const targetAt = (x: number, y: number) => document.elementFromPoint(x, y)?.closest('[data-drop]')?.getAttribute('data-drop') ?? null
  const bind = (payload: string, label: string, disabled = false) => ({
    onPointerDown: (e: RPointerEvent<HTMLElement>) => {
      if (disabled || !e.isPrimary || e.button !== 0) return
      quietUntil.current = 0
      start.current = { payload, label, x: e.clientX, y: e.clientY, id: e.pointerId, moved: false }
      try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* boş */ }
    },
    onPointerMove: (e: RPointerEvent<HTMLElement>) => {
      const s = start.current
      if (!s || s.id !== e.pointerId) return
      if (!s.moved) {
        if (Math.hypot(e.clientX - s.x, e.clientY - s.y) < 8) return
        s.moved = true
      }
      setDrag({ payload: s.payload, label: s.label, x: e.clientX, y: e.clientY, over: targetAt(e.clientX, e.clientY) })
    },
    onPointerUp: (e: RPointerEvent<HTMLElement>) => {
      const s = start.current
      if (!s || s.id !== e.pointerId) return
      start.current = null
      if (!s.moved) return
      quietUntil.current = performance.now() + 400
      setDrag(null)
      const t = targetAt(e.clientX, e.clientY)
      if (t) onDrop(s.payload, t)
    },
    onPointerCancel: (e: RPointerEvent<HTMLElement>) => {
      if (start.current?.id !== e.pointerId) return
      start.current = null; setDrag(null)
    },
    onClickCapture: (e: RMouseEvent) => {
      if (e.detail > 0 && performance.now() < quietUntil.current) { e.preventDefault(); e.stopPropagation() }
    },
  })
  const ghost = drag && <div className="rv-ghost" style={{ left: drag.x, top: drag.y }} aria-hidden>{drag.label}</div>
  return { bind, ghost, over: drag?.over ?? null, dragging: drag?.payload ?? null }
}

// ---------- Soru ----------
export function ReviewQuestion({ q, answer, partial, disabled, onAnswer, onPartial }: {
  q: ReviewItem; answer: number | undefined; partial: number[] | undefined; disabled: boolean
  onAnswer: (k: number | undefined) => void
  onPartial: (links: number[] | undefined) => void
}) {
  if (q.kind === 'match') return <Match q={q} answer={answer} partial={partial} disabled={disabled} onAnswer={onAnswer} onPartial={onPartial} />
  if (q.kind === 'fill' || q.kind === 'move') return <Place q={q} answer={answer} disabled={disabled} onAnswer={onAnswer} />
  return (
    <div className="options rv-options">
      {q.options.map((o, k) => (
        <button key={k} type="button" className={'option' + (answer === k ? ' picked' : '')} aria-pressed={answer === k} disabled={disabled} onClick={() => onAnswer(k)}>
          <span className="opt-letter">{LETTERS[k]}</span>
          <span>{o}</span>
          <span className="selection-dot" aria-hidden="true" />
        </button>
      ))}
    </div>
  )
}

// ---------- Boşluk / taşıma ----------
function Place({ q, answer, disabled, onAnswer }: {
  q: ReviewItem; answer: number | undefined; disabled: boolean; onAnswer: (k: number | undefined) => void
}) {
  const { bind, ghost, over, dragging } = useDrag((payload, target) => {
    if (target === 'slot' && payload.startsWith('o')) onAnswer(Number(payload.slice(1)))
    else if (target === 'tray' && payload === 'placed') onAnswer(undefined)
  })
  const lines = (q.scene ?? '').split('\n')
  const placed = answer !== undefined ? q.options[answer] : null
  const punctuation = q.options.every((o) => /^[?.]$/.test(o))
  const move = q.kind === 'move'
  const sentenceSlot = q.options.every(text => text.includes(' ') && /[.?]$/.test(text))
  return (
    <div className={'rv-place' + (move ? ' rv-move' : '') + (punctuation ? ' rv-punctuation' : '') + (sentenceSlot ? ' rv-sentence' : '')}>
      <div className="rv-board" role="group" aria-label="İşlem">
        {lines.map((line, n) => {
          const parts = line.split(SLOT)
          // Noktalama kutusu daima son sözcüğün yanında kalsın.
          const splitAt = punctuation && parts.length > 1 ? parts[0].lastIndexOf(' ') + 1 : 0
          const prefix = parts[0].slice(0, splitAt)
          parts[0] = parts[0].slice(splitAt)
          return (
            <p key={n} className={'rv-line' + (move && n > 0 ? ' rv-transfer' : '') + (parts.length > 1 ? ' has-slot' : '')}>
              {prefix}<span className={punctuation ? 'rv-ending' : undefined}>
                {parts.map((text, k) => <span key={k} className="rv-seg">
                  {k > 0 && (placed !== null
                    ? <span className={'rv-slot filled' + (over === 'slot' ? ' over' : '')} data-drop="slot">
                      <span key={answer} className="rv-chip in-slot" {...bind('placed', placed, disabled)} aria-label={`Kutuda: ${placed}`}>{placed}</span>
                    </span>
                    : <span className={'rv-slot' + (over === 'slot' ? ' over' : '') + (dragging ? ' ready' : '')} data-drop="slot" role="img" aria-label="Boş kutu" />)}
                  {text}
                </span>)}
              </span>
            </p>
          )
        })}
      </div>
      <div className={'rv-tray' + (over === 'tray' ? ' over' : '')} data-drop="tray" role="group" aria-label="Parçalar">
        {q.options.map((o, k) => (
          <button key={k} type="button" className={'rv-chip' + (answer === k ? ' used' : '')} aria-pressed={answer === k} disabled={disabled}
            {...bind('o' + k, o, disabled)} onClick={() => onAnswer(answer === k ? undefined : k)}>
            {o}
          </button>
        ))}
      </div>
      {placed !== null && <button type="button" className="btn ghost small rv-clear" disabled={disabled} onClick={() => onAnswer(undefined)}>Kutuyu boşalt</button>}
      {ghost}
    </div>
  )
}

// ---------- Eşleştirme ----------
const LINK_COLORS = ['var(--rv-c1)', 'var(--rv-c2)', 'var(--rv-c3)']
type Sel = { side: 'L' | 'R'; i: number } | null
type Line = { x1: number; y1: number; x2: number; y2: number; c: number }

function Match({ q, answer, partial, disabled, onAnswer, onPartial }: {
  q: ReviewItem; answer: number | undefined; partial: number[] | undefined; disabled: boolean
  onAnswer: (k: number | undefined) => void; onPartial: (links: number[] | undefined) => void
}) {
  const left = q.left!, right = q.right!
  const links = answer !== undefined ? [...REVIEW_PERMS[answer]] : partial ?? [-1, -1, -1]
  const [sel, setSel] = useState<Sel>(null)
  const box = useRef<HTMLDivElement>(null)
  const [lines, setLines] = useState<Line[]>([])

  const commit = (next: number[]) => {
    setSel(null)
    if (next.every((v) => v >= 0)) { onPartial(undefined); onAnswer(permIndex(next)) }
    else { onAnswer(undefined); onPartial(next.some((v) => v >= 0) ? next : undefined) }
  }
  const link = (i: number, j: number) => {
    const next = links.map((v) => (v === j ? -1 : v))
    next[i] = links[i] === j ? -1 : j // aynı bağa tekrar dokunmak bağı çözer
    commit(next)
  }
  const tap = (side: 'L' | 'R', i: number) => {
    if (sel && sel.side !== side) return side === 'L' ? link(i, sel.i) : link(sel.i, i)
    setSel(sel?.side === side && sel.i === i ? null : { side, i })
  }
  const { bind, ghost, over } = useDrag((payload, target) => {
    const a = payload[0], b = target[0]
    if (a === b || !'LR'.includes(a) || !'LR'.includes(b)) return
    const p = Number(payload.slice(1)), t = Number(target.slice(1))
    if (a === 'L') link(p, t); else link(t, p)
  })

  const key = links.join(',')
  const measure = useCallback(() => {
    const el = box.current
    if (!el) return
    const r0 = el.getBoundingClientRect()
    const out: Line[] = []
    key.split(',').map(Number).forEach((j, i) => {
      if (j < 0) return
      const a = el.querySelector(`[data-drop="L${i}"]`)?.getBoundingClientRect()
      const b = el.querySelector(`[data-drop="R${j}"]`)?.getBoundingClientRect()
      if (a && b) out.push({ x1: a.right - r0.left, y1: a.top + a.height / 2 - r0.top, x2: b.left - r0.left, y2: b.top + b.height / 2 - r0.top, c: i })
    })
    setLines(out)
  }, [key])
  useLayoutEffect(() => {
    measure()
    const el = box.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [measure])

  const turkish = q.id.startsWith('sunu1-3-')
  const made = links.filter((v) => v >= 0).length
  const owner = (j: number) => links.indexOf(j)
  return (
    <div className="rv-matchwrap">
      {turkish && <p className="rv-task" role="status">
        {sel ? (sel.side === 'L' ? 'Şimdi sağdaki eşini seç.' : 'Şimdi soldaki eşini seç.')
          : made === 3 ? 'Değiştirmek istediğin kartı yeniden seç.'
            : 'Birbiriyle eşleşen iki karta dokun.'}
      </p>}
      <div className="rv-match" ref={box}>
        <svg className="rv-lines" aria-hidden>
          {lines.map((l) => <g key={l.c}>
            <line x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} stroke="var(--ink)" strokeWidth={turkish ? 4.5 : 7} strokeLinecap="round" />
            <line x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} stroke={LINK_COLORS[l.c]} strokeWidth={turkish ? 2.75 : 4} strokeLinecap="round" />
          </g>)}
        </svg>
        <div className="rv-col">
          {left.map((t, i) => {
            const on = links[i] >= 0
            return (
              <button key={i} type="button" data-drop={'L' + i} disabled={disabled}
                className={'rv-node L' + (on ? ' linked' : '') + (sel?.side === 'L' && sel.i === i ? ' sel' : '') + (over === 'L' + i ? ' over' : '')}
                style={{ ['--lc' as string]: LINK_COLORS[i] }} aria-pressed={sel?.side === 'L' && sel.i === i}
                aria-label={`${i + 1}. ${t}${on ? `, ${right[links[i]]} ile bağlı` : ''}`}
                {...bind('L' + i, t, disabled)} onClick={() => tap('L', i)}>
                <span className="rv-num">{i + 1}</span><span className="rv-node-text">{t.split(SLOT).map((part, idx) => <span key={idx}>{idx > 0 && <span className="rv-mark-gap" aria-label="boşluk" />}{part}</span>)}</span>
              </button>
            )
          })}
        </div>
        <div className="rv-col">
          {right.map((t, j) => {
            const o = owner(j)
            return (
              <button key={j} type="button" data-drop={'R' + j} disabled={disabled}
                className={'rv-node R' + (o >= 0 ? ' linked' : '') + (sel?.side === 'R' && sel.i === j ? ' sel' : '') + (over === 'R' + j ? ' over' : '')}
                style={o >= 0 ? { ['--lc' as string]: LINK_COLORS[o] } : undefined} aria-pressed={sel?.side === 'R' && sel.i === j}
                aria-label={`${t}${o >= 0 ? `, ${o + 1}. ile bağlı` : ''}`}
                {...bind('R' + j, t, disabled)} onClick={() => tap('R', j)}>
                <span className="rv-num">{o >= 0 ? o + 1 : ''}</span><span className="rv-node-text">{t.split(SLOT).map((part, idx) => <span key={idx}>{idx > 0 && <span className="rv-mark-gap" aria-label="boşluk" />}{part}</span>)}</span>
              </button>
            )
          })}
        </div>
      </div>
      <div className="rv-match-foot">
        <span className={'rv-count' + (made === 3 && !turkish ? ' full' : '')} role="status">{made} / 3 {turkish ? 'eşleşme' : 'bağ'}{!turkish && (made === 3 ? ' · tamam' : made ? ' · yarım, sayılmaz' : '')}</span>
        <button type="button" className="btn small ghost" disabled={disabled || made === 0} onClick={() => commit([-1, -1, -1])}>Sıfırla</button>
      </div>
      {!turkish && <p className="rv-help">{sel ? 'Şimdi öbür sütundan eşine dokun.' : 'Bağı değiştirmek için yeniden bağla. Aynı bağa dokunursan çözülür.'}</p>}
      {ghost}
    </div>
  )
}
