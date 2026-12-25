/**
 * A few vehicles following the road graph on the left (India). Junctions are taken
 * one vehicle at a time, anything in the lane ahead is stopped for, and a vehicle
 * that stays stuck is moved elsewhere, so no deadlock is permanent.
 */
import type { LifeData, VehicleKind } from '../contracts'
import type { Actors } from './actors'
import { createRandom } from './random'
import { VEHICLE_SPECS, type VehicleBody } from './vehicle'

const STEP_S = 1 / 30
const GAP_M = 1.6
const COMFORT_BRAKE = 3
const PERSON_RADIUS = 0.35
const PLAYER_RADIUS = 0.5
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
const CRUISE: Record<VehicleKind, number> = { car: 7, motorbike: 7.5, rickshaw: 5.5, bicycle: 3.5, bus: 5 }
const DEFAULT_KINDS: VehicleKind[] = ['car']

interface Path {
  xs: number[]
  zs: number[]
  /** distance along the path at each point */
  at: number[]
  length: number
  /** junction node this path crosses, or -1 */
  node: number
  next: Path[]
}

export interface TrafficVehicle extends VehicleBody {
  id: string
}

interface Driver {
  body: TrafficVehicle
  route: Path[]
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
  step(dt: number, actors?: Actors): void
}

function makePath(points: [number, number][], node: number): Path {
  const xs: number[] = []
  const zs: number[] = []
  const at: number[] = []
  let length = 0
  for (const [x, z] of points) {
    if (xs.length) {
      const d = Math.hypot(x - xs[xs.length - 1], z - zs[zs.length - 1])
      if (d < 1e-6) continue
      length += d
    }
    xs.push(x)
    zs.push(z)
    at.push(length)
  }
  return { xs, zs, at, length, node, next: [] }
}

/** Offsets a centreline to the left of travel and shortens both ends to leave room for turns. */
function lanePoints(points: [number, number][], offset: number): [number, number][] {
  const centre = makePath(points, -1)
  const trim = Math.min(4, centre.length * 0.35)
  const out = { x: 0, z: 0 }
  const picks = [trim, ...centre.at.filter((d) => d > trim && d < centre.length - trim), centre.length - trim]
  return picks.map((d) => {
    pointOn(centre, d, out)
    const x = out.x
    const z = out.z
    pointOn(centre, d + 0.5, out)
    const ax = out.x
    const az = out.z
    pointOn(centre, d - 0.5, out)
    const length = Math.hypot(ax - out.x, az - out.z) || 1
    const dx = (ax - out.x) / length
    const dz = (az - out.z) / length
    return [x + dz * offset, z - dx * offset]
  })
}

function pointOn(path: Path, s: number, out: { x: number; z: number }): void {
  const { xs, zs, at } = path
  let i = 1
  while (i < at.length - 1 && at[i] < s) i += 1
  const span = at[i] - at[i - 1] || 1
  const t = Math.max(0, Math.min(1, (s - at[i - 1]) / span))
  out.x = xs[i - 1] + (xs[i] - xs[i - 1]) * t
  out.z = zs[i - 1] + (zs[i] - zs[i - 1]) * t
}

function direction(path: Path, end: boolean): [number, number] {
  const n = path.xs.length
  const [i, j] = end ? [n - 2, n - 1] : [0, 1]
  const length = Math.hypot(path.xs[j] - path.xs[i], path.zs[j] - path.zs[i]) || 1
  return [(path.xs[j] - path.xs[i]) / length, (path.zs[j] - path.zs[i]) / length]
}

function connector(from: Path, to: Path, node: number, uTurn: boolean): Path {
  const x0 = from.xs[from.xs.length - 1]
  const z0 = from.zs[from.zs.length - 1]
  const [ax, az] = direction(from, true)
  const [bx, bz] = direction(to, false)
  const reach = uTurn ? 4 : Math.hypot(to.xs[0] - x0, to.zs[0] - z0) * 0.45
  const points: [number, number][] = []
  for (let k = 0; k <= 14; k += 1) {
    const t = k / 14
    const u = 1 - t
    points.push([
      u * u * u * x0 + 3 * u * u * t * (x0 + ax * reach) + 3 * u * t * t * (to.xs[0] - bx * reach) + t * t * t * to.xs[0],
      u * u * u * z0 + 3 * u * u * t * (z0 + az * reach) + 3 * u * t * t * (to.zs[0] - bz * reach) + t * t * t * to.zs[0],
    ])
  }
  const path = makePath(points, node)
  path.next.push(to)
  return path
}

function buildLanes(life: LifeData, area: 'campus' | 'outside' | 'any'): Path[] {
  const starts = life.nodes.map((): Path[] => [])
  const ends = life.nodes.map((): { lane: Path; reverse: Path }[] => [])
  const lanes: Path[] = []
  for (const edge of life.edges) {
    if (edge.use !== 'vehicle' || (area !== 'any' && edge.area !== area) || edge.lengthM < 2) continue
    const offset = Math.min(edge.widthM / 4, 2.75)
    const forward = makePath(lanePoints(edge.points, offset), -1)
    const backward = makePath(lanePoints([...edge.points].reverse(), offset), -1)
    lanes.push(forward, backward)
    starts[edge.a].push(forward)
    starts[edge.b].push(backward)
    ends[edge.b].push({ lane: forward, reverse: backward })
    ends[edge.a].push({ lane: backward, reverse: forward })
  }
  ends.forEach((incoming, node) => {
    const junction = starts[node].length >= 3 ? node : -1
    for (const { lane, reverse } of incoming) {
      const onward = starts[node].filter((out) => out !== reverse)
      // A dead end (or the edge of the chosen area) turns round.
      for (const out of onward.length ? onward : [reverse]) lane.next.push(connector(lane, out, junction, out === reverse))
    }
  })
  return lanes
}

/** The largest connected part of the lanes: on a road cut off from it, a vehicle would go up and down for ever. */
function connected(lanes: Path[]): Path[] {
  const left = new Set(lanes)
  let largest: Path[] = []
  for (const lane of left) {
    left.delete(lane)
    const part = [lane]
    for (const { next } of part) for (const turn of next) for (const onward of turn.next) if (left.delete(onward)) part.push(onward)
    if (part.length > largest.length) largest = part
  }
  return lanes.filter((lane) => largest.includes(lane))
}

const headingWest = (path: Path) => path.xs[path.xs.length - 1] - path.xs[0] < -path.length * 0.8

/** Metres from a point to the nearest point of a path. */
function distanceTo(path: Path, [x, z]: [number, number]): number {
  const probe = { x: 0, z: 0 }
  let best = Infinity
  for (let s = 0; s <= path.length; s += 2) {
    pointOn(path, s, probe)
    best = Math.min(best, Math.hypot(probe.x - x, probe.z - z))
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
    /** May veto moving a stuck vehicle, e.g. when either place is on screen. Not used at start-up. */
    canRelocate?: (from: { x: number; z: number }, to: { x: number; z: number }) => boolean
    /**
     * College buses that follow one another in from the gate at `from` and round the campus by `via`.
     * They come after `kinds` in `vehicles`.
     */
    convoy?: { count: number; from: [number, number]; via?: [number, number] }
  } = {},
): Traffic {
  const { seed = 1, kinds = DEFAULT_KINDS, area = 'campus', canRelocate, convoy } = options
  const random = createRandom(seed)
  const lanes = connected(buildLanes(life, area))
  const owners = new Int16Array(life.nodes.length).fill(-1)
  const probe = { x: 0, z: 0 }
  const ahead = { x: 0, z: 0 }
  const behind = { x: 0, z: 0 }
  const pose = { x: 0, z: 0, heading: 0 }
  let carry = 0
  let relocations = 0
  let actors: Actors = {}

  const round = convoy ? convoyRound(lanes, convoy.from, convoy.via) : []
  /** How far along the round each of its paths begins, and the whole way round. */
  const roundAt = round.map((_, i) => round.slice(0, i).reduce((sum, path) => sum + path.length, 0))
  const roundM = round.reduce((sum, path) => sum + path.length, 0)

  const fillRoute = ({ route, convoy: member }: Driver) => {
    while (route.length < 4) {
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

  const poseAt = (driver: Driver, s: number) => {
    onRoute(driver.route, s, probe)
    onRoute(driver.route, s + 1.2, ahead)
    onRoute(driver.route, Math.max(0, s - 1.2), behind)
    pose.x = probe.x
    pose.z = probe.z
    pose.heading = Math.atan2(ahead.x - behind.x, behind.z - ahead.z)
  }

  /** Deepest overlap of a circle with a body's footprint; 0 when apart. */
  const overlapBody = (x: number, z: number, r: number, body: VehicleBody): number => {
    const spec = VEHICLE_SPECS[body.kind]
    const radius = spec.widthM / 2
    const reach = r + spec.lengthM / 2
    if (Math.abs(body.x - x) > reach + radius || Math.abs(body.z - z) > reach + radius) return 0
    const fx = Math.sin(body.heading)
    const fz = -Math.cos(body.heading)
    const half = spec.lengthM / 2 - radius
    const along = Math.max(-half, Math.min(half, (x - body.x) * fx + (z - body.z) * fz))
    return Math.max(0, r + radius - Math.hypot(x - body.x - fx * along, z - body.z - fz * along))
  }

  const PEOPLE = 1
  const TRAFFIC = 2
  /** What a circle touches: 0, people or the player, or other traffic. */
  const touching = (self: Driver, x: number, z: number, r: number): number => {
    for (const other of drivers) if (other !== self && overlapBody(x, z, r, other.body) > 0) return TRAFFIC
    for (const body of actors.vehicles ?? []) if (overlapBody(x, z, r, body) > 0) return PEOPLE
    const player = actors.player
    if (player && Math.hypot(player[0] - x, player[1] - z) < r + PLAYER_RADIUS) return PEOPLE
    for (const person of actors.people ?? []) if (Math.hypot(person.x - x, person.z - z) < r + PERSON_RADIUS) return PEOPLE
    return 0
  }

  /** Total overlap of this vehicle, at `pose`, with everything else. */
  const crush = (self: Driver): number => {
    const spec = VEHICLE_SPECS[self.body.kind]
    const r = spec.widthM / 2
    const count = Math.ceil((spec.lengthM - spec.widthM) / r) + 1
    let total = 0
    for (let i = 0; i < count; i += 1) {
      const along = (i / Math.max(1, count - 1) - 0.5) * (spec.lengthM - spec.widthM)
      const x = pose.x + Math.sin(pose.heading) * along
      const z = pose.z - Math.cos(pose.heading) * along
      for (const other of drivers) if (other !== self) total += overlapBody(x, z, r, other.body)
      for (const body of actors.vehicles ?? []) total += overlapBody(x, z, r, body)
      const player = actors.player
      if (player) total += Math.max(0, r + PLAYER_RADIUS - Math.hypot(player[0] - x, player[1] - z))
      for (const person of actors.people ?? []) total += Math.max(0, r + PERSON_RADIUS - Math.hypot(person.x - x, person.z - z))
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
    driver.s = s
    driver.blockedS = 0
    poseAt(driver, s)
    Object.assign(driver.body, { x: pose.x, z: pose.z, heading: pose.heading, speed: 0 })
  }

  /** Puts a driver on a random lane, well clear of everything; a bus of the convoy stays on its round. */
  const place = (driver: Driver, index: number, allowed?: typeof canRelocate): boolean => {
    refused = false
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
      if (playerX !== undefined && playerZ !== undefined && Math.hypot(x - playerX, z - playerZ) < 60) continue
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

  const drivers: Driver[] = []

  // The convoy sets off nose to tail at the gate end of its round, the last bus at the very start.
  let ahead_: Driver | null = null
  for (let i = 0; round.length && i < (convoy?.count ?? 0); i += 1) {
    const along = ((convoy as { count: number }).count - 1 - i) * CONVOY_SPACING_M + VEHICLE_SPECS.bus.lengthM / 2
    let at = round.length - 1
    while (at > 0 && roundAt[at] > along % roundM) at -= 1
    const driver: Driver = {
      body: { id: `convoy-${i + 1}`, kind: 'bus', x: 1e6, z: 1e6, heading: 0, speed: 0 },
      route: [round[at]],
      s: 0,
      odometer: 0,
      blockedS: 0,
      holds: [],
      convoy: { at, follows: ahead_ },
    }
    fillRoute(driver)
    settle(driver, (along % roundM) - roundAt[at])
    drivers.push(driver)
    ahead_ = driver
  }

  // Everyone else finds a free place clear of the convoy, and is listed before it.
  const buses = drivers.length
  kinds.forEach((kind, index) => {
    const driver: Driver = {
      body: { id: `traffic-${index + 1}`, kind, x: 1e6 + index * 100, z: 1e6, heading: 0, speed: 0 },
      route: [],
      s: 0,
      odometer: 0,
      blockedS: 0,
      holds: [],
    }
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
    let target = CRUISE[body.kind]
    const leader = driver.convoy?.follows
    if (leader && behindBy(driver, leader) > CONVOY_STRAGGLE_M) target *= 1.3
    let cause = 0
    let waiting = false

    // Junction ahead: slow down, and wait at the line until it is ours.
    let toNext = route[0].length - driver.s
    if (route[0].node >= 0) target = Math.min(target, 3.2)
    for (let i = 1; i < 3; i += 1) {
      const path = route[i]
      if (path.node >= 0 || path.length < 12) target = Math.min(target, Math.sqrt(3.2 ** 2 + 2 * COMFORT_BRAKE * Math.max(0, toNext - half)))
      if (path.node >= 0 && owners[path.node] !== index) {
        const line = toNext - half - 0.3
        if (line < 9) {
          if (owners[path.node] === -1 && line > -0.5) {
            owners[path.node] = index
            driver.holds.push({ node: path.node, until: driver.odometer + toNext + path.length + half + 1 })
            continue
          }
          if (line > -0.5) {
            target = Math.min(target, Math.sqrt(2 * COMFORT_BRAKE * Math.max(0, line)))
            waiting = line < 0.5
          }
        }
        break
      }
      toNext += path.length
    }

    // Anything in the lane ahead.
    const look = (body.speed * body.speed) / (2 * COMFORT_BRAKE) + GAP_M + 3
    for (let d = 0.3; d <= look; d += 0.7) {
      onRoute(route, driver.s + half - spec.widthM / 2 + d, probe)
      const found = touching(driver, probe.x, probe.z, spec.widthM / 2 + 0.02)
      if (found) {
        const allowed = Math.sqrt(2 * COMFORT_BRAKE * Math.max(0, d - GAP_M))
        if (allowed < target) {
          target = allowed
          cause = found
        }
        break
      }
    }

    body.speed = body.speed < target ? Math.min(target, body.speed + spec.accel * 0.5 * STEP_S) : Math.max(target, body.speed - spec.brake * STEP_S)
    if (body.speed < 0.15 && target < 0.15) body.speed = 0

    if (body.speed > 0) {
      const s = driver.s + body.speed * STEP_S
      const current = { x: body.x, z: body.z, heading: body.heading }
      pose.x = current.x
      pose.z = current.z
      pose.heading = current.heading
      const before = crush(driver)
      poseAt(driver, s)
      const after = crush(driver)
      if (after > 0 && after >= before) {
        // Never drive into anything, whatever the look-ahead missed.
        cause = touching(driver, pose.x, pose.z, half) || TRAFFIC
        body.speed = 0
      } else {
        poseAt(driver, s)
        body.x = pose.x
        body.z = pose.z
        body.heading = pose.heading
        driver.odometer += body.speed * STEP_S
        driver.s = s
        while (driver.s > route[0].length) {
          driver.s -= route[0].length
          route.shift()
          if (driver.convoy) driver.convoy.at = (driver.convoy.at + 1) % round.length
          fillRoute(driver)
        }
      }
    }

    for (let i = driver.holds.length - 1; i >= 0; i -= 1) {
      const hold = driver.holds[i]
      if (driver.odometer < hold.until) continue
      if (owners[hold.node] === index) owners[hold.node] = -1
      driver.holds.splice(i, 1)
    }

    driver.blockedS = body.speed < 0.15 ? driver.blockedS + STEP_S : 0
    const limit = cause === TRAFFIC || waiting ? RELOCATE_TRAFFIC_S + index : RELOCATE_ANY_S
    if (driver.blockedS > limit) {
      if (place(driver, index, canRelocate)) relocations += 1
      else if (refused) driver.blockedS = limit - RETRY_S
    }
  }

  return {
    vehicles: drivers.map((driver) => driver.body),
    get relocations() {
      return relocations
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
