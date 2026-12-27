import { Glint, Motion, PaperPlane } from './Motifs'

// Boş arka planda da tişörtteki kâğıt uçakla oynanır. Katalog ürünü değildir.
export function Starter({ active, pulse, kite = false }: { active: boolean; pulse: number; kite?: boolean }) {
  return <div className="av-world" aria-hidden="true" data-active={active} data-world="paper">
    <svg className="av-world__art" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice">
      <g stroke="#fbf4cb" fill="#fff8df" opacity=".84">
        <path d="M-3 51Q-7 42 4 41Q5 34 14 37Q20 31 24 42Q35 44 32 50Z" />
        <path d="M73 75Q68 69 78 67Q79 58 87 63Q96 55 97 66Q106 65 106 74Z" />
        <path d="M16 16Q16 9 27 11Q28 4 35 8Q42 2 48 14Z"/>
      </g>
      {!kite && <>
        <path d="M72 69Q96 57 86 48C80 41 80 56 89 50Q97 42 82 29" fill="none" stroke="#bb6955" opacity=".68" strokeWidth=".64" strokeDasharray="1.4 2" />
        <Motion x={83.5} y={28.2} turn={-21} motion="orbit" duration={7} xTravel={-1.6} yTravel={-4.6} size={1.05}><PaperPlane /></Motion>
      </>}
      <Motion x={15} y={56} motion="twinkle" duration={5} phase={1.5}><Glint color="#e59247" /></Motion>
      <Motion x={20} y={23} motion="twinkle" duration={4.6} phase={3}><Glint color="#f09178" /></Motion>
      {pulse > 0 && !kite && <g key={pulse} className="av-starter-flight"><PaperPlane /></g>}
      {pulse > 0 && kite && <g key={pulse} className="av-world__reaction" style={{ animationName: 'world-reaction-draw' }}>
        <g transform="translate(12 37) scale(.84)"><Glint color="#eb8050" /></g>
        <g transform="translate(20 31) scale(.6)"><Glint color="#cb68a5" /></g>
        <g transform="translate(17 42) scale(.45)"><Glint color="#a264bc" /></g>
      </g>}
    </svg>
  </div>
}
