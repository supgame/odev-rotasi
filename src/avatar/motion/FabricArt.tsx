import type { ReactNode } from 'react'
import { FabricMotif, fabricMotifAnchor, type FabricAnchor } from './FabricMotif'
import { accentFits, dressBranches } from './accents'
import './fabric.css'

type Fits = (name: string) => boolean

function Accent({ fits, name, dx, children }: { fits: Fits; name: string; dx: number; children: ReactNode }) {
  if (fits(name)) return <>{children}</>
  return fits(name + 'Shift') ? <g transform={`translate(${dx} 0)`}>{children}</g> : null
}

function Spark({ x, y, size, color }: { x: number; y: number; size: number; color: string }) {
  return (
    <path
      d="M0-10Q2-2 10 0 2 2 0 10-2 2-10 0-2-2 0-10Z"
      transform={`translate(${x} ${y}) scale(${size / 10})`}
      fill={color}
    />
  )
}

function Flower({ x, y, scale, petals }: { x: number; y: number; scale: number; petals: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <g className="fa-blossom" stroke="#753755" strokeWidth="1.8">
        <path d="M0-5C-17-13-8-26 0-16 8-26 17-13 5-6 23-7 21 9 8 8 16 20 0 24 0 12-6 26-21 13-9 6-24 5-18-11 0-5Z" fill={petals} />
        <circle r="5.5" fill="#ffdb73" />
      </g>
    </g>
  )
}

function Sprig({ x, y, scale }: { x: number; y: number; scale: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <g className="fa-sprig" stroke="#325b51" strokeWidth="2">
        <path d="M0 21Q8 5 1-19" fill="none" />
        <path d="M3 7Q-15 4-12-9 2-7 3 7ZM4-2Q5-17 18-18 17-6 4-2Z" fill="#a9d186" />
      </g>
    </g>
  )
}

function Snowflake({ x, y, scale }: { x: number; y: number; scale: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <g className="fa-snow" fill="none" stroke="#ebfeff" strokeWidth="2.8" strokeLinecap="round">
        {[0, 60, 120].map((angle) => (
          <path key={angle} d="M0-15v30m-5-25 5 5 5-5m-10 20 5-5 5 5" transform={`rotate(${angle})`} />
        ))}
        <circle r="4" fill="#c7f8ed" stroke="#4f8198" strokeWidth="1.4" />
      </g>
    </g>
  )
}

function DressBranch({ branch, fits }: { branch: (typeof dressBranches)[number]; fits: Fits }) {
  const { id, flower: [x, y, scale], petals, stem, sprig: [sx, sy, ss], leaf: [lx, ly, ls] } = branch
  if (fits(id + 'Full')) {
    return (
      <>
        <path d={stem} fill="none" stroke="#436758" strokeWidth="4" strokeLinecap="round" />
        {fits(id + 'Sprig') && <Sprig x={sx} y={sy} scale={ss} />}
        <Flower x={x} y={y} scale={scale} petals={petals} />
      </>
    )
  }

  const compact = branch.compact.find((_, i) => fits(id + i))
  if (compact) {
    const [cx, cy, size] = compact
    return (
      <>
        <g transform={`translate(${cx} ${cy}) scale(${size / scale})`} stroke="#436758" strokeWidth="2" strokeLinecap="round">
          <path d="M-1 6Q4 13 13 14" fill="none" />
          <path d="M7 12Q10 5 16 6 14 13 7 12Z" fill="#a9d186" />
        </g>
        <Flower x={cx} y={cy} scale={size} petals={petals} />
      </>
    )
  }

  return fits(id + 'Leaf') ? <Sprig x={lx} y={ly} scale={ls} /> : null
}

const designs: Record<string, (fits: Fits) => ReactNode> = {
  clothes_raincoat: () => (
    <>
      <g className="fa-tide" fill="none">
        <path d="M12 80C64 109 86 29 132 37 169 44 157 72 206 68 224 67 244 56 267 46" stroke="#1e5775" strokeWidth="15" opacity=".78" />
        <path d="M12 77C64 106 86 26 132 34 169 41 157 69 206 65 224 64 244 53 267 43" stroke="#63d8d3" strokeWidth="9" />
        <path d="M82 67c20-24 37-33 50-29 13 3 18 15 11 21-5 4-11 3-14-2M166 59q18 14 39 9" stroke="#f1fff5" strokeWidth="3.4" />
        <path d="M40 104c37 6 52-18 64-23m76 12q39 11 75-13" stroke="#428ca1" strokeWidth="3.5" opacity=".76" />
      </g>
      <g className="fa-buoy" fill="#dcfff2" stroke="#276985" strokeWidth="1.6">
        <path d="M69 52q7-10 7-14 9 11 4 16-5 6-11-2Z" />
        <circle cx="191" cy="41" r="4" />
        <circle cx="206" cy="35" r="2.3" />
      </g>
    </>
  ),
  clothes_hoodie: (fits) => (
    <>
      <path d="M60 70c33 32 142-10 146-36 4-20-54-10-84 0" fill="none" stroke="#7772bd" strokeWidth="7" opacity=".48" />
      <path d="M60 70c33 32 142-10 146-36 4-20-54-10-84 0" fill="none" stroke="#c4c8ff" strokeWidth="2.8" strokeDasharray="4 6" />
      {fits('left') && <Spark x={87} y={43} size={7} color="#ffdf8b" />}
      {fits('right') && <Spark x={213} y={72} size={6} color="#dcf7ef" />}
    </>
  ),
  clothes_superhero: (fits) => (
    <>
      {fits('left') && <path className="fa-bolt" d="m82 39-15 16h10l-7 14 26-22H85l7-10Z" fill="#ffda74" stroke="#a73d4b" strokeWidth="2" />}
      {fits('right') && <path className="fa-bolt" d="m200 57-10 11h12l-6 12 22-19h-12l5-8Z" fill="#ffda74" stroke="#a73d4b" strokeWidth="2" />}
    </>
  ),
  clothes_dress: (fits) => (
    <>
      <g fill="none" strokeLinecap="round">
        {fits('central') && <>
          <path d="M125 97q15-27 17-62" stroke="#436758" strokeWidth="4" />
          <path d="M141 45Q129 46 131 37 139 37 141 45ZM142 40Q143 32 152 30 151 38 142 40Z" fill="#a9d186" stroke="#436758" strokeWidth="1.8" />
        </>}
        <path d="M57 118q12 3 20-6m126 1q16-4 26-21" stroke="#e8ecb4" strokeWidth="2.5" strokeDasharray="3.5 5.5" />
      </g>
      {dressBranches.map(branch => <DressBranch key={branch.petals} branch={branch} fits={fits} />)}
    </>
  ),
  clothes_winter_coat: (fits) => (
    <>
      <g transform="translate(0 28)"><g className="fa-aurora">
        <path d="M33 80c52-8 39-53 92-49 32 2 52 37 124 0-24 37-80 38-121 16C93 28 87 90 33 80Z" fill="#2bb699" opacity=".92" />
        <path d="M41 82c51-9 53-45 90-43s45 34 108 12c-48 39-81 13-106 3C96 38 95 96 41 82Z" fill="#8e78dd" opacity=".85" />
        <path d="M63 68c41-16 39-42 80-29 25 9 48 23 82 6" fill="none" stroke="#c9ffda" strokeWidth="2.5" opacity=".9" />
      </g></g>
      <Accent fits={fits} name="right" dx={8}><Snowflake x={198} y={51} scale={.58} /></Accent>
      <Accent fits={fits} name="left" dx={-8}><Snowflake x={73} y={52} scale={.52} /></Accent>
    </>
  ),
  clothes_knit_sweater: () => (
    <>
      <path d="M89 90q48 17 99-2" fill="none" stroke="#f3dc9e" strokeWidth="3" strokeDasharray="3 6" />
    </>
  ),
  clothes_collared_sweater: () => (
    <>
      <g transform="translate(163 76) rotate(-12)">
        <path d="M0 0h120v24H0Z" fill="#433751" opacity=".52" />
        <g className="fa-checkers" fill="#eee2bb" opacity=".9">
          <path d="M0 0h12v12H0Zm24 0h12v12H24Zm24 0h12v12H48Zm24 0h12v12H72Zm24 0h12v12H96Zm-84 12h12v12H12Zm24 0h12v12H36Zm24 0h12v12H60Zm24 0h12v12H84Zm24 0h12v12h-12Z" />
        </g>
      </g>
      <path d="M69 58h30m-15-10h18m-20 22h13" className="fa-running-stitch" fill="none" stroke="#cbbc9e" strokeWidth="3" />
    </>
  ),
  clothes_princess: (fits) => (
    <>
      <path d="M52 98q33-35 66-20t69-1q20-12 51 6" fill="none" stroke="#edc991" strokeWidth="2.7" strokeDasharray="2 5" />
      <Accent fits={fits} name="left" dx={-7}>
        <path d="m91 49 10 9-10 15-10-15Z" fill="#bfe4ef" stroke="#6f6090" strokeWidth="2.6" />
        <path d="m91 49 3 9-3 15m-10-15h20" fill="none" stroke="#f5ffff" strokeWidth="1.5" />
      </Accent>
      <Accent fits={fits} name="right" dx={7}>
        <path d="m185 49 12 10-12 15-11-15Z" fill="#bfe4ef" stroke="#6f6090" strokeWidth="2.6" />
        <path d="m185 49 4 10-4 15m-11-15h23" fill="none" stroke="#f5ffff" strokeWidth="1.5" />
      </Accent>
      {fits('star') && <Spark x={220} y={71} size={6} color="#ffdeab" />}
    </>
  ),
  clothes_tshirt: () => (
    <>
      <path className="fa-running-stitch" d="M145 68q0 6 9 4t11-11" fill="none" stroke="#e9f8f9" strokeWidth="1.8" strokeDasharray="2 4" />
    </>
  ),
  clothes_tracksuit: () => (
    <>
      <g className="fa-sprint">
        <path d="m51 66 77-20h68l-49 15-66 4-38 12 6-7Zm36 13 65-12 57-20-35 30-69 11Z" fill="#8af1d2" opacity=".75" />
        <path d="m55 64 75-20h78l-59 15-67 4m25 20 68-10 34-26" fill="none" stroke="#304365" strokeWidth="4" />
        <path d="M91 62l46-10h41m-60 29 46-7" fill="none" stroke="#ffe7aa" strokeWidth="2.5" />
      </g>
      <path d="m206 78 27-11m-15 17 17-7" fill="none" stroke="#b9f8ef" strokeWidth="3" strokeLinecap="round" />
    </>
  ),
  clothes_vest: () => (
    <>
      <path className="fa-running-stitch" d="M44 62q27-24 48-6m91 12q29-27 53-11m-175 55q26-12 37-4" fill="none" stroke="#efd2a1" strokeWidth="3.3" strokeDasharray="3 6" />
    </>
  ),
  clothes_pajama: (fits) => (
    <>
      {fits('left') && <Spark x={96} y={43} size={6} color="#ffde8d" />}
      {fits('middle') && <Spark x={176} y={33} size={9} color="#fff5bd" />}
      {fits('right') && <Spark x={208} y={64} size={4} color="#d6efef" />}
    </>
  ),
  clothes_blazer: (fits) => (
    <g fill="none" stroke="#efd09b" strokeWidth="2.5" strokeDasharray="3 4">
      {fits('left') && <path d="m85 83 20-8M93 92l17-7" />}
      {fits('right') && <path d="m182 75 22 8M178 85l18 7" />}
    </g>
  ),
  clothes_plaid_shirt: (fits) => (
    <>
      {fits('left') && <Sprig x={94} y={67} scale={.79} />}
      {fits('right') && <Sprig x={186} y={54} scale={.67} />}
      <path d="M56 80q24 1 41 10m81-14q26 1 44-13" fill="none" stroke="#ffe7b7" strokeWidth="2.8" strokeDasharray="2 5" />
    </>
  ),
  clothes_football: (fits) => (
    <>
      <path className="fa-comet" d="M54 77q40-18 98-25M72 82q24-11 65-18m-21 9q11-5 27-8" fill="none" stroke="#ddf5d5" strokeWidth="4" strokeLinecap="round" />
      {fits('right') && <Spark x={204} y={33} size={6} color="#ffe8a5" />}
    </>
  ),
  clothes_rally: () => (
    <>
      <path className="fa-running-stitch" d="M61 75h35m-11-13h20m79-18h27m-17 12h15" fill="none" stroke="#fff1ba" strokeWidth="3" strokeLinecap="round" />
    </>
  ),
  clothes_cosmos: (fits) => (
    <>
      {fits('left') && <Spark x={77} y={52} size={6} color="#fae3a4" />}
      {fits('right') && <Spark x={200} y={72} size={5} color="#d1f9ea" />}
      <path d="M91 66q25 20 98-18" fill="none" stroke="#d6cbff" strokeWidth="2.6" strokeDasharray="2 5" />
    </>
  ),
  clothes_daisy: (fits) => (
    <>
      <path className="fa-running-stitch" d="M64 74q37 15 54-1 11-10 1-15-11-3-11 9 0 13 27 7l8-4" fill="none" stroke="#7f554c" strokeWidth="2.8" strokeDasharray="4 5" />
      <Accent fits={fits} name="right" dx={7}>
        <Flower x={202} y={67} scale={.67} petals="#fff4c8" />
      </Accent>
    </>
  ),
}

export function FabricArt({ id, pulse, anchor }: { id: string; pulse: number; anchor?: FabricAnchor }) {
  if (!Object.hasOwn(designs, id)) return null
  const tap = pulse > 0 ? (pulse % 2 ? 'fa-tap-odd' : 'fa-tap-even') : undefined

  const allover = id === 'clothes_raincoat' || id === 'clothes_tracksuit'
  // Kol ya da arkadaş değişince küçük işleme, ana motifin karşı yanında kalsın.
  const accentOnLeft = (anchor?.x ?? 140) > 140
  const motif = fabricMotifAnchor(id, anchor)
  const fits = accentFits(id, anchor ?? motif)
  const knitX = accentOnLeft ? 72 : 201
  const cloudShift = accentOnLeft ? 0 : 96

  return (
    <svg className="fabric-art" viewBox="0 0 280 190" preserveAspectRatio="none" width="100%" height="100%" aria-hidden="true" focusable="false">
      <g className={allover ? tap : undefined} transform={id === 'clothes_collared_sweater' && accentOnLeft ? 'translate(280 0) scale(-1 1)' : undefined}>
        {designs[id](fits)}
      </g>
      {id === 'clothes_knit_sweater' && fits(accentOnLeft ? 'left' : 'right') && <Sprig x={knitX} y={73} scale={.85} />}
      {id === 'clothes_pajama' && fits(accentOnLeft ? 'cloudLeft' : 'cloudRight') && <g transform={cloudShift ? `translate(${cloudShift} 0)` : undefined}>
        <g className="fa-cloud">
          <path d="M74 71q3-8 11-6 6-9 15-1 7-1 9 7Z" fill="#def1f3" stroke="#6a6e99" strokeWidth="2.5" strokeLinejoin="round" />
        </g>
      </g>}
      {motif && <FabricMotif id={id} anchor={motif} tap={tap} />}
    </svg>
  )
}
