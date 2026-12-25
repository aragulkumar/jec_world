import { useEffect, useRef, useState } from 'react'
import type { VehicleKind } from '../../contracts'
import { VEHICLES, vehicleName } from './vehicles'

interface VehiclePickerProps {
  /** text of the button that opens the list */
  label: string
  title: string
  className: string
  testId: string
  onPick: (kind: VehicleKind) => void
}

export function VehiclePicker({ label, title, className, testId, onPick }: VehiclePickerProps) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const toggle = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    root.current?.querySelector<HTMLButtonElement>('.picker__list button')?.focus({ preventScroll: true })
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false)
    }
    window.addEventListener('pointerdown', outside, true)
    return () => window.removeEventListener('pointerdown', outside, true)
  }, [open])

  return (
    <div
      className="picker"
      ref={root}
      onKeyDown={(event) => {
        if (!open || event.key !== 'Escape') return
        // Handled here, so Escape does not also leave the current mode.
        event.preventDefault()
        setOpen(false)
        toggle.current?.focus()
      }}
    >
      <button
        type="button"
        ref={toggle}
        className={className}
        aria-expanded={open}
        aria-label={title}
        title={title}
        onClick={() => setOpen((value) => !value)}
        data-testid={testId}
      >
        {label}
      </button>
      {open && (
        <ul className="picker__list card" aria-label="Vehicles">
          {VEHICLES.map((kind) => (
            <li key={kind}>
              <button
                type="button"
                onClick={() => {
                  setOpen(false)
                  onPick(kind)
                }}
                data-testid={`vehicle-${kind}`}
              >
                {vehicleName(kind)}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
