import { useCallback, useEffect, useRef, useState } from 'react'
import type { Quality } from '../contracts'
import { afterLoss, recentLosses, type Step } from '../sim/recovery'

const STORAGE_KEY = 'jec-world.graphics-crashes'
/** Graphics that are not back by then will not come back. */
const PATIENCE_MS = 15_000
/** Phones and sleeping laptops drop the graphics of a page nobody looks at. That says nothing about the page. */
const UNSEEN_MS = 3_000

/** Kept here too, for browsers that store nothing. */
let losses: number[] = []
try {
  losses = recentLosses(JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '[]'), Date.now())
} catch {
  // Nothing readable is stored.
}

/** The graphics crashed in the last minutes, maybe before a reload: better to begin with low detail. */
export const crashedLately = () => recentLosses(losses, Date.now()).length > 0

function remember(now: number) {
  losses = [...recentLosses(losses, now), now]
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(losses))
  } catch {
    // Then it counts until the page is left.
  }
}

/** Pictures are being shown, or why there are none: not yet, or the graphics crashed and this is what is done about it. */
export type SceneState = 'loading' | 'shown' | Step

/** Brings the scene back after its graphics context was lost, or leaves it when that would only crash again. */
export function useRecovery(quality: Quality, lighten: () => void) {
  const [state, setState] = useState<SceneState>('loading')
  const detail = useRef(quality)
  /** since when this detail level is on the screen */
  const since = useRef(Infinity)
  /** since when somebody looks at the page: the future while nobody does */
  const seenSince = useRef(document.hidden ? Infinity : -Infinity)
  const step = useRef<Step>('again')
  const timer = useRef(0)

  useEffect(() => {
    detail.current = quality
    since.current = state === 'shown' ? performance.now() : Infinity
  }, [quality, state])

  useEffect(() => {
    const look = () => {
      seenSince.current = document.hidden ? Infinity : performance.now()
    }
    document.addEventListener('visibilitychange', look)
    return () => {
      document.removeEventListener('visibilitychange', look)
      window.clearTimeout(timer.current)
    }
  }, [])

  const onPicture = useCallback(() => setState('shown'), [])

  const onLost = useCallback(() => {
    const unseen = performance.now() - seenSince.current < UNSEEN_MS
    const now = Date.now()
    step.current = unseen ? 'again' : afterLoss(recentLosses(losses, now).length, detail.current, performance.now() - since.current)
    if (!unseen) remember(now)
    setState(step.current)
    const giveUp = () => {
      // Browsers return graphics only to a page that is looked at, and hold its timers back until then too.
      if (performance.now() - seenSince.current < PATIENCE_MS) timer.current = window.setTimeout(giveUp, PATIENCE_MS)
      else setState('stop')
    }
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(giveUp, PATIENCE_MS)
  }, [])

  /** The context is there again, empty. */
  const onBack = useCallback(() => {
    window.clearTimeout(timer.current)
    if (step.current === 'lighter') lighten()
  }, [lighten])

  return { state, onPicture, onLost, onBack }
}
