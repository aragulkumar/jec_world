import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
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
    <button type="button" className="pill pill--out" aria-disabled={fast} onClick={onGetOut} data-testid="get-out">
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

/** Comes up when the pedals are pressed and the vehicle gets nowhere: wedged in, or lost behind something. */
export function RescuePill({ store, onRescue }: { store: Store<DriveStatus>; onRescue: () => void }) {
  const stuck = useSyncExternalStore(store.subscribe, () => store.get()?.stuck ?? false)
  if (!stuck) return null
  return (
    <button type="button" className="pill pill--above" onClick={onRescue} data-testid="back-to-road">
      <kbd>R</kbd>
      Stuck? Back to the road
    </button>
  )
}

/** Set once the visitor has driven: nobody needs to be told twice. */
let knowsHow = false
const MOVED_KMH = 6

/** Says how to pull away, until the vehicle has. */
export function StartTip({ store, touch }: { store: Store<DriveStatus>; touch: boolean }) {
  const moved = useSyncExternalStore(store.subscribe, () => Math.abs(store.get()?.speedKmh ?? 0) > MOVED_KMH)
  const [known, setKnown] = useState(knowsHow)
  useEffect(() => {
    if (!moved) return
    knowsHow = true
    setKnown(true)
  }, [moved])
  if (known) return null
  return (
    <p className="pill pill--above pill--tip" role="status" data-testid="start-tip">
      {touch ? (
        <span>
          <b>Hold Go</b> to drive
        </span>
      ) : (
        <span>
          Hold <kbd>W</kbd> or <kbd>↑</kbd> to drive
        </span>
      )}
    </p>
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
  ['S or Down', 'Brake, held on: reverse'],
  ['A D or Left Right', 'Steer'],
  ['Space', 'Handbrake'],
  ['G', 'Horn'],
  ['R', 'Back to the road'],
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
