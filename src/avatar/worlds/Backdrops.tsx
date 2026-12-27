import { useId } from 'react'
import { Bubble, Candy, Flower, Glint, GoldStar, Placed } from './Motifs'

const palettes = {
  grass: ['#c5ebd3', '#f7f4be', '#91bd83'],
  rainbow: ['#a2d6f3', '#fee0da', '#f6cced'],
  polka: ['#fae2e6', '#fff4ee', '#f5c4d2'],
  checker: ['#e5f3d8', '#fcf3dc', '#c5dec0'],
  board: ['#316455', '#48765e', '#254b46'],
  desert: ['#f2b88c', '#ffe7b3', '#db8b67'],
  candy: ['#f8c4d2', '#fff1e2', '#e7b0d6'],
  mountain: ['#98cce3', '#e8f3e7', '#6a93a2'],
  bubbles: ['#ddc5eb', '#feeded', '#e7b4d5'],
  gold: ['#f8cd83', '#fff0b6', '#bf7c3a'],
} as const

type DrawnWorld = keyof typeof palettes

function Grass() {
  return (
    <>
      <path d="M0 45c15-8 30-6 43 3 12 8 30-12 57-9v61H0Z" fill="#a9d8a0" />
      <path d="M0 59C15 48 30 48 53 57c19 8 27-5 47-7v50H0Z" fill="#81b995" />
      <path d="M0 70c27-9 31-2 52 2 17 3 30-15 48-10v38H0Z" fill="#62a582" />
      <path d="M48 71c-6 6 2 12-7 19-4 3-9 6-13 10h27c9-7 8-13 2-18-4-3-7-5-6-11Z" fill="#ead59d" />
      <path d="M0 87c7 2 12 0 17-3M7 78l11-2m62-4 11-2m-6 11 10-1M4 94l19-3m60 4 14-3" stroke="#bce4a2" strokeWidth=".55" strokeLinecap="round" fill="none" />
      <path d="M12 19q2.3-3.6 6.2-2.6 2.8-3 6.3-2.1 3.4.6 4.5 3.5 3.1-.2 5.5 1.2Z" fill="#fff9de" opacity=".8" />
      <Placed x={11} y={87}><Flower color="#fff7bd" /></Placed>
      <Placed x={19} y={82} size={.66}><Flower color="#f8cb91" /></Placed>
      <Placed x={85} y={86}><Flower color="#facac7" /></Placed>
      <Placed x={91} y={91} size={.7}><Flower color="#fff7bd" /></Placed>
    </>
  )
}

function Rainbow() {
  const bands = ['#f29599', '#f9ba91', '#fae4a7', '#acd6aa', '#8fcbe4', '#bea7e5']
  return (
    <>
      <g fill="none" strokeWidth="3.55">
        {bands.map((color, index) => (
          <path key={color} d={`M${-8 + index * 3.5} 67a${58 - index * 3.5} ${53 - index * 3.5} 0 0 1 ${116 - index * 7} 0`} stroke={color} />
        ))}
      </g>
      <path d="M0 74c12-8 24-8 35 3 13-6 25-5 34 1 13-11 25-11 31-8v30H0Z" fill="#f9dceb" />
      <path d="M0 80c12-10 22-10 33 1 13-5 25-4 36 3 9-10 21-11 31-6v22H0Z" fill="#fdf0e8" />
      <path d="M0 91c14-5 23-1 35 2 14-7 27-7 37-2 8-5 17-5 28-2v11H0Z" fill="#e3c9e8" />
      <Placed x={15} y={48} size={.5}><Glint color="#fff8d8" /></Placed>
      <Placed x={89} y={53} size={.62}><Glint color="#fff9e9" /></Placed>
    </>
  )
}

function Polka({ pattern }: { pattern: string }) {
  return (
    <>
      <defs>
        <pattern id={pattern} width="16" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(-9)">
          <circle cx="4" cy="4" r="1.65" fill="#df81a1" opacity=".49" />
          <circle cx="11" cy="11" r="1" fill="#bc75ac" opacity=".35" />
        </pattern>
      </defs>
      <path d="M0 0h100v100H0Z" fill={`url(#${pattern})`} />
      <path d="M0 72c19 10 22 2 33 9 18 10 37 2 46-3 9-5 14-5 21-5v27H0Z" fill="#e9a3bc" opacity=".36" />
      <path d="M0 81c15 7 27 2 44 8 15 5 22-3 36-5 7-1 16-1 20 1M0 90c15 7 27 3 44 8 15 4 24-5 36-5 7-1 16-1 20 1" fill="none" stroke="#fff0dc" strokeWidth=".8" />
      <circle cx="9" cy="69" r="5" fill="none" stroke="#dc84a8" strokeWidth=".7" />
      <circle cx="92" cy="48" r="5.7" fill="#dda5ca" opacity=".65" />
      <circle cx="91" cy="46.5" r="2.3" fill="#ffe9e9" opacity=".68" />
    </>
  )
}

function Checker({ pattern }: { pattern: string }) {
  return (
    <>
      <defs>
        <pattern id={pattern} width="13" height="13" patternUnits="userSpaceOnUse" patternTransform="rotate(-16)">
          <path d="M0 0h6.5v13H0Z" fill="#489775" opacity=".32" />
          <path d="M0 0h13v6.5H0Z" fill="#489775" opacity=".32" />
          <path d="M0 3.25h13M3.25 0v13" stroke="#fff7db" strokeWidth=".35" opacity=".58" />
        </pattern>
      </defs>
      <path d="M0 0h100v100H0Z" fill={`url(#${pattern})`} opacity=".57" />
      <path d="M-6 68 100 52v48H0Z" fill="#f5ead0" />
      <path d="M-6 68 100 52v48H0Z" fill={`url(#${pattern})`} />
      <path d="m0 69 100-15M0 71l100-15m-98 38 96-15M9 100l91-14" stroke="#fffae8" strokeWidth=".56" strokeDasharray="2 1.2" />
      <Placed x={13} y={79} size={.57}><Flower color="#f4b587" /></Placed>
      <Placed x={91} y={69} size={.57}><Flower color="#beb0d9" /></Placed>
    </>
  )
}

function Board() {
  return (
    <>
      <path d="M0 8V0h24M81 0h19v24m0 51v25H0V78" stroke="#a36c4e" strokeWidth="4.5" fill="none" />
      <path d="M0 8V0h24M81 0h19v24m0 51v25H0V78" stroke="#e2a673" strokeWidth="1.3" fill="none" />
      <g fill="none" stroke="#d0ebce" strokeWidth=".6" strokeLinecap="round" strokeLinejoin="round" opacity=".72">
        <path d="m13 28 11-13 5 10ZM74 16q3-2 6 0l-8 11 2-11m4 2 5 4m-4 5 4 3m-13 1-4 4" />
        <path d="M7 54h12m-12 4h8m68 5 12 5-10 7Zm-7 5h3M13 82q3-4 6 0t6 0m51 10 14-5m-10 0 10-4" />
        <circle cx="16.8" cy="16.5" r="2" /><circle cx="86" cy="43" r="2.6" />
      </g>
      <g stroke="#9fc3a3" strokeWidth=".5" opacity=".33">
        <path d="m1 26 24-1M7 35l28-1m-28 5 24.5.5m49-29 14-1m-9 42 14-1M7 75l22-1m43 6 23-1M4 92l17-1" />
      </g>
      <path d="M3 96h94v4H3Z" fill="#88563f" />
      <path d="m12 96 2-1.4 6 .3.7 1.1Z" fill="#eee2b7" />
      <path d="m84 95.8 1.5-2.1 6 0 1.6 2.1Z" fill="#dfa4ae" />
    </>
  )
}

function Desert() {
  return (
    <>
      <circle cx="80" cy="19" r="11.5" fill="#fbd3a1" opacity=".69" />
      <circle cx="80" cy="19" r="8" fill="#fff1bf" />
      <path d="M8 28h15m-10 2h14m45 2h15" stroke="#fff1d2" strokeWidth=".64" strokeLinecap="round" opacity=".83" />
      <path d="M0 53c12-3 14-10 29-11 12-1 24 12 41 8 14-3 21-8 30-5v55H0Z" fill="#e7a178" />
      <path d="M0 67c15-6 24-14 42-9 17 4 26 14 58-7v49H0Z" fill="#d68f6a" />
      <path d="M0 77c18-3 19-14 41-13 24 1 28 10 59 4v32H0Z" fill="#f6c287" />
      <path d="M0 84c18 1 29-7 43-6 22 2 32 11 57 5v17H0Z" fill="#e4a575" />
      <path d="M0 96c19 1 28-9 49-3 9 2 15 4 27 4M13 75c10 0 17-5 27-4m31 0q16 3 26 0" fill="none" stroke="#ffe2a8" strokeWidth=".63" strokeLinecap="round" />
      <path d="M13 82V65m0 9H9v-6m4 10h5v-8m71 6V63m0 8h4v-5m-4 7h-3v-5" fill="none" stroke="#598269" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M10 81h6m70-5h6" stroke="#c38c68" strokeWidth=".6" strokeLinecap="round" />
    </>
  )
}

function CandyWorld({ pattern }: { pattern: string }) {
  return (
    <>
      <defs>
        <pattern id={pattern} width="15" height="15" patternUnits="userSpaceOnUse" patternTransform="rotate(33)">
          <rect width="6.5" height="15" fill="#fff5e8" opacity=".55" />
          <rect x="7.5" width=".7" height="15" fill="#fff5e8" opacity=".45" />
        </pattern>
      </defs>
      <path fill={`url(#${pattern})`} d="M0 0h100v100H0Z" />
      <path d="M0 70q16-13 33 7 11-12 26 .5Q90 55 100 66v34H0Z" fill="#e4a4c3" />
      <path d="M0 75q15-12 34 8 10-10 26 .5 27-18 40-11v27H0Z" fill="#fff1dc" />
      <path d="M0 86q16-10 32 5 14-8 25 0 24-12 43-8v17H0Z" fill="#d997ba" />
      <g stroke="#fff5e3" strokeWidth="1.1" strokeLinecap="round">
        <path d="m12 65 .6 15m74.4-25-.25 22" />
      </g>
      <g fill="#fac0cd" stroke="#b76c9e" strokeWidth=".53">
        <circle cx="12" cy="60" r="7" /><circle cx="87" cy="52" r="8" />
      </g>
      <g fill="none" stroke="#fff3d7" strokeWidth="1.25" strokeLinecap="round">
        <path d="M16 61c-1 4-6 4-7.4 1-2.1-4 3.3-7.2 5.4-3.9 1.2 1.7-.9 3.2-2.2 2" />
        <path d="M91.7 50c3.3 3.1-3 8.9-7 5.3-3.6-3.4.5-8.1 4.1-6.6 2.2 1.1 1.4 4-1.4 4" />
      </g>
      <Placed x={10} y={89} size={.68} turn={-18}><Candy /></Placed>
      <Placed x={92} y={87} size={.58} turn={13}><Candy color="#acb6df" /></Placed>
    </>
  )
}

function Mountain() {
  return (
    <>
      <path d="M6 20q2-3 5-1 4-4 8.8-.4 3-.7 6 1.4Zm68-4q3-3 6.6-1.7 4-3 8-.3 2.2-.4 4.4 2Z" fill="#f5f7e6" opacity=".85" />
      <path d="M0 68 21 33l11 13 20-21 29 25 7-13 12 17v46H0Z" fill="#668da4" />
      <path d="m21 33-4 15 5-3 4 4 2-7Zm31-8-12 13 8-1 5 4 5-4 11 5Zm36 12-7 13 7-5 4 4 4.5.5Z" fill="#f4f3e3" />
      <path d="m21 33 11 13-8 17L0 79V68Zm31-8 5 21 6 7-13 13-10-18-8-2Zm36 12 12 17v10l-12-5-7-9Z" fill="#588099" opacity=".75" />
      <path d="M0 67q26-10 51 5 23 11 49-11v39H0Z" fill="#88a7a1" />
      <path d="M0 77q15-9 35 0 15 9 24 5 16-9 41-6v24H0Z" fill="#5a8989" />
      <path d="M0 91q18-7 33-2 15 6 28 3 18-6 39-5v13H0Z" fill="#95b5a5" />
      <path d="M12 73 7 86h10Zm6 3-3 9h6Zm68 1-6 15h12Zm8-5-4 12h8Z" fill="#417370" />
      <path d="M20 92q10-3 20 0m32 1q12-3 22-2" fill="none" stroke="#d5dcb9" strokeWidth=".58" strokeLinecap="round" />
    </>
  )
}

function Bubbles() {
  return (
    <>
      <path d="M0 8q13 13 29 7t36 2q20 7 35-4m-100 62q15-9 32-1 14 8 32 2 19-8 36 0" stroke="#fff4e6" strokeWidth="1.2" opacity=".68" fill="none" />
      <path d="M0 79q18-13 37 1 13 11 34 1 18-8 29 5v14H0Z" fill="#d99ac1" opacity=".45" />
      <Placed x={13} y={38} size={1.45}><Bubble color="#a961ad" /></Placed>
      <Placed x={87} y={52} size={1.81}><Bubble color="#a961ad" /></Placed>
      <Placed x={14} y={79} size={1.8}><Bubble color="#a961ad" /></Placed>
      <Placed x={85} y={82} size={.65}><Bubble color="#a961ad" /></Placed>
      <Placed x={92} y={35} size={.7}><Bubble color="#a961ad" /></Placed>
      <Placed x={22} y={62} size={.56}><Bubble color="#a961ad" /></Placed>
    </>
  )
}

function Gold() {
  return (
    <>
      <path d="M50 51 4 0h13Zm0 0L30 0h13Zm0 0L55 0h13Zm0 0L85 0h12Zm0 0L100 16v13Zm0 0 50 12v13Zm0 0 50 39v10H88Zm0 0 20 49H58Zm0 0-19 49H15Zm0 0L0 78V65Zm0 0L0 40V28Z" fill="#fffbdf" opacity=".4" />
      <path d="M0 73q18 13 28 27H0Zm100 0Q82 86 72 100h28Z" fill="#ad6a39" opacity=".4" />
      <g fill="none" stroke="#a06636" strokeWidth=".7" opacity=".69">
        <path d="M8 36 20 15h13m59 21L80 15H67M5 28l10-21h12m68 21L85 7H73m-67 63 14 14h11m63-14L80 84H69M2 77l15 16h11m70-16L83 93H72" />
        <path d="m11 61 3-4 3 4-3 4Zm72 0 3-4 3 4-3 4Z" fill="#ffe9a3" />
      </g>
      <Placed x={15} y={44} size={.57}><GoldStar /></Placed>
      <Placed x={85} y={44} size={.57}><GoldStar /></Placed>
    </>
  )
}

const paintings = {
  grass: Grass,
  rainbow: Rainbow,
  polka: Polka,
  checker: Checker,
  board: Board,
  desert: Desert,
  candy: CandyWorld,
  mountain: Mountain,
  bubbles: Bubbles,
  gold: Gold,
}

export function Backdrop({ world }: { world: string }) {
  const id = useId()
  if (!Object.hasOwn(palettes, world)) return null

  const drawnWorld = world as DrawnWorld
  const [top, middle, bottom] = palettes[drawnWorld]
  const Painting = paintings[drawnWorld]

  return (
    <>
      <defs>
        <linearGradient id={`${id}-sky`} x2="0" y2="1">
          <stop stopColor={top} />
          <stop offset=".57" stopColor={middle} />
          <stop offset="1" stopColor={bottom} />
        </linearGradient>
      </defs>
      <path d="M0 0h100v100H0Z" fill={`url(#${id}-sky)`} />
      <Painting pattern={`${id}-paper`} />
    </>
  )
}
