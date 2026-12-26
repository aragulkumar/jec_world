/** Which edges of flat pieces lie open: pieces that touch or overlap hide the edges between them. */
import type { Vec2 } from '../../data/campus'

export interface Piece {
  ring: Vec2[]
  y: number
}

/** A straight stretch of an outline with lower ground beside it. All outlines run the same way round. */
export interface Edge {
  a: Vec2
  b: Vec2
  /** unit vector away from the piece */
  out: Vec2
  /** height of the piece and of what lies beside it; null where that is open ground */
  top: number
  foot: number | null
}

/** How far beside an edge its neighbour is looked for. */
const BESIDE_M = 0.04
/** Pieces no farther apart in height than this count as one surface. */
const LEVEL_M = 0.021
const SHORTEST_M = 0.06

export function pointInRing(x: number, z: number, ring: Vec2[]): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [xi, zi] = ring[i]
    const [xj, zj] = ring[j]
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside
  }
  return inside
}

/** Twice the area inside a ring; its sign tells which way round the ring runs. */
const turning = (ring: Vec2[]) => ring.reduce((sum, [x, z], i) => sum + x * ring[(i + 1) % ring.length][1] - ring[(i + 1) % ring.length][0] * z, 0)

export type Box = [minX: number, maxX: number, minZ: number, maxZ: number]
export function boxOf(points: Vec2[], more = 0): Box {
  const [xs, zs] = [points.map(([x]) => x), points.map(([, z]) => z)]
  return [Math.min(...xs) - more, Math.max(...xs) + more, Math.min(...zs) - more, Math.max(...zs) + more]
}
const apart = (p: Box, q: Box) => p[1] < q[0] || q[1] < p[0] || p[3] < q[2] || q[3] < p[2]

type Span = [from: number, to: number]

/** The parts of the way from a to b, as shares of it, that lie inside a ring. */
function spansInside([ax, az]: Vec2, [bx, bz]: Vec2, ring: Vec2[]): Span[] {
  const [dx, dz] = [bx - ax, bz - az]
  const cuts = [0, 1]
  ring.forEach(([px, pz], i) => {
    const [qx, qz] = ring[(i + 1) % ring.length]
    const [ex, ez] = [qx - px, qz - pz]
    const cross = dx * ez - dz * ex
    if (Math.abs(cross) < 1e-12) return
    const t = ((px - ax) * ez - (pz - az) * ex) / cross
    const s = ((px - ax) * dz - (pz - az) * dx) / cross
    if (t > 0 && t < 1 && s >= 0 && s <= 1) cuts.push(t)
  })
  cuts.sort((p, q) => p - q)
  const spans: Span[] = []
  for (let i = 1; i < cuts.length; i += 1) {
    const middle = (cuts[i - 1] + cuts[i]) / 2
    if (cuts[i] - cuts[i - 1] > 1e-7 && pointInRing(ax + dx * middle, az + dz * middle, ring)) spans.push([cuts[i - 1], cuts[i]])
  }
  return spans
}

/** What is left of some spans once others are taken out of them. */
function without(spans: Span[], taken: Span[]): Span[] {
  return taken.reduce(
    (left, [from, to]) =>
      left.flatMap(([a, b]): Span[] => {
        if (to <= a || from >= b) return [[a, b]]
        return [...(from > a ? [[a, from] as Span] : []), ...(to < b ? [[to, b] as Span] : [])]
      }),
    spans,
  )
}

/** The open edges of all pieces. `solid` are footprints that hide whatever edge runs into them. */
export function openEdges(pieces: readonly Piece[], solid: readonly Vec2[][] = []): Edge[] {
  const known = [...pieces, ...solid.map((ring): Piece => ({ ring, y: Infinity }))].map((piece) => ({ ...piece, box: boxOf(piece.ring) }))
  const edges: Edge[] = []
  pieces.forEach((piece, index) => {
    const ring = turning(piece.ring) >= 0 ? piece.ring : [...piece.ring].reverse()
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length]
      const length = Math.hypot(b[0] - a[0], b[1] - a[1])
      if (length < SHORTEST_M) return
      const out: Vec2 = [(b[1] - a[1]) / length, -(b[0] - a[0]) / length]
      const beside = ([x, z]: Vec2): Vec2 => [x + out[0] * BESIDE_M, z + out[1] * BESIDE_M]
      const [p, q] = [beside(a), beside(b)]
      const box = boxOf([p, q])
      let open: Span[] = [[0, 1]]
      const lower: { y: number; spans: Span[] }[] = []
      known.forEach((other, at) => {
        if (at === index || !open.length || apart(box, other.box)) return
        const spans = spansInside(p, q, other.ring)
        if (!spans.length) return
        if (other.y >= piece.y - LEVEL_M) open = without(open, spans)
        else lower.push({ y: other.y, spans })
      })
      const keep = ([from, to]: Span, foot: number | null) => {
        if ((to - from) * length < SHORTEST_M) return
        const at = (t: number): Vec2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
        edges.push({ a: at(from), b: at(to), out, top: piece.y, foot })
      }
      // The highest of the lower pieces is what is seen beside the edge.
      for (const { y, spans } of lower.sort((one, two) => two.y - one.y)) {
        for (const [from, to] of spans) for (const [s, e] of open) if (Math.min(to, e) > Math.max(from, s)) keep([Math.max(from, s), Math.min(to, e)], y)
        open = without(open, spans)
      }
      for (const span of open) keep(span, null)
    })
  })
  return edges
}
