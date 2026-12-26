import { useEffect, useId, useRef, useState } from 'react'
import { Avatar } from '../avatar/Avatar'
import { report } from './activity'
import type { StudentHome } from '../data/types'
import { Icon } from '../ui/Icon'
import { InitialsBadge } from '../ui/InitialsBadge'
import { byName } from './SinifIsim'
import type { Social } from './useSocial'
import { focusGameNotice } from './mangalaFocus'
import { MangalaStakeRules } from './MangalaStakeRules'
import { notEnoughMangalaStars } from './mangalaStake'
import { BoardMark } from './GameNotice'
import './Classmates.css'

const when = { recent: 'Az önce', today: 'Bugün', yesterday: 'Dün', older: 'Daha önce' }

function SeenTime({ social, id, full = false }: { social: Social; id: string; full?: boolean }) {
  const seen = !social.offline && social.data?.seen[id]
  return <span id={full ? undefined : 'seen-' + id} className={'mate-seen' + (seen === 'recent' ? ' recent' : '')}>
    {seen ? <><span className={full ? '' : 'seen-prefix'}>Son görülme</span> {when[seen]}</> : full ? 'Son görülme bilgisi yok' : '—'}
  </span>
}

type Mate = StudentHome['classmates'][number]

export function Classmates({ home, token, locked, social }: { social?: Social; home: StudentHome; token: string; locked: boolean }) {
  if (!home.classmates.length) return null
  // Oturum değişince açık profil yeni öğrenciye geçmez.
  return <Mates key={token} social={social} mates={home.classmates} token={token} locked={locked} />
}

function Portrait({ mate, size, big = false, token }: { mate: Mate; size: number; big?: boolean; token?: string }) {
  return big || mate.gender || Object.keys(mate.equipped ?? {}).length > 0
    ? <Avatar animal={mate.animal} equipped={mate.equipped} seed={mate.id} gender={mate.gender} size={size} pet={big} interactive={big}
        onPlay={token ? (kind) => report(token, [kind]) : undefined} />
    : <InitialsBadge name={mate.display_name} size={size} />
}

function Mates({ mates, token, locked, social }: { social?: Social; mates: Mate[]; token: string; locked: boolean }) {
  const [openId, setOpenId] = useState<string | null>(null)
  const open = mates.find((m) => m.id === openId)
  return (
    <section className="home-mates" aria-labelledby="home-mates-title">
      <h2 id="home-mates-title">Sınıf arkadaşların</h2>
      <p className="mate-tip">{social ? 'Arkadaşına dokun, profilini gör ya da Mangala oynamaya çağır.' : 'Profilini görmek için arkadaşına dokun.'}</p>
      {social?.offline && <p role="status" className="game-feedback">Arkadaş bilgileri yenilenemedi. <button onClick={() => void social.refresh()}>Yenile</button></p>}
      <ul className="mates">
        {[...mates].sort(byName).map((m) => (
          <li key={m.id}>
            <button type="button" className="mate mate-open" disabled={locked} aria-haspopup="dialog"
              aria-describedby={social ? 'seen-' + m.id : undefined} aria-label={`${m.display_name} profilini aç`} onClick={() => {
                report(token, ['profile', undefined, m.id])
                social?.clear()
                setOpenId(m.id)
              }}>
              <span className="mate-face" aria-hidden="true"><Portrait mate={m} size={62} /></span>
              <span>{m.display_name}</span>
              {social && <SeenTime social={social} id={m.id} />}
            </button>
          </li>
        ))}
      </ul>
      {open && !locked && <MateProfile social={social} key={open.id} mate={open} token={token} onClose={() => setOpenId(null)} />}
    </section>
  )
}

export function MateProfile({ mate, token, onClose, social }: { social?: Social; mate: Mate; token: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const rulesId = useId()
  const balanceId = useId()
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal()
  }, [])
  const active = social?.data?.game && social.data.game.status !== 'finished'
  const lowBalance = !!social?.data && social.data.stars < 2
  function showNotice() {
    dialog.current?.close()
    requestAnimationFrame(focusGameNotice)
  }
  return (
    <dialog ref={dialog} className="mate-dialog" aria-labelledby="mate-name" onClose={onClose}>
      <header className="mate-head">
        <h2 id="mate-name">{mate.display_name}</h2>
        <button type="button" className="mate-icon mate-close" aria-label="Kapat" autoFocus onClick={() => dialog.current?.close()}>
          <Icon name="x" size={18} />
        </button>
      </header>
      <div className="mate-profile-view">
        {social && <SeenTime full social={social} id={mate.id} />}
        <div className="mate-profile-portrait"><Portrait mate={mate} size={240} big token={token} /></div>
        {social && <section className="mate-challenge">
          <div className="game-note-body"><BoardMark/><div>
            <h3>Mangala</h3>
            {active && <p>Önce açık davetine ya da oyununa dön.</p>}
          </div></div>
          {!active && <MangalaStakeRules id={rulesId} />}
          {!active && lowBalance && <p id={balanceId}>{notEnoughMangalaStars}</p>}
          {social.error && <p className="game-feedback" role="alert">{social.error}</p>}
          <div className="game-actions">
            {social.offline || !social.data
              ? <button onClick={() => void social.refresh()}>Bilgileri yenile</button>
              : active ? <button onClick={showNotice}>Davet ve oyuna git</button>
              : <button type="button" disabled={social.busy || lowBalance}
                aria-describedby={lowBalance ? `${rulesId} ${balanceId}` : rulesId} onClick={async () => {
                  if (await social.act({ action: 'invite', target: mate.id })) showNotice()
                }}>{social.busy ? 'Gönderiliyor…' : 'Mangala daveti gönder'}</button>}
          </div>
        </section>}
      </div>
    </dialog>
  )
}
