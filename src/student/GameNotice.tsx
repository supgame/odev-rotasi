import { useState } from 'react'
import type { StudentHome } from '../data/types'
import { weekMonday } from './mangalaLeague'
import { Mangala } from './Mangala'
import type { Social } from './useSocial'

export function BoardMark() {
  return <svg className="game-mark" aria-hidden="true" width="62" height="44" viewBox="0 0 82 56">
    <g transform="rotate(-7 41 28)">
      <rect x="2" y="8" width="78" height="43" rx="12" fill="#a05a34" stroke="#583b28" strokeWidth="2"/>
      <rect x="2" y="5" width="78" height="41" rx="12" fill="#f4bd74" stroke="#583b28" strokeWidth="2"/>
      {[8,65].map(x => <rect key={x} x={x} y="13" width="9" height="25" rx="4.5" fill="#995734"/>)}
      {[0,1,2,3,4,5].map(i => <g key={i} transform={`translate(${25 + i*6.4} 0)`}>
        {[17,33].map(y => <g key={y}><ellipse cy={y} rx="3" ry="6" fill="#a16039"/>
          <circle cy={y+1} r="2.6" fill={y===17?'#aeebd8':'#fff2c2'}/></g>)}
      </g>)}
    </g>
  </svg>
}

export function GameNotice({ home, social, locked }: { home: StudentHome; social: Social; locked: boolean }) {
  const [opened, open] = useState<string | null>(null)
  const { data, error, busy, offline, act, refresh, clear } = social
  // A cancelled invitation can uncover an older result for five minutes.
  // Keep that result from replacing the closure notice or reopening its dialog.
  const [last, remember] = useState<{ id: string; status: 'pending' | 'playing' | 'finished' }>()
  const [hiddenResult, hide] = useState<string>()
  const incoming = data?.game
  const previousResult = incoming?.status === 'finished' &&
    (incoming.id === hiddenResult || (last && last.id !== incoming.id && last.status !== 'finished'))
  if (previousResult && hiddenResult !== incoming.id) hide(incoming.id)
  const g = previousResult ? null : incoming
  if (opened && opened !== g?.id) open(null)
  if (g && (last?.id !== g.id || last.status !== g.status)) remember({ id: g.id, status: g.status })
  if (!g) {
    if (error) return <p className="game-feedback" role="alert">{error} <button onClick={() => { clear(); remember(undefined) }}>Kapat</button></p>
    if (last?.status !== 'pending' && last?.status !== 'playing') return null
    return <div className="game-notice">
      <div className="game-note-body" role="status"><BoardMark/><div>
        <h3>{last.status === 'pending' ? 'Davet kapandı' : 'Oyun kapandı'}</h3>
        <p>{last.status === 'pending' ? 'Davetler 5 dakika geçerli. Yıldız harcamadın.' : '24 saat hamle yapılmazsa oyun kapanır.'}</p>
      </div></div>
      <div className="game-actions"><button className="quiet" onClick={() => remember(undefined)}>Tamam</button></div>
    </div>
  }
  const me = home.me.id
  const host = g.host === me
  const name = home.classmates.find(m => m.id === (host ? g.guest : g.host))?.display_name ?? 'Arkadaşın'
  const pending = g.status === 'pending'
  const finished = g.status === 'finished'
  const disabled = locked || busy
  // Sunucu biten tahtayı tam 5 dakika saklar. Pazartesiye taşan sonuç önceki haftaya aittir.
  const finishedAt = Date.parse(g.expires_at) - 5 * 60_000
  const lastWeek = finished && data?.league && weekMonday(finishedAt) !== data.league.week
  const winNote = !finished || g.reason !== 'complete' || g.winner !== me ? ''
    : g.rewarded ? 'Ortak ödevinden sonraki ilk galibiyetinle haftanın 2 yıldızını kazandın!'
    : lastWeek ? 'Bu maç geçen haftaya aitti. Yeni hafta başladı.'
    : data?.league?.reward === 'earned' ? 'Bu haftanın 2 yıldızını zaten aldın.'
    : data?.league?.reward === 'ready' ? 'Ödevini bu maçtan sonra gönderdin. Haftanın kalanında ilk galibiyetin 2 yıldız getirir.'
    : '2 yıldız için aynı hafta önce ortak ödevini gönderip sonra maç kazanmalısın.'
  return <section className="game-notice" aria-label="Mangala" id="mangala-notice" tabIndex={-1}>
    <div className="game-note-body">
      <BoardMark/>
      <div aria-live="polite">
        <h3>{pending ? host ? 'Davetin gönderildi' : 'Mangala daveti' : finished ? 'Mangala bitti' : 'Mangala'}</h3>
        <p>{pending ? host ? `${name} davetini kabul edince oyun başlayacak.`
          : `${name} seni oyuna çağırıyor. Oyun ücretsiz.`
          : finished ? (g.winner === me ? 'Kazandın!' : g.winner ? `${name} kazandı.` : 'Berabere bitti.')
          : `${name} ile oynuyorsun. ${g.turn === me ? 'Sıra sende!' : 'Sıra arkadaşında.'}`}</p>
        {pending && <small>Davet 5 dakika geçerli.</small>}
        {finished && <small>{g.reason === 'resign' ? 'Vazgeçilen maç sıralamaya girmez ve yıldız kazandırmaz.'
          : `Sen ${g.board[host ? 6 : 13]} taş topladın. Arkadaşın ${g.board[host ? 13 : 6]} taş topladı. ${winNote}`}</small>}
      </div>
    </div>
    <div className="game-actions">
      {pending && !host && <button disabled={disabled} onClick={async () => {
        if (await act({ action: 'accept', game: g.id })) open(g.id)
      }}>Kabul et</button>}
      {pending ? <button className="quiet" disabled={disabled}
        onClick={() => void act({ action: host ? 'cancel' : 'decline', game: g.id })}>
        {host ? 'Daveti geri çek' : 'Reddet'}
      </button> : <button disabled={disabled} onClick={() => { clear(); open(g.id) }}>
        {finished ? 'Sonucu gör' : 'Tahtayı aç'}
      </button>}
      <button className="quiet" disabled={disabled} onClick={() => { clear(); void refresh() }}>Yenile</button>
    </div>
    {error && <p className="game-feedback" role="alert">{error}</p>}
    {offline && <p role="status">Bağlantı kesildi. Son durum değişmiş olabilir.</p>}
    {!locked && !pending && opened === g.id && <Mangala key={g.id} game={g} winNote={winNote} me={me} opponent={name} busy={busy}
      error={error || (offline ? 'Bağlantı kesildi. Yeniden bağlanmayı deniyoruz.' : '')}
      onMove={pit => void act({ action: 'move', game: g.id, pit, version: g.version })}
      onResign={() => void act({ action: 'resign', game: g.id })}
      onClose={() => { clear(); open(null) }} />}
  </section>
}
