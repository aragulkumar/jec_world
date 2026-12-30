import { useEffect, useRef, useState, useSyncExternalStore, type PointerEvent, type RefObject } from 'react'
import type { DriveInput, DriveStatus } from '../../contracts'
import { keepSwipes } from '../keepSwipes'
import type { Store } from '../walkStore'

interface PadButton {
  id: string
  label: string
  text: string
  className: string
}

interface PadProps {
  className?: string
  buttons: readonly PadButton[]
  /** `held` are the buttons under a finger, `x` how far that finger is from the middle: -1 at the left end, 1 at the right */
  onHold: (held: ReadonlySet<string>, x: number) => void
}

/** Buttons that act for as long as they are held, by finger, mouse, Enter or Space. A finger may slide from one to the next. */
function Pad({ className, buttons, onHold }: PadProps) {
  const root = useRef<HTMLDivElement>(null)
  /** which button each finger, or the keyboard, holds */
  const fingers = useRef(new Map<number | 'key', string>())
  const [held, setHeld] = useState<ReadonlySet<string>>(new Set())
  const callback = useRef(onHold)
  callback.current = onHold

  const tell = (x = 0) => {
    const now = new Set(fingers.current.values())
    setHeld((before) => (before.size === now.size && [...now].every((id) => before.has(id)) ? before : now))
    callback.current(now, x)
  }
  /** The button nearest to a finger: once down, it need not stay exactly on one. */
  const under = (event: PointerEvent) => {
    let best = 0
    let nearest = Infinity
    root.current?.querySelectorAll('button').forEach((button, index) => {
      const { left, right, top, bottom } = button.getBoundingClientRect()
      const off = Math.hypot(Math.max(left - event.clientX, 0, event.clientX - right), Math.max(top - event.clientY, 0, event.clientY - bottom))
      if (off < nearest) [best, nearest] = [index, off]
    })
    return buttons[best].id
  }
  const press = (event: PointerEvent) => {
    const { left, width } = (root.current as HTMLDivElement).getBoundingClientRect()
    fingers.current.set(event.pointerId, under(event))
    tell(Math.max(-1, Math.min(1, ((event.clientX - left) / width) * 2 - 1)))
  }
  const release = (finger: number | 'key') => {
    if (fingers.current.delete(finger)) tell()
  }

  useEffect(() => {
    const drop = () => {
      if (!fingers.current.size) return
      fingers.current.clear()
      tell()
    }
    const letSwipesGo = keepSwipes(root.current)
    window.addEventListener('blur', drop)
    return () => {
      letSwipesGo()
      window.removeEventListener('blur', drop)
    }
  }, [])

  return (
    <div
      ref={root}
      className={className}
      onPointerDown={(event) => {
        if (!(event.target as Element).closest('button')) return
        event.preventDefault()
        event.currentTarget.setPointerCapture(event.pointerId)
        press(event)
      }}
      onPointerMove={(event) => fingers.current.has(event.pointerId) && press(event)}
      onPointerUp={(event) => release(event.pointerId)}
      onPointerCancel={(event) => release(event.pointerId)}
      onLostPointerCapture={(event) => release(event.pointerId)}
      onContextMenu={(event) => event.preventDefault()}
    >
      {buttons.map(({ id, label, text, className: kind }) => (
        <button
          key={id}
          type="button"
          className={`hold ${kind}`}
          aria-label={label}
          data-held={held.has(id) || undefined}
          data-testid={id}
          onKeyDown={(event) => {
            if (event.key !== 'Enter' && event.key !== ' ') return
            fingers.current.set('key', id)
            tell()
          }}
          onKeyUp={(event) => (event.key === 'Enter' || event.key === ' ') && release('key')}
          onBlur={() => release('key')}
        >
          {text}
        </button>
      ))}
    </div>
  )
}

const ARROWS: readonly PadButton[] = [
  { id: 'drive-left', label: 'Steer left', text: '◀\uFE0E', className: 'hold--pad' },
  { id: 'drive-right', label: 'Steer right', text: '▶\uFE0E', className: 'hold--pad' },
]
const HORN: readonly PadButton[] = [{ id: 'drive-horn', label: 'Horn', text: 'Horn', className: 'hold--small' }]
const HANDBRAKE: readonly PadButton[] = [{ id: 'drive-handbrake', label: 'Handbrake', text: 'Hand brake', className: 'hold--small' }]
const GO: PadButton = { id: 'drive-accelerate', label: 'Accelerate', text: 'Go', className: 'hold--pad hold--go' }
const PEDALS = {
  brake: [{ id: 'drive-brake', label: 'Brake or reverse', text: 'Brake', className: 'hold--pad' }, GO],
  reverse: [{ id: 'drive-brake', label: 'Brake or reverse', text: 'Reverse', className: 'hold--pad' }, GO],
} satisfies Record<string, readonly PadButton[]>

/** How far out on the arrows a finger turns the wheel all the way, as a share of the pad; and how much of the middle does nothing. */
const FULL_LOCK = 0.72
const MIDDLE = 0.06
/** km/h from which the left pedal brakes; below, it reverses */
const ROLLING_KMH = 1.5

/** Touch driving controls. The keyboard is read by the drive controller itself. */
export function DriveControls({ input, store }: { input: RefObject<DriveInput>; store: Store<DriveStatus> }) {
  const forwards = useSyncExternalStore(store.subscribe, () => (store.get()?.speedKmh ?? 0) > ROLLING_KMH)

  useEffect(() => {
    const drive = input.current
    return () => {
      drive.steer = 0
      drive.throttle = 0
      drive.tapped = 0
      drive.handbrake = false
      drive.horn = false
    }
  }, [input])

  return (
    <div className="drive-controls" data-testid="drive-touch">
      <Pad
        className="drive-controls__steer"
        buttons={ARROWS}
        onHold={(held, x) => {
          const side = Number(held.has('drive-right')) - Number(held.has('drive-left'))
          // The further out the finger, the sharper the turn; keys know only all or nothing.
          input.current.steer = x === 0 ? side : Math.abs(x) < MIDDLE ? 0 : Math.max(-1, Math.min(1, x / FULL_LOCK))
        }}
      />
      <div className="drive-controls__pedals">
        <Pad buttons={HORN} onHold={(held) => (input.current.horn = held.size > 0)} />
        <Pad buttons={HANDBRAKE} onHold={(held) => (input.current.handbrake = held.size > 0)} />
        <Pad
          className="drive-controls__pair"
          buttons={forwards ? PEDALS.brake : PEDALS.reverse}
          onHold={(held) => {
            const pedal = Number(held.has('drive-accelerate')) - Number(held.has('drive-brake'))
            input.current.throttle = pedal
            if (pedal) input.current.tapped = pedal
          }}
        />
      </div>
    </div>
  )
}
