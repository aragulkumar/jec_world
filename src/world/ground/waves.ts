/** The wind on open water, in plain numbers, so that it can be tested without a browser. */
import { WIND } from '../wind'

export const GRAVITY = 9.81
/** Lengths of the waves on a pond that the wind has only some hundred metres to work on. */
const LONGEST_M = 1.7
const SHORTEST_M = 0.14
/** How far trains run off the wind to either side, in radians. */
const SPREAD = 0.95
/** Mean square slope of all the ripples together in an ordinary breeze on sheltered water. Estimated. */
export const SLOPES = 0.0036

/** By how much the coming and going of groups adds to the mean square slope. */
const GROUPED = 1.32

export interface Train {
  /** radians to a metre, eastwards and southwards */
  k: [number, number]
  /** radians to a second */
  pace: number
  /** greatest slope */
  steep: number
}

/** Trains of waves from the longest to the shortest. Waves of one length can only run at one speed on deep water. */
export const trains = (count: number): Train[] =>
  Array.from({ length: count }, (_, i) => {
    const long = LONGEST_M * (SHORTEST_M / LONGEST_M) ** (i / (count - 1))
    const heading = WIND + SPREAD * Math.sin(1 + i * 2.4)
    const k = (2 * Math.PI) / long
    return { k: [Math.sin(heading) * k, -Math.cos(heading) * k], pace: Math.sqrt(GRAVITY * k), steep: Math.sqrt((2 * SLOPES) / count / GROUPED) }
  })

/** Gusts pass over the water with the wind, in metres to a second eastwards and southwards. */
const GUST_M_S = 2.3
export const GUSTS = { way: [Math.sin(WIND) * GUST_M_S, -Math.cos(WIND) * GUST_M_S] as [number, number] }
