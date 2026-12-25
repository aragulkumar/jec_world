import { useEffect, useRef, useState, type RefObject } from 'react'
import type { DriveInput, DriveStatus, Lighting, ViewMode, WalkStatus } from '../contracts'
import { createSoundEngine } from './sound'

const STORAGE_KEY = 'jec-world.sound'

const remembered = () => {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === 'on'
  } catch {
    return false
  }
}

interface Source<T> {
  get: () => T | null
}

interface SoundScene {
  mode: ViewMode
  lighting: Lighting
  walk: Source<WalkStatus>
  drive: Source<DriveStatus>
  driveInput: RefObject<DriveInput>
}

/** Off until the visitor turns it on; a remembered "on" still waits for a first tap or key, as browsers require. */
export function useSound(scene: SoundScene): [boolean, () => void] {
  const [enabled, setEnabled] = useState(remembered)
  const [unlocked, setUnlocked] = useState(false)
  const latest = useRef(scene)
  latest.current = scene

  useEffect(() => {
    if (unlocked) return
    const unlock = () => setUnlocked(true)
    const events = ['pointerup', 'keydown'] as const
    events.forEach((name) => window.addEventListener(name, unlock, { capture: true }))
    return () => events.forEach((name) => window.removeEventListener(name, unlock, { capture: true }))
  }, [unlocked])

  useEffect(() => {
    if (!enabled || !unlocked || typeof AudioContext === 'undefined') return
    const engine = createSoundEngine()
    let last: { x: number; z: number; time: number; status: WalkStatus } | null = null
    let pace = 0
    let lastStep = 0
    let nextCall = performance.now() + 2000

    const tick = () => {
      if (document.hidden) return
      const now = performance.now()
      const { mode, lighting, walk, drive, driveInput } = latest.current

      const vehicle = mode === 'drive' ? drive.get() : null
      engine.vehicle(vehicle?.kind ?? null, vehicle?.speedKmh, vehicle?.load)
      engine.horn(vehicle && (vehicle.horn || driveInput.current.horn) ? vehicle.kind : null)

      const status = mode === 'walk' ? walk.get() : null
      if (!status) last = null
      else if (status !== last?.status) {
        const [x, z] = status.position
        if (last) pace = Math.hypot(x - last.x, z - last.z) / Math.max((now - last.time) / 1000, 0.05)
        last = { x, z, time: now, status }
      } else if (now - last.time > 500) pace = 0
      const running = pace > 3.2
      if (status && pace > 0.5 && now - lastStep > (running ? 300 : 500)) {
        engine.footstep(running)
        lastStep = now
      }

      if (now > nextCall) {
        engine.wildlife(lighting)
        nextCall = now + (lighting === 'night' ? 1200 : 3000) + Math.random() * 4000
      }
    }
    const timer = window.setInterval(tick, 80)
    const visibility = () => (document.hidden ? engine.suspend() : engine.resume())
    document.addEventListener('visibilitychange', visibility)
    visibility()

    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', visibility)
      engine.close()
    }
  }, [enabled, unlocked])

  const toggle = () => {
    const next = !enabled
    try {
      window.localStorage.setItem(STORAGE_KEY, next ? 'on' : 'off')
    } catch {
      // Private windows may refuse; the choice then lasts for this visit.
    }
    setEnabled(next)
    setUnlocked(true)
  }

  return [enabled, toggle]
}
