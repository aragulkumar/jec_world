/**
 * The leaves of the main gate. Most of the time they stand as the street pictures show them; the guards
 * swing them open for whoever comes, on wheels or on foot, and shut them again behind them (invented).
 */
import type { GateLeaf } from '../data/landmarks'

/** Whoever may want to pass. */
export interface Comer {
  x: number
  z: number
  /** on wheels and moving: seen from further off */
  driving: boolean
}

/** Metres from the middle of an opening at which its leaves are opened for a vehicle, and for somebody on foot. */
const SEEN_M = { driving: 28, walking: 8.5 }
/** Once open they stay so for this many metres and seconds more, so that they do not flap. */
const LINGER = { m: 3, s: 2.5 }
/** Radians per second at most, and per second squared at the start and the end of a swing. */
const SWING = 0.75
const EASE = 1.1
const STEP_S = 1 / 60

export interface Gate {
  /** radians each leaf is turned, in the order given; see GateLeaf */
  readonly turns: readonly number[]
  /** lets time pass for the leaves */
  step(dt: number, comers: Iterable<Comer>): void
}

export function createGate(leaves: readonly GateLeaf[]): Gate {
  const turns = leaves.map((leaf) => leaf.rest)
  const speeds = leaves.map(() => 0)
  /** seconds for which a leaf is still held open */
  const held = leaves.map(() => 0)

  const distance = (leaf: number, x: number, z: number) => {
    const dx = x - leaves[leaf].opening[0]
    const dz = z - leaves[leaf].opening[1]
    return Math.sqrt(dx * dx + dz * dz)
  }
  const call = ({ x, z, driving }: Comer) => {
    const reach = driving ? SEEN_M.driving : SEEN_M.walking
    let nearest = Infinity
    for (let leaf = 0; leaf < leaves.length; leaf += 1) nearest = Math.min(nearest, distance(leaf, x, z))
    if (nearest >= reach + LINGER.m) return
    // Only the opening they are nearest to: the lanes in and out run side by side.
    for (let leaf = 0; leaf < leaves.length; leaf += 1) {
      const away = distance(leaf, x, z)
      if (away < nearest + 0.01 && away < reach + (held[leaf] > 0 ? LINGER.m : 0)) held[leaf] = LINGER.s
    }
  }

  const swing = (leaf: number, dt: number) => {
    held[leaf] = Math.max(0, held[leaf] - dt)
    const way = leaves[leaf][held[leaf] > 0 ? 'open' : 'rest'] - turns[leaf]
    if (Math.abs(way) < 0.002 && Math.abs(speeds[leaf]) < 0.04) {
      turns[leaf] += way
      speeds[leaf] = 0
      return
    }
    // As fast as still lets it come to rest where it should.
    const wanted = Math.sign(way) * Math.min(SWING, Math.sqrt(2 * EASE * 0.8 * Math.abs(way)))
    speeds[leaf] += Math.max(-EASE * dt, Math.min(EASE * dt, wanted - speeds[leaf]))
    turns[leaf] += speeds[leaf] * dt
  }

  return {
    turns,
    step(dt, comers) {
      for (const comer of comers) call(comer)
      for (let left = Math.min(dt, 1); left > 1e-6; left -= STEP_S) leaves.forEach((_, leaf) => swing(leaf, Math.min(STEP_S, left)))
    },
  }
}
