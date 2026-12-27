import { worlds, type WorldId } from '../worlds/Effects'
import './controls.css'

export function SurpriseButton({ background, onPlay }: { background?: string; onPlay: () => void }) {
  const key = background?.startsWith('bg_') ? background.slice(3) : ''
  const action = Object.hasOwn(worlds, key) ? worlds[key as WorldId].reaction.label : 'Gökyüzünü süsle'
  return <div className="av-surprise">
    <button type="button" className="av-spark" onClick={onPlay}>
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <path d="m11 3 2.5 6.5L20 12l-6.5 2.5L11 21l-2.5-6.5L2 12l6.5-2.5Z" fill="#fff6b7"/>
        <path d="M20 2v5m-2.5-2.5h5M20 17v4m-2-2h4" fill="none"/>
      </svg>{action}
    </button>
  </div>
}
