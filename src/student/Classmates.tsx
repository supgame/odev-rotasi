import { useEffect, useRef, useState } from 'react'
import { Avatar } from '../avatar/Avatar'
import { report } from './activity'
import type { StudentHome } from '../data/types'
import { Icon } from '../ui/Icon'
import { InitialsBadge } from '../ui/InitialsBadge'
import { byName } from './SinifIsim'
import './Classmates.css'

type Mate = StudentHome['classmates'][number]

export function Classmates({ home, token, locked }: { home: StudentHome; token: string; locked: boolean }) {
  if (!home.classmates.length) return null
  // Oturum değişince açık profil yeni öğrenciye geçmez.
  return <Mates key={token} mates={home.classmates} token={token} locked={locked} />
}

function Portrait({ mate, size, big = false, token }: { mate: Mate; size: number; big?: boolean; token?: string }) {
  return big || mate.gender || Object.keys(mate.equipped ?? {}).length > 0
    ? <Avatar animal={mate.animal} equipped={mate.equipped} seed={mate.id} gender={mate.gender} size={size} pet={big} interactive={big}
        onPlay={token ? (kind) => report(token, [kind]) : undefined} />
    : <InitialsBadge name={mate.display_name} size={size} />
}

function Mates({ mates, token, locked }: { mates: Mate[]; token: string; locked: boolean }) {
  const [openId, setOpenId] = useState<string | null>(null)
  const open = mates.find((m) => m.id === openId)
  return (
    <section className="home-mates" aria-labelledby="home-mates-title">
      <h2 id="home-mates-title">Sınıf arkadaşların</h2>
      <p className="mate-tip">Profilini görmek için arkadaşına dokun.</p>
      <ul className="mates">
        {[...mates].sort(byName).map((m) => (
          <li key={m.id}>
            <button type="button" className="mate mate-open" disabled={locked} aria-haspopup="dialog"
              aria-label={`${m.display_name} profilini aç`} onClick={() => {
                report(token, ['profile', undefined, m.id])
                setOpenId(m.id)
              }}>
              <span className="mate-face" aria-hidden="true"><Portrait mate={m} size={62} /></span>
              <span>{m.display_name}</span>
            </button>
          </li>
        ))}
      </ul>
      {open && !locked && <MateProfile key={open.id} mate={open} token={token} onClose={() => setOpenId(null)} />}
    </section>
  )
}

function MateProfile({ mate, token, onClose }: { mate: Mate; token: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal()
  }, [])
  return (
    <dialog ref={dialog} className="mate-dialog" aria-labelledby="mate-name" onClose={onClose}>
      <header className="mate-head">
        <h2 id="mate-name">{mate.display_name}</h2>
        <button type="button" className="mate-icon mate-close" aria-label="Kapat" autoFocus onClick={() => dialog.current?.close()}>
          <Icon name="x" size={18} />
        </button>
      </header>
      <div className="mate-profile-view">
        <div className="mate-profile-portrait"><Portrait mate={mate} size={240} big token={token} /></div>
      </div>
    </dialog>
  )
}
