/**
 * The mapped roads as surfaces: strips along each road, cut where they meet the edge of the road they
 * join, with the corners of every junction rounded off as they are cast. The lines themselves are
 * the map's; widths and corners are estimates.
 */
import type { Vec2 } from '../../data/campus'

export interface RoadLine {
  surface: 'concrete' | 'sand'
  points: Vec2[]
}

/** A convex piece of road, with the place of each corner in the pattern of the slabs: metres along the road and in from its side. */
export interface RoadPiece {
  surface: 'concrete' | 'sand'
  ring: Vec2[]
  laid: Vec2[] | null
}

/** Radius of the rounded corners of a junction. */
const CORNER_M = 3.2
/** How far a side road reaches in under the one it joins, so that nothing shows between them. */
const TUCK_M = 0.06

interface Arm {
  line: number
  /** index of the point the arm starts from, and the step to the next one */
  at: number
  step: 1 | -1
  way: Vec2
}

const keyOf = ([x, z]: Vec2) => `${Math.round(x * 20)},${Math.round(z * 20)}`
const dot = (p: Vec2, q: Vec2) => p[0] * q[0] + p[1] * q[1]
const minus = (p: Vec2, q: Vec2): Vec2 => [p[0] - q[0], p[1] - q[1]]
const plus = (p: Vec2, q: Vec2, by = 1): Vec2 => [p[0] + q[0] * by, p[1] + q[1] * by]
const unit = (v: Vec2): Vec2 => {
  const length = Math.hypot(...v) || 1
  return [v[0] / length, v[1] / length]
}
const left = ([x, z]: Vec2): Vec2 => [-z, x]

/** Shares s and k with p + d s = q + e k. */
function meet(p: Vec2, d: Vec2, q: Vec2, e: Vec2): [number, number] | null {
  const cross = d[0] * e[1] - d[1] * e[0]
  if (Math.abs(cross) < 0.15) return null
  const [x, z] = minus(q, p)
  return [(x * e[1] - z * e[0]) / cross, (x * d[1] - z * d[0]) / cross]
}

/** Finds the arms at each place where lines meet, and which two of them are the road that runs on. */
function junctions(lines: RoadLine[]) {
  const arms = new Map<string, Arm[]>()
  lines.forEach(({ points }, line) =>
    points.forEach((point, at) => {
      for (const step of [-1, 1] as const) {
        const next = points[at + step]
        if (!next) continue
        const key = keyOf(point)
        const arm: Arm = { line, at, step, way: unit(minus(next, point)) }
        arms.set(key, [...(arms.get(key) ?? []), arm])
      }
    }),
  )
  const through = new Map<string, [Arm, Arm]>()
  for (const [key, here] of arms) {
    let best = -0.5
    here.forEach((one, i) => {
      for (const two of here.slice(i + 1)) {
        // The straighter the better; a road that is one line in the map comes first.
        const straight = -dot(one.way, two.way) + (one.line === two.line ? 1 : 0) + (lines[one.line].surface === lines[two.line].surface ? 0.2 : 0)
        if (straight <= best) continue
        best = straight
        through.set(key, [one, two])
      }
    })
  }
  return { arms, through }
}

interface Chain {
  surface: RoadLine['surface']
  points: Vec2[]
}

/** Joins the lines end to end wherever a road runs on, so that its slabs run on too. */
function chains(lines: RoadLine[], through: Map<string, [Arm, Arm]>): Chain[] {
  const used = new Set<string>()
  const segment = (line: number, at: number) => `${line}:${at}`
  /** The arm that a road runs on in, if it goes on from this end of a line with the same surface. */
  const onward = (point: Vec2, line: number, at: number, step: number): Arm | undefined => {
    const pair = through.get(keyOf(point))
    const mine = pair?.findIndex((one) => one.line === line && one.at === at && one.step === step) ?? -1
    const next = pair && mine >= 0 ? pair[1 - mine] : undefined
    return next && lines[next.line].surface === lines[line].surface ? next : undefined
  }
  /** Follows the road from an arm's start as far as it runs on, adding its points. */
  const follow = (from: Arm, points: Vec2[]) => {
    let arm: Arm | undefined = from
    while (arm) {
      const { line, at, step }: Arm = arm
      const id = segment(line, Math.min(at, at + step))
      if (used.has(id)) return
      used.add(id)
      const end = lines[line].points[at + step]
      points.push(end)
      arm = onward(end, line, at + step, -step)
    }
  }
  const found: Chain[] = []
  lines.forEach(({ surface, points }, line) => {
    for (let at = 0; at + 1 < points.length; at += 1) {
      if (used.has(segment(line, at))) continue
      const ahead: Vec2[] = [points[at]]
      follow({ line, at, step: 1, way: [0, 0] }, ahead)
      const behind: Vec2[] = []
      const back = onward(points[at], line, at, 1)
      if (back) follow(back, behind)
      found.push({ surface, points: [...behind.reverse(), ...ahead] })
    }
  })
  return found
}

/** All pieces of the roads, `width` metres wide. */
export function roadPieces(lines: RoadLine[], width: number): RoadPiece[] {
  const half = width / 2
  const { arms, through } = junctions(lines)
  const pieces: RoadPiece[] = []

  /**
   * Where the side of an arm meets the side of the road running through, and which way that road goes
   * from there. `side` is 1 on the arm's left.
   */
  const corner = (node: Vec2, way: Vec2, side: number, pair: [Arm, Arm]) => {
    const across = left(way)
    const along = pair.map((arm) => arm.way).sort((p, q) => dot(q, across) * side - dot(p, across) * side)[0]
    let away = left(along)
    if (dot(away, way) < 0) away = [-away[0], -away[1]]
    const found = meet(plus(node, across, side * half), way, plus(node, away, half), along)
    return found && found[0] > -width && found[0] < width * 2.5 ? { reach: found[0], along, at: plus(plus(node, across, side * half), way, found[0]) } : null
  }

  for (const [key, here] of arms) {
    const pair = through.get(key)
    if (!pair || here.length < 3) continue
    for (const arm of here) {
      if (pair.includes(arm)) continue
      const { surface, points } = lines[arm.line]
      const node = points[arm.at]
      const room = Math.hypot(...minus(points[arm.at + arm.step], node)) * 0.45
      for (const side of [-1, 1]) {
        const found = corner(node, arm.way, side, pair)
        if (!found) continue
        const { at, along } = found
        const open = Math.acos(Math.max(-1, Math.min(1, dot(arm.way, along))))
        if (open < 0.35 || open > 2.8) continue
        const run = Math.min(CORNER_M / Math.tan(open / 2), room, 7)
        const radius = run * Math.tan(open / 2)
        const middle = plus(at, unit(plus(arm.way, along)), radius / Math.sin(open / 2))
        const [from, to] = [plus(at, arm.way, run), plus(at, along, run)]
        const [first, last] = [from, to].map((p) => Math.atan2(p[1] - middle[1], p[0] - middle[0]))
        const turn = Math.atan2(Math.sin(last - first), Math.cos(last - first))
        const steps = 6
        const arc = Array.from({ length: steps + 1 }, (_, i): Vec2 => plus(middle, [Math.cos(first + (turn * i) / steps), Math.sin(first + (turn * i) / steps)], radius))
        // A fan of triangles, as the corner as a whole is hollow.
        const root = plus(at, unit(plus(arm.way, along)), -TUCK_M)
        arc.slice(1).forEach((point, i) => pieces.push({ surface, ring: [root, arc[i], point], laid: null }))
      }
    }
  }

  for (const { surface, points: raw } of chains(lines, through)) {
    const points = raw.filter((point, i) => i === 0 || Math.hypot(...minus(point, raw[i - 1])) > 0.05)
    if (points.length < 2) continue
    const ways = points.slice(1).map((point, i) => unit(minus(point, points[i])))
    /** The two sides of the strip at a point: square across at its ends, along the bend between. */
    const sides = points.map((point, i): [Vec2, Vec2] => {
      const [before, after] = [ways[i - 1] ?? ways[i], ways[i] ?? ways[i - 1]]
      const middle = unit(plus(left(before), left(after)))
      const reach = half / Math.max(0.45, dot(middle, left(after)))
      return [plus(point, middle, reach), plus(point, middle, -reach)]
    })
    for (const end of [0, points.length - 1]) {
      const way: Vec2 = end === 0 ? ways[0] : [-ways[end - 1][0], -ways[end - 1][1]]
      const pair = through.get(keyOf(points[end]))
      const runsOn = pair?.some((arm) => dot(arm.way, way) > 0.9999)
      if (!pair || runsOn || (arms.get(keyOf(points[end]))?.length ?? 0) < 3) continue
      for (const side of [-1, 1]) {
        const found = corner(points[end], way, side, pair)
        // The arm's left is the strip's left at its start and its right at its end.
        if (found) sides[end][(side === 1) === (end === 0) ? 0 : 1] = plus(found.at, way, -TUCK_M)
      }
    }
    let run = 0
    ways.forEach((way, i) => {
      const across = left(way)
      const ring = [sides[i][0], sides[i + 1][0], sides[i + 1][1], sides[i][1]]
      const from = run
      pieces.push({ surface, ring, laid: ring.map((corner_): Vec2 => [from + dot(minus(corner_, points[i]), way), half - dot(minus(corner_, points[i]), across)]) })
      run += Math.hypot(...minus(points[i + 1], points[i]))
    })
  }
  return pieces
}
