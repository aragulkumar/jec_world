/** Where the clouds hang and how they are carried along. Plain numbers, so that they can be tested without a browser. */
import { WIND } from '../wind'

/** Flat bases and highest tops of fair-weather clouds near the coast, in metres above the ground. Estimated. */
export const LAYER = { base: 950, top: 2550 }
/** Height at which a picture of the sky is carried along: where most of what is seen of the clouds lies. */
export const PANORAMA_M = 1350
/** The clouds' shadow on the ground is worked out for a square of this size and repeats beyond it. */
export const SHADE_SPAN_M = 5600

/** Higher up the wind blows faster and has turned to the right, as it does north of the equator. */
const SPEED_M_S = 11
const TURNED = 0.45
export const DRIFT: readonly [x: number, z: number] = [Math.sin(WIND + TURNED) * SPEED_M_S, -Math.cos(WIND + TURNED) * SPEED_M_S]
/** Seconds after which the shapes have changed through and through. */
const CHANGE_S = 3600

/** How far the clouds have been carried and how much they have changed after some seconds of wind. */
export const carried = (seconds: number, start: readonly [number, number]): [x: number, z: number, change: number] => [
  start[0] + DRIFT[0] * seconds,
  start[1] + DRIFT[1] * seconds,
  seconds / CHANGE_S,
]
