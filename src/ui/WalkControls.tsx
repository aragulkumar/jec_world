import { useEffect, useRef, useState, type PointerEvent, type RefObject } from 'react'
import type { WalkInput } from '../contracts'
import { keepSwipes } from './keepSwipes'

interface WalkControlsProps {
  input: RefObject<WalkInput>
  onExit: () => void
}

/** Knob travel in CSS pixels for full speed. */
const TRAVEL_PX = 44

export function WalkControls({ input, onExit }: WalkControlsProps) {
  const [running, setRunning] = useState(false)
  const pointer = useRef<number | null>(null)
  const knob = useRef<HTMLSpanElement>(null)

  const move = (x: number, y: number) => {
    input.current.moveX = x
    input.current.moveY = y
    if (knob.current) knob.current.style.transform = `translate(${x * TRAVEL_PX}px, ${-y * TRAVEL_PX}px)`
  }

  const drag = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerId !== pointer.current) return
    const rect = event.currentTarget.getBoundingClientRect()
    const x = (event.clientX - rect.left - rect.width / 2) / TRAVEL_PX
    const y = (rect.top + rect.height / 2 - event.clientY) / TRAVEL_PX
    const length = Math.max(1, Math.hypot(x, y))
    move(x / length, y / length)
  }

  const release = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerId !== pointer.current) return
    pointer.current = null
    move(0, 0)
  }

  useEffect(() => {
    const walk = input.current
    const stop = () => {
      pointer.current = null
      move(0, 0)
    }
    window.addEventListener('blur', stop)
    return () => {
      window.removeEventListener('blur', stop)
      walk.moveX = 0
      walk.moveY = 0
      walk.run = false
    }
  }, [input])

  return (
    <div className="walk">
      <div
        ref={keepSwipes}
        className="joystick card"
        role="application"
        aria-label="Movement joystick"
        data-testid="joystick"
        onPointerDown={(event) => {
          if (pointer.current !== null) return
          event.preventDefault()
          pointer.current = event.pointerId
          event.currentTarget.setPointerCapture(event.pointerId)
          drag(event)
        }}
        onPointerMove={drag}
        onPointerUp={release}
        onPointerCancel={release}
        onLostPointerCapture={release}
        onContextMenu={(event) => event.preventDefault()}
      >
        <span ref={knob} className="joystick__knob" />
      </div>
      <div className="walk__buttons">
        <button
          type="button"
          className="button card walk__run"
          aria-pressed={running}
          onClick={() => {
            input.current.run = !running
            setRunning(!running)
          }}
          data-testid="walk-run"
        >
          Run
        </button>
        <button type="button" className="button card" onClick={onExit} data-testid="walk-exit">
          Exit walk
        </button>
      </div>
    </div>
  )
}
