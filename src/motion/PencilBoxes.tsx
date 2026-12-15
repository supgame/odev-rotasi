const colors = [
  '#e65b55', '#f18b43', '#f2c64a', '#9bbf51', '#48a77a',
  '#35a9b2', '#4c8bd5', '#686ac7', '#a46abc', '#dc72a3',
  '#a86f49', '#70859b', '#df9578',
]

function Pencil({ x, y, color, index }: { x: number; y: number; color: string; index: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <g className="pencil-arrive" style={{ animationDelay: `${index * 0.035}s` }}>
        <path d="M0 12 L3.7 0 L7.4 12 V76 H0Z" fill="#eac596" stroke="#71533f" strokeWidth=".65" strokeLinejoin="round" />
        <path d="M2.1 5.2 L3.7 0 L5.3 5.2Z" fill={color} />
        <path d="M0 12 L2.4 10 L5 13 L7.4 11 V76 H0Z" fill={color} />
        <path d="M1.1 15 V73" stroke="#fff" opacity=".37" strokeWidth="1.15" />
        <path d="M6.5 15 V73" stroke="#392c43" opacity=".22" strokeWidth=".85" />
      </g>
    </g>
  )
}

function Box({ x, phase, boxIndex }: { x: number; phase: number; boxIndex: number }) {
  const positions = Array.from({ length: 13 }, (_, i) => i < 10 ? 9 + i * 9 : 108 + (i - 10) * 11)
  return (
    <g transform={`translate(${x} 0)`}>
      <ellipse cx="76" cy="170" rx="75" ry="6" fill="#b88e72" opacity=".21" />
      <path d="M3 83 L12 75 H144 L150 83 V155 L140 165 H3Z" fill="#507b82" stroke="#365963" strokeWidth="1.2" />
      {positions.map((px, i) => (
        <Pencil key={i} x={px} y={16 + [3, 0, 5, 2, 6][i % 5]} color={colors[i]} index={boxIndex * 13 + i} />
      ))}
      <path d="M3 87 Q38 94 76 89 Q111 85 141 87 L141 165 Q75 170 3 164Z" fill="#75b6ae" stroke="#365963" strokeWidth="1.25" />
      <path d="M141 87 L150 81 V156 L141 165Z" fill="#508e89" stroke="#365963" strokeWidth="1.15" />
      <path d="M7 94 Q65 103 137 93" fill="none" stroke="#d0e5ce" strokeWidth="2" />
      <path d="M10 151 Q55 158 133 151" fill="none" stroke="#528f88" strokeWidth="1.2" />
      <path d="M16 113 Q21 104 30 106 M115 106 Q124 106 130 114" fill="none" stroke="#cce5d3" strokeWidth="2" strokeLinecap="round" />
      <rect x="43" y="103" width="58" height="43" rx="9" fill="#fff0cb" stroke="#52716a" strokeWidth="1.2" />
      <text x="72" y="132" textAnchor="middle" fontFamily="Georgia, serif" fontWeight="bold" fontSize="27" fill="#394f58">13</text>
      <path d="M23 124 l4 -6 4 6 -4 6Z M113 124 l4 -6 4 6 -4 6Z" fill="#f3d17d" />
      {phase >= 1 && (
        <g fill="none" stroke="#55746d" strokeWidth="1.5" strokeLinecap="round">
          <path d="M9 11 V7 H97 V11 M108 11 V7 H138 V11" />
        </g>
      )}
    </g>
  )
}

export function PencilBoxes({ phase }: { phase: number }) {
  return (
    <svg viewBox="0 0 360 185" width="100%" aria-hidden="true">
      <style>{`
        .pencil-arrive { animation: pencil-rise .48s cubic-bezier(.2,.7,.3,1) both; }
        @keyframes pencil-rise { from { transform: translateY(7px); opacity: .72; } to { transform: translateY(0); opacity: 1; } }
        @media (prefers-reduced-motion: reduce) { .pencil-arrive { animation: none; } }
      `}</style>
      <rect width="360" height="185" rx="12" fill="#fff3d9" />
      <path d="M0 149 Q93 141 179 149 T360 146 V173 Q360 185 348 185 H12 Q0 185 0 173Z" fill="#efd3ad" />
      <path d="M13 176 Q87 172 154 177 M206 178 Q278 173 343 176" fill="none" stroke="#d6b58d" strokeWidth="1" strokeLinecap="round" />
      <Box x={18} phase={phase} boxIndex={0} />
      <Box x={192} phase={phase} boxIndex={1} />
    </svg>
  )
}
