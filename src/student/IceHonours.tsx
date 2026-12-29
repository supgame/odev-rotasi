import { useId } from 'react'
import type { IcePrizes } from '../data/types'
import { Cup, PrizeStrip } from '../review/ice/Cup'
import { ICE_PRIZES } from '../review/ice/prize'
import './iceHonours.css'

const istanbul = { timeZone: 'Europe/Istanbul' }
const endDate = new Intl.DateTimeFormat('tr-TR', { ...istanbul, day: 'numeric', month: 'long', weekday: 'long' })
const endTime = new Intl.DateTimeFormat('tr-TR', { ...istanbul, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

export function IceBoard({ prizes, pending = false, privatePlayer }: { privatePlayer?: boolean; prizes: IcePrizes; pending?: boolean }) {
  const titleId = useId()
  const end = Date.parse(prizes.closes_at)
  return (
    <section className="ice-honours" aria-labelledby={titleId}>
      <header className="ice-honours-header">
        <h2 id={titleId} className="ice-honours-title">{prizes.final ? 'Buzda Gol · Sınıfımızın kazananları' : 'Buzda Gol · Sınıf ödülleri'}</h2>
        {!prizes.final && pending && <p role="status">Sonuçlar hazırlanıyor.</p>}
        {!prizes.final && !pending && Number.isFinite(end) && (
          <p>Sonuçlar <time dateTime={prizes.closes_at}>{endDate.format(end)}, saat {endTime.format(end).replace(':', '.')}</time>’de belli olur.</p>
        )}
      </header>
      {!prizes.final ? <>
        <p className="ice-honours-rule">{privatePlayer ? 'Deneme puanın sınıf sıralamasına girmez ve ödülleri etkilemez.' : 'En iyi oyun puanın sayılır.'} İlk üç sıra kupa ve yıldız kazanır.</p>
        <PrizeStrip />
      </> : prizes.winners.length === 0
        ? <p className="ice-honours-empty">Bu hafta gösterilecek kupa yok.</p>
        : (
          <ul className="ice-honours-results" role="list" aria-label="Ödül kazananlar">
            {ICE_PRIZES.map(({ rank, metal }) => {
              const winners = prizes.winners.filter(winner => winner.rank === rank)
              if (winners.length === 0) return null
              return (
                <li className="ice-honours-rank" key={rank}>
                  <div className="ice-honours-award">
                    <Cup rank={rank} size={25} />
                    <strong><span className="ice-prize-sr">{rank}. sıra, </span>{metal} kupa</strong>
                    <span>· {winners[0].stars} yıldız</span>
                  </div>
                  <ul className="ice-honours-names" role="list">
                    {winners.map(({ display_name, mine }, index) => (
                      <li key={index}>{display_name}{mine && <strong> (sen)</strong>}</li>
                    ))}
                  </ul>
                </li>
              )
            })}
          </ul>
        )}
    </section>
  )
}

export function IceHonours({ prizes, pending, privatePlayer }: { privatePlayer?: boolean; prizes: IcePrizes | null; pending?: boolean }) {
  return prizes ? <IceBoard prizes={prizes} pending={pending} privatePlayer={privatePlayer} /> : null
}
