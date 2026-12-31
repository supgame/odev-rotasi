import { useEffect, useState } from 'react'
import type { Note } from './model'
import { readable } from './readable'
import './winter.css'

function Lesson({ note, next }: { note: Note; next?: () => void }) {
  const [index, setIndex] = useState(0)
  const [playing, setPlaying] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const step = note.steps[index]
  const last = index === note.steps.length - 1
  useEffect(() => {
    if (!playing || last) return
    const timer = window.setTimeout(() => setIndex(i => i + 1), 8000)
    return () => window.clearTimeout(timer)
  }, [index, playing, last])
  return <div className="winter-lesson">
    <h3>{note.title} <small>{index + 1} / {note.steps.length}</small></h3>
    <div aria-live="polite">
      <div className="winter-figure">{readable(step.figure).split(/(\[[^\]]+\])/g).map((s,i) =>
        s.startsWith('[') ? <mark key={i}>{s.slice(1,-1)}</mark> : s)}</div>
      <p>{readable(step.text)}</p>
    </div>
    <div className="winter-controls">
      <button type="button" disabled={!index} onClick={()=>{setPlaying(false); setIndex(i=>i-1)}}>Geri</button>
      <button type="button" onClick={()=>{if(last) {setIndex(0);setPlaying(true)} else setPlaying(!playing)}}>
        {last ? 'Tekrar izle' : playing ? 'Duraklat' : 'Oynat'}</button>
      {last ? next && <button type="button" onClick={next}>Sonraki örnek</button>
        : <button type="button" onClick={()=>{setPlaying(false); setIndex(i=>i+1)}}>İleri</button>}
    </div>
  </div>
}

export function Notes({ notes, subject }: { notes: Note[]; subject?: string }) {
  const [current, setCurrent] = useState<number | null>(null)
  const examples = notes.filter(n=>!subject || n.subject === subject)
  if (!examples.length) return null
  return <div className="winter-notes">
    <div className="winter-controls">
      {examples.map((n,k)=><button type="button" key={n.title} aria-expanded={current === k}
        onClick={()=>setCurrent(current === k ? null : k)}>{current === k ? 'Kapat' : n.title}</button>)}
    </div>
    {current !== null && <Lesson key={current} note={examples[current]}
      next={current + 1 < examples.length ? ()=>setCurrent(current + 1) : undefined} />}
  </div>
}
