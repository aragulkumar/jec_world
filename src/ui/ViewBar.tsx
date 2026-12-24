import type { Lighting } from '../contracts'
import { Segmented } from './Segmented'

interface ViewBarProps {
  lighting: Lighting
  onLighting: (lighting: Lighting) => void
}

const LIGHTING = [
  ['day', 'Day'],
  ['dusk', 'Dusk'],
  ['night', 'Night'],
] as const

export function ViewBar({ lighting, onLighting }: ViewBarProps) {
  return (
    <div className="viewbar">
      <Segmented label="Time of day" value={lighting} options={LIGHTING} onChange={onLighting} testId="lighting" />
      <p className="viewbar__note">Scenery and lighting are illustrative</p>
    </div>
  )
}
