import type { CSSProperties } from 'react'
import type { HeldArt, HeldKind } from './held'

const ASSETS = (import.meta.env.BASE_URL ?? '/') + 'av/'

export function HeldScene({ art, kind, front, style, playing }: {
  art: HeldArt; kind: HeldKind; front?: string; style: CSSProperties; playing: boolean
}) {
  const line = art.string
  const d = line && `M ${line.from[0] * 512} ${line.from[1] * 512} Q ${line.to[0] * 512 + 12} ${line.from[1] * 512 - 115} ${line.to[0] * 512} ${line.to[1] * 512}`
  const pivot = art.pivot ?? [0.5, 0.5]
  return <div className={`av-held av-held-${kind}${playing ? ' av-held-playing' : ''}`}
    style={{ ...style, ['--held-pivot-x' as string]: `${pivot[0] * 100}%`, ['--held-pivot-y' as string]: `${pivot[1] * 100}%` }} aria-hidden="true">
    {line && d && <svg className="av-held-string" viewBox="0 0 512 512" preserveAspectRatio="none">
      <path d={d} />
    </svg>}
    {art.fixed && <img className="av-held-fixed" src={ASSETS + art.fixed} alt="" draggable={false} />}
    <img className="av-held-object" src={ASSETS + art.item} alt="" draggable={false} />
    {playing && art.page && <img className="av-book-leaf" src={ASSETS + art.page} alt="" draggable={false} />}
    {front && <img className="av-held-front" src={front} alt="" draggable={false} />}
  </div>
}
