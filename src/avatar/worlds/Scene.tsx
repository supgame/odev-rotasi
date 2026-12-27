import type { CSSProperties } from 'react'
import { Backdrop } from './Backdrops'
import { worlds } from './Effects'
import type { World, WorldId } from './Effects'
import { Placed } from './Motifs'
import './scene.css'

const ASSET_BASE = (import.meta.env?.BASE_URL ?? '/') + 'av/worlds/'

interface SceneProps {
  id?: string
  active: boolean
  pulse?: number
}

export function Scene({ id, active, pulse = 0 }: SceneProps) {
  if (!id?.startsWith('bg_')) return null
  const name = id.slice(3)
  if (!Object.hasOwn(worlds, name)) return null

  const { image, ambient, reaction }: World = worlds[name as WorldId]
  const reactionStyle = {
    '--world-reaction': `world-reaction-${reaction.motion}`,
    '--world-x': `${reaction.xTravel ?? 0}px`,
    '--world-y': `${reaction.yTravel ?? 0}px`,
  } as CSSProperties

  return (
    <div className="av-world" data-world={name} data-active={active} aria-hidden="true">
      {image && (
        <img className="av-world__image" src={`${ASSET_BASE}${name}.webp`} alt=""
          loading="lazy" decoding="async" fetchPriority="low" draggable={false} />
      )}
      <svg className="av-world__art" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" focusable="false">
        {!image && <Backdrop world={name} />}
        {ambient}
        {pulse > 0 && (
          <Placed key={`${name}:${pulse}`} x={reaction.x} y={reaction.y}>
            <g className="av-world__reaction" style={reactionStyle}>{reaction.art}</g>
          </Placed>
        )}
      </svg>
    </div>
  )
}
