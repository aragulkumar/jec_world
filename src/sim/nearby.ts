/**
 * The walls and posts around one place that moves. Walking and driving ask what is in the way up to a thousand times a
 * second: they get a short list instead of the whole campus, made anew only every few metres.
 */
import type { CollisionWorld } from '../contracts'

/** How far around the place the list is complete: the longest picture at top speed, half a bus, and room to be pushed. */
export const REACH_M = 28
const SLACK_M = 10

export interface Nearby {
  /** What stands still around a place: always the same object. Circles added to it are gone at the next call. */
  at(x: number, z: number): CollisionWorld
}

export function createNearby(base: CollisionWorld): Nearby {
  /** Low and high x and z of each footprint. */
  const boxes = base.polygons.map(([ring]) => {
    const [xs, zs] = [ring.map(([x]) => x), ring.map(([, z]) => z)]
    return [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]
  })
  const world: CollisionWorld = { boundary: base.boundary, polygons: [], circles: [] }
  let atX = Infinity
  let atZ = Infinity
  let still = 0
  return {
    at(x, z) {
      if (!(Math.abs(x - atX) <= SLACK_M && Math.abs(z - atZ) <= SLACK_M)) {
        const reach = REACH_M + SLACK_M
        world.polygons = base.polygons.filter((_, i) => boxes[i][0] < x + reach && boxes[i][1] > x - reach && boxes[i][2] < z + reach && boxes[i][3] > z - reach)
        world.circles = base.circles.filter((item) => Math.abs(item.x - x) < reach + item.r && Math.abs(item.z - z) < reach + item.r)
        ;[atX, atZ, still] = [x, z, world.circles.length]
      }
      world.circles.length = still
      return world
    },
  }
}
