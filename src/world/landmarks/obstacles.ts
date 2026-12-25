/** Walk-mode circles for everything solid among the landmarks. */
import { landmarks } from '../../data/landmarks'
import type { Vec2 } from '../../data/campus'
import { gateLayout, toWorld } from './layout'

interface Circle {
  x: number
  z: number
  r: number
}

const SPACING_M = 0.45

/** Circles along a polyline, close enough together that nobody slips between them. */
function chain(points: Vec2[], r: number, into: Circle[]) {
  for (let index = 1; index < points.length; index += 1) {
    const [ax, az] = points[index - 1]
    const [bx, bz] = points[index]
    const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / SPACING_M))
    for (let step = 0; step <= steps; step += 1) {
      into.push({ x: ax + ((bx - ax) * step) / steps, z: az + ((bz - az) * step) / steps, r })
    }
  }
}

let cache: Circle[] | undefined

export function landmarkObstacles(): Circle[] {
  if (cache) return cache
  const circles: Circle[] = []
  for (const item of landmarks.structures) {
    const at = (lx: number, lz: number) => toWorld(item, lx, lz)
    const rectangle = (x0: number, x1: number, z0: number, z1: number) =>
      chain([at(x0, z0), at(x1, z0), at(x1, z1), at(x0, z1), at(x0, z0)], 0.3, circles)
    if (item.kind === 'gate') {
      const { pillars, leaves } = gateLayout(item)
      for (const [x0, x1] of pillars) rectangle(x0, x1, -item.depthM / 2, item.depthM / 2)
      for (const { hinge, along, length } of leaves) {
        chain([at(...hinge), at(hinge[0] + along[0] * length, hinge[1] + along[1] * length)], 0.18, circles)
      }
    }
  }
  cache = circles
  return circles
}
