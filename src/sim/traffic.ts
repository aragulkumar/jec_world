/**
 * A few vehicles following the road graph on the left (India), one way where the map says so. Drivers
 * slow down for bends, junctions and people beside the road, keep their distance, signal before they
 * turn and brake gently. Junctions are taken one vehicle at a time, anything in the lane ahead is
 * stopped for, and a vehicle that stays stuck is moved elsewhere, so no deadlock is permanent.
 *
 * The front axle follows the lane and draws the rear axle after it, as on a real vehicle.
 */
import type { LifeData, RoadEdge, VehicleKind } from '../contracts'
import { lengthOf } from '../data/plane'
import type { Actors } from './actors'
import { createRandom } from './random'
import { VEHICLE_SPECS, type VehicleBody, type VehiclePose } from './vehicle'

// Every driver measures the way to everybody else dozens of times in each step, so in here distances are
// compared as squares, and nothing is made that would only be thrown away.
const NONE: readonly never[] = []
const squared = (dx: number, dz: number) => dx * dx + dz * dz

const STEP_S = 1 / 30
/** Room left to whatever stands ahead. */
const GAP_M = 1.6
const PERSON_RADIUS = 0.35
const PLAYER_RADIUS = 0.5
/** People closer to the lane than this make a driver slow down to `CAREFUL`. */
const BESIDE_M = 0.9
const CAREFUL = 3
/** Drivers judge their speed for where they will be this many seconds later. */
const FORESIGHT_S = 0.5
/** How fast a foot moves on the pedals, m/s³: letting go or speeding up, and braking. */
const EASE_IN = 5
const EASE_BRAKE = 14
/** Braking harder than this is an emergency and comes at once, m/s². */
const HARD = 4.5
/** Metres before a turn at which the indicators go on, and the bend from which it is a turn, radians. */
const SIGNAL_M = 24
const SIGNAL_RAD = 0.45
/** Lanes end this far before a junction, to leave room for a turn. */
const TURN_ROOM_M = 6.5
const SPACING_M = 1
/** Stuck behind other traffic or at a junction. */
const RELOCATE_TRAFFIC_S = 12
/** Stuck behind anything, including people and the player. */
const RELOCATE_ANY_S = 40
/** How long to wait after `canRelocate` turned down every spot. */
const RETRY_S = 3

/** Centre to centre of buses in a convoy, when it sets off. */
const CONVOY_SPACING_M = 17
/** A follower further behind than this hurries to close up. */
const CONVOY_STRAGGLE_M = 24
/** Speed on a clear, straight road; across a junction; and the sideways pull taken in bends, m/s². */
const CRUISE: Record<VehicleKind, number> = { car: 7.5, motorbike: 7.5, rickshaw: 5.5, bicycle: 3.5, bus: 5.6 }
const CROSSING = 4.2
const SIDEWAYS: Record<VehicleKind, number> = { car: 2.2, motorbike: 2.4, rickshaw: 1.6, bicycle: 1.6, bus: 1.35 }
const DEFAULT_KINDS: VehicleKind[] = ['car']

/** Points at even distances, with the bend (one over the radius) at each. */
interface Path {
  xs: number[]
  zs: number[]
  bends: number[]
  length: number
  /** junction node this path crosses, or -1 */
  node: number
  /** how far a connection between two lanes turns, radians, right positive; 0 for a lane */
  turn: number
  next: Path[]
}

export interface TrafficVehicle extends VehicleBody {
  id: string
  /** where it was one step of the simulation earlier, for pictures in between */
  last: VehiclePose
  /** front wheel angle, right positive */
  steer: number
  /** m/s² forwards and to the right */
  along: number
  aside: number
  braking: boolean
  /** indicators: -1 left, 1 right */
  signal: -1 | 0 | 1
}

interface Driver {
  body: TrafficVehicle
  /** middle of the rear axle */
  rear: { x: number; z: number }
  route: Path[]
  /** how far along route[0] the middle of the vehicle is */
  s: number
  odometer: number
  blockedS: number
  /** junctions reserved; `until` is the odometer reading at which to let go */
  holds: { node: number; until: number }[]
  /** members of the convoy only: where route[0] is in its round, and the one in front */
  convoy?: { at: number; follows: Driver | null }
}

export interface Traffic {
  readonly vehicles: readonly TrafficVehicle[]
  /** vehicles moved because they were stuck */
  readonly relocations: number
  /** how far the present moment lies between each vehicle's `last` place and its own, 0..1 */
  readonly share: number
  step(dt: number, actors?: Actors): void
}

type Point = [x: number, z: number]

const turnBetween = ([ax, az]: Point, [bx, bz]: Point) => Math.atan2(ax * bz - az * bx, ax * bx + az * bz)

/** Speed from which a driver comes to rest within some metres, braking less and less towards the end. */
const halt = (gap: number) => (gap > 0 ? 1.67 * gap ** 0.6 : 0)
/** The same for slowing down to a speed. */
const slow = (speed: number, gap: number) => lengthOf(speed, halt(gap))

function makePath(points: Point[], node: number, spacing = SPACING_M): Path {
  const at = [0]
  const clean = points.filter(([x, z], i) => i === 0 || lengthOf(x - points[i - 1][0], z - points[i - 1][1]) > 1e-6)
  for (let i = 1; i < clean.length; i += 1) at.push(at[i - 1] + lengthOf(clean[i][0] - clean[i - 1][0], clean[i][1] - clean[i - 1][1]))
  const length = at[at.length - 1]
  const count = Math.max(2, Math.round(length / spacing))
  const xs: number[] = []
  const zs: number[] = []
  for (let k = 0, i = 1; k <= count; k += 1) {
    const d = (length * k) / count
    while (i < at.length - 1 && at[i] < d) i += 1
    const t = Math.min(1, (d - at[i - 1]) / (at[i] - at[i - 1] || 1))
    xs.push(clean[i - 1][0] + (clean[i][0] - clean[i - 1][0]) * t)
    zs.push(clean[i - 1][1] + (clean[i][1] - clean[i - 1][1]) * t)
  }
  const step = length / count || 1
  const bends = xs.map((_, i) => {
    if (i === 0 || i === count) return 0
    return Math.abs(turnBetween([xs[i] - xs[i - 1], zs[i] - zs[i - 1]], [xs[i + 1] - xs[i], zs[i + 1] - zs[i]])) / step
  })
  return { xs, zs, bends, length, node, turn: 0, next: [] }
}

/** The left lane of a road, or the left part of a one-way road: clear of the junctions at its ends, and with its corners driven round. */
function makeLane(points: Point[], offset: number): Path {
  const centre = makePath(points, -1)
  const room = Math.min(TURN_ROOM_M, centre.length * 0.38)
  const [out, ahead, behind] = [{ x: 0, z: 0 }, { x: 0, z: 0 }, { x: 0, z: 0 }]
  const count = Math.max(2, Math.round((centre.length - 2 * room) / SPACING_M))
  const lane = Array.from({ length: count + 1 }, (_, k): Point => {
    const d = room + ((centre.length - 2 * room) * k) / count
    pointOn(centre, d, out)
    pointOn(centre, d + 0.6, ahead)
    pointOn(centre, d - 0.6, behind)
    const long = lengthOf(ahead.x - behind.x, ahead.z - behind.z) || 1
    return [out.x + ((ahead.z - behind.z) / long) * offset, out.z - ((ahead.x - behind.x) / long) * offset]
  })
  for (let pass = 0; pass < 16; pass += 1) {
    for (const axis of [0, 1]) {
      let before = lane[0][axis]
      for (let i = 1; i < count; i += 1) {
        const here = lane[i][axis]
        lane[i][axis] = (before + 2 * here + lane[i + 1][axis]) / 4
        before = here
      }
    }
  }
  return makePath(lane, -1)
}

function pointOn({ xs, zs, length }: Path, s: number, out: { x: number; z: number }): void {
  const at = Math.max(0, Math.min(xs.length - 1, (s / (length || 1)) * (xs.length - 1)))
  const i = Math.min(xs.length - 2, Math.floor(at))
  out.x = xs[i] + (xs[i + 1] - xs[i]) * (at - i)
  out.z = zs[i] + (zs[i + 1] - zs[i]) * (at - i)
}

/** The way a path runs at its start or its end. */
function direction({ xs, zs }: Path, end: boolean): Point {
  const i = end ? xs.length - 1 : 1
  const length = lengthOf(xs[i] - xs[i - 1], zs[i] - zs[i - 1]) || 1
  return [(xs[i] - xs[i - 1]) / length, (zs[i] - zs[i - 1]) / length]
}

/** Whether a circle on the ground is free of posts and trunks. */
type Clear = (x: number, z: number, radius: number) => boolean

/** Whether a car gets round a path without brushing anything: its rear wheels cut the corner. */
function carPasses({ xs, zs }: Path, [ax, az]: Point, clear: Clear): boolean {
  const { wheelbaseM, widthM } = VEHICLE_SPECS.car
  let [rx, rz] = [xs[0] - ax * wheelbaseM, zs[0] - az * wheelbaseM]
  return xs.every((x, i) => {
    const long = lengthOf(x - rx, zs[i] - rz) || 1
    const [ux, uz] = [(x - rx) / long, (zs[i] - rz) / long]
    rx = x - ux * wheelbaseM
    rz = zs[i] - uz * wheelbaseM
    return [-0.2, 0.3, 0.7, 1.2].every((share) => clear(rx + ux * share * wheelbaseM, rz + uz * share * wheelbaseM, widthM / 2 + 0.15))
  })
}

/** From one lane into the next: an easy bend, or a tighter one further out where something stands at the corner. */
function connector(from: Path, to: Path, node: number, uTurn: boolean, clear: Clear): Path {
  const [x0, z0] = [from.xs[from.xs.length - 1], from.zs[from.zs.length - 1]]
  const long = lengthOf(to.xs[0] - x0, to.zs[0] - z0)
  let path = join(from, to, node, uTurn ? 5 : long * 0.41)
  for (const share of uTurn ? [] : [0.5, 0.6, 0.72, 0.85]) {
    if (carPasses(path, direction(from, true), clear)) break
    path = join(from, to, node, long * share)
  }
  path.turn = uTurn ? Math.PI : turnBetween(direction(from, true), direction(to, false))
  path.next.push(to)
  return path
}

/** A smooth curve on from the end of one lane to the start of another; it keeps straight on for about `reach` metres. */
function join(from: Path, to: Path, node: number, reach: number): Path {
  const [x0, z0] = [from.xs[from.xs.length - 1], from.zs[from.zs.length - 1]]
  const [x1, z1] = [to.xs[0], to.zs[0]]
  const [a, b] = [direction(from, true), direction(to, false)]
  const points = Array.from({ length: 25 }, (_, k): Point => {
    const t = k / 24
    const u = 1 - t
    const bend = (p0: number, p1: number, p2: number, p3: number) => u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3
    return [bend(x0, x0 + a[0] * reach, x1 - b[0] * reach, x1), bend(z0, z0 + a[1] * reach, z1 - b[1] * reach, z1)]
  })
  return makePath(points, node, SPACING_M / 2)
}

/** Leaves out roads that lead nowhere, where everybody would have to turn round. */
function through(edges: RoadEdge[]): RoadEdge[] {
  let left = edges
  for (;;) {
    const arms = new Map<number, number>()
    for (const { a, b } of left) for (const node of [a, b]) arms.set(node, (arms.get(node) ?? 0) + 1)
    const kept = left.filter(({ a, b }) => (arms.get(a) ?? 0) > 1 && (arms.get(b) ?? 0) > 1)
    if (kept.length === left.length) return left
    left = kept
  }
}

function buildLanes(life: LifeData, area: 'campus' | 'outside' | 'any', clear: Clear): Path[] {
  const roads = life.edges.filter((edge) => edge.use === 'vehicle' && (area === 'any' || edge.area === area) && edge.lengthM >= 2)
  const open = through(roads)
  const starts = life.nodes.map((): Path[] => [])
  const ends = life.nodes.map((): { lane: Path; reverse: Path | null }[] => [])
  const arms = life.nodes.map(() => 0)
  const lanes: Path[] = []
  // A lone road is driven up and down.
  for (const { a, b, points, widthM, oneway } of open.length ? open : roads) {
    const offset = Math.min(widthM / 4, 2.75)
    const forward = makeLane(points, oneway ? offset * 0.45 : offset)
    const backward = oneway ? null : makeLane([...points].reverse(), offset)
    lanes.push(forward)
    starts[a].push(forward)
    ends[b].push({ lane: forward, reverse: backward })
    arms[a] += 1
    arms[b] += 1
    if (!backward) continue
    lanes.push(backward)
    starts[b].push(backward)
    ends[a].push({ lane: backward, reverse: forward })
  }
  ends.forEach((incoming, node) => {
    for (const { lane, reverse } of incoming) {
      const onward = starts[node].filter((out) => out !== reverse)
      if (!onward.length && reverse) onward.push(reverse)
      for (const out of onward) lane.next.push(connector(lane, out, arms[node] >= 3 ? node : -1, out === reverse, clear))
    }
  })
  return lanes
}

/** The largest part of the lanes in which each leads to every other: nobody gets lost in the rest or stuck at its end. */
function connected(lanes: Path[]): Path[] {
  const before = new Map(lanes.map((lane): [Path, Path[]] => [lane, []]))
  for (const lane of lanes) for (const turn of lane.next) before.get(turn.next[0])?.push(lane)
  const reach = (from: Path, onward: (lane: Path) => Path[]) => {
    const found = new Set([from])
    for (const lane of found) for (const next of onward(lane)) found.add(next)
    return found
  }
  let largest = new Set<Path>()
  const left = new Set(lanes)
  for (const lane of left) {
    const back = reach(lane, (at) => before.get(at) ?? [])
    const part = new Set([...reach(lane, (at) => at.next.map((turn) => turn.next[0]))].filter((at) => back.has(at)))
    for (const one of part) left.delete(one)
    if (part.size > largest.size) largest = part
  }
  for (const lane of largest) lane.next = lane.next.filter((turn) => largest.has(turn.next[0]))
  return lanes.filter((lane) => largest.has(lane))
}

/** The lines vehicles drive along, lanes and the turns between them, with as few points as their bends need. */
export function laneLines(life: LifeData, area: 'campus' | 'outside' | 'any' = 'campus'): Point[][] {
  const lanes = connected(buildLanes(life, area, () => true))
  return lanes.flatMap((lane) => [lane, ...lane.next]).map(({ xs, zs }) => {
    const line: Point[] = [[xs[0], zs[0]]]
    let way = Math.atan2(zs[1] - zs[0], xs[1] - xs[0])
    for (let i = 1; i < xs.length - 1; i += 1) {
      const onward = Math.atan2(zs[i + 1] - zs[i], xs[i + 1] - xs[i])
      if (Math.abs(Math.atan2(Math.sin(onward - way), Math.cos(onward - way))) < 0.025) continue
      line.push([xs[i], zs[i]])
      way = onward
    }
    line.push([xs[xs.length - 1], zs[zs.length - 1]])
    return line
  })
}

const headingWest = (path: Path) => path.xs[path.xs.length - 1] - path.xs[0] < -path.length * 0.8

/** Metres from a point to the nearest point of a path. */
function distanceTo(path: Path, [x, z]: [number, number]): number {
  const probe = { x: 0, z: 0 }
  let best = Infinity
  for (let s = 0; s <= path.length; s += 2) {
    pointOn(path, s, probe)
    best = Math.min(best, lengthOf(probe.x - x, probe.z - z))
  }
  return best
}

/** The shortest way along the lanes from the end of `from` to the start of `to`, both left out. */
function way(from: Path, to: Path): Path[] | null {
  const reached = new Map<Path, number>([[from, 0]])
  const back = new Map<Path, Path>()
  const open = [from]
  while (open.length) {
    open.sort((a, b) => (reached.get(b) as number) - (reached.get(a) as number))
    const path = open.pop() as Path
    for (const next of path.next) {
      const length = (reached.get(path) as number) + next.length
      if (next === to) {
        const found: Path[] = []
        for (let step = path; step !== from; step = back.get(step) as Path) found.unshift(step)
        return found
      }
      if (length >= (reached.get(next) ?? Infinity)) continue
      reached.set(next, length)
      back.set(next, path)
      open.push(next)
    }
  }
  return null
}

/** The convoy's round: in from the gate along the avenue, past `via`, and back to the gate. */
function convoyRound(lanes: Path[], from: [number, number], via: [number, number] | undefined): Path[] {
  const long = lanes.filter((lane) => lane.length > CONVOY_SPACING_M)
  const nearest = (point: [number, number], list: Path[]) =>
    list.reduce<Path | null>((best, lane) => (!best || distanceTo(lane, point) < distanceTo(best, point) ? lane : best), null)
  const first = nearest(from, long.filter(headingWest))
  if (!first) return []
  const middle = via ? nearest(via, long.filter((lane) => lane !== first)) : null
  if (!middle) {
    const home = way(first, first)
    return home ? [first, ...home] : []
  }
  const [out, home] = [way(first, middle), way(middle, first)]
  return out && home ? [first, ...out, middle, ...home] : []
}

export function createTraffic(
  life: LifeData,
  options: {
    seed?: number
    kinds?: VehicleKind[]
    area?: 'campus' | 'outside' | 'any'
    /** Whether a circle on the ground is free of posts and trunks, which turns then keep clear of. */
    clear?: Clear
    /** May veto moving a stuck vehicle, e.g. when either place is on screen. Not used at start-up. */
    canRelocate?: (from: { x: number; z: number }, to: { x: number; z: number }) => boolean
    /**
     * College buses that follow one another in from the gate at `from` and round the campus by `via`.
     * They come after `kinds` in `vehicles`.
     */
    convoy?: { count: number; from: [number, number]; via?: [number, number] }
  } = {},
): Traffic {
  const { seed = 1, kinds = DEFAULT_KINDS, area = 'campus', clear = () => true, canRelocate, convoy } = options
  const random = createRandom(seed)
  const lanes = connected(buildLanes(life, area, clear))
  const owners = new Int16Array(life.nodes.length).fill(-1)
  const probe = { x: 0, z: 0 }
  /** where a vehicle would stand, set by `poseAt` */
  const pose = { x: 0, z: 0, heading: 0, rearX: 0, rearZ: 0, steer: 0 }
  let carry = 0
  let relocations = 0
  let actors: Actors = {}
  /** Whom and what a driver minds just now: people, other traffic, vehicles that stand or are the visitor's. */
  const near = { people: [] as { x: number; z: number }[], traffic: [] as VehicleBody[], vehicles: [] as VehicleBody[], any: false }
  /** Notes all that is within `reach` metres of a driver, who asks for nothing else while on the way. */
  const lookRound = ({ body }: Driver, reach: number) => {
    const { x, z } = body
    const { people, traffic, vehicles } = near
    const close = (other: VehicleBody) => squared(other.x - x, other.z - z) < (reach + VEHICLE_SPECS[other.kind].lengthM / 2) ** 2
    people.length = traffic.length = vehicles.length = 0
    for (const person of actors.people ?? NONE) if (squared(person.x - x, person.z - z) < reach * reach) people.push(person)
    for (const other of drivers) if (other.body !== body && close(other.body)) traffic.push(other.body)
    for (const other of actors.vehicles ?? NONE) if (close(other)) vehicles.push(other)
    const { player } = actors
    near.any = people.length + traffic.length + vehicles.length > 0 || (!!player && squared(player[0] - x, player[1] - z) < reach * reach)
  }

  const round = convoy ? convoyRound(lanes, convoy.from, convoy.via) : []
  /** How far along the round each of its paths begins, and the whole way round. */
  const roundAt = round.map((_, i) => round.slice(0, i).reduce((sum, path) => sum + path.length, 0))
  const roundM = round.reduce((sum, path) => sum + path.length, 0)

  const fillRoute = ({ route, convoy: member }: Driver) => {
    while (route.length < 5) {
      if (member) {
        route.push(round[(member.at + route.length) % round.length])
        continue
      }
      const next = route[route.length - 1].next
      route.push(next[Math.floor(random() * next.length)])
    }
  }

  /** Point `distance` metres along the route from the start of its first path. */
  const onRoute = (route: Path[], distance: number, out: { x: number; z: number }) => {
    let d = distance
    let i = 0
    while (i < route.length - 1 && d > route[i].length) d -= route[i++].length
    pointOn(route[i], d, out)
  }

  /** The front axle runs on the lane, `s` metres along it for the middle of the vehicle; the rear axle is drawn after it. */
  const poseAt = ({ route, rear, body }: Driver, s: number) => {
    const { wheelbaseM, rearM } = VEHICLE_SPECS[body.kind]
    const front = s + wheelbaseM - rearM
    onRoute(route, front + 0.35, probe)
    const [wayX, wayZ] = [probe.x, probe.z]
    onRoute(route, front - 0.35, probe)
    const toward = Math.atan2(wayX - probe.x, probe.z - wayZ)
    onRoute(route, front, probe)
    const [dx, dz] = [probe.x - rear.x, probe.z - rear.z]
    const long = lengthOf(dx, dz) || 1
    const [ux, uz] = [dx / long, dz / long]
    pose.rearX = probe.x - ux * wheelbaseM
    pose.rearZ = probe.z - uz * wheelbaseM
    pose.x = pose.rearX + ux * rearM
    pose.z = pose.rearZ + uz * rearM
    pose.heading = Math.atan2(ux, -uz)
    pose.steer = Math.atan2(Math.sin(toward - pose.heading), Math.cos(toward - pose.heading))
  }

  /** Metres between the edge of a circle and a body's footprint; negative where they overlap. */
  const gapTo = (x: number, z: number, r: number, body: VehicleBody): number => {
    const spec = VEHICLE_SPECS[body.kind]
    const radius = spec.widthM / 2
    const fx = Math.sin(body.heading)
    const fz = -Math.cos(body.heading)
    const half = spec.lengthM / 2 - radius
    const along = Math.max(-half, Math.min(half, (x - body.x) * fx + (z - body.z) * fz))
    const dx = x - body.x - fx * along
    const dz = z - body.z - fz * along
    return Math.sqrt(dx * dx + dz * dz) - r - radius
  }
  /** Metres by which a circle reaches into a body's footprint. Most bodies are far off, which the squares tell. */
  const overlap = (x: number, z: number, r: number, body: VehicleBody): number => {
    const dx = x - body.x
    const dz = z - body.z
    const reach = VEHICLE_SPECS[body.kind].lengthM / 2 + r
    return dx * dx + dz * dz < reach * reach ? Math.max(0, -gapTo(x, z, r, body)) : 0
  }

  const PEOPLE = 1
  const TRAFFIC = 2
  /** What `touching` found, and how fast it moves the way `self` faces. */
  const found = { what: 0, speed: 0, beside: false }
  const meet = (self: Driver, what: number, body?: VehicleBody) => {
    found.what = what
    found.speed = body ? Math.max(0, body.speed * Math.cos(body.heading - self.body.heading)) : 0
    return what
  }
  /** What a circle touches: nothing, people or the player with their vehicle, or other traffic. Notes people standing close by, too. */
  const touching = (self: Driver, x: number, z: number, r: number): number => {
    found.what = 0
    found.speed = 0
    found.beside = false
    for (const body of near.traffic) if (overlap(x, z, r, body) > 0) return meet(self, TRAFFIC, body)
    for (const body of near.vehicles) if (overlap(x, z, r, body) > 0) return meet(self, PEOPLE, body)
    const { player } = actors
    if (player) {
      const far = squared(player[0] - x, player[1] - z)
      if (far < (r + PLAYER_RADIUS) ** 2) return meet(self, PEOPLE)
      if (far < (r + PLAYER_RADIUS + BESIDE_M) ** 2) found.beside = true
    }
    const touched = (r + PERSON_RADIUS) ** 2
    const beside = (r + PERSON_RADIUS + BESIDE_M) ** 2
    for (const person of near.people) {
      const far = squared(person.x - x, person.z - z)
      if (far < touched) return meet(self, PEOPLE)
      if (far < beside) found.beside = true
    }
    return 0
  }

  /** Total overlap of this vehicle, at a place, with everything else. */
  const crush = (self: Driver, at: VehiclePose): number => {
    if (!near.any) return 0
    const spec = VEHICLE_SPECS[self.body.kind]
    const r = spec.widthM / 2
    const count = Math.ceil((spec.lengthM - spec.widthM) / r) + 1
    let total = 0
    for (let i = 0; i < count; i += 1) {
      const along = (i / Math.max(1, count - 1) - 0.5) * (spec.lengthM - spec.widthM)
      const x = at.x + Math.sin(at.heading) * along
      const z = at.z - Math.cos(at.heading) * along
      for (const body of near.traffic) total += overlap(x, z, r, body)
      for (const body of near.vehicles) total += overlap(x, z, r, body)
      const { player } = actors
      if (player) total += Math.max(0, r + PLAYER_RADIUS - Math.sqrt(squared(player[0] - x, player[1] - z)))
      const reach = r + PERSON_RADIUS
      for (const person of near.people) {
        const far = squared(person.x - x, person.z - z)
        if (far < reach * reach) total += reach - Math.sqrt(far)
      }
    }
    return total
  }

  const release = (driver: Driver, index: number) => {
    for (const hold of driver.holds) if (owners[hold.node] === index) owners[hold.node] = -1
    driver.holds.length = 0
  }

  /** Set by `place` when `canRelocate` turned a spot down. */
  let refused = false

  /** Sets a driver down `s` metres along its first path, standing still. */
  const settle = (driver: Driver, s: number) => {
    const { body, route, rear } = driver
    driver.s = s
    driver.blockedS = 0
    // The rear axle starts on the lane as well, or straight behind the start of it.
    const { rearM } = VEHICLE_SPECS[body.kind]
    onRoute(route, Math.max(0, s - rearM), rear)
    const [dx, dz] = direction(route[0], false)
    const short = Math.max(0, rearM - s)
    rear.x -= dx * short
    rear.z -= dz * short
    poseAt(driver, s)
    rear.x = pose.rearX
    rear.z = pose.rearZ
    Object.assign(body, { x: pose.x, z: pose.z, heading: pose.heading, speed: 0, along: 0, aside: 0, steer: 0, braking: false, signal: 0 })
    Object.assign(body.last, { x: pose.x, z: pose.z, heading: pose.heading })
  }

  /** Puts a driver on a random lane, well clear of everything; a bus of the convoy stays on its round. */
  const place = (driver: Driver, index: number, allowed?: typeof canRelocate): boolean => {
    refused = false
    lookRound(driver, Infinity)
    const spec = VEHICLE_SPECS[driver.body.kind]
    const player = actors.player ?? actors.vehicles?.[0]
    const playerX = Array.isArray(player) ? player[0] : (player as VehicleBody | undefined)?.x
    const playerZ = Array.isArray(player) ? player[1] : (player as VehicleBody | undefined)?.z
    for (let attempt = 0; attempt < 60; attempt += 1) {
      const pool = driver.convoy ? round : lanes
      const chosen = Math.floor(random() * pool.length)
      const lane = pool[chosen]
      if (lane.length < spec.lengthM + 2) continue
      const s = spec.lengthM / 2 + random() * (lane.length - spec.lengthM - 1)
      pointOn(lane, s, probe)
      const x = probe.x
      const z = probe.z
      if (playerX !== undefined && playerZ !== undefined && lengthOf(x - playerX, z - playerZ) < 60) continue
      if (touching(driver, x, z, spec.lengthM / 2 + 4)) continue
      if (allowed && !allowed({ x: driver.body.x, z: driver.body.z }, { x, z })) {
        refused = true
        continue
      }
      release(driver, index)
      if (driver.convoy) driver.convoy.at = chosen
      driver.route.length = 0
      driver.route.push(lane)
      fillRoute(driver)
      settle(driver, s)
      return true
    }
    return false
  }

  const newDriver = (id: string, kind: VehicleKind, member?: Driver['convoy']): Driver => ({
    body: { id, kind, x: 1e6, z: 1e6, heading: 0, speed: 0, last: { x: 1e6, z: 1e6, heading: 0 }, steer: 0, along: 0, aside: 0, braking: false, signal: 0 },
    rear: { x: 1e6, z: 1e6 },
    route: member ? [round[member.at]] : [],
    s: 0,
    odometer: 0,
    blockedS: 0,
    holds: [],
    convoy: member,
  })
  const drivers: Driver[] = []

  // The convoy sets off nose to tail at the gate end of its round, the last bus at the very start.
  let inFront: Driver | null = null
  for (let i = 0; round.length && i < (convoy?.count ?? 0); i += 1) {
    const along = ((convoy as { count: number }).count - 1 - i) * CONVOY_SPACING_M + VEHICLE_SPECS.bus.lengthM / 2
    let at = round.length - 1
    while (at > 0 && roundAt[at] > along % roundM) at -= 1
    const driver = newDriver(`convoy-${i + 1}`, 'bus', { at, follows: inFront })
    fillRoute(driver)
    settle(driver, (along % roundM) - roundAt[at])
    drivers.push(driver)
    inFront = driver
  }

  // Everyone else finds a free place clear of the convoy, and is listed before it.
  const buses = drivers.length
  kinds.forEach((kind, index) => {
    const driver = newDriver(`traffic-${index + 1}`, kind)
    if (lanes.length && place(driver, index)) drivers.splice(drivers.length - buses, 0, driver)
  })

  /** Metres along the round from a bus to the one in front of it. */
  const behindBy = (driver: Driver, leader: Driver) => {
    const along = (member: Driver) => roundAt[(member.convoy as { at: number }).at] + member.s
    return (along(leader) - along(driver) + roundM) % roundM
  }

  const drive = (driver: Driver, index: number) => {
    const { body, route } = driver
    const spec = VEHICLE_SPECS[body.kind]
    const half = spec.lengthM / 2
    const { speed } = body
    body.last.x = body.x
    body.last.z = body.z
    body.last.heading = body.heading
    let cruise = CRUISE[body.kind]
    const leader = driver.convoy?.follows
    if (leader && behindBy(driver, leader) > CONVOY_STRAGGLE_M) cruise *= 1.3
    /** the speed wanted half a second from now, and what holds it down */
    let wanted = cruise
    let cause = 0
    let waiting = false
    const early = speed * FORESIGHT_S
    const limit = (value: number, why = 0) => {
      if (value >= wanted) return
      wanted = value
      cause = why
    }

    // Bends and junctions on the way: as fast as the turn allows, seen from as far as braking takes.
    body.signal = 0
    const sight = early + (speed * speed) / 3 + 4
    let toPath = -driver.s
    for (let i = 0; i < route.length && toPath < Math.max(sight, SIGNAL_M); i += 1) {
      const { bends, length, node, turn } = route[i]
      if (body.signal === 0 && Math.abs(turn) > SIGNAL_RAD && toPath < SIGNAL_M) body.signal = turn > 0 ? 1 : -1
      if (node >= 0) limit(slow(CROSSING, toPath - half - early))
      const step = length / (bends.length - 1)
      for (let k = Math.max(0, Math.floor(-toPath / step)); k < bends.length && toPath + k * step < sight; k += 2) {
        const bend = Math.max(bends[k], bends[k + 1] ?? 0)
        if (bend > 0.01) limit(slow(Math.max(1.7, Math.sqrt(SIDEWAYS[body.kind] / bend)), toPath + k * step - early - 1))
      }
      toPath += length
    }

    // Junction ahead: wait at the line until it is ours.
    let toNext = route[0].length - driver.s
    for (let i = 1; i < 4; i += 1) {
      const path = route[i]
      if (path.node >= 0 && owners[path.node] !== index) {
        const line = toNext - half - 0.3
        if (line < 12) {
          if (owners[path.node] === -1 && line > -0.5) {
            owners[path.node] = index
            driver.holds.push({ node: path.node, until: driver.odometer + toNext + path.length + half + 1 })
            continue
          }
          if (line > -0.5) {
            limit(halt(line - early))
            waiting = line < 0.5
          }
        }
        break
      }
      toNext += path.length
    }

    // Anything in the lane ahead, and people right beside it.
    const look = early + (speed * speed) / 4.4 + GAP_M + 3.5
    // As far as it looks, and some metres more: its width, the room it leaves them, and what bends take it off its lane.
    lookRound(driver, half + look + 6)
    let careful = false
    for (let d = 0.3; near.any && d <= look; d += 0.7) {
      onRoute(route, driver.s + half - spec.widthM / 2 + d, probe)
      if (touching(driver, probe.x, probe.z, spec.widthM / 2 + 0.02)) {
        limit(slow(found.speed, d - GAP_M - early - found.speed * 0.7), found.what)
        break
      }
      if (found.beside && !careful) {
        careful = true
        limit(slow(CAREFUL, d - early))
      }
    }

    // The foot moves over to the pedal at its own pace, unless it is an emergency.
    let gain = Math.min((wanted - speed) / FORESIGHT_S, spec.accel * 0.5 * (1 - (speed / (cruise * 1.02)) ** 4))
    if (gain > -HARD) gain = Math.max(body.along - EASE_BRAKE * STEP_S, Math.min(body.along + EASE_IN * STEP_S, gain))
    gain = Math.max(-spec.brake, gain)
    let now = Math.max(0, speed + gain * STEP_S)
    // Nobody creeps up on a gap of a few centimetres.
    if (speed < 0.2 && wanted < (speed === 0 ? 0.7 : 0.2)) now = 0
    body.along = now === 0 ? 0 : (now - speed) / STEP_S
    body.braking = now === 0 || gain < -0.6
    body.aside = 0

    if (now > 0) {
      const s = driver.s + now * STEP_S
      const before = crush(driver, body)
      poseAt(driver, s)
      const after = crush(driver, pose)
      if (after > 0 && after >= before) {
        // Never drive into anything, whatever the look-ahead missed.
        cause = touching(driver, pose.x, pose.z, half) || TRAFFIC
        now = 0
        body.along = 0
        body.braking = true
      } else {
        const turned = Math.atan2(Math.sin(pose.heading - body.heading), Math.cos(pose.heading - body.heading))
        body.aside = (turned / STEP_S) * now
        body.x = pose.x
        body.z = pose.z
        body.heading = pose.heading
        body.steer = Math.max(-spec.maxSteer, Math.min(spec.maxSteer, pose.steer))
        driver.rear.x = pose.rearX
        driver.rear.z = pose.rearZ
        driver.odometer += now * STEP_S
        driver.s = s
        while (driver.s > route[0].length) {
          driver.s -= route[0].length
          route.shift()
          if (driver.convoy) driver.convoy.at = (driver.convoy.at + 1) % round.length
          fillRoute(driver)
        }
      }
    }
    body.speed = now

    for (let i = driver.holds.length - 1; i >= 0; i -= 1) {
      const hold = driver.holds[i]
      if (driver.odometer < hold.until) continue
      if (owners[hold.node] === index) owners[hold.node] = -1
      driver.holds.splice(i, 1)
    }

    driver.blockedS = body.speed < 0.15 ? driver.blockedS + STEP_S : 0
    const patience = cause === TRAFFIC || waiting ? RELOCATE_TRAFFIC_S + index : RELOCATE_ANY_S
    if (driver.blockedS > patience) {
      if (place(driver, index, canRelocate)) relocations += 1
      else if (refused) driver.blockedS = patience - RETRY_S
    }
  }

  return {
    vehicles: drivers.map((driver) => driver.body),
    get relocations() {
      return relocations
    },
    get share() {
      return Math.max(0, Math.min(1, carry / STEP_S))
    },
    step(dt, next = {}) {
      actors = next
      carry += Math.max(0, Math.min(0.25, dt))
      while (carry >= STEP_S - 1e-9) {
        for (let i = 0; i < drivers.length; i += 1) drive(drivers[i], i)
        carry -= STEP_S
      }
    },
  }
}
