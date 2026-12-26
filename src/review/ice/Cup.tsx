import { ICE_PRIZES } from './prize'
import './cup.css'

const cupArtwork = {
  1: {
    ink: '#6d3f13',
    medal: '#ffc653',
    shade: '#e69a2d',
    shine: '#fff0a9',
    number: 'M14.2 9.4l2.1-1.6v7.4m-1.8 0h3.6',
  },
  2: {
    ink: '#345168',
    medal: '#d4e8f2',
    shade: '#91b6cd',
    shine: '#f5fcff',
    number: 'M13.8 9.4a2.3 2.3 0 1 1 3.8 2.5l-3.8 3.3h4.4',
  },
  3: {
    ink: '#653321',
    medal: '#eda274',
    shade: '#cb784f',
    shine: '#ffd6b1',
    number: 'M13.9 8.2h4l-2.1 3h.5a2 2 0 1 1-2.4 3',
  },
}

export function Cup({ rank, size = 32 }: { rank: number; size?: number }) {
  const prize = ICE_PRIZES.find((item) => item.rank === rank)
  if (!prize) return null

  const { ink, medal, shade, shine, number } = cupArtwork[prize.rank]
  return (
    <svg className="ice-prize-cup" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <g stroke={ink} strokeWidth="1.5" strokeLinejoin="round">
        <path fill={shade} d="M8.1 7.2H3.4v2.4c0 3.7 2.1 5.7 6.9 6M23.9 7.2h4.7v2.4c0 3.7-2.1 5.7-6.9 6" />
        <path fill={shade} d="M13.9 18.1h4.2v4.2c0 1.1 1.4 1.8 3.4 1.8v2.5h-11v-2.5c2 0 3.4-.7 3.4-1.8z" />
        <path fill={medal} d="M7.5 4.6h17v5.6c0 5.7-3.7 9.9-8.5 9.9s-8.5-4.2-8.5-9.9z" />
        <path fill={ink} d="M9.1 25.2h13.8v3H9.1z" />
      </g>
      <path fill="none" stroke={shine} strokeWidth="1.4" strokeLinecap="round" d="M10.2 7.1v3.6m11.6-3.6h.1" />
      <path fill="none" stroke={ink} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" d={number} />
    </svg>
  )
}

export function PrizeStrip({ rank }: { rank?: number }) {
  return (
    <ul className="ice-prize-strip" role="list" aria-label="Oyun ödülleri">
      {ICE_PRIZES.map((prize) => (
        <li key={prize.rank} className="ice-prize-item" aria-current={rank === prize.rank ? 'true' : undefined}>
          <Cup rank={prize.rank} size={24} />
          <span className="ice-prize-label">
            <strong><span className="ice-prize-sr">{prize.rank}. sıra, </span>{prize.metal}</strong>
            <span>{prize.stars} yıldız</span>
          </span>
        </li>
      ))}
    </ul>
  )
}
