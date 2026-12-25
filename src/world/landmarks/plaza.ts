/**
 * The plaza between the academic blocks: turf bands on the mapped paving, low dark kerb walls,
 * square tree planters and two-arm lamps. Outlines come from the OSM `park` areas, the bands from
 * data/landmarks.json, and tree and lamp positions from site-details.json.
 */
import type { CampusData, Vec2 } from '../../data/campus'
import { landmarks } from '../../data/landmarks'
import { siteDetails } from '../../data/siteDetails'
import type { Mesher } from './mesher'

const KERB = '#3c3a40'
const KERB_CAP = '#605c63'
const PLANTER = '#4a474d'
const SOIL = '#6b5037'
const LAMP_METAL = '#3d4a4f'
const LENS = '#e9e2c8'

const KERB_HEIGHT_M = 0.55
const KERB_WIDTH_M = 0.36
/** The two halves face each other across the cross walk; their near ends stay open. */
const CROSS_WALK_M = 13

export const SURFACE_Y = 0.125

function segmentDistance([x, z]: Vec2, [ax, az]: Vec2, [bx, bz]: Vec2): number {
  const [dx, dz] = [bx - ax, bz - az]
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)))
  return Math.hypot(x - ax - dx * t, z - az - dz * t)
}

const ringDistance = (point: Vec2, ring: Vec2[]) =>
  Math.min(...ring.map((corner, i) => segmentDistance(point, corner, ring[(i + 1) % ring.length])))

export const plazaRings = (campus: CampusData): Vec2[][] =>
  campus.areas.filter((area) => area.kind === 'park').flatMap((area) => area.polygons.map((polygon) => polygon[0]))

/** Straight runs of kerb wall: round each half, open towards the cross walk and where a path leaves. */
export function kerbRuns(campus: CampusData): [Vec2, Vec2][] {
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
          !others.some((other) => ringDistance(middle, other) < CROSS_WALK_M) &&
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
    if (surface.kind === 'turf') ground.flat(surface.polygon, SURFACE_Y, '#4b8a3d')
    else ground.flat(surface.polygon, SURFACE_Y + 0.008, '#dcd8ce')
  }
  for (const run of kerbRuns(campus)) kerb(solid, run)

  const rings = plazaRings(campus)
  const heading = plazaHeading()
  for (const tree of siteDetails.trees) {
    if (tree.kind !== 'broadleaf' || !rings.some((ring) => ringDistance([tree.x, tree.z], ring) < 4)) continue
    solid.at(tree.x, tree.z, heading, () => {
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
