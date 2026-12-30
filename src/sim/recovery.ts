/**
 * What to do when the graphics of the browser have crashed under the scene. The browser brings them back once. After
 * a second crash within minutes Chrome and Edge keep them from the page until the visitor reloads it, and after a third
 * from every site until all their windows are closed. So the scene starts again by itself only once.
 */
import type { Quality } from '../contracts'

/** How long a crash counts. */
export const REMEMBERED_MS = 10 * 60_000
/** High detail that crashes this soon is taken for more than the device can do. */
export const EARLY_MS = 60_000

export type Step = 'again' | 'lighter' | 'stop'

/** The crashes that still count, from what was remembered: anything can stand in a browser's storage. */
export const recentLosses = (remembered: unknown, now: number): number[] =>
  Array.isArray(remembered) ? remembered.filter((at): at is number => typeof at === 'number' && at <= now && now - at < REMEMBERED_MS) : []

/** `earlier` crashes still count, and this detail level had been on the screen for `shownMs`. */
export function afterLoss(earlier: number, quality: Quality, shownMs: number): Step {
  if (earlier > 0) return 'stop'
  return quality === 'high' && shownMs < EARLY_MS ? 'lighter' : 'again'
}
