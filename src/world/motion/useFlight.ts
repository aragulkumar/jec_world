/** Flies the camera along the plans of src/sim/flight.ts and hands it back at the first touch. */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from 'react'
import { useThree } from '@react-three/fiber'
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import type { FlightRequest } from '../../contracts'
import type { BuildingView } from '../../data/campus'
import { landmarks } from '../../data/landmarks'
import { flightCaption } from '../../ui/flightCaption'
import { planFlight, tourShots, type FlightPlan, type Pose } from '../../sim/flight'
import { applyRise } from './rise'

/** A slow frame advances a flight by at most this, so the path is never skipped. */
const MAX_STEP_S = 0.2
const INPUT_EVENTS = ['pointerdown', 'wheel', 'keydown'] as const

interface Run {
  plan: FlightPlan
  time: number
  last: number | null
  /** the rise last applied to the scene */
  rise: number
  /** the visitor has the camera back; an opening still finishes rising */
  released: boolean
}

interface FlightOptions {
  flight: FlightRequest | null | undefined
  onFlightEnd: (() => void) | undefined
  /** wait at the beginning */
  held: boolean
  /** walk and drive own the camera */
  walking: boolean
  buildings: BuildingView[]
  controls: RefObject<OrbitControls | null>
  overview: () => Pose
}

/** Returns the step to call from the camera's frame loop; it is true while the flight owns the camera. */
export function useFlight({ flight, onFlightEnd, held, walking, buildings, controls, overview }: FlightOptions) {
  const camera = useThree((state) => state.camera)
  const size = useThree((state) => state.size)
  const scene = useThree((state) => state.scene)
  const invalidate = useThree((state) => state.invalidate)
  const shots = useMemo(() => tourShots(landmarks, buildings), [buildings])
  const runRef = useRef<Run | null>(null)
  const onEnd = useRef(onFlightEnd)
  onEnd.current = onFlightEnd

  const release = useCallback(() => {
    const run = runRef.current
    if (!run || run.released) return
    run.released = true
    flightCaption.set(null)
    onEnd.current?.()
    invalidate()
  }, [invalidate])

  // A layout effect, so that the very first frame of the opening already shows the flat plan.
  useLayoutEffect(() => {
    if (!flight || walking) return
    const home = overview()
    const from: Pose = {
      position: camera.position.toArray(),
      target: controls.current?.target.toArray() ?? home.target,
    }
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    runRef.current = {
      plan: planFlight(flight.kind, { from, overview: home, shots, reducedMotion, aspect: size.width / Math.max(size.height, 1) }),
      time: 0,
      last: null,
      rise: -1,
      released: false,
    }
    const takeOver = (event: Event) => {
      // Moving the focus is not a wish for the camera.
      if (event instanceof KeyboardEvent && (event.key === 'Tab' || event.key === 'Shift')) return
      // The button that starts and stops the tour handles its own press; other keys count even while it has focus.
      const presses = !(event instanceof KeyboardEvent) || event.key === 'Enter' || event.key === ' '
      if (presses && event.target instanceof Element && event.target.closest('[data-flight-control]')) return
      release()
    }
    INPUT_EVENTS.forEach((name) => window.addEventListener(name, takeOver, { capture: true, passive: true }))
    invalidate()
    return () => {
      INPUT_EVENTS.forEach((name) => window.removeEventListener(name, takeOver, { capture: true }))
      // Stopped from outside: by the button, or by walking or driving.
      if (runRef.current) runRef.current.released = true
      flightCaption.set(null)
      invalidate()
    }
    // A new token is a new flight; the other values are read when it starts.
  }, [flight?.token, flight?.kind, walking])

  useEffect(() => {
    if (!held) invalidate()
  }, [held, invalidate])

  return () => {
    const run = runRef.current
    if (!run || !controls.current) return false
    const now = performance.now()
    run.time += run.last === null ? 0 : Math.min(MAX_STEP_S, (now - run.last) / 1000)
    run.last = held ? null : now
    const { pose, rise, caption } = run.plan.at(run.time)
    if (rise !== run.rise) {
      run.rise = rise
      applyRise(scene, rise)
    }
    const owns = !run.released
    if (owns) {
      if (caption !== flightCaption.get()) flightCaption.set(caption)
      camera.position.fromArray(pose.position)
      controls.current.target.fromArray(pose.target)
      camera.lookAt(controls.current.target)
    }
    if (run.time >= run.plan.durationS) {
      runRef.current = null
      flightCaption.set(null)
      if (owns) onEnd.current?.()
    } else if (run.released && rise >= 1) runRef.current = null
    if (!held) invalidate()
    return owns
  }
}
