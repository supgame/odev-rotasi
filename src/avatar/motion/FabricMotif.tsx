import type { ReactNode } from 'react'
import type { Anchor } from './embroidery'

export type FabricAnchor = Anchor

type Motif = { center: [number, number]; art: ReactNode }

const motifs: Record<string, Motif> = {
  clothes_hoodie: {
    center: [146, 57],
    art: (
      <g className="fa-rocket" stroke="#372c50" strokeWidth="4" strokeLinejoin="round">
        <path className="fa-exhaust" d="M30 48Q15 45 12 68 33 67 36 54Z" fill="#ffc269" />
        <path d="M40 29Q23 24 18 46l17-1m17-2q1 17-21 20l4-17" fill="#f184a5" />
        <path d="M28 47Q27 21 65 11 66 46 38 57Z" fill="#fff0cf" />
        <path d="M51 17 62 28q3-8 3-17-7 2-14 6Z" fill="#ed829e" />
        <circle cx="47" cy="34" r="7" fill="#92dfe9" />
      </g>
    ),
  },
  clothes_superhero: {
    center: [140, 57],
    art: (
      <g className="fa-wings" stroke="#6c2d40" strokeWidth="3.7" strokeLinejoin="round">
        <path d="M36 38Q14 28 7 14q-1 24 11 32l-7-1 17 14 7-4-6 15 11-5 10 5-5-15 7 4 17-14-7 1q12-8 11-32-8 14-27 25l-8-2Z" fill="#ef844b" />
        <path d="M30 48q-2-12 7-16 10-5 16 4l8 5-9 7-7-2-4 9Z" fill="#fff0bf" />
        <path d="m50 36 11 5-9 7-4-4Z" fill="#ffb945" />
        <path d="m43 38 3 1" strokeLinecap="round" />
        <path d="m14 30 12 12m40-12L55 42" stroke="#ffe5a2" strokeWidth="2.3" strokeLinecap="round" />
      </g>
    ),
  },
  clothes_dress: {
    center: [141, 46],
    art: (
      <g stroke="#713652" strokeWidth="3.6" strokeLinejoin="round">
        <path d="M39 70q3-20 1-32" fill="none" stroke="#365d50" strokeWidth="4.2" />
        <path d="M39 66Q20 67 20 51q15-1 20 12m0-2q5-15 20-15-2 15-20 18" fill="#b5d88b" stroke="#365d50" />
        <g className="fa-blossom">
          <path d="M40 22q6-16 15-11 9 5 0 15 17-3 18 7 1 10-16 10 7 14-2 18-9 4-16-10-7 14-17 7-8-5 1-17-16-2-13-11 2-10 18-5-6-14 4-16 8-2 8 13Z" fill="#f7a8cb" />
          <circle cx="40" cy="35" r="9" fill="#ffdc74" />
        </g>
      </g>
    ),
  },
  clothes_winter_coat: {
    center: [137, 54],
    art: (
      <g className="fa-snow" fill="none" strokeLinecap="round" strokeLinejoin="round">
        {[
          { color: '#203c59', spine: 10, branch: 8 },
          { color: '#fff', spine: 5.6, branch: 3.8 },
        ].map(({ color, spine, branch }) => (
          <g key={color} stroke={color}>
            {[0, 60, 120].map((angle) => (
              <g key={angle} transform={`rotate(${angle} 40 40)`}>
                <path d="M40 12v56" strokeWidth={spine} />
                <path d="M32 18l8 9 8-9M32 62l8-9 8 9" strokeWidth={branch} />
              </g>
            ))}
          </g>
        ))}
      </g>
    ),
  },
  clothes_knit_sweater: {
    center: [140, 55],
    art: (
      <g className="fa-fox" stroke="#723e48" strokeWidth="3.7" strokeLinejoin="round">
        <path d="M26 53q1 19 21 18 28-2 25-18-1-9-14-12 9 12-5 17-8 2-14-7Z" fill="#d98056" />
        <path d="M72 50q-8 4-13 3l-7 6q8 6 19-1Z" fill="#fff0cf" stroke="none" />
        <path d="m12 43 2-29 19 12 14-1 16-12-1 25q-5 16-24 24-17-6-26-19Z" fill="#f9ab6f" />
        <path d="M16 40q14 1 23 9 7-9 20-11-6 15-21 22-16-8-22-20Z" fill="#fff0ce" stroke="none" />
        <path d="m23 41 5 1m20-1 5-2M36 52l3 2 3-2" fill="none" strokeLinecap="round" />
      </g>
    ),
  },
  clothes_collared_sweater: {
    center: [140, 55],
    art: (
      <g className="fa-knight" stroke="#38304c" strokeWidth="4" strokeLinejoin="round">
        <path d="M21 59q2-14 17-25l-12 6-13-5 4-9 16-9 2-10 9 5 4-6 5 11q15 11 12 42Z" fill="#ffe7b0" />
        <path d="M21 57h44l7 13H13Z" fill="#bba5e0" />
        <path d="M49 17q15 15 11 36M35 25l3-1" fill="none" stroke="#805b64" strokeWidth="3" strokeLinecap="round" />
        <path d="M27 61h33" stroke="#f5e2fd" strokeWidth="2.5" strokeLinecap="round" />
      </g>
    ),
  },
  clothes_princess: {
    center: [140, 58],
    art: (
      <g className="fa-tulip" stroke="#653d70" strokeWidth="3.5" strokeLinejoin="round">
        <path d="M41 72V40m0 21Q26 44 14 47q4 19 26 22m1-1q9-19 25-19-1 17-24 24" fill="#a9d9b2" stroke="#3c6b64" />
        <path d="M40 49Q13 40 14 16l17 9 9-13 10 14 17-12q0 25-27 35Z" fill="#f7a8cc" />
        <path d="M31 25q0 12 9 24 10-12 10-23L40 12Z" fill="#ffd1df" />
        <path d="M20 24q0 9 7 14m35-15-6 12" fill="none" stroke="#fff4e7" strokeWidth="2.6" strokeLinecap="round" />
      </g>
    ),
  },
  clothes_tshirt: {
    center: [179, 52],
    art: (
      <g className="fa-paper-plane" stroke="#304d60" strokeWidth="3.9" strokeLinejoin="round">
        <path d="m8 34 63-20-21 51-20-10-8 8-2-20Z" fill="#f4fcfb" />
        <path d="m30 55 41-41-51 29m2 20 8-8" fill="none" />
        <path d="m32 54 32-32-16 39Z" fill="#acdce6" stroke="none" />
      </g>
    ),
  },
  clothes_vest: {
    center: [137, 56],
    art: (
      <g stroke="#263a41" strokeLinejoin="round">
        <path d="M35 13V8h10v5" fill="none" strokeWidth="3.8" />
        <circle cx="40" cy="43" r="29" fill="#fff0c5" strokeWidth="5.6" />
        <g className="fa-compass" strokeWidth="3.6">
          <path d="M54 23 49 49 31 37Z" fill="#e56f64" />
          <path d="M31 37 49 49 26 63Z" fill="#73bbb9" />
        </g>
      </g>
    ),
  },
  clothes_pajama: {
    center: [143, 54],
    art: (
      <g stroke="#5b5077" strokeWidth="3.8" strokeLinejoin="round">
        <path d="M46 9a27 27 0 1 0 13 44A25 25 0 0 1 46 9Z" fill="#ffdea1" />
        <path d="M24 37q4 4 8 0" fill="none" strokeLinecap="round" />
        <path className="fa-cloud" d="M25 63q-1-10 12-11 3-10 14-9 8 1 10 8 13-1 11 11-5 9-42 7-4-2-5-6Z" fill="#e4f5f6" />
        <path d="m60 16 3 6 7 1-6 4 1 7-5-4-6 4 1-7-5-4 7-1Z" fill="#fff3c7" strokeWidth="2.6" />
      </g>
    ),
  },
  clothes_blazer: {
    center: [140, 56],
    art: (
      <g stroke="#172b43" strokeWidth="6" strokeLinejoin="round">
        <path d="M40 34Q24 22 8 27v26q0 8 8 9 15 1 24 9 9-8 24-9 8-1 8-9V27Q56 22 40 34Z" fill="#62c5bb" />
        <g className="fa-book-left">
          <path d="M40 31Q28 9 14 17L10 21v30q17-3 30 10Z" fill="#fff8df" />
        </g>
        <g className="fa-book-right">
          <path d="M40 31Q52 9 66 17l4 4v30q-17-3-30 10Z" fill="#ffedbf" />
        </g>
      </g>
    ),
  },
  clothes_plaid_shirt: {
    center: [145, 54],
    art: (
      <g className="fa-acorn" stroke="#683f46" strokeWidth="3.8" strokeLinejoin="round">
        <path d="M16 42q0 24 20 28l5 5 5-5q19-4 19-26Z" fill="#ffd090" />
        <path d="M12 46q0-21 25-24 25-2 32 22-4 9-30 9-25-1-27-7Z" fill="#bc7355" />
        <path d="M39 23q-2-11 8-19m-22 35 5-6m4 11 7-10m5 12 7-8m-26-4 10 10m7-10 9 10" fill="none" strokeLinecap="round" />
        <path d="M41 17Q50 4 66 11q-8 15-25 6Z" fill="#aed175" stroke="#385943" strokeWidth="3.1" />
        <path d="M23 55q2 5 6 8" fill="none" stroke="#fff0c3" strokeWidth="2.7" strokeLinecap="round" />
      </g>
    ),
  },
  clothes_football: {
    center: [164, 55],
    art: (
      <g className="fa-ball" stroke="#355362" strokeWidth="4" strokeLinejoin="round">
        <circle cx="40" cy="40" r="29" fill="#fff5d4" />
        <path d="m40 25 15 11-6 17H31l-6-17Zm0-14v14M16 24l9 12m39-12-9 12m3 25-9-8m-27 8 9-8" fill="#355362" />
      </g>
    ),
  },
  clothes_rally: {
    center: [147, 54],
    art: (
      <g stroke="#2c2d4c" strokeWidth="3.8" strokeLinejoin="round">
        <circle cx="40" cy="40" r="36" fill="#ffbe36" />
        <path d="M13 35Q19 9 45 12" fill="none" stroke="#ffe89b" strokeWidth="4" strokeLinecap="round" />
        <g transform="translate(8 8) scale(.8)">
          <path d="m23 67 6-56" fill="none" strokeWidth="5.5" strokeLinecap="round" />
          <g className="fa-flag">
            <path d="M29 16q10-5 21-1t21 0l-4 33q-10 5-21 1t-21 0Z" fill="#fffef1" />
            <path d="m29 16 10-2-2 17-10 1Zm21-1 10 3-2 17-10-3ZM37 31l11 1-2 17-11-2Zm21 4 11-4-2 17-11 3Z" fill="#262a43" stroke="none" />
          </g>
        </g>
      </g>
    ),
  },
  clothes_cosmos: {
    center: [146, 54],
    art: (
      <g className="fa-planet" stroke="#49456f" strokeWidth="3.6" strokeLinecap="round">
        <circle cx="40" cy="38" r="23" fill="#b3a4e7" />
        <path d="M21 31q18 5 34-9m-34 22q17 3 41-13" fill="none" stroke="#e9c6eb" strokeWidth="3.5" />
        <path d="M19 32C-3 45 9 61 41 57S78 35 62 31" fill="none" strokeWidth="8" />
        <path d="M19 32C-3 45 9 61 41 57S78 35 62 31" fill="none" stroke="#ffe1a5" strokeWidth="3.6" />
      </g>
    ),
  },
  clothes_daisy: {
    center: [156, 55],
    art: (
      <g className="fa-bee" stroke="#594052" strokeWidth="3.8" strokeLinejoin="round">
        <path className="fa-bee-wing" d="M37 38Q7 28 15 14q9-13 24 16Q46 8 56 14q10 6-8 23Z" fill="#e6f8f6" />
        <path d="M20 48 7 44l12 15Z" fill="#594052" />
        <path d="M16 50q4-17 27-17 26 0 26 18 0 17-25 18-23 0-28-19Z" fill="#ffcb70" />
        <path d="M27 37q7 11 2 28m10-31q8 13 3 34" fill="none" strokeWidth="6" />
        <path d="M55 34q0-8 6-11m2 15q3-8 10-8" fill="none" strokeLinecap="round" />
        <circle cx="58" cy="49" r="2.7" fill="#594052" stroke="none" />
      </g>
    ),
  },
}

// Varsayılan kutu, motif çizimi ve çevresindeki yerleşim için aynı kaynaktan gelir.
// eslint-disable-next-line react/only-export-components
export function fabricMotifAnchor(id: string, anchor?: FabricAnchor): FabricAnchor | undefined {
  if (!Object.hasOwn(motifs, id)) return undefined
  const [x, y] = motifs[id].center
  const box = anchor ?? { x, y, w: 65, h: 65 }
  return box.w <= 0 || box.h <= 0 ? undefined : box
}

export function FabricMotif({ id, anchor, tap }: { id: string; anchor?: FabricAnchor; tap?: string }) {
  const box = fabricMotifAnchor(id, anchor)
  if (!box) return null
  const { x, y, w, h } = box
  return (
    <svg className="fabric-motif" x={x - w / 2} y={y - h / 2} width={w} height={h} viewBox="0 0 80 80" preserveAspectRatio="none">
      <g className={tap}>{motifs[id].art}</g>
    </svg>
  )
}
