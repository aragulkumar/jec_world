/** The five times of day a visitor can choose, and what the sky and the lamps do then. */
import type { Lighting } from '../../contracts'
import { bearing, sunDirection, type Direction } from './solar'

export interface Moment {
  /** local solar time; null when the moon gives the light */
  hour: number | null
  /** towards the sun or the moon */
  way: Direction
  /** how much light the haze holds back straight overhead (optical depth) */
  haze: number
  /** brightness of a white sheet on open ground in the finished picture, before the film curve */
  bright: number
  /** how far the eye gets used to the colour of the light: 1 makes a grey card grey */
  adapted: number
  /** how the eye bends the colours after that */
  tint?: [number, number, number]
  /**
   * How much brighter than worked out the sky itself is shown: by day thin haze high up adds to it; with a
   * low sun it would drown everything, and is held back as by a graduated filter on a camera.
   */
  veil?: number
  /** how far the eye opens to the dark: lifts the deepest shades, which the film curve would leave black */
  opened?: number
  /** share of the sky under cloud, 0 to 1 */
  clouds: number
  stars: number
  /** street lamps, 0 off to 1 full */
  lamps: number
  /** share of rooms with a lamp on, and how bright those are */
  rooms: [share: number, light: number]
  /** glow of the city on the horizon, as a share of the light of the sky */
  city: number
}

const byDay = { stars: 0, lamps: 0, rooms: [0, 0] as [number, number], city: 0 }
const sun = (hour: number) => ({ hour, way: sunDirection(hour) })

export const MOMENTS: Record<Lighting, Moment> = {
  day: { ...byDay, ...sun(9), veil: 1.32, haze: 0.27, bright: 1.42, adapted: 0.74, clouds: 0.34 },
  noon: { ...byDay, ...sun(13.2), veil: 1.4, haze: 0.24, bright: 1.56, adapted: 0.86, clouds: 0.44 },
  golden: { ...byDay, ...sun(17), veil: 0.7, haze: 0.2, bright: 1.05, adapted: 0.24, clouds: 0.36 },
  dusk: { ...byDay, ...sun(17.55), veil: 0.8, haze: 0.12, bright: 0.6, opened: 0.015, adapted: 0.3, clouds: 0.42, lamps: 0.6, rooms: [0.34, 0.5] },
  night: {
    hour: null,
    way: bearing(128, 50),
    haze: 0.2,
    bright: 0.125,
    opened: 0.06,
    adapted: 0.9,
    // In the dark the eye sees moonlight as blue.
    tint: [0.7, 0.92, 1.45],
    clouds: 0.3,
    stars: 0.85,
    lamps: 1,
    rooms: [0.4, 0.85],
    city: 0.42,
  },
}

/** In the order in which they come round. */
export const TIMES = Object.keys(MOMENTS) as Lighting[]
