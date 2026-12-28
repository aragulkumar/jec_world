/**
 * People on foot: alone, in twos and in threes beside campus roads and on footways, stopping now and
 * then, and others who stand or sit together. All of them are invented (estimated) people.
 *
 * Everybody has a velocity that changes gradually. Where someone wants to go follows from the way
 * they take, the company they keep and whoever comes towards them; only what must never happen, two
 * people in one place or somebody inside a wall or a vehicle, is put right at once.
 */
import type { LifeData } from '../contracts'
import { lengthOf } from '../data/plane'
import type { Actors } from './actors'
import type { Obstacles } from './obstacles'
import { createRandom } from './random'
import { VEHICLE_SPECS } from './vehicle'

const STEP_S = 1 / 30
const RADIUS = 0.25
/** No two people come closer than this. */
const SPACING = 0.55
/** What strangers like to keep between them when they pass. */
const COMFORT_M = 0.85
/** People aim this many seconds ahead of themselves, which rounds off corners. */
const AIM_S = 0.8
/** m/s² of ordinary walking, and of getting out of the way of a vehicle. */
const EASY = 1.7
const URGENT = 9
/** Plaza walks draw more people per metre than the pavement beside a road. */
const FOOT_DRAW = 4
/** People mind others who are this close, and vehicles in a radius that grows with their speed. */
const MIND_M = 5
/** Who is near whom is worked out anew once somebody has gone this far; a jump out of the way in between may be as long as `JUMP_M`. */
const DRIFT_M = 0.6
const JUMP_M = 0.65

export interface CrowdPerson {
  x: number
  z: number
  /** same convention as WalkStatus */
  heading: number
  /** m/s */
  speed: number
  pose: 'walk' | 'stand' | 'sit'
  /** height of what someone sits on, 0 for the ground */
  seatM: number
  busy: 'talk' | 'phone' | null
  /** is saying something */
  speaking: boolean
  /** whom they look at */
  look: { x: number; z: number } | null
  /** counts those who watch the gate; everybody else has none */
  guard?: number
}

/** A place to sit; those with the same `bench` sit together. */
export interface Seat {
  x: number
  z: number
  heading: number
  heightM: number
  bench: number
}

export interface Crowd {
  /** stable objects, updated in place; usable directly as traffic's `actors.people` */
  readonly people: readonly CrowdPerson[]
  step(dt: number, actors?: Actors): void
}

interface Path {
  xs: number[]
  zs: number[]
  at: number[]
  length: number
  /** how likely a walker is to start here */
  weight: number
  next: Path[]
  reverse: Path | null
}

/** A point of a path and the direction there. */
interface Spot {
  x: number
  z: number
  fx: number
  fz: number
}

/** People who belong together. */
interface Party {
  members: Agent[]
  /** what they walk along; null for those who stay where they are */
  path: Path | null
  /** how far along it the point is that they walk after */
  s: number
  /** how far that point still is from the path, after a turn-off or on the way across a road */
  ox: number
  oz: number
  /** smoothed direction, and the point itself */
  fx: number
  fz: number
  x: number
  z: number
  pace: number
  /** seconds until they stop, or while stopped until they go on */
  timer: number
  halted: boolean
  /** seconds they still wait for a road to be clear */
  waitS: number
  blockedS: number
  /** member who talks, -1 for nobody, and for how much longer */
  speaker: number
  turnS: number
}

interface Agent {
  body: CrowdPerson
  party: Party
  /** after the last step, and before it */
  x: number
  z: number
  heading: number
  px: number
  pz: number
  ph: number
  vx: number
  vz: number
  /** place in a walking party: metres behind its point and to the left of it */
  back: number
  left: number
  /** where someone who stays keeps to */
  homeX: number
  homeZ: number
  homeTurn: number
  seat: number | null
  /** where a guard belongs, and the way they face when nobody comes */
  post: LifeData['guards'][number] | null
  /** seconds until they look elsewhere, shift their feet, put the phone away */
  lookS: number
  shiftS: number
  phoneS: number
  /** where they were found to be clear of walls and posts */
  freeX: number
  freeZ: number
  /** where they were when it was last worked out who is near whom, and whom they may have to mind since then */
  wasX: number
  wasZ: number
  near: Agent[]
}

/** Somebody to keep clear of, and how they move. */
type Mover = Pick<Agent, 'x' | 'z' | 'vx' | 'vz'>
const apart2 = (a: Mover, b: Mover) => (b.x - a.x) ** 2 + (b.z - a.z) ** 2

/** What people need to know of a vehicle, worked out once for everybody. */
interface Hazard {
  x: number
  z: number
  fx: number
  fz: number
  speed: number
  /** metres it covers while people get out of its way, and the distance at which they look at it at all */
  ahead: number
  reach: number
  halfWidth: number
  halfLength: number
}

function buildPaths(life: LifeData, obstacles: Obstacles): Path[] {
  const starts = life.nodes.map((): Path[] => [])
  const ends: { path: Path; node: number }[] = []
  const paths: Path[] = []
  for (const edge of life.edges) {
    if (edge.area !== 'campus' || edge.lengthM < 3) continue
    // Just off the carriageway, on the left of the direction of travel.
    const offset = edge.use === 'vehicle' ? edge.widthM / 2 + 0.5 : 0.35
    const make = (points: [number, number][]): Path => {
      const path: Path = { xs: [], zs: [], at: [], length: 0, weight: 0, next: [], reverse: null }
      for (let i = 1; i < points.length; i += 1) {
        const [ax, az] = points[i - 1]
        const [bx, bz] = points[i]
        const length = lengthOf(bx - ax, bz - az)
        const dx = (bx - ax) / length
        const dz = (bz - az) / length
        const count = Math.max(1, Math.ceil(length / 2))
        for (let k = i === 1 ? 0 : 1; k <= count; k += 1) {
          const point = { x: ax + (bx - ax) * (k / count) + dz * offset, z: az + (bz - az) * (k / count) - dx * offset }
          if (obstacles.solid(point.x, point.z)) {
            point.x -= dz * offset
            point.z += dx * offset
          }
          obstacles.resolve(point, RADIUS + 0.15)
          const last = path.xs.length - 1
          if (last >= 0) path.length += lengthOf(point.x - path.xs[last], point.z - path.zs[last])
          path.xs.push(point.x)
          path.zs.push(point.z)
          path.at.push(path.length)
        }
      }
      path.weight = path.length * (edge.use === 'foot' ? FOOT_DRAW : 1)
      return path
    }
    const forward = make(edge.points)
    const backward = make([...edge.points].reverse())
    forward.reverse = backward
    backward.reverse = forward
    paths.push(forward, backward)
    starts[edge.a].push(forward)
    starts[edge.b].push(backward)
    ends.push({ path: forward, node: edge.b }, { path: backward, node: edge.a })
  }
  for (const { path, node } of ends) {
    const onward = starts[node].filter((out) => out !== path.reverse)
    path.next = onward.length ? onward : [path.reverse as Path]
  }
  return paths
}

function pointOn(path: Path, s: number, out: Spot): void {
  const { xs, zs, at } = path
  let low = 1
  let high = at.length - 1
  while (low < high) {
    const middle = (low + high) >> 1
    if (at[middle] < s) low = middle + 1
    else high = middle
  }
  const span = at[low] - at[low - 1] || 1
  const t = Math.max(0, Math.min(1, (s - at[low - 1]) / span))
  const dx = xs[low] - xs[low - 1]
  const dz = zs[low] - zs[low - 1]
  out.x = xs[low - 1] + dx * t
  out.z = zs[low - 1] + dz * t
  out.fx = dx / span
  out.fz = dz / span
}

const turnTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from))
const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value))

/** Places in a walking party of one, two and three: metres back and to the left. */
const RANKS: [back: number, left: number][][] = [[[0, 0]], [[0, 0.62], [0, -0.12]], [[0, 0.62], [0, -0.12], [0.95, 0.28]]]
/** How many walkers go in threes and in twos; the rest go alone. */
const IN_THREES = 0.22
const IN_TWOS = 0.45

export function createCrowd(
  life: LifeData,
  obstacles: Obstacles,
  options: { seed?: number; walkers?: number; gatherings?: boolean; seats?: readonly Seat[] } = {},
): Crowd {
  const { seed = 1, walkers = 40, gatherings = true, seats = [] } = options
  const random = createRandom(seed)
  const between = (low: number, high: number) => low + random() * (high - low)
  const paths = buildPaths(life, obstacles)
  const total = paths.reduce((sum, path) => sum + path.weight, 0)
  const spot: Spot = { x: 0, z: 0, fx: 0, fz: -1 }
  const probe = { x: 0, z: 0 }
  const parties: Party[] = []
  const agents: Agent[] = []
  /** How far the simulation is ahead of the time asked for; what is shown lies between its last two steps. */
  let early = 0

  const anyPath = () => {
    let at = random() * total
    for (const path of paths) if ((at -= path.weight) <= 0) return path
    return paths[paths.length - 1]
  }
  const newParty = (path: Path | null, x: number, z: number, pace: number): Party => {
    const party: Party = {
      members: [], path, s: 0, ox: 0, oz: 0, fx: 0, fz: -1, x, z, pace,
      timer: between(15, 150), halted: false, waitS: 0, blockedS: 0, speaker: -1, turnS: between(0, 3),
    }
    parties.push(party)
    return party
  }
  const join = (party: Party, x: number, z: number, heading: number, seat: number | null): Agent => {
    const body: CrowdPerson = { x, z, heading, speed: 0, pose: seat === null ? 'stand' : 'sit', seatM: seat ?? 0, busy: null, speaking: false, look: null }
    const agent: Agent = {
      body, party, x, z, heading, px: x, pz: z, ph: heading, vx: 0, vz: 0, back: 0, left: 0,
      homeX: x, homeZ: z, homeTurn: heading, seat, post: null, lookS: between(0, 3), shiftS: between(4, 30), phoneS: 0,
      freeX: NaN, freeZ: NaN, wasX: NaN, wasZ: NaN, near: [],
    }
    party.members.push(agent)
    agents.push(agent)
    return agent
  }

  for (let attempt = 0; paths.length && agents.length < walkers && attempt < walkers * 30; attempt += 1) {
    const left = walkers - agents.length
    const share = agents.length / walkers
    const wanted = share < IN_THREES ? 3 : share < IN_THREES + IN_TWOS ? 2 : 1
    const count = Math.min(left, wanted)
    const path = anyPath()
    const s = random() * path.length
    pointOn(path, s, spot)
    const { x, z, fx, fz } = spot
    const places = RANKS[count - 1].map(([back, side]) => ({ x: x - fx * back + fz * side, z: z - fz * back - fx * side }))
    if (places.some((place) => obstacles.solid(place.x, place.z) || agents.some((other) => lengthOf(other.x - place.x, other.z - place.z) < 2))) continue
    // Company slows people down, and so does a phone.
    const phone = count === 1 && random() < 0.28
    const party = newParty(path, x, z, phone ? between(0.88, 1.05) : count === 1 ? between(1.15, 1.6) : count === 2 ? between(1.05, 1.32) : between(1, 1.22))
    party.s = s
    party.fx = fx
    party.fz = fz
    places.forEach((place, index) => {
      const walker = join(party, place.x, place.z, Math.atan2(fx, -fz), null)
      ;[walker.back, walker.left] = RANKS[count - 1][index]
      walker.vx = fx * party.pace
      walker.vz = fz * party.pace
      walker.body.speed = party.pace
      walker.body.pose = 'walk'
      if (phone) {
        walker.phoneS = between(30, 200)
        walker.body.busy = 'phone'
      }
    })
    party.x += fx * party.pace * AIM_S
    party.z += fz * party.pace * AIM_S
    party.s = Math.min(path.length, s + party.pace * AIM_S)
  }
  if (gatherings) {
    for (const group of life.gatherings) {
      const sits = group.pose === 'sit'
      const party = newParty(null, group.x, group.z, 1)
      const turn = random() * Math.PI * 2
      // Close enough to talk to one another; legs on the ground need more room.
      const radius = sits ? 0.5 + 0.12 * group.count : 0.34 + 0.095 * group.count
      for (let i = 0; i < group.count; i += 1) {
        const angle = turn + ((i + between(-0.09, 0.09)) / group.count) * Math.PI * 2
        const x = group.x + Math.sin(angle) * radius
        const z = group.z - Math.cos(angle) * radius
        // Facing the middle of the group, more or less.
        join(party, x, z, Math.atan2(group.x - x, z - group.z) + between(-0.22, 0.22), sits ? 0 : null)
      }
    }
  }
  for (const bench of new Set(seats.map((seat) => seat.bench))) {
    const party = newParty(null, 0, 0, 1)
    for (const seat of seats) if (seat.bench === bench) join(party, seat.x, seat.z, seat.heading, seat.heightM)
  }
  // After everybody else, whose places so do not depend on them.
  life.guards?.forEach((post, index) => {
    const guard = join(newParty(null, post.x, post.z, 1), post.x, post.z, post.heading, null)
    guard.post = post
    guard.body.guard = index
  })
  /** Those who stand or sit on the ground together. Whoever shares a bench keeps to it. */
  const groups = parties
    .filter((party) => !party.path && party.members.length > 1 && !party.members[0].body.seatM)
    .map((party) => ({ party, x: party.x, z: party.z, vx: 0, vz: 0, radius: Math.max(...party.members.map((item) => lengthOf(item.x - party.x, item.z - party.z))) }))
  const visitor: Mover = { x: 0, z: 0, vx: 0, vz: 0 }
  /** Whoever is met one by one; those who stand or sit together are passed as a group. */
  const single = agents.filter(({ party }) => party.path || party.members.length === 1)
  /** Two by two everybody who may touch before it is worked out anew, in the order of `agents`. */
  const pairs: Agent[] = []
  const hazards: Hazard[] = []
  let hazardous = 0

  /** Works out who is near whom, if somebody has gone far enough since the last time. */
  const sortOut = () => {
    if (agents.every((self) => Math.abs(self.x - self.wasX) <= DRIFT_M && Math.abs(self.z - self.wasZ) <= DRIFT_M)) return
    const touch = SPACING + 2 * DRIFT_M + JUMP_M
    const mind = MIND_M + 2 * (DRIFT_M + JUMP_M)
    pairs.length = 0
    for (let i = 0; i < agents.length; i += 1) {
      const self = agents[i]
      self.wasX = self.x
      self.wasZ = self.z
      self.near.length = 0
      for (const other of single) {
        if (other.party !== self.party && Math.abs(other.x - self.x) < mind && Math.abs(other.z - self.z) < mind) self.near.push(other)
      }
      for (let j = i + 1; j < agents.length; j += 1) {
        const other = agents[j]
        if (Math.abs(other.x - self.x) < touch && Math.abs(other.z - self.z) < touch) pairs.push(self, other)
      }
    }
  }

  const lookOut = (vehicles: Actors['vehicles'] = []) => {
    hazardous = vehicles.length
    for (let i = 0; i < hazardous; i += 1) {
      const { x, z, heading, speed: goes, intent, kind } = vehicles[i]
      const { lengthM, widthM } = VEHICLE_SPECS[kind]
      const hazard = (hazards[i] ??= { x: 0, z: 0, fx: 0, fz: 0, speed: 0, ahead: 0, reach: 0, halfWidth: 0, halfLength: 0 })
      // Way is made for a driver who wants to go, before the vehicle moves.
      const speed = intent ?? goes
      hazard.x = x
      hazard.z = z
      hazard.fx = Math.sin(heading)
      hazard.fz = -Math.cos(heading)
      hazard.speed = speed
      hazard.ahead = Math.abs(speed) * 1.6
      hazard.reach = lengthM / 2 + hazard.ahead + 2
      hazard.halfWidth = widthM / 2
      hazard.halfLength = lengthM / 2
    }
  }

  /** Who talks, and who looks at whom. */
  const converse = (party: Party) => {
    const { members } = party
    const still = !party.path || party.halted
    party.turnS -= STEP_S
    if (party.turnS <= 0) {
      const before = party.speaker
      const quiet = random() < (still ? 0.14 : 0.45) || members.length < 2
      party.speaker = quiet ? -1 : (Math.max(0, before) + 1 + Math.floor(random() * (members.length - 1))) % members.length
      party.turnS = quiet ? between(1, still ? 3 : 9) : between(1.8, 7)
      // The others turn to whoever has begun to speak, each a little later.
      if (party.speaker >= 0) for (const member of members) member.lookS = Math.min(member.lookS, between(0.15, 0.8))
    }
    for (let index = 0; index < members.length; index += 1) {
      const self = members[index]
      const { body } = self
      self.phoneS = Math.max(0, self.phoneS - STEP_S)
      const speaking = index === party.speaker
      body.speaking = speaking
      if (speaking && still) self.phoneS = 0
      self.lookS -= STEP_S
      if (self.lookS <= 0) {
        const others = members.length - 1
        const pick = others > 0 ? members[(index + 1 + Math.floor(random() * others)) % members.length].body : null
        const heard = party.speaker >= 0 && !speaking ? members[party.speaker].body : pick
        if (still) {
          body.look = random() < 0.82 ? heard : null
          self.lookS = between(1.2, 4.5)
          if (!speaking && self.seat === null && others > 0 && random() < 0.05) self.phoneS = between(6, 18)
        } else {
          // Walking side by side people look ahead and only glance at each other.
          const glance = body.look === null && party.speaker >= 0 && random() < 0.6
          body.look = glance ? heard : null
          self.lookS = glance ? between(0.8, 1.9) : between(1.5, 4)
        }
      }
      body.busy = self.phoneS > 0 ? 'phone' : members.length > 1 && still ? 'talk' : null
      if (body.busy === 'phone') body.look = null
    }
  }

  /** Guards turn to whoever comes: a vehicle, the visitor, somebody on foot. */
  const watch = (self: Agent, post: LifeData['guards'][number], actors: Actors) => {
    let nearest = 1
    const see = (x: number, z: number, reach: number) => {
      const share = lengthOf(x - self.x, z - self.z) / reach
      if (share >= nearest) return
      nearest = share
      probe.x = x
      probe.z = z
    }
    for (const vehicle of actors.vehicles ?? []) if (Math.abs(vehicle.speed) > 0.5) see(vehicle.x, vehicle.z, 24)
    if (actors.player) see(actors.player[0], actors.player[1], 11)
    for (let i = 0; i < single.length; i += 1) {
      const other = single[i]
      if (other.party.path && !other.party.halted && Math.abs(other.x - self.x) < 8) see(other.x, other.z, 8)
    }
    const aside = nearest < 1 ? turnTo(post.heading, Math.atan2(probe.x - self.x, self.z - probe.z)) : 0
    // Nobody turns their back to the road for somebody behind them.
    const heeded = nearest < 1 && Math.abs(aside) < 2.2
    self.body.look = heeded ? { x: probe.x, z: probe.z } : null
    self.homeTurn = post.heading + (heeded ? clamp(aside, -1.2, 1.2) * 0.7 : 0)
  }

  /** Whether a vehicle is about to drive through the way across a road. */
  const roadBusy = (party: Party, actors: Actors) =>
    (actors.vehicles ?? []).some((vehicle) => {
      if (Math.abs(vehicle.speed) < 0.6) return false
      const [fx, fz] = [Math.sin(vehicle.heading), -Math.cos(vehicle.heading)]
      const [dx, dz] = [party.x - party.ox / 2 - vehicle.x, party.z - party.oz / 2 - vehicle.z]
      const along = dx * fx + dz * fz
      return along > -3 && along < 5 + vehicle.speed * 4 && Math.abs(dx * -fz + dz * fx) < 4 + lengthOf(party.ox, party.oz) / 2
    })

  /** Moves the point on that a walking party follows. */
  const lead = (party: Party, actors: Actors) => {
    const path = party.path as Path
    const { members } = party
    party.timer -= STEP_S
    if (party.halted) {
      if (party.timer > 0) return
      party.halted = false
      party.timer = between(50, 190)
      if (members.length === 1 && random() > 0.3) members[0].phoneS = 0
    } else if (party.timer <= 0) {
      const clear = party.s > 2 && party.s < path.length - 4 && lengthOf(party.ox, party.oz) < 0.2
      if (!clear || agents.some((other) => other.party !== party && lengthOf(other.x - members[0].x, other.z - members[0].z) < 2.5)) party.timer = 2
      else halt(party)
      if (party.halted) return
    }

    // It waits for those who fall behind.
    let behind = 0
    for (const item of members) behind += lengthOf(slotX(item) - item.x, slotZ(item) - item.z)
    const lag = behind / members.length - party.pace * AIM_S
    let go = party.pace * STEP_S * clamp(1.6 - lag * 1.6, 0, 1)
    if (party.waitS > 0) {
      party.waitS = roadBusy(party, actors) ? party.waitS - STEP_S : 0
      go = 0
    }
    const off = lengthOf(party.ox, party.oz)
    if (off > 0) {
      // Across and along at once, no faster than they walk.
      const keep = Math.max(0, off - go * 0.8) / off
      party.ox *= keep
      party.oz *= keep
      if (off > 0.15) go *= 0.62
    }
    party.s += go
    if (party.s >= path.length) {
      pointOn(path, path.length, spot)
      const [x, z] = [spot.x + party.ox, spot.z + party.oz]
      const next = path.next[Math.floor(random() * path.next.length)]
      take(party, next, 0, x, z)
      party.waitS = lengthOf(party.ox, party.oz) > 2.5 && roadBusy(party, actors) ? 9 : 0
    }
    place(party)
    let speeds = 0
    for (const item of members) speeds += lengthOf(item.vx, item.vz)
    party.blockedS = party.waitS === 0 && speeds / members.length < 0.3 ? party.blockedS + STEP_S : 0
    // Something is in the way for good: turn back.
    if (party.blockedS > 6 && path.reverse) {
      const [x, z] = [members.reduce((sum, item) => sum + item.x, 0) / members.length, members.reduce((sum, item) => sum + item.z, 0) / members.length]
      take(party, path.reverse, Math.max(0, path.reverse.length - party.s), x, z)
      place(party)
    }
  }

  /** Goes on along another path from `s`, starting out from x, z. */
  const take = (party: Party, path: Path, s: number, x: number, z: number) => {
    pointOn(path, s, spot)
    Object.assign(party, { path, s, ox: x - spot.x, oz: z - spot.z, blockedS: 0 })
  }

  const place = (party: Party) => {
    pointOn(party.path as Path, party.s, spot)
    party.x = spot.x + party.ox
    party.z = spot.z + party.oz
    // The party wheels round corners.
    const ease = STEP_S / 0.45
    const fx = party.fx + (spot.fx - party.fx) * ease
    const fz = party.fz + (spot.fz - party.fz) * ease
    const length = lengthOf(fx, fz)
    if (length > 0.05) [party.fx, party.fz] = [fx / length, fz / length]
    else [party.fx, party.fz] = [spot.fz, -spot.fx]
  }

  const slotX = ({ party, back, left }: Agent) => party.x - party.fx * back + party.fz * left
  const slotZ = ({ party, back, left }: Agent) => party.z - party.fz * back - party.fx * left

  /** The party stops where it is: one alone takes out the phone, company turns to one another. */
  const halt = (party: Party) => {
    const { members } = party
    party.halted = true
    party.timer = members.length > 1 ? between(9, 26) : between(6, 18)
    party.turnS = between(0.2, 1)
    // A step aside, away from the road, so that others can pass.
    const aside = 0.35
    for (const member of members) {
      member.homeX = member.x + member.vx * 0.45 + party.fz * aside
      member.homeZ = member.z + member.vz * 0.45 - party.fx * aside
      member.homeTurn = member.heading + between(-0.7, 0.4)
      member.shiftS = between(5, 14)
    }
    if (members.length === 1) {
      if (random() < 0.75) members[0].phoneS = party.timer
      return
    }
    const [mx, mz] = [members.reduce((sum, item) => sum + item.homeX, 0) / members.length, members.reduce((sum, item) => sum + item.homeZ, 0) / members.length]
    for (const member of members) {
      const [dx, dz] = [member.homeX - mx, member.homeZ - mz]
      const distance = lengthOf(dx, dz) || 1
      const room = Math.max(distance, 0.5 + 0.06 * members.length)
      member.homeX = mx + (dx / distance) * room
      member.homeZ = mz + (dz / distance) * room
      // Open towards the way they were going rather than square to each other.
      member.homeTurn = Math.atan2(-dx + party.fx * 0.25, dz - party.fz * 0.25)
    }
  }

  /** Where someone wants to go, before they mind others. */
  const wish = { x: 0, z: 0 }
  const want = (self: Agent) => {
    const { party } = self
    const going = party.path !== null && !party.halted
    if (going) {
      wish.x = (slotX(self) - self.x) / AIM_S
      wish.z = (slotZ(self) - self.z) / AIM_S
    } else {
      self.shiftS -= STEP_S
      if (self.shiftS <= 0 && self.seat === null) {
        self.shiftS = between(8, 30)
        const { x: aroundX, z: aroundZ } = self.post ?? { x: self.homeX, z: self.homeZ }
        const [x, z] = [aroundX + between(-0.09, 0.09), aroundZ + between(-0.09, 0.09)]
        // Never further than a step from where the group stands.
        const group = groups.find((item) => item.party === party)
        if (!group || Math.abs(lengthOf(x - party.x, z - party.z) - group.radius) < 0.1) [self.homeX, self.homeZ] = [x, z]
        self.homeTurn += between(-0.2, 0.2)
        if (group) self.homeTurn += turnTo(self.homeTurn, Math.atan2(party.x - self.homeX, self.homeZ - party.z)) * 0.4
      }
      wish.x = (self.homeX - self.x) / AIM_S
      wish.z = (self.homeZ - self.z) / AIM_S
      if (lengthOf(wish.x, wish.z) < 0.03) wish.x = wish.z = 0
    }
    const most = going ? party.pace * 1.35 : 1.1
    const speed = lengthOf(wish.x, wish.z)
    if (speed > most) {
      wish.x *= most / speed
      wish.z *= most / speed
    }
  }

  /** Bends the wish so as to pass somebody at a distance of `room`. */
  const pass = (self: Agent, other: Mover, room: number, share: number) => {
    const dx = other.x - self.x
    const dz = other.z - self.z
    const wx = self.vx - other.vx
    const wz = self.vz - other.vz
    const speed2 = wx * wx + wz * wz
    const closing = dx * wx + dz * wz
    if (speed2 < 0.02 || closing <= 0) return
    const t = Math.min(3, closing / speed2)
    if (t >= 3) return
    let mx = dx - wx * t
    let mz = dz - wz * t
    let miss = lengthOf(mx, mz)
    if (miss >= room) return
    if (miss < 0.12) {
      // Straight at each other: both keep to the left.
      const own = lengthOf(self.vx, self.vz) || 1
      mx = -self.vz / own
      mz = self.vx / own
      miss = 1
      const push = Math.min(1, room / Math.max(t, 0.45)) * share
      wish.x -= mx * push
      wish.z -= mz * push
      return
    }
    const push = Math.min(1.1, (room - miss) / Math.max(t, 0.45)) * share
    wish.x -= (mx / miss) * push
    wish.z -= (mz / miss) * push
  }

  /**
   * Leads round a vehicle that stands in the way, by the nearer end or side. `u` and `v` say where
   * someone is as seen from it, to its right and ahead, `hu` and `hv` how much room to give it.
   */
  const round = (u: number, v: number, fx: number, fz: number, hu: number, hv: number) => {
    const speed = lengthOf(wish.x, wish.z)
    if (speed < 0.2) return
    const wu = (wish.x * -fz + wish.z * fx) / speed
    const wv = (wish.x * fx + wish.z * fz) / speed
    // Does the way straight on lead into it within the next metres?
    let enter = 0
    let leave = 2.6
    for (const [at, way, half] of [[u, wu, hu], [v, wv, hv]]) {
      if (Math.abs(way) < 1e-4) {
        if (Math.abs(at) >= half) return
        continue
      }
      const [a, b] = [(-half - at) / way, (half - at) / way]
      enter = Math.max(enter, Math.min(a, b))
      leave = Math.min(leave, Math.max(a, b))
    }
    if (enter >= leave || (Math.abs(u) < hu && Math.abs(v) < hv)) return
    // Along the face in front of them, to the corner that is less of a detour.
    const beside = Math.abs(u) >= hu
    const [at, way, half] = beside ? [v, wv, hv] : [u, wu, hu]
    const [near, far] = [half + 0.15 - at, -half - 0.15 - at]
    const to = Math.abs(near - way * 3) + Math.abs(near) < Math.abs(far - way * 3) + Math.abs(far) ? near : far
    const pace = clamp(Math.abs(to) * 3, 0, speed)
    const [tu, tv] = beside ? [0, Math.sign(to) * pace] : [Math.sign(to) * pace, 0]
    // Keeps some of the way on while it is still far off.
    const keep = clamp((enter - 0.5) / 1.5, 0, 1)
    const mixU = tu + (wu * speed - tu) * keep
    const mixV = tv + (wv * speed - tv) * keep
    wish.x = -fz * mixU + fx * mixV
    wish.z = fx * mixU + fz * mixV
  }

  /** Minds others, the player, vehicles and walls; returns how sudden the change may be. */
  const heed = (self: Agent, actors: Actors): number => {
    const { party } = self
    const moving = self.vx * self.vx + self.vz * self.vz > 0.04
    let sudden = EASY
    if (moving) {
      for (const other of self.near) {
        if (apart2(self, other) <= MIND_M * MIND_M) pass(self, other, COMFORT_M, other.vx * other.vx + other.vz * other.vz > 0.04 ? 0.6 : 1)
      }
      // A group is walked round, not through.
      for (const group of groups) if (group.party !== party && apart2(self, group) < 49) pass(self, group, group.radius + 0.6, 1)
      // Trees, posts and walls: the point they are about to reach is pushed clear of them.
      probe.x = self.x + self.vx * 0.7
      probe.z = self.z + self.vz * 0.7
      const x = probe.x
      const z = probe.z
      obstacles.resolve(probe, RADIUS + 0.12)
      wish.x += (probe.x - x) * 1.6
      wish.z += (probe.z - z) * 1.6
    }
    const player = actors.player
    if (player) {
      const dx = self.x - player[0]
      const dz = self.z - player[1]
      const distance = lengthOf(dx, dz)
      const reach = self.seat === null ? 1.35 : 0.7
      const atHome = !party.path && lengthOf(self.homeX - player[0], self.homeZ - player[1]) < reach
      if (atHome) wish.x = wish.z = 0
      if (distance < reach && distance > 1e-6) {
        const push = clamp((reach - distance) * 4, 0, 1.7)
        // Whatever leads towards the player is left out.
        const toward = Math.min(0, (wish.x * dx + wish.z * dz) / distance)
        wish.x += (dx / distance) * (push - toward)
        wish.z += (dz / distance) * (push - toward)
        sudden = 4
      } else if (moving) {
        visitor.x = player[0]
        visitor.z = player[1]
        pass(self, visitor, 1.2, 1)
      }
    }
    for (let i = 0; i < hazardous; i += 1) {
      const hazard = hazards[i]
      const dx = self.x - hazard.x
      const dz = self.z - hazard.z
      if (Math.abs(dx) > hazard.reach || Math.abs(dz) > hazard.reach) continue
      const { fx, fz, speed, ahead, halfWidth, halfLength } = hazard
      const u = dx * -fz + dz * fx
      let v = dx * fx + dz * fz
      if (speed < 0) v = -v
      const side = u >= 0 ? 1 : -1
      if (Math.abs(speed) < 1) round(u, dx * fx + dz * fz, fx, fz, halfWidth + 0.5, halfLength + 0.5)
      const near = Math.abs(speed) < 1 ? 0.35 : 0.6
      if (Math.abs(u) < halfWidth + near && v > -halfLength - near && v < halfLength + near + ahead) {
        // Out of its way to the side, or away from its ends when it stands.
        const [ends, sides] = [halfLength + near - Math.abs(v), halfWidth + near - Math.abs(u)]
        const lengthwise = Math.abs(speed) < 1 && ends < sides
        const [nx, nz] = lengthwise ? [fx * Math.sign(dx * fx + dz * fz), fz * Math.sign(dx * fx + dz * fz)] : [-fz * side, fx * side]
        const out = clamp((lengthwise ? ends : sides) * 5 + 0.3, 0.4, Math.abs(speed) < 1 ? 1 : 2.6)
        const toward = Math.min(0, wish.x * nx + wish.z * nz)
        wish.x += nx * (out - toward)
        wish.z += nz * (out - toward)
        sudden = Math.abs(speed) < 1 ? 4 : URGENT
        // Never left inside the bodywork.
        const inside = halfWidth + RADIUS - Math.abs(u)
        if (Math.abs(v) < halfLength + RADIUS && inside > 0) {
          self.x += -fz * side * inside
          self.z += fx * side * inside
        }
      }
    }
    return sudden
  }

  const tick = (actors: Actors) => {
    sortOut()
    for (const party of parties) {
      converse(party)
      if (party.path) lead(party, actors)
    }
    for (const self of agents) {
      self.px = self.x
      self.pz = self.z
      self.ph = self.heading
      if (self.post) watch(self, self.post, actors)
      want(self)
      const most = heed(self, actors) * STEP_S
      const ax = wish.x - self.vx
      const az = wish.z - self.vz
      const change = lengthOf(ax, az)
      const share = change > most ? most / change : 1
      self.vx += ax * share
      self.vz += az * share
      if (lengthOf(self.vx, self.vz) < 0.015) self.vx = self.vz = 0
      self.x += self.vx * STEP_S
      self.z += self.vz * STEP_S
    }
    // Somebody may have had to jump out of the way of a vehicle.
    sortOut()
    for (let i = 0; i < pairs.length; i += 2) {
      const a = pairs[i]
      const b = pairs[i + 1]
      const dx = b.x - a.x
      const dz = b.z - a.z
      if (Math.abs(dx) >= SPACING || Math.abs(dz) >= SPACING) continue
      const distance = lengthOf(dx, dz)
      if (distance >= SPACING) continue
      const half = (SPACING - distance) / 2
      // Coincident walkers separate along x.
      const nx = distance > 1e-6 ? dx / distance : 1
      const nz = distance > 1e-6 ? dz / distance : 0
      a.x -= nx * half
      a.z -= nz * half
      b.x += nx * half
      b.z += nz * half
    }
    for (const self of agents) finish(self)
  }

  /** Keeps someone off walls, and turns them the way they go or face. */
  const finish = (self: Agent) => {
    const { body, party } = self
    // Whoever sits on a bench is held by it.
    if (body.seatM > 0) {
      self.x = self.homeX
      self.z = self.homeZ
      return
    }
    const { x, z } = self
    // Most stand still, where there was nothing in the way a moment ago.
    if (x !== self.freeX || z !== self.freeZ) {
      obstacles.resolve(self, RADIUS)
      if (obstacles.solid(self.x, self.z)) {
        self.x = self.px
        self.z = self.pz
      } else if (self.x === x && self.z === z) {
        self.freeX = x
        self.freeZ = z
      }
    }
    const mx = (self.x - self.px) / STEP_S
    const mz = (self.z - self.pz) / STEP_S
    const moved = lengthOf(mx, mz)
    // Held up by something: no speed is saved up behind it.
    if (moved < lengthOf(self.vx, self.vz) - 0.05) {
      self.vx = mx
      self.vz = mz
    }
    const speed = lengthOf(self.vx, self.vz)
    const stays = !party.path || party.halted
    const near = lengthOf(self.x - self.homeX, self.z - self.homeZ) < 0.3
    const wanted = speed > 0.35 || (speed > 0.2 && !near) ? Math.atan2(self.vx, -self.vz) : stays ? self.homeTurn : self.heading
    const turn = wanted === self.heading ? 0 : turnTo(self.heading, wanted)
    self.heading += clamp(turn * 5, -2.8, 2.8) * STEP_S
    body.speed = speed
    body.pose = speed > 0.22 ? 'walk' : self.seat !== null && stays && near ? 'sit' : 'stand'
  }

  /** Puts everybody between the last two steps, `share` of the way. */
  const show = (share: number) => {
    for (const { body, x, z, heading, px, pz, ph } of agents) {
      body.x = px + (x - px) * share
      body.z = pz + (z - pz) * share
      body.heading = ph + (heading - ph) * share
    }
  }

  return {
    people: agents.map((item) => item.body),
    step(dt, actors = {}) {
      const passed = Math.max(0, Math.min(0.25, dt))
      lookOut(actors.vehicles)
      while (early < passed - 1e-9) {
        tick(actors)
        early += STEP_S
      }
      early -= passed
      show(1 - Math.max(0, early) / STEP_S)
    },
  }
}
