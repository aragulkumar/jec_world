import type { Lighting, ViewMode } from '../contracts'
import { Segmented } from './Segmented'

interface ViewBarProps {
  mode: ViewMode
  onMode: (mode: ViewMode) => void
  lighting: Lighting
  onLighting: (lighting: Lighting) => void
}

const MODES = [
  ['orbit', 'Explore'],
  ['walk', 'Walk'],
] as const

const LIGHTING = [
  ['day', 'Day'],
  ['dusk', 'Dusk'],
  ['night', 'Night'],
] as const

export function ViewBar({ mode, onMode, lighting, onLighting }: ViewBarProps) {
  return (
    <div className="viewbar">
      <div className="viewbar__row">
        <Segmented label="View mode" value={mode} options={MODES} onChange={onMode} testId="mode" />
        <Segmented label="Time of day" value={lighting} options={LIGHTING} onChange={onLighting} testId="lighting" />
      </div>
      <p className="viewbar__note">Scenery and lighting are illustrative</p>
    </div>
  )
}
