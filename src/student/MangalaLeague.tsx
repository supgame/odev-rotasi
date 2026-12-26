import { useState } from 'react'
import type { StudentHome } from '../data/types'
import { Icon } from '../ui/Icon'
import { InitialsBadge } from '../ui/InitialsBadge'
import { report } from './activity'
import { MateProfile } from './Classmates'
import { focusGameNotice, rankScores } from './mangalaLeague'
import { MangalaPractice } from './MangalaPractice'
import type { Social } from './useSocial'
import './MangalaLeague.css'

export function MangalaLeague({ home, token, social, locked, onRefresh }: {
  home: StudentHome; token: string; social: Social; locked: boolean; onRefresh: () => Promise<void>
}) {
  const [refreshing, setRefreshing] = useState(false)
  const [practice, setPractice] = useState(false)
  const [profile, setProfile] = useState<string>()
  const league = social.data?.league
  const mates = new Map(home.classmates.map(m => [m.id, m]))
  const open = profile && mates.get(profile)
  const { me } = home
  const scores = rankScores(league?.scores ?? [])
  const game = social.data?.game
  const mine = scores.find(s => s.id === me.id)
  const active = game && game.status !== 'finished'
  function choose() {
    if (active) return focusGameNotice()
    const target = document.querySelector<HTMLElement>('.home-mates .mate-open')
    target?.scrollIntoView({ block: 'center' })
    target?.focus({ preventScroll: true })
  }
  const refreshList = <button className="quiet" type="button" disabled={locked || refreshing} onClick={async () => {
    setRefreshing(true)
    try { await onRefresh() } finally { setRefreshing(false) }
  }}>{refreshing ? 'Yenileniyor…' : 'Arkadaş listesini yenile'}</button>
  const message = league?.reward === 'earned' ? 'Bu haftanın 2 yıldızını aldın! Pazartesi yeni hafta başlar.'
    : league?.reward === 'ready' ? 'Bu hafta bir ortak ödev gönderdin. Hafta bitmeden kazanacağın ilk maçta 2 yıldız alırsın.'
    : '2 yıldız için bu hafta önce bir ortak ödev gönder, sonra bir maç kazan.'
  return <section className="mg-league" aria-labelledby="league-title">
    <header>
      <Icon name="trophy" size={52} />
      <div><h2 id="league-title">Mangala Ligi</h2>
        <p>Ödevden önce de sonra da istediğin kadar ücretsiz oynayabilirsin.</p>
      </div>
    </header>
    {league && !social.offline && (mates.size > 0 || league.reward === 'earned') && <div className="league-reward"><Icon name="star" size={28}/><p>{message}{league.reward !== 'earned' && <small>Ödülü haftada bir kez alabilirsin. Biri vazgeçerse veya süre dolarsa maç sayılmaz.</small>}</p></div>}
    <div className="game-actions">
      {home.classmates.length > 0 && <button type="button" disabled={locked || !league || social.offline} onClick={choose}>
        {active ? 'Davete veya oyuna dön' : 'Arkadaş seç'}
      </button>}
      {!mates.size && refreshList}
      <button type="button" className="quiet" disabled={locked} aria-haspopup="dialog" onClick={() => setPractice(true)}>Tek kişilik antrenman</button>
    </div>
    {social.offline ? <p role="status">Bağlantı kesildi. Sıralama yenilenemedi.</p> : league && <details>
      <summary>Haftalık sıralama{mine && <span>{mine.rank}. sıradasın · {mine.best} taş</span>}</summary>
      <p>Bir maçta hazinende topladığın en yüksek taş sayısı geçerli. Eşit puanlar aynı sırayı paylaşır. Pazartesi yeni hafta başlar.</p>
      <p>Yarım kalan maçlar sayılmaz. Antrenman sıralamayı ve yıldızlarını etkilemez.</p>
      {scores.length > 0 ? <ol aria-label="En yüksek taş sayıları">{scores.map(s => {
        const mate = mates.get(s.id)
        const name = mate?.display_name ?? (s.id === me.id ? 'Sen' : 'Sınıf arkadaşın')
        return <li key={s.id} className={s.id === me.id ? 'my-score' : ''}>
          <b>{s.rank}.</b>
          {mate ? <button type="button" aria-haspopup="dialog" aria-label={name + ' profilini aç'} disabled={locked}
            onClick={() => { report(token, ['profile', undefined, mate.id]); social.clear(); setProfile(mate.id) }}>
            <InitialsBadge name={name} size={32} />{name}
          </button> : <strong>{name}</strong>}
          <strong>{s.best} taş</strong>
        </li>
      })}</ol> : <p className="league-empty">Bu hafta henüz maç bitmedi. İlk maçtan sonra sıralama burada görünecek.</p>}
      {mates.size > 0 && refreshList}
    </details>}
    {practice && !locked && <MangalaPractice onClose={() => setPractice(false)} />}
    {open && !locked && <MateProfile key={open.id} mate={open} social={social} token={token} onClose={() => setProfile(undefined)} />}
  </section>
}
