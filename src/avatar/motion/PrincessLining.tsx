import { useId } from 'react'

// Yaka çizgisi özgün kartın 512 birimlik tuvalinde kalan altın uçları izler.
const neckline = 'M196 111C201 130 208 136 225 140C239 143 248 146 256 161C263 147 272 143 287 140C304 136 312 130 316 111'
const scrolls = 'M249 203C248 192 244 185 239 185C235 185 234 189 238 191M263 203C264 192 268 185 273 185C277 185 278 189 274 191M245 217C241 213 237 206 230 205C225 204 222 208 225 211M267 217C271 213 275 206 282 205C287 204 290 208 287 211'

export function PrincessLining({ color = '575757' }: { color?: string }) {
  const id = useId()
  const silk = `${id}-silk`
  const gold = `${id}-gold`
  const tint = (amount: number) => `color-mix(in srgb, #${color} ${amount}%, black)`

  return <svg aria-hidden="true" viewBox="0 0 512 512" width="100%" height="100%"
    style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
    <defs>
      <linearGradient id={silk} x1="0" y1="117" x2="0" y2="220" gradientUnits="userSpaceOnUse">
        <stop stopColor={tint(97)} />
        <stop offset=".44" stopColor={tint(65)} />
        <stop offset=".72" stopColor={tint(76)} />
        <stop offset="1" stopColor={tint(91)} />
      </linearGradient>
      <linearGradient id={gold} x1="0" y1="135" x2="0" y2="220" gradientUnits="userSpaceOnUse">
        <stop stopColor="#f6d981" />
        <stop offset=".42" stopColor="#c29345" />
        <stop offset=".64" stopColor="#f4d486" />
        <stop offset="1" stopColor="#c6974c" />
      </linearGradient>
    </defs>
    <path fill={`url(#${silk})`}
      d={`${neckline}L325 140 298 221H214L187 140Z`} />
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d={neckline} stroke="#936025" strokeWidth="4.4" />
      <path d={neckline} stroke={`url(#${gold})`} strokeWidth="2.5" />
      <path d="M256 161C254 172 258 176 256 184" stroke="#a66f2b" strokeWidth="4.8" />
      <path d="M256 161C254 172 258 176 256 184" stroke={`url(#${gold})`} strokeWidth="2.9" />
      <path d={scrolls} stroke="#8e572b" strokeWidth="4.5" />
      <path d={scrolls} stroke={`url(#${gold})`} strokeWidth="2.7" />
      <path d="M256 184C261 195 272 204 271 215C270 225 262 231 256 233C250 231 242 225 241 215C240 204 251 195 256 184Z"
        stroke={`url(#${gold})`} strokeWidth="4" />
    </g>
  </svg>
}
