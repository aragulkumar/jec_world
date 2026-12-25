import { useEffect, useRef, useSyncExternalStore } from 'react'
import type { DriveStatus, NearVehicle } from '../../contracts'
import { CloseIcon } from '../icons'
import type { Store } from '../walkStore'
import { vehicleName } from './vehicles'

/** Getting out is only allowed about at a standstill. */
export const EXIT_SPEED_KMH = 5

export function SpeedReadout({ store }: { store: Store<DriveStatus> }) {
  const status = useSyncExternalStore(store.subscribe, store.get)
  return (
    <div className="speed" data-testid="speed">
      <span className="speed__value">{Math.round(Math.abs(status?.speedKmh ?? 0))}</span>
      <span className="speed__unit">km/h{(status?.speedKmh ?? 0) < -0.5 ? ' · reverse' : ''}</span>
    </div>
  )
}

export function GetOutPill({ store, onGetOut }: { store: Store<DriveStatus>; onGetOut: () => void }) {
  // Subscribing to the flag alone avoids redrawing on every speed change.
  const fast = useSyncExternalStore(store.subscribe, () => Math.abs(store.get()?.speedKmh ?? 0) > EXIT_SPEED_KMH)
  return (
    <button type="button" className="pill" aria-disabled={fast} onClick={onGetOut} data-testid="get-out">
      <kbd>E</kbd>
      {fast ? 'Slow down to get out' : 'Get out'}
    </button>
  )
}

export function GetInPill({ near, onGetIn }: { near: NearVehicle; onGetIn: () => void }) {
  return (
    <button type="button" className="pill" onClick={onGetIn} data-testid="get-in">
      <kbd>E</kbd>
      Get in {vehicleName(near.kind).toLowerCase()}
    </button>
  )
}

export function KeyHints({ onShowAll }: { onShowAll: () => void }) {
  return (
    <div className="keys" data-testid="drive-hints">
      <span>
        <kbd>W</kbd>
        <kbd>A</kbd>
        <kbd>S</kbd>
        <kbd>D</kbd>Drive
      </span>
      <span>
        <kbd>Space</kbd>Handbrake
      </span>
      <span>
        <kbd>G</kbd>Horn
      </span>
      <span>Drag to look</span>
      <button type="button" onClick={onShowAll} data-testid="drive-help">
        <kbd>H</kbd>All controls
      </button>
    </div>
  )
}

const CONTROLS = [
  ['W or Up', 'Accelerate'],
  ['S or Down', 'Brake, then reverse'],
  ['A D or Left Right', 'Steer'],
  ['Space', 'Handbrake'],
  ['G', 'Horn'],
  ['E', 'Get in or out'],
  ['M', 'Map'],
  ['Drag', 'Look around'],
  ['Esc', 'Leave'],
] as const

export function ControlsDialog({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal()
  }, [])
  return (
    <dialog
      ref={dialog}
      className="sheet-dialog"
      aria-labelledby="controls-title"
      data-testid="drive-controls"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
      onKeyDown={(event) => {
        if (event.key.toLowerCase() === 'h') onClose()
      }}
    >
      <div className="sheet-dialog__card">
        <header className="panel__header">
          <h2 id="controls-title" className="panel__title">
            Driving controls
          </h2>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close controls">
            <CloseIcon />
          </button>
        </header>
        <dl className="controls-list">
          {CONTROLS.map(([keys, action]) => (
            <div key={keys}>
              <dt>{keys}</dt>
              <dd>{action}</dd>
            </div>
          ))}
        </dl>
      </div>
    </dialog>
  )
}
