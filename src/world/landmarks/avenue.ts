/**
 * The avenue inside the main gate: two pale concrete carriageways, a raised grass median with
 * royal palms and striped kerbs, a low white wall with dark posts on the north and a kerb with
 * wild bushes on the south. The shorter palm median in front of the University block is built the
 * same way. Lines come from data/landmarks.json.
 */
import type { LandmarkLine } from '../../contracts'
import type { Vec2 } from '../../data/campus'
import { landmarks, medianPalms } from '../../data/landmarks'
import { noise } from '../foliage'
import type { Finish } from '../materials/kinds'
import type { Mesher, Point } from './mesher'

const leaf = (color: string): Finish => ({ color, surface: 'leaf' })

const GRASS = '#486332'
const TRUNK: Finish = { color: '#b6ae9c', surface: 'wood', wear: 0.4 }
const SHAFT: Finish = { color: '#5f7a3c', surface: 'paint' }
const FRONDS = ['#3b5627', '#46622b', '#526c31'].map(leaf)
/** Undersides are lit only by the ground, so they are painted lighter to stay green. */
const UNDERSIDE = leaf('#6d8a3e')
const WALL: Finish = { color: '#e8e6de', wear: 0.55 }
const POST: Finish = { color: '#3c3f43', wear: 0.4 }
const VERGE_KERB: Finish = { color: '#b4b1a9', surface: 'concrete', wear: 0.5 }
const STRIPES: Finish = { color: '#ffffff', surface: 'concrete', wear: 0.45 }
const WILD = ['#3e5727', '#4a642b', '#344c24', '#566a30'].map(leaf)
const VERGE_KERB_M = 0.22

const KERB_M = 0.26
/** Stripe blocks in one repeat of the kerb texture are this long together. */
export const KERB_REPEAT_M = 2.4

const hedges = (landmarks as unknown as { planting?: { hedges?: Vec2[][] } }).planting?.hedges ?? []
const medians = landmarks.lines.filter((line) => line.kind === 'palm-median')
const main = medians.find((line) => (line.widthM ?? 0) >= 3)
/** The wall north of the avenue, west to east, in as many stretches as it has openings. */
const northWalls = landmarks.lines.filter((line) => line.kind === 'post-wall')

/** Unit vector along a two-point line, and the one to its right (south, for a west-to-east line). */
function axes([[ax, az], [bx, bz]]: Vec2[]) {
  const length = Math.hypot(bx - ax, bz - az) || 1
  const along: Vec2 = [(bx - ax) / length, (bz - az) / length]
  return { length, along, aside: [-along[1], along[0]] as Vec2 }
}

/** The hedge's kerb runs on the road side of the hedge, far enough from the outer lane for a bus. */
function fenceLine(): Vec2[] {
  if (!main) return []
  const { aside } = axes(main.points)
  return (hedges[0] ?? []).map(([x, z]): Vec2 => [x - aside[0] * 0.95, z - aside[1] * 0.95])
}

/** The paved strips either side of the main median, out to the wall and to the fence. */
export function carriageways(): Vec2[][] {
  if (!main) return []
  const { along, aside } = axes(main.points)
  const [ax, az] = main.points[0]
  /** The point on the median's edge level with `point`, on the side given by `sign`. */
  const edge = ([x, z]: Vec2, sign: number): Vec2 => {
    const t = (x - ax) * along[0] + (z - az) * along[1]
    const out = sign * ((main.widthM ?? 0) / 2 + KERB_M)
    return [ax + along[0] * t + aside[0] * out, az + along[1] * t + aside[1] * out]
  }
  const strips: Vec2[][] = []
  if (northWalls.length) {
    const points = northWalls.flatMap((line) => line.points)
    const [a, b] = [points[0], points[points.length - 1]]
    strips.push([a, b, edge(b, -1), edge(a, -1)])
  }
  const fence = fenceLine()
  if (fence.length > 1) strips.push([...fence, edge(fence[fence.length - 1], 1), edge(fence[0], 1)])
  return strips
}

/** A kerb along a to b, its stripes set by the distance travelled. */
function kerb(kerbs: Mesher, a: Vec2, b: Vec2, top: number) {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
  const [nx, nz] = [(-(b[1] - a[1]) / length) * (KERB_M / 2), ((b[0] - a[0]) / length) * (KERB_M / 2)]
  const u = length / KERB_REPEAT_M
  const uv = [[0, 0], [u, 0], [u, 1], [0, 1]] as [[number, number], [number, number], [number, number], [number, number]]
  const at = (p: Vec2, side: number, y: number): Point => [p[0] + nx * side, y, p[1] + nz * side]
  kerbs.quad(at(a, 1, top), at(b, 1, top), at(b, -1, top), at(a, -1, top), STRIPES, uv, [1, 1, 1, 1])
  kerbs.quad(at(a, 1, 0), at(b, 1, 0), at(b, 1, top), at(a, 1, top), STRIPES, uv, [-1, 1, 1, 1])
  kerbs.quad(at(b, -1, 0), at(a, -1, 0), at(a, -1, top), at(b, -1, top), STRIPES, [uv[1], uv[0], uv[3], uv[2]], [-1, 1, 1, 1])
}

/** A tall pale palm with a green crown shaft and arching fronds. */
function royalPalm(solid: Mesher, x: number, z: number, scale: number, turn: number, detail: boolean) {
  const trunk: Vec2[] = detail ? [[0.2, 0], [0.27, 1.5], [0.19, 3.8], [0.15, 5.2]] : [[0.24, 0], [0.15, 5.2]]
  solid.lathe(x, z, trunk.map(([r, y]): Vec2 => [r * scale, y * scale]), detail ? 8 : 4, TRUNK)
  solid.cylinder(x, z, 5.2 * scale, 6.3 * scale, 0.17 * scale, 0.09 * scale, detail ? 8 : 4, SHAFT, false)
  const fronds = detail ? 11 : 9
  for (let frond = 0; frond < fronds; frond += 1) {
    const angle = turn + (frond / fronds) * Math.PI * 2
    const [dx, dz] = [Math.cos(angle), Math.sin(angle)]
    // Alternate fronds reach out low and stand up high, as a crown does.
    const lift = frond % 3 === 0 ? 1.1 : frond % 3 === 1 ? 0.55 : 0.15
    const at = (out: number, up: number, side = 0): Point => [
      x + (dx * out - dz * side) * scale,
      (6.2 + up) * scale,
      z + (dz * out + dx * side) * scale,
    ]
    const root = at(0.05, 0)
    const [left, right] = [at(1.35, lift, 0.34), at(1.35, lift, -0.34)]
    const tip = at(2.75, lift - 1.25)
    const color = FRONDS[frond % FRONDS.length]
    for (const [a, b, c] of [[root, left, right], [left, tip, right]]) {
      const up = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]) > 0
      solid.tri(a, b, c, up ? color : UNDERSIDE).tri(a, c, b, up ? UNDERSIDE : color)
    }
  }
}

function median(line: LandmarkLine, solid: Mesher, ground: Mesher, kerbs: Mesher, detail: boolean) {
  const half = (line.widthM ?? 1) / 2
  const top = line.heightM + 0.06
  const { aside } = axes(line.points)
  const [a, b] = line.points
  const offset = (p: Vec2, out: number): Vec2 => [p[0] + aside[0] * out, p[1] + aside[1] * out]
  const bed = [offset(a, -half), offset(b, -half), offset(b, half), offset(a, half)]
  ground.flat(bed, top, GRASS)
  const edge = half + KERB_M / 2
  for (const side of [-1, 1]) kerb(kerbs, offset(a, side * edge), offset(b, side * edge), top + 0.08)
  for (const end of [a, b]) kerb(kerbs, offset(end, -edge - KERB_M / 2), offset(end, edge + KERB_M / 2), top + 0.08)
  medianPalms(line).forEach(([x, z], index) => {
    royalPalm(solid, x, z, 0.94 + ((index * 7) % 5) * 0.03, index * 2.1, detail)
  })
}

/** The footprint of a wall `thick` metres thick along a to b. */
function wallRing(a: Vec2, b: Vec2, thick: number): Vec2[] {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
  const [nx, nz] = [(-(b[1] - a[1]) / length) * (thick / 2), ((b[0] - a[0]) / length) * (thick / 2)]
  return [[a[0] + nx, a[1] + nz], [b[0] + nx, b[1] + nz], [b[0] - nx, b[1] - nz], [a[0] - nx, a[1] - nz]]
}

/** Posts every `spacing` metres along a polyline, and a callback for each stretch. */
function posts(points: Vec2[], spacing: number, post: (x: number, z: number) => void, span: (a: Vec2, b: Vec2) => void) {
  points.slice(1).forEach((b, i) => {
    const a = points[i]
    const count = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / spacing))
    for (let index = i ? 1 : 0; index <= count; index += 1) {
      post(a[0] + ((b[0] - a[0]) * index) / count, a[1] + ((b[1] - a[1]) * index) / count)
    }
    span(a, b)
  })
}

export function buildAvenue(solid: Mesher, ground: Mesher, kerbs: Mesher, detail: boolean) {
  for (const line of medians) median(line, solid, ground, kerbs, detail)

  for (const northWall of northWalls) {
    const tall = northWall.heightM
    posts(
      northWall.points,
      detail ? 4 : 6,
      (x, z) => solid.bar([x, 0, z], [x, tall + 0.28, z], 0.3, POST),
      (a, b) => solid.prism(wallRing(a, b, 0.24), 0, tall, WALL),
    )
  }
  // South of the avenue: a low kerb, and loose wild bushes of uneven size behind it.
  const edge = fenceLine()
  let bush = 0
  edge.slice(1).forEach((b, i) => {
    const a = edge[i]
    solid.prism(wallRing(a, b, 0.22), 0, VERGE_KERB_M, VERGE_KERB)
    const { length, along, aside } = axes([a, b])
    for (let u = 0.6; u < length; u += detail ? 1.5 : 2.8) {
      const [size, out] = [0.55 + noise(bush, 1, 71) * 0.8, 0.5 + noise(bush, 2, 71) * 1.3]
      const [x, z] = [a[0] + along[0] * u + aside[0] * out, a[1] + along[1] * u + aside[1] * out]
      const profile: Vec2[] = detail ? [[0.55, 0], [0.85, 0.55], [0.5, 1.15], [0, 1.4]] : [[0.6, 0], [0.82, 0.7], [0, 1.4]]
      solid.lathe(x, z, profile.map(([r, y]): Vec2 => [r * size, y * size]), detail ? 8 : 4, WILD[bush % WILD.length], true)
      bush += 1
    }
  })
}
