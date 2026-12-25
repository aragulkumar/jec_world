import { useSyncExternalStore } from 'react'
import type { WalkStatus } from '../contracts'
import type { BuildingView } from '../data/campus'
import { CloseIcon } from './icons'
import { displayName } from './names'
import type { Store } from './walkStore'

interface WalkReadoutProps {
  building: BuildingView
  /** walker or vehicle position */
  store: Pick<Store<Pick<WalkStatus, 'position' | 'heading'>>, 'get' | 'subscribe'>
  onDetails: (trigger: HTMLElement) => void
  onClear: () => void
}

const DIRECTIONS = ['ahead', 'ahead right', 'to the right', 'behind right', 'behind', 'behind left', 'to the left', 'ahead left']

export function WalkReadout({ building, store, onDetails, onClear }: WalkReadoutProps) {
  const status = useSyncExternalStore(store.subscribe, store.get)
  let distance: number | null = null
  let turn = 0
  if (status) {
    const dx = building.geometry.anchor[0] - status.position[0]
    const dz = building.geometry.anchor[1] - status.position[1]
    distance = Math.round(Math.hypot(dx, dz))
    // 0 faces grid north (-Z), positive turns east.
    turn = Math.atan2(dx, -dz) - status.heading
    turn = Math.atan2(Math.sin(turn), Math.cos(turn))
  }
  const direction = DIRECTIONS[(Math.round(turn / (Math.PI / 4)) + 8) % 8]

  return (
    <aside className="readout card" aria-label="Selected building" data-testid="walk-readout">
      <svg className="readout__arrow" viewBox="0 0 24 24" width="28" height="28" aria-hidden="true" style={{ transform: `rotate(${turn}rad)` }}>
        <path d="M12 3 19 20l-7-4-7 4Z" fill="currentColor" />
      </svg>
      <div className="readout__copy">
        <p className="readout__name">
          {displayName(building)}
        </p>
        <p className="readout__distance" data-testid="walk-distance">
          {distance === null ? 'Finding your position…' : `${distance} m ${direction}, straight line`}
        </p>
      </div>
      <button type="button" className="readout__button" onClick={(event) => onDetails(event.currentTarget)} data-testid="walk-details">
        Details
      </button>
      <button type="button" className="icon-button" onClick={onClear} aria-label="Clear destination" data-testid="walk-clear">
        <CloseIcon />
      </button>
    </aside>
  )
}
