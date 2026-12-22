import { useState } from 'react'
import type { StudentHome } from '../data/types'
import { Icon } from '../ui/Icon'
import { ReviewGame } from './Game'
import { memoryDrafts, reviewAssignment, reviewBank, type ReviewGrade } from './ReviewBank'
import { ReviewHomework } from './ReviewHomework'

export function ReviewPreview({ grade, week = false }: { grade: ReviewGrade; week?: boolean }) {
  const [drafts, setDrafts] = useState(memoryDrafts)
  const [screen, setScreen] = useState<'homework' | 'game' | 'done' | 'exit'>('homework')
  const [me] = useState<StudentHome['me']>(() => ({
    id: `yerel-deneme-${grade}`, display_name: 'Deneme oyuncusu', grade,
    animal: 'cat', equipped: {}, gender: 'kiz', stars: 0,
  }))
  const items = reviewBank(grade, week)
  const assignment = reviewAssignment(grade, week)
  if (!items || !assignment) return <main className="page narrow rv-page"><section className="panel">Sorular yüklenemedi.</section></main>
  if (screen === 'homework') return <ReviewHomework items={items} assignment={assignment} me={me}
    token={null} local drafts={drafts} onCancel={() => setScreen('exit')} onSubmit={async () => setScreen('game')} />
  if (screen === 'game') return <ReviewGame week={week} me={me} assignmentId={assignment.id} token={null} onExit={() => setScreen('done')} />
  return <main className="page narrow rv-page">
    <section className="panel rv-intro">
      <p className="rv-local">Yerel öğretmen denemesi</p>
      <h1>{screen === 'done' ? 'Ödev tamamlandı' : 'Tekrara ara verdin'}</h1>
      <div className="rv-intro-go">
        {screen === 'done' && <button className="btn purple" onClick={() => setScreen('game')}><Icon name="play" size={22} />Oyunu tekrar aç</button>}
        {screen === 'exit' && <button className="btn purple" onClick={() => setScreen('homework')}>Devam et</button>}
        <button className="btn ghost" onClick={() => { setDrafts(memoryDrafts()); setScreen('homework') }}>Baştan başla</button>
        {location.protocol !== 'file:' && <a className="link" href="#/ogretmen">Öğretmen paneline dön</a>}
        <a className="link" href={`#/ogretmen/${week ? 'tekrar-22' : 'tekrar'}/${grade === 3 ? 4 : 3}`}>{grade === 3 ? 4 : 3}. sınıf denemesi</a>
      </div>
    </section>
  </main>
}
