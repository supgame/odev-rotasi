import { useCallback, useEffect, useRef, useState } from 'react'
import type { StudentHome } from '../data/types'
import { focusGameNotice, focusMangalaLobby, restoreMangalaFocus } from './mangalaFocus'
import { heldMangalaStars, legacyMangalaGame, mangalaResult, notEnoughMangalaStars } from './mangalaStake'
import type { MangalaGame } from './socialTypes'
import { MangalaStakeRules } from './MangalaStakeRules'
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

type WatchFocus = (element: HTMLElement | null) => (() => void) | undefined

function ExpiredNotice({ student, game, watch }: { student: string; game: string; watch: WatchFocus }) {
  const notice = useRef<HTMLElement>(null)
  const bindNotice = useCallback((el: HTMLElement | null) => {
    notice.current = el
    const detach = watch(el)
    return () => { detach?.(); notice.current = null }
  }, [watch])
  const storageKey = 'odevrotasi_mangala_iade_' + student
  const [closed, close] = useState(() => {
    try { return localStorage.getItem(storageKey) === game } catch { return false }
  })
  useEffect(() => {
    function dismissed(e: StorageEvent) {
      if (e.key !== storageKey || e.newValue !== game) return
      if (notice.current?.contains(document.activeElement)) focusMangalaLobby()
      close(true)
    }
    window.addEventListener('storage', dismissed)
    return () => window.removeEventListener('storage', dismissed)
  }, [storageKey, game])
  if (closed) return null
  return <section ref={bindNotice} className="game-notice" aria-label="Mangala" aria-describedby="mangala-closure" id="mangala-notice" tabIndex={-1}>
    <div id="mangala-closure" className="game-note-body" role="status"><BoardMark/><div>
      <h3>Oyun kapandı</h3>
      <p>24 saat hamle yapılmadı. Ayırdığın 2 yıldızı geri aldın.</p>
    </div></div>
    <div className="game-actions"><button type="button" className="quiet" onClick={() => {
      try { localStorage.setItem(storageKey, game) } catch { /* Bu ekranda gizle. */ }
      focusMangalaLobby()
      close(true)
    }}>Tamam</button></div>
  </section>
}

export function GameNotice({ home, social, locked }: { home: StudentHome; social: Social; locked: boolean }) {
  const [opened, open] = useState<string | null>(null)
  const { data, error, busy, offline, act, refresh, clear } = social
  // Davet kapanınca sunucu önceki sonucu yeniden gösterebilir.
  const [last, remember] = useState<Pick<MangalaGame, 'id' | 'status' | 'stake'>>()
  const [hiddenResult, hide] = useState<string>()
  const incoming = data?.game
  const previousResult = incoming?.status === 'finished' &&
    (incoming.id === hiddenResult || (last && last.id !== incoming.id && last.status !== 'finished'))
  if (previousResult && hiddenResult !== incoming.id) hide(incoming.id)
  const g = previousResult ? null : incoming
  if (opened && opened !== g?.id) open(null)
  if (g && (last?.id !== g.id || last.status !== g.status)) remember({ id: g.id, status: g.status, stake: g.stake })

  const boardOpen = !locked && !!g && g.status !== 'pending' && opened === g.id
  const boardWasOpen = useRef(false)
  const recoverFocus = useRef(false)
  // Uzak değişikliklerde de yalnızca kaldırılan bildirim ve düğmelerin odağını taşı.
  const watchFocus = useCallback((element: HTMLElement | null) => {
    if (!element) return
    return () => {
      if (element.contains(document.activeElement)) recoverFocus.current = true
    }
  }, [])
  useEffect(() => {
    if (recoverFocus.current && !busy && !locked) {
      recoverFocus.current = false
      // Ağ yanıtını beklerken öğrenci başka bir düğmeye geçtiyse orada kalsın.
      const active = document.activeElement
      if (!boardOpen && (!active || active === document.body || !document.contains(active))) focusGameNotice()
    }
  })
  useEffect(() => {
    // Kabul düğmesi oyun başladığında kalkar. Kapanan tahta odağı oyuna döndürür.
    if (boardWasOpen.current && !boardOpen && !locked) restoreMangalaFocus()
    boardWasOpen.current = boardOpen
  }, [boardOpen, locked])

  if (!g) {
    if (error) return <section ref={watchFocus} aria-label="Mangala" id="mangala-notice" tabIndex={-1}>
      <p ref={watchFocus} className="game-feedback" role="alert">{error} <button type="button" onClick={() => {
        focusMangalaLobby()
        clear()
        remember(undefined)
      }}>Kapat</button></p>
    </section>
    // Öğrenci süre dolduktan sonra uygulamaya geri dönmüş olabilir.
    // Bir önceki iadenin kimliği de gelebilir. Yeni davetin kapanışını örtmesin.
    if (data?.expired_game && (last?.status !== 'pending' || last.id === data.expired_game))
      return <ExpiredNotice watch={watchFocus} key={data.expired_game} game={data.expired_game} student={home.me.id} />
    if (last?.status !== 'pending' && last?.status !== 'playing') return null
    const wasPending = last.status === 'pending'
    const closure = wasPending ? 'Davetler 5 dakika geçerli. Yıldız harcamadın.'
      : last.stake === 2 ? '24 saat hamle yapılmadıysa ayırdığın 2 yıldızı geri aldın.'
      : '24 saat hamle yapılmazsa oyun kapanır.'
    return <section ref={watchFocus} className="game-notice" aria-label="Mangala" aria-describedby="mangala-closure" id="mangala-notice" tabIndex={-1}>
      <div id="mangala-closure" className="game-note-body" role="status"><BoardMark/><div>
        <h3>{wasPending ? 'Davet kapandı' : 'Oyun kapandı'}</h3>
        <p>{closure}</p>
      </div></div>
      <div ref={watchFocus} key="closure" className="game-actions"><button type="button" className="quiet" onClick={() => { focusMangalaLobby(); remember(undefined) }}>Tamam</button></div>
    </section>
  }
  const me = home.me.id
  const host = g.host === me
  const name = home.classmates.find(m => m.id === (host ? g.guest : g.host))?.display_name ?? 'Arkadaşın'
  const pending = g.status === 'pending'
  const finished = g.status === 'finished'
  const legacy = g.stake !== 2
  const disabled = locked || busy
  const lowBalance = !!data && data.stars < 2
  const result = finished ? mangalaResult(g, me) : null
  return <section ref={watchFocus} className="game-notice" aria-label="Mangala" id="mangala-notice" tabIndex={-1}>
    <div className="game-note-body">
      <BoardMark/>
      <div aria-live="polite">
        <h3>{pending ? host ? 'Davetin gönderildi' : 'Mangala daveti' : result?.title ?? 'Mangala'}</h3>
        {pending ? <>
          <p>{host ? `${name} davetini kabul edince oyun başlar.` : `${name} seni oyuna çağırıyor.`}</p>
          <small>Davet 5 dakika geçerli.</small>
        </> : result ? <>
          {result.detail && <p>{result.detail}</p>}
          {g.reason === 'complete' && <small>Sen {g.board[host ? 6 : 13]} taş topladın. Arkadaşın {g.board[host ? 13 : 6]} taş topladı.</small>}
        </> : <>
          <p>{name} ile oynuyorsun. {g.turn === me ? 'Sıra sende!' : 'Sıra arkadaşında.'}</p>
          <small>{legacy ? legacyMangalaGame : heldMangalaStars}</small>
        </>}
      </div>
    </div>
    {pending && (legacy
      ? <p id="mangala-invite-rules">Bu eski davet kabul edilemez. Yeni bir davet gönderebilirsiniz.</p>
      : !host && <MangalaStakeRules id="mangala-invite-rules" />)}
    {pending && !host && !legacy && lowBalance && <p id="mangala-invite-balance">{notEnoughMangalaStars}</p>}
    <div className="game-actions" ref={watchFocus} key={pending ? g.id : 'board'}>
      {pending && !host && <button type="button"
        aria-describedby={lowBalance && !legacy ? 'mangala-invite-rules mangala-invite-balance' : 'mangala-invite-rules'}
        disabled={disabled || offline || legacy || lowBalance} onClick={async () => {
          if (await act({ action: 'accept', game: g.id })) open(g.id)
        }}>Kabul et</button>}
      {pending ? <button type="button" className="quiet" disabled={disabled}
        onClick={() => {
          recoverFocus.current = true
          void act({ action: host ? 'cancel' : 'decline', game: g.id })
        }}>
        {host ? 'Daveti geri çek' : 'Reddet'}
      </button> : <button type="button" id="mangala-board-trigger" disabled={disabled} aria-haspopup="dialog"
        onClick={() => { clear(); open(g.id) }}>
        {finished ? 'Sonucu gör' : 'Tahtayı aç'}
      </button>}
      <button type="button" className="quiet" disabled={disabled} onClick={() => { clear(); void refresh() }}>Yenile</button>
    </div>
    {error && <p className="game-feedback" role="alert">{error}</p>}
    {offline && <p role="status">Bağlantı kesildi. Son durum değişmiş olabilir.</p>}
    {boardOpen && <Mangala key={g.id} game={g} me={me} opponent={name} busy={busy}
      error={error || (offline ? 'Bağlantı kesildi. Yeniden bağlanmayı deniyoruz.' : '')}
      confirmedPit={social.confirmedPit}
      onMove={pit => void act({ action: 'move', game: g.id, pit, version: g.version })}
      onResign={() => void act({ action: 'resign', game: g.id })}
      onClose={() => { clear(); open(null) }} />}
  </section>
}
