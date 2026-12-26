/**
 * The plaza between the academic blocks: turf bands on the mapped paving, low dark kerb walls, the
 * low pale kerbs of the walk across the middle, square tree planters and two-arm lamps. Outlines come from the OSM `park` areas, the bands and
 * planters from data/landmarks.json, and lamp positions from site-details.json.
 */
import type { CampusData, Vec2 } from '../../data/campus'
import { landmarks, planters } from '../../data/landmarks'
import { ringDistance } from '../../data/plane'
import { siteDetails } from '../../data/siteDetails'
import { COLORS } from '../config'
import type { Finish } from '../materials/kinds'
import type { Mesher, Point } from './mesher'
import { grown } from './replaced'

/** Grey, rain-stained walls with a paler coping (k_011.5, k_063.5). */
const KERB: Finish = { color: '#75726d', surface: 'concrete', wear: 0.6 }
const KERB_CAP: Finish = { color: '#a09d96', surface: 'concrete', wear: 0.5 }
/** Pale boxes with a broad rim, the soil a hand below it (k_011.5). */
const PLANTER: Finish = { color: '#aeaba4', surface: 'concrete', wear: 0.5 }
const WALK_KERB: Finish = { color: '#b4b1a9', surface: 'concrete', wear: 0.4 }
const SOIL: Finish = { color: '#5f4833', surface: 'soil' }
const LAMP_METAL: Finish = { color: '#3d4a4f', surface: 'paint', wear: 0.2 }
const LENS: Finish = { color: '#e9e2c8', surface: 'tile' }

const PLANTER_M = { half: 0.75, rim: 0.13, height: 0.44, drop: 0.09 }

const KERB_HEIGHT_M = 0.55
const KERB_WIDTH_M = 0.36
/** The two halves face each other across the cross walk; their near ends stay open. */
const CROSS_WALK_M = 13

/** The turf stands a pile's height above the paving round it. */
export const SURFACE_Y = 0.118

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
          others.some((other) => ringDistance(middle[0], middle[1], other) < CROSS_WALK_M) === besideWalk &&
          !paths.some(({ polygon }) => ringDistance(middle[0], middle[1], polygon) < 1.4)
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

/** A square box with a rim round its soil, in the current frame. */
function planter(solid: Mesher) {
  const { half, rim, height, drop } = PLANTER_M
  const inner = half - rim
  const soil = height - drop
  for (const [nx, nz] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
    /** Corner of the side facing (nx, nz): `side` -1 or 1 along it. */
    const at = (reach: number, y: number, side: number): Point => [nx * reach + nz * reach * side, y, nz * reach - nx * reach * side]
    solid.face(at(half, 0, -1), at(half, 0, 1), at(half, height, 1), at(half, height, -1), [nx, 0, nz], PLANTER, [-1, 1, 1, 1])
    solid.face(at(half, height, -1), at(half, height, 1), at(inner, height, 1), at(inner, height, -1), [0, 1, 0], PLANTER, [1, 0, 1, 0])
    solid.face(at(inner, soil, -1), at(inner, soil, 1), at(inner, height, 1), at(inner, height, -1), [-nx, 0, -nz], PLANTER, [-1, -1, 1, -1])
  }
  solid.quad([-inner, soil, inner], [inner, soil, inner], [inner, soil, -inner], [-inner, soil, -inner], SOIL, undefined, [-1, -1, -1, -1])
}

/** Lamps standing beside the plaza, which get two arms instead of the plain head. */
export function isPlazaLamp(campus: CampusData, lamp: { x: number; z: number }): boolean {
  return plazaRings(campus).some((ring) => ringDistance(lamp.x, lamp.z, ring) < 9)
}

/** The turn that lines things up with the plaza's long sides. */
function plazaHeading(): number {
  return landmarks.structures.find((item) => item.id === 'plaza-letters')?.heading ?? Math.PI / 2
}

export function buildPlaza(campus: CampusData, solid: Mesher, ground: Mesher, glow: Mesher) {
  for (const surface of landmarks.surfaces) {
    if (!surface.id.startsWith('plaza-')) continue
    if (surface.kind === 'turf') ground.flat(grown(surface.polygon, 0.12), SURFACE_Y, { color: COLORS.plazaTurf, surface: 'turf', wear: 0.6 })
    else ground.flat(surface.polygon, SURFACE_Y + 0.008, { color: COLORS.plazaPath, surface: 'paving' })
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
      planter(solid)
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
