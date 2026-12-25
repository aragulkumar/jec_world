/**
 * The plaza between the academic blocks: turf bands on the mapped paving, low dark kerb walls, the
 * low pale kerbs of the walk across the middle, square tree planters and two-arm lamps. Outlines come from the OSM `park` areas, the bands and
 * planters from data/landmarks.json, and lamp positions from site-details.json.
 */
import type { CampusData, Vec2 } from '../../data/campus'
import { landmarks, planters } from '../../data/landmarks'
import { siteDetails } from '../../data/siteDetails'
import type { Mesher } from './mesher'
import { ringDistance } from './replaced'

const KERB = '#3c3a40'
const KERB_CAP = '#605c63'
const PLANTER = '#4a474d'
const WALK_KERB = '#b4b1a9'
const SOIL = '#6b5037'
const LAMP_METAL = '#3d4a4f'
const LENS = '#e9e2c8'

const KERB_HEIGHT_M = 0.55
const KERB_WIDTH_M = 0.36
/** The two halves face each other across the cross walk; their near ends stay open. */
const CROSS_WALK_M = 13

export const SURFACE_Y = 0.125

/**
 * A four-cornered turf piece pushed out a little on every side, so that neighbouring pieces overlap
 * and no line of paving shows between them. They share one colour, so the overlap cannot be seen.
 */
function grown(ring: Vec2[], by: number): Vec2[] {
  const centre: Vec2 = [ring.reduce((sum, p) => sum + p[0], 0) / ring.length, ring.reduce((sum, p) => sum + p[1], 0) / ring.length]
  return ring.map((corner, i) => {
    let [x, z] = corner
    // Both edges that meet at this corner move outwards along their normals.
    for (const other of [ring[(i + 1) % ring.length], ring[(i + ring.length - 1) % ring.length]]) {
      const length = Math.hypot(other[0] - corner[0], other[1] - corner[1]) || 1
      let [nx, nz] = [-(other[1] - corner[1]) / length, (other[0] - corner[0]) / length]
      if (nx * (corner[0] - centre[0]) + nz * (corner[1] - centre[1]) < 0) [nx, nz] = [-nx, -nz]
      x += nx * by
      z += nz * by
    }
    return [x, z]
  })
}

export const plazaRings = (campus: CampusData): Vec2[][] =>
  campus.areas.filter((area) => area.kind === 'park').flatMap((area) => area.polygons.map((polygon) => polygon[0]))

/**
 * Straight runs round each half, broken where a path leaves: the tall kerb walls everywhere but
 * beside the cross walk, or with `besideWalk` just the edges along it.
 */
export function kerbRuns(campus: CampusData, besideWalk = false): [Vec2, Vec2][] {
  const rings = plazaRings(campus)
  const paths = landmarks.surfaces.filter((surface) => surface.kind === 'path')
  const runs: [Vec2, Vec2][] = []
  rings.forEach((ring, index) => {
    const others = rings.filter((_, other) => other !== index)
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length]
      const pieces = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.8))
      const at = (piece: number): Vec2 => [a[0] + ((b[0] - a[0]) * piece) / pieces, a[1] + ((b[1] - a[1]) * piece) / pieces]
      let from: number | null = null
      for (let piece = 0; piece <= pieces; piece += 1) {
        const middle = at(piece + 0.5)
        const kept =
          piece < pieces &&
          others.some((other) => ringDistance(middle, other) < CROSS_WALK_M) === besideWalk &&
          !paths.some(({ polygon }) => ringDistance(middle, polygon) < 1.4)
        if (kept && from === null) from = piece
        if (!kept && from !== null) {
          runs.push([at(from), at(piece)])
          from = null
        }
      }
    })
  })
  return runs
}

/** A low wall along one run, widened slightly at its ends so that bends stay closed. */
function kerb(solid: Mesher, [a, b]: [Vec2, Vec2]) {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1])
  if (length < 0.1) return
  const [ux, uz] = [(b[0] - a[0]) / length, (b[1] - a[1]) / length]
  const corners = (half: number, over: number): Vec2[] => [
    [a[0] - ux * over - uz * half, a[1] - uz * over + ux * half],
    [b[0] + ux * over - uz * half, b[1] + uz * over + ux * half],
    [b[0] + ux * over + uz * half, b[1] + uz * over - ux * half],
    [a[0] - ux * over + uz * half, a[1] - uz * over - ux * half],
  ]
  solid.prism(corners(KERB_WIDTH_M / 2, 0.14), 0, KERB_HEIGHT_M - 0.1, KERB)
  solid.prism(corners(KERB_WIDTH_M / 2 + 0.05, 0.17), KERB_HEIGHT_M - 0.1, KERB_HEIGHT_M, KERB_CAP)
}

/** Lamps standing beside the plaza, which get two arms instead of the plain head. */
export function isPlazaLamp(campus: CampusData, lamp: { x: number; z: number }): boolean {
  return plazaRings(campus).some((ring) => ringDistance([lamp.x, lamp.z], ring) < 9)
}

/** The turn that lines things up with the plaza's long sides. */
function plazaHeading(): number {
  return landmarks.structures.find((item) => item.id === 'plaza-letters')?.heading ?? Math.PI / 2
}

export function buildPlaza(campus: CampusData, solid: Mesher, ground: Mesher, glow: Mesher) {
  for (const surface of landmarks.surfaces) {
    if (!surface.id.startsWith('plaza-')) continue
    if (surface.kind === 'turf') ground.flat(grown(surface.polygon, 0.12), SURFACE_Y, '#4b8a3d')
    else ground.flat(surface.polygon, SURFACE_Y + 0.008, '#d6d5cf')
  }
  for (const run of kerbRuns(campus)) kerb(solid, run)
  for (const [a, b] of kerbRuns(campus, true)) {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    const [ux, uz] = [(b[0] - a[0]) / length, (b[1] - a[1]) / length]
    const [nx, nz] = [-uz * 0.16, ux * 0.16]
    solid.prism(
      [[a[0] - ux * 0.1 + nx, a[1] - uz * 0.1 + nz], [b[0] + ux * 0.1 + nx, b[1] + uz * 0.1 + nz], [b[0] + ux * 0.1 - nx, b[1] + uz * 0.1 - nz], [a[0] - ux * 0.1 - nx, a[1] - uz * 0.1 - nz]],
      0,
      0.26,
      WALK_KERB,
    )
  }

  const heading = plazaHeading()
  for (const [x, z] of planters) {
    solid.at(x, z, heading, () => {
      solid.box(-0.75, 0.75, 0, 0.42, -0.75, 0.75, PLANTER)
      solid.quad([-0.6, 0.43, 0.6], [0.6, 0.43, 0.6], [0.6, 0.43, -0.6], [-0.6, 0.43, -0.6], SOIL)
    })
  }
  for (const lamp of siteDetails.lamps) {
    if (!isPlazaLamp(campus, lamp)) continue
    solid.at(lamp.x, lamp.z, heading, () => {
      for (const side of [-1, 1]) solid.bar([0, 4.85, 0], [side * 0.95, 5.3, 0], 0.09, LAMP_METAL)
    })
    glow.at(lamp.x, lamp.z, heading, () => {
      for (const side of [-1, 1]) glow.box(side * 0.95 - 0.28, side * 0.95 + 0.28, 5.24, 5.38, -0.14, 0.14, LENS, true)
    })
  }
}
