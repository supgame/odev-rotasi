import { useId, type CSSProperties } from 'react'
import { heldStringPath, type HeldArt, type HeldKind } from './held'
import './heldScene.css'

const ASSETS = (import.meta.env.BASE_URL ?? '/') + 'av/'
const pct = (n: number) => `${n / 5.12}%`

const rect = ([x, y, width, height]: [number, number, number, number]) => <rect {...{ x, y, width, height }} />

/**
 * Uçurtma ipi aynı eğrinin iki katmanını kullanır. Makara ile gövdenin
 * sağ kenarı arasındaki kısım parmakların ve ön saçın altından geçer.
 */
export function HeldScene({ art, kind, front, cordOcclusion, style, playing }: {
  art: HeldArt; kind: HeldKind; front?: string; cordOcclusion?: string; style: CSSProperties; playing: boolean
}) {
  const clip = `held-string-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  const line = art.string
  const d = line && heldStringPath(line)
  const pivot = art.pivot ?? [0.5, 0.5]
  const [dx, dy, scale, rotate] = art.place ?? [0, 0, 1, 0]
  const unit = typeof style.height === 'number' ? style.height / 512 : undefined
  const rootStyle = {
    ...style,
    ['--held-pivot-x' as string]: `${pivot[0] * 100}%`,
    ['--held-pivot-y' as string]: `${pivot[1] * 100}%`,
    ...(unit ? { ['--held-u' as string]: `${unit}px` } : {}),
  } as CSSProperties
  // Eşyanın ele oturduğu yer: çizim esnetilmez, yalnız kaydırılır/küçültülür/döndürülür.
  const placed: CSSProperties = art.place ? { translate: `${pct(dx)} ${pct(dy)}`, scale: String(scale), rotate: `${rotate}deg` } : {}
  const masked = (src: string): CSSProperties => ({ maskImage: `url("${src}")`, WebkitMaskImage: `url("${src}")` })
  const inverseMask = cordOcclusion ? {
    maskImage: `linear-gradient(#fff, #fff), url("${cordOcclusion}")`,
    maskComposite: 'subtract',
  } satisfies CSSProperties : undefined
  const topPivot = art.topPivot ?? pivot
  const touch = art.touch?.length ? art.touch.map(([cx, cy, rx, ry, a]) =>
    `radial-gradient(ellipse ${pct(rx)} ${pct(ry)} at ${pct(cx)} ${pct(cy)}, rgba(58, 30, 20, ${a}), rgba(58, 30, 20, 0))`).join(', ') : undefined
  return <>
    {d && <svg className="av-held-string av-held-string-back" viewBox="0 0 512 512" preserveAspectRatio="none"
      style={style} aria-hidden="true"><path d={d} /></svg>}
    <div className={`av-held av-held-${kind}${playing ? ' av-held-playing' : ''}`} style={rootStyle} aria-hidden="true">
      {d && line?.front && <svg className="av-held-string av-held-string-front" viewBox="0 0 512 512"
        preserveAspectRatio="none" style={inverseMask}>
        <defs><clipPath id={clip}>{rect(line.front)}{line.bridge && rect(line.bridge)}</clipPath></defs>
        <path d={d} clipPath={`url(#${clip})`} />
      </svg>}
      {art.fixed && <img className="av-held-fixed" src={ASSETS + art.fixed} alt="" draggable={false} />}
      <img className="av-held-object" src={ASSETS + art.item} alt="" draggable={false} style={placed} />
      {kind === 'flower' && <img className="av-held-object" src={ASSETS + 'held/bouquet.svg'} alt="" draggable={false} style={placed} />}
      {art.shade === 'sphere' && <span className="av-held-shade av-held-sphere" style={{ ...placed, ...masked(ASSETS + art.item) }} />}
      {art.top && <img className="av-held-top" src={ASSETS + art.top} alt="" draggable={false} style={{
        ...placed, transformOrigin: `${topPivot[0] * 100}% ${topPivot[1] * 100}%`,
      }} />}
      {playing && art.page && <img className="av-book-leaf" src={ASSETS + art.page} alt="" draggable={false} />}
      {playing && art.burst && <img className="av-held-burst" src={ASSETS + art.burst} alt="" draggable={false} />}
      {front && <img className="av-held-front" src={front} alt="" draggable={false} />}
      {front && touch && <span className="av-held-touch" style={masked(front)}>
        <span className="av-held-touch-shadow" style={{ background: touch }} />
      </span>}
    </div>
  </>
}
