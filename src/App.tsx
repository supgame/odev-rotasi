import { lazy, Suspense, useEffect, useState } from 'react'
import { StudentApp } from './student/StudentApp'
import { TeacherApp } from './teacher/TeacherApp'
import { Gallery } from './avatar/Gallery'
import { Logo, uiImg } from './ui/Icon'
import { World } from './ui/World'
import './tema/atlas.css' // yeni görünüş: en sonda yüklenir, eski kuralları ezer
import './tema/album.css'
import './tema/kampus.css' // öğrenci girişi: yalnız .kampus sayfaları
import './maintenance.css'

// Geçici bakım ekranı: true = öğrenci ekranları kapalı, false = geri al.
const MAINTENANCE = true

function Maintenance() {
  return (
    <main className="bakim">
      <section className="bakim-card">
        <div className="bakim-brand"><Logo small /></div>
        <img className="bakim-school" src={uiImg('school')} alt="" aria-hidden draggable={false} />
        <h1>Site şu anda bakımda</h1>
        <p><strong>Hesaplar çalınmıştır. Yazılan mesajlar kimseye ait değildir.</strong></p>
        <p>Öğrenci girişi ve mesajlaşma geçici olarak kapalı.</p>
        <p className="bakim-star">Kazandığınız yıldızlar sizde kalacak.</p>
        <p className="bakim-soon">Daha sonra tekrar uğrayın.</p>
      </section>
    </main>
  )
}

const Denetim = lazy(() => import('./avatar/Denetim').then((m) => ({ default: m.Denetim })))

// Tek sabit link: kök = öğrenci, #/ogretmen = öğretmen paneli.
export default function App() {
  const [hash, setHash] = useState(location.hash)
  useEffect(() => {
    const f = () => setHash(location.hash)
    addEventListener('hashchange', f)
    return () => removeEventListener('hashchange', f)
  }, [])
  const teacher = hash.startsWith('#/ogretmen')
  if (MAINTENANCE && !teacher) return <><World calm /><Maintenance /></>
  return (
    <>
      <World calm={teacher} />
      {hash.startsWith('#/denetim') ? <Suspense fallback={null}><Denetim /></Suspense> : hash.startsWith('#/galeri') ? <Gallery /> : teacher ? <TeacherApp /> : <StudentApp key={hash} />}
    </>
  )
}
