/**
 * What grows by itself: wild grass at the foot of the compound wall and of buildings and round the
 * trunks of trees, and reeds in the wetlands. All places are estimates.
 */
import type { CampusData, Structure, Vec2 } from '../../data/campus'
import { siteDetails } from '../../data/siteDetails'
import { surroundings } from '../../data/surroundings'
import { OUTSIDE_LEVEL_M } from '../config'
import { clump, noise } from '../foliage'
import { inRing, openGround, porchesOf, roadClearance, segmentDistance, wallRuns } from '../furniture'

export interface Tuft {
  x: number
  z: number
  scale: number
  /** level of the ground there */
  base: number
}

/** Places along a line, `every` metres, `out` metres to the side given by `inside`. */
function beside(a: Vec2, b: Vec2, every: number, out: (step: number) => number, inside: (x: number, z: number) => boolean): Vec2[] {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1])
  if (length < every) return []
  const [ux, uz] = [(b[0] - a[0]) / length, (b[1] - a[1]) / length]
  const side = inside((a[0] + b[0]) / 2 - uz * 0.4, (a[1] + b[1]) / 2 + ux * 0.4) ? 1 : -1
  return Array.from({ length: Math.floor(length / every) }, (_, step) => {
    const along = (step + 0.2 + noise(a[0] + step, a[1], 101) * 0.6) * every
    const off = out(noise(a[0] + step, a[1], 102)) * side
    return [a[0] + ux * along - uz * off, a[1] + uz * along + ux * off]
  })
}

export function wildGrass(campus: CampusData, buildings: Structure[], trees: { x: number; z: number }[]): Tuft[] {
  const inCampus = (x: number, z: number) => inRing(x, z, campus.boundary)
  const spots: { at: Vec2; share: number; margin: number }[] = []
  for (const { a, b, gate } of wallRuns(campus)) {
    if (!gate) for (const at of beside(a, b, 1.5, (value) => 0.32 + value * value * 1.1, inCampus)) spots.push({ at, share: 0.75, margin: 0.28 })
  }
  for (const { geometry } of buildings) {
    for (const [ring] of geometry.polygons) {
      ring.forEach((start, index) => {
        const outside = (x: number, z: number) => !inRing(x, z, ring)
        for (const at of beside(start, ring[(index + 1) % ring.length], 2, (value) => 0.35 + value * value * 0.9, outside)) spots.push({ at, share: 0.5, margin: 0.3 })
      })
    }
  }
  for (const { x, z } of trees) {
    const around = noise(x, z, 103) * Math.PI * 2
    for (let index = 0; index < 2; index += 1) {
      const a = around + index * 2.1
      const far = 0.35 + noise(x, z, 104 + index) * 0.5
      spots.push({ at: [x + Math.cos(a) * far, z + Math.sin(a) * far], share: 0.42, margin: 0.3 })
    }
  }
  const onPorch = porchesOf(campus)
  const tufts: Tuft[] = []
  for (const { at: [x, z], share, margin } of spots) {
    // Whole stretches are overgrown and others bare.
    if (noise(x, z, 106) > share * Math.min(1, Math.max(0, clump(x + 90, z, 17) * 2.4 - 0.55))) continue
    if (onPorch(x, z) || roadClearance(campus, x, z) < 0.35 || !openGround(campus, buildings, x, z, margin)) continue
    tufts.push({ x, z, scale: 0.6 + noise(x, z, 107) * 0.75, base: 0 })
  }
  return tufts
}

/** How far from the campus reeds are still drawn; beyond that the painted wetland does. */
const REEDS_M = 42

/** Reeds: along the shore of the wetland on the campus, and all over the marsh beside it, as the video shows by the University Building. */
export function reeds(campus: CampusData): Tuft[] {
  const found: Tuft[] = []
  const inCampus = (x: number, z: number) => inRing(x, z, campus.boundary)
  for (const { polygons } of siteDetails.wetlands) {
    for (const [ring] of polygons) {
      ring.forEach((start, index) => {
        const wet = (x: number, z: number) => inRing(x, z, ring)
        for (const [x, z] of beside(start, ring[(index + 1) % ring.length], 2.6, (value) => value * 3.4 - 0.4, wet)) {
          if (noise(x, z, 108) < clump(x, z + 40, 19) * 1.7 - 0.3 && inCampus(x, z)) found.push({ x, z, scale: 0.62 + noise(x, z, 109) * 0.4, base: 0 })
        }
      })
    }
  }
  const roads = surroundings.roads.map(({ points }) => points)
  const { extent } = campus.meta
  const reach = { minX: extent.minX - REEDS_M, maxX: extent.maxX + REEDS_M, minZ: extent.minZ - REEDS_M, maxZ: extent.maxZ + REEDS_M }
  for (const { kind, rings } of surroundings.water) {
    if (kind !== 'wetland') continue
    const [xs, zs] = [rings[0].map(([x]) => x), rings[0].map(([, z]) => z)]
    const step = 4.4
    for (let gx = Math.ceil(Math.min(...xs) / step); gx * step < Math.max(...xs); gx += 1) {
      for (let gz = Math.ceil(Math.min(...zs) / step); gz * step < Math.max(...zs); gz += 1) {
        const x = (gx + (noise(gx, gz, 111) - 0.5) * 0.9) * step
        const z = (gz + (noise(gx, gz, 112) - 0.5) * 0.9) * step
        const thick = clump(x + 30, z - 70, 26) * 2 - 0.45
        if (noise(gx, gz, 113) > thick) continue
        if (x < reach.minX || x > reach.maxX || z < reach.minZ || z > reach.maxZ || inCampus(x, z)) continue
        // Thinning out towards the painted marsh, not ending in a line.
        if (noise(gx, gz, 113) > thick * (1.15 - ringDistance(x, z, campus.boundary) / REEDS_M)) continue
        if (!inRing(x, z, rings[0]) || rings.slice(1).some((hole) => inRing(x, z, hole))) continue
        if (roads.some((points) => points.some((point, index) => index > 0 && segmentDistance(x, z, points[index - 1], point) < 5))) continue
        found.push({ x, z, scale: 0.95 + noise(gx, gz, 114) * 0.6, base: OUTSIDE_LEVEL_M })
      }
    }
  }
  return found
}

const ringDistance = (x: number, z: number, ring: Vec2[]) =>
  ring.reduce((best, point, index) => Math.min(best, segmentDistance(x, z, point, ring[(index + 1) % ring.length])), Infinity)
