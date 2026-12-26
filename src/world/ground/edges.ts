/** The sides of roads and paving where they stand above the ground beside them, and the soil that lies against them. */
import type { Vec2 } from '../../data/campus'
import { COLORS } from '../config'
import type { Mesher, Point } from '../landmarks/mesher'
import type { Finish } from '../materials/kinds'
import { BANK, BANK_M } from './level'
import type { Edge } from './outline'

/** The colour of the slab above it; the shader soils it. */
const SIDE: Finish = { color: COLORS.concrete, surface: 'concrete', wear: 0.9 }
const SOIL: Finish = { color: '#ffffff', surface: 'open' }
/** The outer rim of the soil dips under the open ground by this much, the sides of slabs under the soil. */
const DIP_M = 0.012
/** Ends of edges this close together belong to one corner. */
const CORNER_M = 0.13

const near = ([ax, az]: Vec2, [bx, bz]: Vec2) => Math.abs(ax - bx) < CORNER_M && Math.abs(az - bz) < CORNER_M

/** Edges sorted by where they begin, to find the one that goes on from an end. */
function follower(edges: readonly Edge[]) {
  const CELL = 1
  const cells = new Map<string, Edge[]>()
  const key = (x: number, z: number) => `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`
  for (const edge of edges) {
    const at = key(...edge.a)
    cells.set(at, [...(cells.get(at) ?? []), edge])
  }
  return ({ b, out }: Edge): Edge | undefined => {
    const found: Edge[] = []
    for (const x of new Set([b[0] - CORNER_M, b[0] + CORNER_M])) {
      for (const z of [b[1] - CORNER_M, b[1] + CORNER_M]) for (const edge of cells.get(key(x, z)) ?? []) if (near(edge.a, b) && !found.includes(edge)) found.push(edge)
    }
    return found.sort((p, q) => q.out[0] * out[0] + q.out[1] * out[1] - p.out[0] * out[0] - p.out[1] * out[1])[0]
  }
}

const place = ([x, z]: Vec2, y: number): Point => [x, y, z]
const beyond = ([x, z]: Vec2, [nx, nz]: Vec2, by: number): Vec2 => [x + nx * by, z + nz * by]

/** Heights at some distances outwards from an edge. */
type Profile = readonly (readonly [out: number, y: number])[]

/** Soil that slopes away from edges, and round the outside of their corners. */
export function buildBanks(ground: Mesher, edges: readonly Edge[], profileOf: (edge: Edge) => Profile) {
  const next = follower(edges)
  for (const edge of edges) {
    const { a, b, out } = edge
    const profile = profileOf(edge)
    const after = next(edge)
    const turn = after ? Math.atan2(out[0] * after.out[1] - out[1] * after.out[0], out[0] * after.out[0] + out[1] * after.out[1]) : 0
    const pieces = turn < 0.06 || turn > 2.9 ? 0 : Math.ceil(turn / 0.6)
    const way = (piece: number): Vec2 => {
      const angle = Math.atan2(out[1], out[0]) + (turn * piece) / pieces
      return [Math.cos(angle), Math.sin(angle)]
    }
    for (let step = 1; step < profile.length; step += 1) {
      const [[d0, y0], [d1, y1]] = [profile[step - 1], profile[step]]
      const slope = Math.hypot(d1 - d0, y0 - y1)
      const normal = ([nx, nz]: Vec2): Point => [(nx * (y0 - y1)) / slope, (d1 - d0) / slope, (nz * (y0 - y1)) / slope]
      ground.face(place(beyond(a, out, d0), y0), place(beyond(b, out, d0), y0), place(beyond(b, out, d1), y1), place(beyond(a, out, d1), y1), normal(out), SOIL)
      for (let piece = 0; piece < pieces; piece += 1) {
        const [p, q] = [way(piece), way(piece + 1)]
        const outer: [Point, Point] = [place(beyond(b, p, d1), y1), place(beyond(b, q, d1), y1)]
        if (d0 === 0) ground.faceTri(place(b, y0), ...outer, normal(way(piece + 0.5)), SOIL)
        else ground.face(place(beyond(b, p, d0), y0), place(beyond(b, q, d0), y0), outer[1], outer[0], normal(way(piece + 0.5)), SOIL)
      }
    }
  }
}

/** The sides of all pieces, down to what lies beside them or into the soil. */
export function buildEdges(ground: Mesher, edges: readonly Edge[]) {
  for (const { a, b, out, top, foot } of edges) {
    const seen = foot ?? top * BANK[0][1]
    const low = seen - DIP_M
    // The shader wants to know how much of a side can be seen.
    ground.lay({ along: [out[1], -out[0]], from: a, bay: [0, top - seen] }, () => ground.face(place(a, low), place(b, low), place(b, top), place(a, top), [out[0], 0, out[1]], SIDE))
  }
  buildBanks(
    ground,
    edges.filter(({ foot }) => foot === null),
    ({ top }) => BANK.map(([reach, share], step) => [reach * BANK_M, step === BANK.length - 1 ? -DIP_M : top * share]),
  )
}
