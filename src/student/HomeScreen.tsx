import { useState } from 'react'
import type { StudentHome } from '../data/types'
import { Avatar } from '../avatar/Avatar'
import { Icon, Logo, StarCount } from '../ui/Icon'
import { InitialsBadge } from '../ui/InitialsBadge'
import { IndividualTasks } from './IndividualTasks'
import { byName } from './SinifIsim'
import { topicsFor } from './topics'
import { achievements, hasUnopened, rating, shortTitle, topicKey } from './homework'
import './HomeScreen.css'

export function HomeScreen({ home, error, onRetry, onStart, onShowResult, onShop, onLogout, token, mediaDrafts }: {
  home: StudentHome
  error: string
  onRetry: () => Promise<void>
  onStart: (start: number) => void
  onShowResult: () => void
  onShop: () => void
  onLogout: () => void
  token: string
  mediaDrafts: Map<string, string>
}) {
  const { me } = home
  const [locked, setLocked] = useState(false) // ses kaydı / fotoğraf hazırlanırken ekrandan çıkılmasın
  return (
    <main className="page kampus home-campus">
      <header className="kampus-bar">
        <div className="kampus-bar-inner">
          <Logo />
          <div className="home-bar-actions">
            <StarCount n={me.stars} />
            <button type="button" className="home-shop" disabled={locked} onClick={onShop}><Icon name="bag" size={24} />Dükkân</button>
          </div>
        </div>
      </header>

      <div className="kampus-inner home-grid">
        <div className="home-tasks">
          <h1 className="home-hello">Merhaba {me.display_name}!</h1>
          <IndividualTasks key={token} token={token} studentId={me.id} drafts={mediaDrafts} onSessionExpired={onLogout} onLock={setLocked}>
            <CommonTasks home={home} error={error} onRetry={onRetry} onStart={onStart} onShowResult={onShowResult} />
          </IndividualTasks>
        </div>

        <Corner home={home} />

        {home.classmates.length > 0 && (
          <section className="home-mates" aria-labelledby="home-mates-title">
            <h2 id="home-mates-title">Takım arkadaşların</h2>
            <div className="mates">
              {[...home.classmates].sort(byName).map((m) => (
                <div key={m.id} className="mate">
                  {m.gender
                    ? <Avatar animal={m.animal} equipped={m.equipped} seed={m.id} gender={m.gender} size={62} />
                    : <InitialsBadge name={m.display_name} size={62} />}
                  <span>{m.display_name}</span>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      <button type="button" className="home-leave" disabled={locked} onClick={onLogout}><Icon name="door" size={20} />Ben {me.display_name} değilim</button>
    </main>
  )
}

function CommonTasks({ home, error, onRetry, onStart, onShowResult }: {
  home: StudentHome; error: string; onRetry: () => Promise<void>; onStart: (start: number) => void; onShowResult: () => void
}) {
  const { assignment: a, my_result: r, me } = home
  const [busy, setBusy] = useState(false)
  const topics = a ? topicsFor(a) : []
  const fresh = !!a && !r && hasUnopened(me.id, topics.map((t) => topicKey(a.id, t.start)))
  async function retry() {
    setBusy(true)
    try { await onRetry() } finally { setBusy(false) }
  }
  return (
    <section className="hw-group hw-common" aria-labelledby="hw-common-title">
      <h2 id="hw-common-title">Ortak ödevlerimiz{fresh && <span className="hw-alert" role="img" aria-label="Açılmamış ödev var">! Yeni</span>}</h2>
      {a && r ? (
        <div className="hw-row hw-complete">
          <span id="hw-done">{topics.map((t) => t.title).join(' / ')}<small>Tamamladın</small></span>
          <button type="button" className="btn blue" aria-describedby="hw-done" onClick={onShowResult}>Cevaplarıma bak</button>
        </div>
      ) : a ? topics.map((topic) => (
        <div className="hw-row" key={topic.start}>
          <span id={'hw-topic-' + topic.start}>{topic.title}</span>
          <button type="button" className="btn" aria-describedby={'hw-topic-' + topic.start}
            onClick={() => onStart(topic.start)}>Başla</button>
        </div>
      )) : !error && <p className="hw-empty">Şu an açık ortak ödev yok.</p>}
      {error && <p className="hw-problem" role="alert">{error}
        <button type="button" className="link hw-retry" disabled={busy} onClick={() => void retry()}>{busy ? 'Yükleniyor…' : 'Yeniden dene'}</button>
      </p>}
    </section>
  )
}

// Öğrenci köşesi: avatar, sınıf hedefi ve biriken kazanımlar.
function Corner({ home }: { home: StudentHome }) {
  const { me, goal: g, assignment: a, my_result: r } = home
  const [all, setAll] = useState(false)
  const pct = Math.min(100, Math.round((g.current / Math.max(1, g.target)) * 100))
  const done = achievements(home.past, a?.title, r)
  const earned = done.reduce((sum, p) => sum + p.stars_earned, 0)
  return (
    <section className="home-corner" aria-labelledby="home-corner-title">
      <div className="corner-stage">
        <h2 id="home-corner-title">Köşem</h2>
        <Avatar animal={me.animal} equipped={me.equipped} seed={me.id} gender={me.gender} size={260} pet interactive />
      </div>

      <div className={'corner-goal' + (pct >= 100 ? ' full' : '')}>
        <Icon name={pct >= 100 ? 'chest-open' : 'chest'} size={48} />
        <div>
          <h3>{pct >= 100 ? 'Sınıf sandığı açıldı!' : 'Sınıf sandığı'}</h3>
          <p>{g.reward}</p>
          <div className="corner-meter" role="progressbar" aria-label="Sınıfın yıldız hedefi" aria-valuemin={0} aria-valuemax={g.target} aria-valuenow={Math.min(g.current, g.target)}>
            <i style={{ width: pct + '%' }} />
          </div>
          <small>Sınıfça {g.current} / {g.target} yıldız</small>
        </div>
      </div>

      <div className="corner-done">
        <h3>Başardıklarım</h3>
        {done.length ? <>
          <p className="corner-total">{done.length} görev bitti, {earned} yıldız topladın.</p>
          <ul>
            {(all ? done : done.slice(0, 3)).map((p, i) => (
              <li key={i}>
                <span className="corner-stars" role="img" aria-label={`3 üzerinden ${rating(p.correct, p.total)} yıldız`}>
                  {[0, 1, 2].map((k) => <Icon key={k} name="star" size={16} className={k < rating(p.correct, p.total) ? '' : 'off'} />)}
                </span>
                <span className="corner-title">{shortTitle(p.title)}</span>
                <small>{p.correct}/{p.total} doğru</small>
              </li>
            ))}
          </ul>
          {done.length > 3 && <button type="button" className="corner-more" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Daha az göster' : 'Hepsini göster'}</button>}
        </> : <p className="corner-total">Bitirdiğin ortak ödevler burada görünecek.</p>}
      </div>
    </section>
  )
}
