import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import type { Part } from '../render'
import { FabricArt } from './FabricArt'
import { FABRICS } from './fabrics'
import { HatArt } from './HatArt'
import { cachedRegions, getRegions, hatBox, regionKey, type Region, type Regions } from './regions'
import './art.css'

import { rotor } from './surface'
import type { Cover } from './foreground'
import type { RoundedFrame } from './embroidery'

function box({ x, y, w, h }: Omit<Region, 'image'>): CSSProperties {
  return { position: 'absolute', left: x * 100 + '%', top: y * 100 + '%', width: w * 100 + '%', height: h * 100 + '%' }
}

function Layer({ area, children }: { area: Region; children: ReactNode }) {
  const image = 'url(' + area.image + ')'
  return <div className="av-paint" style={{ maskImage: image, WebkitMaskImage: image }}>
    <div style={box(area)}>{children}</div>
  </div>
}

// Dönüş düzlemi üstten görünür. Sabit gövdeye özgün göbek ve mil üzerinden bağlanır.
function Propeller({ active, pulse }: { active: boolean; pulse: number }) {
  return <svg className="av-rotor" viewBox="0 0 512 512" preserveAspectRatio="none">
    <path d="M251 62h10v16h-10Z" stroke="#3a2318" strokeWidth="2.6" fill="#c9ccd6" />
    <g transform="translate(256 62) rotate(5) scale(1 .216)">
      <g className="av-blades" style={{ animationPlayState: active ? 'running' : 'paused' }}>
        <g stroke="#3a2318" strokeWidth="3.7" strokeLinejoin="round">
          <path d="M0 0Q-16-30-47-32T-81 5Q-74 23-51 23T0 0Z" fill="#27c9df" />
          <path d="M0 0Q16 30 47 32T81-5Q74-23 51-23T0 0Z" fill="#ffce32" />
          <path stroke="#fff8cd" strokeWidth="6" strokeLinecap="round" fill="none" d="M-65-5Q-54-20-32-10M65 5Q54 20 32 10"/>
        </g>
      </g>
    </g>
    <ellipse cx="256" cy="62" rx="10" ry="7" fill="#e8443a" stroke="#3a2318" strokeWidth="2.6"/>
    <ellipse cx="253" cy="59" rx="3" ry="1.6" fill="#fff5c8" />
    {pulse > 0 && <path key={pulse} className="av-rotor-air" d="M168 60q-16 13 26 19m144-14q20-12-13-20" fill="none" strokeWidth="4" strokeLinecap="round" stroke="#eeffff" />}
  </svg>
}

export function ArtLayer({ parts, hat, clothes, active, pulse, style, small = false, spinning = false, bottom = 1, cover, roundedFrame }: {
  parts: Part[]; hat?: string; clothes?: string; active: boolean; pulse: number
  style?: CSSProperties; small?: boolean; spinning?: boolean; bottom?: number; cover?: Cover; roundedFrame?: RoundedFrame
}) {
  const fabric = !!clothes && Object.hasOwn(FABRICS, clothes)
  const key = regionKey(parts, !!hat, fabric, small ? 192 : 320, bottom, cover, roundedFrame)
  const [state, setState] = useState<{ key: string; regions: Regions }>()
  useEffect(() => {
    if (!key) return
    let current = true
    getRegions(key).then(regions => {
      if (current) setState({ key, regions })
    }).catch(() => { /* Bir maske yüklenemezse temel ürün görünür kalır. */ })
    return () => { current = false }
  }, [key])
  // Portrede seçim başına ayrı ArtLayer vardır. Yalnız ifade değişirken
  // yeni maske gelene kadar aynı giysinin hazır katmanı hareketini sürdürür.
  // Raflarda aynı bileşene başka ürün gelebileceği için eski maskeyi taşıma.
  const painted = key && (state?.key === key ? state.regions : cachedRegions(key) ?? (!small && state?.regions))
  const hub = spinning && parts.find(p => p.src === rotor)
  if (!painted && !hub) return null
  return <div className="av-art" aria-hidden="true" data-cloth-active={active} style={style}>
    {painted && painted.cloth && clothes && <Layer area={painted.cloth}>
      <FabricArt id={clothes} pulse={pulse} anchor={painted.cloth.anchor} />
    </Layer>}
    {painted && painted.hat && hat && <Layer area={painted.hat}>
      <HatArt id={hat} pulse={pulse} />
    </Layer>}
    {hub && <div style={box(hatBox(hub, parts[0]?.stage))}><Propeller active={active} pulse={pulse} /></div>}
  </div>
}
