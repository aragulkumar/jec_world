/**
 * A flock of pigeons over the plaza, as a pure function of time: they peck on the ground beside the
 * dome, take off, circle the plaza and come back down. Illustrative, like the rest of the life.
 */
import type { LandmarkFile, LandmarkStructure } from '../contracts'
import { createRandom } from './random'

export interface BirdPose {
  x: number
  y: number
  z: number
  /** the way the bird faces, same convention as vehicles */
  heading: number
  /** positive puts the head down, to peck */
  pitch: number
  /** wing angle above level, radians */
  lift: number
  /** wings from folded along the back (0) to open (1) */
  spread: number
}

export interface Flock {
  count: number
  /** around everything the birds reach, for culling */
  centre: [number, number, number]
  radius: number
  /** where a bird is and how it holds itself; `out` is filled in and given back, so that a flock needs no new objects for every picture */
  pose: (index: number, seconds: number, out?: BirdPose) => BirdPose
}

/** Seconds: on the ground, then up, twice round the plaza and down again. */
export const CYCLE_S = 48
const TAKE_OFF_S = 18
const AIRBORNE_S = 22.4
const COME_DOWN_S = 40
const DOWN_S = 46
/** the clock starts with the flock in the air */
const START_S = 26
/** Two laps to a cycle, so the loop passes the roost when the birds leave it and when they return. */
const LAP_S = CYCLE_S / 2
/** body height of a bird standing on the plaza paving */
export const GROUND_Y = 0.27
/** the loop, along and across the plaza, about a point a little west of the obelisk */
const LOOP = { u: -10, alongM: 55, acrossM: 20, heightM: 15.5 }
/** where they settle: on the paving beside the dome, to its south */
const ROOST = { besideM: 13, radiusM: 5.5 }

const smooth = (value: number) => {
  const t = Math.min(1, Math.max(0, value))
  return t * t * (3 - 2 * t)
}
const mod = (value: number, size: number) => ((value % size) + size) % size

export function pigeonFlock(marks: LandmarkFile, count = 24): Flock {
  const find = (id: string): LandmarkStructure => {
    const item = marks.structures.find((entry) => entry.id === id)
    if (!item) throw new Error(`The pigeons need the landmark ${id}`)
    return item
  }
  const obelisk = find('globe-obelisk')
  const dome = find('dome-pavilion')
  // The plaza's frame: u runs east from the obelisk, v runs south.
  const [east, south] = [Math.sin(obelisk.heading), -Math.cos(obelisk.heading)]
  const world = (u: number, v: number): [number, number] => [obelisk.x + u * east - v * south, obelisk.z + u * south + v * east]
  const domeU = (dome.x - obelisk.x) * east + (dome.z - obelisk.z) * south

  const next = createRandom(8071)
  const spread = (size: number) => (next() * 2 - 1) * size
  const birds = Array.from({ length: count }, () => {
    const angle = next() * Math.PI * 2
    const out = Math.sqrt(next()) * ROOST.radiusM
    return {
      spot: world(domeU + Math.cos(angle) * out * 1.4, ROOST.besideM + Math.sin(angle) * out),
      delay: next() * 1.6,
      place: spread(0.55),
      side: spread(3.5),
      rise: spread(2),
      phase: next() * Math.PI * 2,
    }
  })

  /** 0 on the ground, 1 in the loop. */
  const flying = (index: number, seconds: number) => {
    const t = mod(seconds + START_S - birds[index].delay, CYCLE_S)
    if (t < AIRBORNE_S) return smooth((t - TAKE_OFF_S) / (AIRBORNE_S - TAKE_OFF_S))
    return 1 - smooth((t - COME_DOWN_S) / (DOWN_S - COME_DOWN_S))
  }

  const [here, soon] = [{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }]
  const position = (index: number, seconds: number, k: number, out: typeof here) => {
    const bird = birds[index]
    // A few steps to and fro while on the ground.
    const walkX = Math.sin(seconds * 0.31 + bird.phase) * 0.6
    const walkZ = Math.cos(seconds * 0.23 + bird.phase * 2) * 0.6
    // Half a turn is the west end of the loop, beside the dome.
    const angle = Math.PI + ((seconds + START_S - (TAKE_OFF_S + AIRBORNE_S) / 2) / LAP_S) * Math.PI * 2 + bird.place
    const u = LOOP.u + Math.cos(angle) * (LOOP.alongM + bird.side)
    const v = Math.sin(angle) * (LOOP.acrossM + bird.side) + Math.sin(seconds * 1.3 + bird.phase)
    const height = LOOP.heightM + 2.5 * Math.sin(angle * 2 + 1) + bird.rise + 0.5 * Math.sin(seconds * 2.1 + bird.phase)
    // Height first and distance after, so a bird clears the dome before it crosses over to the loop.
    const away = k * k
    out.x = (bird.spot[0] + walkX) * (1 - away) + (obelisk.x + u * east - v * south) * away
    out.y = GROUND_Y + (height - GROUND_Y) * (1 - (1 - k) ** 3)
    out.z = (bird.spot[1] + walkZ) * (1 - away) + (obelisk.z + u * south + v * east) * away
  }

  const [cx, cz] = world(LOOP.u, 0)
  return {
    count,
    centre: [cx, 10, cz],
    radius: LOOP.alongM + 12,
    pose(index, seconds, out = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, lift: 0, spread: 0 }) {
      const bird = birds[index]
      const k = flying(index, seconds)
      position(index, seconds, k, here)
      position(index, seconds + 0.05, flying(index, seconds + 0.05), soon)
      const dx = soon.x - here.x
      const dz = soon.z - here.z
      const speed = Math.sqrt(dx * dx + dz * dz) / 0.05
      const airborne = smooth(k * 6)
      const glide = Math.sin(seconds * 0.8 + bird.phase * 3) > 0.75
      out.x = here.x
      out.y = here.y
      out.z = here.z
      out.heading = speed > 1.5 ? Math.atan2(dx, -dz) : bird.phase + Math.sin(seconds * 0.4 + bird.phase)
      out.pitch = k === 0 ? (Math.sin(seconds * 5 + bird.phase * 4) > 0.7 ? 0.75 : 0) : -Math.atan2(soon.y - here.y, Math.max(0.1, speed * 0.05)) * 0.6
      out.lift = airborne * (glide ? 0.12 : 0.75 * Math.sin(seconds * Math.PI * 2 * 3.1 + bird.phase))
      out.spread = airborne
      return out
    },
  }
}
