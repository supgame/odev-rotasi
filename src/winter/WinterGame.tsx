import { useCallback, useEffect, useRef, useState } from 'react'
import { canPlayWinter } from '../cup/currentCupReader'
import { api } from '../data/api'
import { Avatar } from '../avatar/Avatar'
import { PREVIEW_TOKEN } from '../student/previewContext'
import type { ReviewRankRow } from '../data/types'
import type { WinterPack } from './model'
import { cupSaveError, mountSnow, showCupSave } from './snow'
import './snow.css'
import './winter.css'

type Score = { picks: number[]; ranking?: ReviewRankRow[]; error?: string; retry?: boolean }

function Profile({ row }: { row: ReviewRankRow }) {
  const ref = useRef<HTMLDialogElement>(null)
  return <>
    <button type="button" className={'winter-rank' + (row.mine ? ' mine' : '')} onClick={()=>ref.current?.showModal()}>
      <span>{row.rank}.</span>
      <Avatar animal={row.animal} seed={row.seed} equipped={row.equipped} gender={row.gender} size={54} alive={false} />
      <strong>{row.display_name}{row.mine && ' (Sen)'}</strong><small>{row.score} / 6</small>
    </button>
    <dialog className="panel winter-profile" ref={ref} aria-label={row.display_name}>
      <h3>{row.display_name}</h3>
      <Avatar animal={row.animal} seed={row.seed} equipped={row.equipped} gender={row.gender} size={150} alive={false} />
      <p>{row.rank}. sıra · En iyi puan {row.score} / 6</p>
      <button type="button" className="btn" onClick={()=>ref.current?.close()}>Kapat</button>
    </dialog>
  </>
}

export function WinterGame({ pack, assignmentId, token, onExit, fromHome = false }: {
  pack: WinterPack; assignmentId: string; token: string | null; onExit: () => void; fromHome?: boolean
}) {
  const app = useRef<HTMLDivElement>(null)
  const session = useRef(0)
  const leave = useRef(onExit)
  useEffect(()=>{ leave.current = onExit },[onExit])
  const [score, setScore] = useState<Score | null>(null)
  const live = !!token && token !== PREVIEW_TOKEN && api.mode === 'canli'
  const report = useCallback(async (picks: number[] | null, retrying = false) => {
    const seq = ++session.current
    if (!picks || !live || !token) { setScore(null); return }
    if (app.current) showCupSave(app.current, false)
    setScore({ picks })
    try {
      if (!api.winterRound || picks.length !== pack.cup.length ||
          picks.some((p,i)=> !Number.isInteger(p) || p < 0 || p >= pack.cup[i].options.length)) throw Error('OYUN_YOK')
      const ranking = await api.winterRound(token, assignmentId, picks)
      if (!Array.isArray(ranking) || ranking.filter(r=>r.mine).length !== 1) throw Error('SIRALAMA_YOK')
      if (seq === session.current) setScore({ picks, ranking })
    } catch (e) {
      const code = e instanceof Error ? e.message : ''
      const reason = cupSaveError(code, retrying)
      if (seq === session.current) setScore({ picks, error: reason || 'Puanının kaydedilip kaydedilmediğini öğrenemedik.', retry: !reason })
    }
  }, [token, live, assignmentId, pack])
  useEffect(()=>{
    const generation = session
    const checkCup = live && token ? async () => {
      const cup = await api.currentCup(token)
      return canPlayWinter(cup, assignmentId, pack.grade)
    } : undefined
    const cleanup = mountSnow(app.current!, pack, ()=>leave.current(), report, live, fromHome, checkCup)
    return ()=>{ generation.current++; cleanup() }
  },[pack,report,live,fromHome,token,assignmentId])
  useEffect(() => {
    if (score && app.current) showCupSave(app.current, !!score.ranking, score.error)
  }, [score])
  return <main className="winter-game">
    <div ref={app} />
    {score && (score.ranking || score.retry) && <section className="panel winter-board" aria-live="polite">
      <h3>Sınıf sıralaması</h3>
      {score.ranking ? <>
        <p>{score.ranking.find(r=>r.mine)?.rank}. sıradasın. En iyi puanın sayılır. Bir isme dokunup profilini açabilirsin.</p>
        {score.ranking.map(row=><Profile row={row} key={row.seed} />)}
      </> : <p>Bağlantını kontrol et. Aynı cevapları yeniden gönderebilirsin.</p>}
      {score.retry && <button type="button" className="btn" onClick={()=>void report(score.picks, true)}>Tekrar dene</button>}
    </section>}
  </main>
}
