/**
 * Walkers beside campus roads and on footways, plus standing and sitting groups.
 * All of them are invented (estimated) people.
 */
import type { CollisionWorld, LifeData } from '../contracts'
import type { Actors } from './actors'
import { createObstacles, type Obstacles } from './obstacles'
import { createRandom } from './random'
import { VEHICLE_SPECS } from './vehicle'

const STEP_S = 1 / 30
const RADIUS = 0.25
const SPACING = 0.55
/** Radians of stride per metre walked: one full cycle every 1.4 m. */
const STRIDE = (Math.PI * 2) / 1.4
/** Plaza walks draw more people per metre than the pavement beside a road. */
const FOOT_DRAW = 4

export interface CrowdPerson {
  x: number
  z: number
  /** same convention as WalkStatus */
  heading: number
  /** stride cycle in radians, advances with distance walked */
  phase: number
  pose: 'walk' | 'stand' | 'sit'
  /** m/s */
  speed: number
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

interface Agent {
  body: CrowdPerson
  pace: number
  /** null for members of a gathering, who keep to `home` */
  path: Path | null
  s: number
  /** displacement from the path, decaying back to zero */
  ox: number
  oz: number
  home: { x: number; z: number; heading: number; pose: 'stand' | 'sit' }
  blockedS: number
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
        const length = Math.hypot(bx - ax, bz - az)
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
          if (last >= 0) path.length += Math.hypot(point.x - path.xs[last], point.z - path.zs[last])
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

function pointOn(path: Path, s: number, out: { x: number; z: number }): void {
  const { xs, zs, at } = path
  let low = 1
  let high = at.length - 1
  while (low < high) {
    const middle = (low + high) >> 1
    if (at[middle] < s) low = middle + 1
    else high = middle
  }
  const t = Math.max(0, Math.min(1, (s - at[low - 1]) / (at[low] - at[low - 1] || 1)))
  out.x = xs[low - 1] + (xs[low] - xs[low - 1]) * t
  out.z = zs[low - 1] + (zs[low] - zs[low - 1]) * t
}

export function createCrowd(
  life: LifeData,
  world: CollisionWorld,
  options: { seed?: number; walkers?: number; gatherings?: boolean } = {},
): Crowd {
  const { seed = 1, walkers = 40, gatherings = true } = options
  const random = createRandom(seed)
  const obstacles = createObstacles(world)
  const paths = buildPaths(life, obstacles)
  const total = paths.reduce((sum, path) => sum + path.weight, 0)
  const target = { x: 0, z: 0 }
  const agents: Agent[] = []
  let carry = 0

  const anyPath = () => {
    let at = random() * total
    for (const path of paths) if ((at -= path.weight) <= 0) return path
    return paths[paths.length - 1]
  }
  const agent = (x: number, z: number, heading: number, pose: CrowdPerson['pose']): Agent => ({
    body: { x, z, heading, phase: random() * Math.PI * 2, pose, speed: 0 },
    pace: 1 + random() * 0.6,
    path: null,
    s: 0,
    ox: 0,
    oz: 0,
    home: { x, z, heading, pose: pose === 'sit' ? 'sit' : 'stand' },
    blockedS: 0,
  })

  for (let attempt = 0; paths.length && agents.length < walkers && attempt < walkers * 30; attempt += 1) {
    const path = anyPath()
    const s = random() * path.length
    pointOn(path, s, target)
    if (obstacles.solid(target.x, target.z)) continue
    if (agents.some((other) => Math.hypot(other.body.x - target.x, other.body.z - target.z) < 2)) continue
    const walker = agent(target.x, target.z, 0, 'walk')
    walker.path = path
    walker.s = s
    agents.push(walker)
  }
  if (gatherings) {
    for (const group of life.gatherings) {
      const turn = random() * Math.PI * 2
      for (let i = 0; i < group.count; i += 1) {
        const angle = turn + (i / group.count) * Math.PI * 2
        const x = group.x + Math.sin(angle) * 0.9
        const z = group.z - Math.cos(angle) * 0.9
        // Facing the middle of the group.
        agents.push(agent(x, z, Math.atan2(group.x - x, z - group.z), group.pose))
      }
    }
  }

  const beforeX = new Float64Array(agents.length)
  const beforeZ = new Float64Array(agents.length)

  /** Moves a walker out of the way of vehicles and the player. */
  const avoid = (body: CrowdPerson, actors: Actors) => {
    const player = actors.player
    if (player) {
      const dx = body.x - player[0]
      const dz = body.z - player[1]
      const distance = Math.hypot(dx, dz)
      if (distance < 1.3 && distance > 1e-6) {
        const move = Math.max(Math.min(1.3 - distance, 2 * STEP_S), 0.6 - distance)
        body.x += (dx / distance) * move
        body.z += (dz / distance) * move
      }
    }
    for (const vehicle of actors.vehicles ?? []) {
      const spec = VEHICLE_SPECS[vehicle.kind]
      const ahead = Math.abs(vehicle.speed) * 1.6
      const reach = spec.lengthM / 2 + ahead + 2
      const dx = body.x - vehicle.x
      const dz = body.z - vehicle.z
      if (Math.abs(dx) > reach || Math.abs(dz) > reach) continue
      const fx = Math.sin(vehicle.heading)
      const fz = -Math.cos(vehicle.heading)
      const u = dx * -fz + dz * fx
      let v = dx * fx + dz * fz
      if (vehicle.speed < 0) v = -v
      const halfWidth = spec.widthM / 2
      const halfLength = spec.lengthM / 2
      const side = u >= 0 ? 1 : -1
      if (Math.abs(u) < halfWidth + 0.6 && v > -halfLength - 0.6 && v < halfLength + 0.6 + ahead) {
        let out = Math.min(halfWidth + 0.6 - Math.abs(u), 2.5 * STEP_S)
        // Never left inside the bodywork.
        if (Math.abs(v) < halfLength + RADIUS) out = Math.max(out, halfWidth + RADIUS - Math.abs(u))
        body.x += -fz * side * out
        body.z += fx * side * out
      }
    }
  }

  const tick = (actors: Actors) => {
    agents.forEach((self, i) => {
      const { body, path, home } = self
      beforeX[i] = body.x
      beforeZ[i] = body.z
      if (path) {
        pointOn(path, self.s, target)
        // The path point only moves on while the walker is keeping up.
        const lag = Math.hypot(body.x - target.x - self.ox, body.z - target.z - self.oz)
        if (lag < 0.8) self.s += self.pace * STEP_S
        if (self.s >= path.length) {
          const next = path.next[Math.floor(random() * path.next.length)]
          self.s = 0
          pointOn(next, 0, target)
          self.ox = body.x - target.x
          self.oz = body.z - target.z
          self.path = next
        } else {
          pointOn(path, self.s, target)
        }
        const offset = Math.hypot(self.ox, self.oz)
        const keep = offset > 0 ? Math.max(0, offset - 0.7 * STEP_S) / offset : 0
        self.ox *= keep
        self.oz *= keep
      }
      const tx = (path ? target.x : home.x) + self.ox
      const tz = (path ? target.z : home.z) + self.oz
      const distance = Math.hypot(tx - body.x, tz - body.z)
      if (distance > 1e-3) {
        const step = Math.min(distance, self.pace * 1.3 * STEP_S)
        body.x += ((tx - body.x) / distance) * step
        body.z += ((tz - body.z) / distance) * step
      }
      const x = body.x
      const z = body.z
      avoid(body, actors)
      // What stepping aside moved stays moved for a while.
      self.ox += body.x - x
      self.oz += body.z - z
    })

    for (let i = 0; i < agents.length; i += 1) {
      const a = agents[i].body
      for (let j = i + 1; j < agents.length; j += 1) {
        const b = agents[j].body
        const dx = b.x - a.x
        const dz = b.z - a.z
        if (Math.abs(dx) >= SPACING || Math.abs(dz) >= SPACING) continue
        const distance = Math.hypot(dx, dz)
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
    }

    agents.forEach((self, i) => {
      const { body, path } = self
      obstacles.resolve(body, RADIUS)
      if (obstacles.solid(body.x, body.z)) {
        body.x = beforeX[i]
        body.z = beforeZ[i]
      }
      const dx = body.x - beforeX[i]
      const dz = body.z - beforeZ[i]
      const moved = Math.hypot(dx, dz)
      body.speed = moved / STEP_S
      const walking = body.speed > 0.15
      if (walking) {
        body.phase = (body.phase + moved * STRIDE) % (Math.PI * 2)
        const wanted = Math.atan2(dx, -dz)
        const turn = Math.atan2(Math.sin(wanted - body.heading), Math.cos(wanted - body.heading))
        body.heading += turn * Math.min(1, 8 * STEP_S)
      }
      if (path) {
        body.pose = walking ? 'walk' : 'stand'
        self.blockedS = body.speed < 0.3 ? self.blockedS + STEP_S : 0
        // Something is in the way for good: turn back.
        if (self.blockedS > 6 && path.reverse) {
          self.path = path.reverse
          self.s = Math.max(0, path.reverse.length - self.s)
          self.blockedS = 0
        }
      } else if (walking) {
        body.pose = 'walk'
      } else if (Math.hypot(body.x - self.home.x, body.z - self.home.z) < 0.4) {
        body.pose = self.home.pose
        body.heading = self.home.heading
      } else {
        body.pose = 'stand'
      }
      // Gathering members drift home once the way is clear.
      if (!path) {
        const offset = Math.hypot(self.ox, self.oz)
        const keep = offset > 0 ? Math.max(0, offset - 0.5 * STEP_S) / offset : 0
        self.ox *= keep
        self.oz *= keep
      }
    })
  }

  return {
    people: agents.map((item) => item.body),
    step(dt, actors = {}) {
      carry += Math.max(0, Math.min(0.25, dt))
      while (carry >= STEP_S - 1e-9) {
        tick(actors)
        carry -= STEP_S
      }
    },
  }
}
