import { useEffect, useRef, useState, type RefObject } from 'react'
import type { DriveInput } from '../../contracts'

/** A button that acts for as long as it is held, by finger, mouse, Enter or Space. */
function Hold({ label, text, testId, className, onHold }: { label: string; text: string; testId: string; className: string; onHold: (held: boolean) => void }) {
  const [held, setHeld] = useState(false)
  const pointer = useRef<number | null>(null)
  const set = (next: boolean) => {
    setHeld(next)
    onHold(next)
  }
  const release = (id: number) => {
    if (pointer.current !== id) return
    pointer.current = null
    set(false)
  }

  useEffect(() => {
    if (!held) return
    const drop = () => {
      pointer.current = null
      set(false)
    }
    window.addEventListener('blur', drop)
    return () => window.removeEventListener('blur', drop)
  })

  return (
    <button
      type="button"
      className={`hold ${className}`}
      aria-label={label}
      data-held={held || undefined}
      data-testid={testId}
      onPointerDown={(event) => {
        if (pointer.current !== null) return
        event.preventDefault()
        pointer.current = event.pointerId
        event.currentTarget.setPointerCapture(event.pointerId)
        set(true)
      }}
      onPointerUp={(event) => release(event.pointerId)}
      onPointerCancel={(event) => release(event.pointerId)}
      onLostPointerCapture={(event) => release(event.pointerId)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') set(true)
      }}
      onKeyUp={(event) => {
        if (event.key === 'Enter' || event.key === ' ') set(false)
      }}
      onContextMenu={(event) => event.preventDefault()}
    >
      {text}
    </button>
  )
}

/** Touch driving controls. The keyboard is read by the drive controller itself. */
export function DriveControls({ input }: { input: RefObject<DriveInput> }) {
  const held = useRef({ left: false, right: false, go: false, back: false })
  const apply = (key: keyof typeof held.current, value: boolean) => {
    held.current[key] = value
    const { left, right, go, back } = held.current
    input.current.steer = Number(right) - Number(left)
    input.current.throttle = Number(go) - Number(back)
  }

  useEffect(() => {
    const drive = input.current
    return () => {
      drive.steer = 0
      drive.throttle = 0
      drive.handbrake = false
      drive.horn = false
    }
  }, [input])

  return (
    <div className="drive-controls" data-testid="drive-touch">
      <div className="drive-controls__steer">
        <Hold className="hold--pad" label="Steer left" text="◀" testId="drive-left" onHold={(value) => apply('left', value)} />
        <Hold className="hold--pad" label="Steer right" text="▶" testId="drive-right" onHold={(value) => apply('right', value)} />
      </div>
      <div className="drive-controls__pedals">
        <Hold className="hold--small" label="Horn" text="Horn" testId="drive-horn" onHold={(value) => (input.current.horn = value)} />
        <Hold className="hold--small" label="Handbrake" text="Hand brake" testId="drive-handbrake" onHold={(value) => (input.current.handbrake = value)} />
        <Hold className="hold--pad" label="Brake or reverse" text="Brake" testId="drive-brake" onHold={(value) => apply('back', value)} />
        <Hold className="hold--pad hold--go" label="Accelerate" text="Go" testId="drive-accelerate" onHold={(value) => apply('go', value)} />
      </div>
    </div>
  )
}
