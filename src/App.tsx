import { lazy, Suspense, useEffect, useState } from 'react'
import { StudentApp } from './student/StudentApp'
import { TeacherApp } from './teacher/TeacherApp'
import { Gallery } from './avatar/Gallery'
import { World } from './ui/World'
import './tema/atlas.css' // yeni görünüş: en sonda yüklenir, eski kuralları ezer
import './tema/album.css'
import './tema/kampus.css' // öğrenci girişi: yalnız .kampus sayfaları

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
  return (
    <>
      <World calm={teacher} />
      {hash.startsWith('#/denetim') ? <Suspense fallback={null}><Denetim /></Suspense> : hash.startsWith('#/galeri') ? <Gallery /> : teacher ? <TeacherApp /> : <StudentApp key={hash} />}
    </>
  )
}
