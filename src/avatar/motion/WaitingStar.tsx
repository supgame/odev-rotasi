import './waiting.css'

export function WaitingStar() {
  return (
    <svg
      className="av-placeholder av-waiting-star"
      viewBox="0 0 100 100"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="50" cy="50" r="48.5" fill="#302237" stroke="#fff3c6" strokeWidth="3" />
      <path
        d="M34 81 Q50 92 66 81"
        fill="none"
        stroke="#d8ad66"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeDasharray="0 8"
      />
      <g className="av-waiting-star__face">
        <path
          d="M50 14 L59 35 L81 39 L65 54 L68 75 L50 65 L32 75 L35 54 L19 39 L41 35 Z"
          fill="#ffd66c"
          stroke="#fff0ad"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <circle cx="42" cy="45" r="3.5" fill="#47252b" />
        <circle cx="58" cy="45" r="3.5" fill="#47252b" />
        <path d="M43 54 Q50 61 57 54" fill="none" stroke="#47252b" strokeWidth="4" strokeLinecap="round" />
      </g>
    </svg>
  )
}
