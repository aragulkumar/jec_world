/**
 * Vehicle physics for driving about: an engine with limited power, tyres that share their hold between
 * braking and turning, and a body that swings round its rear axle. Pure and deterministic. Node scripts
 * and tests load it directly, so what it needs at run time is imported with its extension. Heading: 0
 * faces -Z, positive turns east.
 */
import type { CollisionWorld, LifeData, VehicleKind } from '../contracts'
import type { Vec2 } from '../data/campus'
import { inRing } from '../data/plane.ts'

export const SUBSTEP_S = 1 / 120
/** Longest frame that is simulated in full; the rest is dropped (tab was hidden). */
export const MAX_STEP_S = 0.25

/** Share of the top speed up to which the engine pulls with full force; above it, power is the limit. */
const FULL_PULL = 0.45
/** Seconds in which a foot presses the accelerator, and the brake, all the way down. */
const PRESS_S = 0.22
const BRAKE_S = 0.08

export interface VehicleSpec {
  lengthM: number
  widthM: number
  heightM: number
  wheelbaseM: number
  /** metres per second */
  topSpeed: number
  reverseSpeed: number
  /** how far the rear axle lies behind the middle of the vehicle */
  rearM: number
  /** metres per second squared; the engine pulls that hard up to `FULL_PULL` of the top speed */
  accel: number
  brake: number
  /** front wheel angle at a standstill, radians */
  maxSteer: number
  /** lateral acceleration the tyres can hold, m/s² */
  grip: number
  /** how quickly sideways velocity dies, per second */
  traction: number
}

export const VEHICLE_SPECS: Record<VehicleKind, VehicleSpec> = {
  car: { lengthM: 4.1, widthM: 1.75, heightM: 1.5, wheelbaseM: 2.55, rearM: 1.275, topSpeed: 22, reverseSpeed: 6, accel: 4.5, brake: 9, maxSteer: 0.6, grip: 9, traction: 10 },
  bicycle: { lengthM: 1.8, widthM: 0.6, heightM: 1.1, wheelbaseM: 1.1, rearM: 0.55, topSpeed: 7, reverseSpeed: 1.2, accel: 1.8, brake: 5, maxSteer: 0.7, grip: 6, traction: 12 },
  motorbike: { lengthM: 2, widthM: 0.75, heightM: 1.2, wheelbaseM: 1.34, rearM: 0.67, topSpeed: 21, reverseSpeed: 1.5, accel: 6, brake: 9, maxSteer: 0.6, grip: 9, traction: 12 },
  rickshaw: { lengthM: 2.7, widthM: 1.35, heightM: 1.75, wheelbaseM: 1.9, rearM: 0.85, topSpeed: 13, reverseSpeed: 3.5, accel: 2.6, brake: 6, maxSteer: 0.65, grip: 5.5, traction: 9 },
  bus: { lengthM: 10.5, widthM: 2.5, heightM: 3.2, wheelbaseM: 5.6, rearM: 2.35, topSpeed: 15, reverseSpeed: 3.5, accel: 1.8, brake: 5.5, maxSteer: 0.65, grip: 4.5, traction: 9 },
}

export interface VehiclePose {
  x: number
  z: number
  heading: number
}
/** Anything with a footprint: the player's vehicle, traffic or a parked one. */
export interface VehicleBody extends VehiclePose {
  kind: VehicleKind
  /** signed, m/s */
  speed: number
}
export interface VehicleState extends VehicleBody {
  /** sideways velocity, right positive, m/s */
  lateral: number
  /** current front wheel angle, right positive */
  steer: number
  /** how far the accelerator (1) or the brake (-1) is pressed; follows the input with a foot's speed */
  pedal: number
  /** radians per second, right positive */
  turning: number
  /** m/s² forwards and to the right as felt by whoever sits inside, for the springs */
  along: number
  aside: number
  /** engine load 0..1, for sound */
  load: number
  /** unsimulated time carried to the next step */
  carry: number
}
export interface VehicleInput {
  steer: number
  throttle: number
  handbrake: boolean
}

export function createVehicle(kind: VehicleKind, pose: VehiclePose): VehicleState {
  return { kind, x: pose.x, z: pose.z, heading: pose.heading, speed: 0, lateral: 0, steer: 0, pedal: 0, turning: 0, along: 0, aside: 0, load: 0, carry: 0 }
}

/* ---- collision: oriented box against walls, boundary and circles ---- */

interface Bounds { minX: number; maxX: number; minZ: number; maxZ: number }
const boundsCache = new WeakMap<Vec2[][], Bounds>()

function boundsOf(polygon: Vec2[][]): Bounds {
  let bounds = boundsCache.get(polygon)
  if (!bounds) {
    bounds = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity }
    for (const [x, z] of polygon[0]) {
      bounds.minX = Math.min(bounds.minX, x)
      bounds.maxX = Math.max(bounds.maxX, x)
      bounds.minZ = Math.min(bounds.minZ, z)
      bounds.maxZ = Math.max(bounds.maxZ, z)
    }
    boundsCache.set(polygon, bounds)
  }
  return bounds
}

/** Current box, reused to avoid per-step allocation. */
const box = { x: 0, z: 0, fx: 0, fz: -1, hw: 0, hl: 0, reach: 0 }
/** Accumulated push that would free the box. */
const push = { x: 0, z: 0 }

function setBox(spec: VehicleSpec, x: number, z: number, heading: number): void {
  box.x = x
  box.z = z
  box.fx = Math.sin(heading)
  box.fz = -Math.cos(heading)
  box.hw = spec.widthM / 2
  box.hl = spec.lengthM / 2
  box.reach = Math.hypot(box.hw, box.hl)
}

/** Separating-axis test of the box against one wall; adds the smallest push to `push`. */
function wall(a: Vec2, b: Vec2): boolean {
  const r = box.reach
  if (Math.max(a[0], b[0]) < box.x - r || Math.min(a[0], b[0]) > box.x + r) return false
  if (Math.max(a[1], b[1]) < box.z - r || Math.min(a[1], b[1]) > box.z + r) return false
  const rx = -box.fz
  const rz = box.fx
  const au = (a[0] - box.x) * rx + (a[1] - box.z) * rz
  const av = (a[0] - box.x) * box.fx + (a[1] - box.z) * box.fz
  const bu = (b[0] - box.x) * rx + (b[1] - box.z) * rz
  const bv = (b[0] - box.x) * box.fx + (b[1] - box.z) * box.fz
  const minU = Math.min(au, bu)
  const maxU = Math.max(au, bu)
  const minV = Math.min(av, bv)
  const maxV = Math.max(av, bv)
  if (minU >= box.hw || maxU <= -box.hw || minV >= box.hl || maxV <= -box.hl) return false

  let nu = -(bv - av)
  let nv = bu - au
  const length = Math.hypot(nu, nv)
  if (length < 1e-9) return false
  nu /= length
  nv /= length
  const distance = au * nu + av * nv
  const radius = box.hw * Math.abs(nu) + box.hl * Math.abs(nv)
  if (Math.abs(distance) >= radius) return false

  // Smallest of the three axis separations, in box coordinates.
  let depth = radius - Math.abs(distance)
  let pu = distance > 0 ? -nu * depth : nu * depth
  let pv = distance > 0 ? -nv * depth : nv * depth
  const alongU = maxU + box.hw < box.hw - minU ? maxU + box.hw : -(box.hw - minU)
  if (Math.abs(alongU) < depth) {
    depth = Math.abs(alongU)
    pu = alongU
    pv = 0
  }
  const alongV = maxV + box.hl < box.hl - minV ? maxV + box.hl : -(box.hl - minV)
  if (Math.abs(alongV) < depth) {
    pu = 0
    pv = alongV
  }
  push.x += pu * rx + pv * box.fx
  push.z += pu * rz + pv * box.fz
  return true
}

function circle(x: number, z: number, radius: number): boolean {
  const dx = x - box.x
  const dz = z - box.z
  const reach = box.reach + radius
  if (Math.abs(dx) >= reach || Math.abs(dz) >= reach) return false
  const rx = -box.fz
  const rz = box.fx
  const u = dx * rx + dz * rz
  const v = dx * box.fx + dz * box.fz
  const cu = Math.max(-box.hw, Math.min(box.hw, u))
  const cv = Math.max(-box.hl, Math.min(box.hl, v))
  const distance = Math.hypot(u - cu, v - cv)
  if (distance >= radius) return false
  let pu: number
  let pv: number
  if (distance > 1e-9) {
    const scale = (radius - distance + 1e-4) / distance
    pu = (cu - u) * scale
    pv = (cv - v) * scale
  } else {
    pu = u > 0 ? -(box.hw - u + radius) : box.hw + u + radius
    pv = 0
  }
  push.x += pu * rx + pv * box.fx
  push.z += pu * rz + pv * box.fz
  return true
}

/** Walls and circles overlapping the current box; fills `push`. */
function contacts(world: CollisionWorld): boolean {
  let hit = false
  push.x = 0
  push.z = 0
  for (const polygon of world.polygons) {
    const bounds = boundsOf(polygon)
    if (box.x + box.reach < bounds.minX || box.x - box.reach > bounds.maxX) continue
    if (box.z + box.reach < bounds.minZ || box.z - box.reach > bounds.maxZ) continue
    for (const ring of polygon) {
      for (let i = 0; i < ring.length; i += 1) if (wall(ring[i], ring[(i + 1) % ring.length])) hit = true
    }
  }
  const boundary = world.boundary
  for (let i = 0; i < boundary.length; i += 1) if (wall(boundary[i], boundary[(i + 1) % boundary.length])) hit = true
  for (const item of world.circles) if (circle(item.x, item.z, item.r)) hit = true
  return hit
}

function centreAllowed(world: CollisionWorld, x: number, z: number): boolean {
  if (world.boundary.length > 2 && !inRing(x, z, world.boundary)) return false
  for (const polygon of world.polygons) {
    const bounds = boundsOf(polygon)
    if (x < bounds.minX || x > bounds.maxX || z < bounds.minZ || z > bounds.maxZ) continue
    if (inRing(x, z, polygon[0]) && !polygon.slice(1).some((hole) => inRing(x, z, hole))) return false
  }
  return true
}

/** True when a vehicle of this kind fits at the pose. An empty boundary means no containment. */
export function vehicleFits(world: CollisionWorld, kind: VehicleKind, pose: VehiclePose): boolean {
  setBox(VEHICLE_SPECS[kind], pose.x, pose.z, pose.heading)
  return !contacts(world) && centreAllowed(world, pose.x, pose.z)
}

/* ---- motion ---- */

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value))
/** Front wheel angle beyond which the tyres let go at this speed; `share` of their hold is left for turning. */
const mostAngle = (spec: VehicleSpec, speed: number, share = 1) => Math.atan((spec.grip * share * spec.wheelbaseM) / Math.max(1, speed * speed))

/** How sharply a vehicle turns as its front wheels stand, 1/m, right positive. */
export function curvature({ kind, speed, steer }: VehicleState): number {
  const spec = VEHICLE_SPECS[kind]
  const hold = mostAngle(spec, speed)
  return Math.tan(clamp(steer, -hold, hold)) / spec.wheelbaseM
}

const approach = (value: number, target: number, step: number) =>
  value < target ? Math.min(target, value + step) : Math.max(target, value - step)

function drive(state: VehicleState, spec: VehicleSpec, input: VehicleInput, dt: number): void {
  const pressed = clamp(input.throttle, -1, 1)
  // Lifting a foot is quick; pressing one down takes a moment.
  if (pressed * state.pedal <= 0) state.pedal = 0
  const slowing = pressed * state.speed < 0
  state.pedal = Math.abs(pressed) < Math.abs(state.pedal) ? pressed : approach(state.pedal, pressed, dt / (slowing ? BRAKE_S : PRESS_S))
  const throttle = state.pedal
  let speed = state.speed
  /** share of the tyres' hold taken by braking */
  let braked = 0
  state.load = 0
  if (input.handbrake) {
    speed = approach(speed, 0, spec.brake * 0.6 * dt)
  } else if (throttle > 0) {
    if (speed < -0.05) speed = approach(speed, 0, spec.brake * throttle * dt)
    else {
      const pull = Math.min(1, (spec.topSpeed * FULL_PULL) / Math.max(speed, 0.01))
      speed = Math.min(spec.topSpeed, speed + spec.accel * pull * throttle * dt)
      state.load = throttle * (0.35 + 0.65 * (speed / spec.topSpeed))
    }
  } else if (throttle < 0) {
    if (speed > 0.05) {
      speed = approach(speed, 0, spec.brake * -throttle * dt)
      braked = -throttle
    } else {
      speed = Math.max(-spec.reverseSpeed, speed + spec.accel * 0.6 * throttle * dt)
      state.load = -throttle * 0.5
    }
  } else {
    speed = approach(speed, 0, (0.5 + 0.015 * Math.abs(speed)) * dt)
  }

  // Hands turn the wheel fast at first, then ease into the angle; at speed they turn it more slowly.
  const wanted = clamp(input.steer, -1, 1) * spec.maxSteer
  const reach = (wanted - state.steer) * (1 - Math.exp(-dt * 9))
  const most = (3.2 / (1 + Math.abs(speed) / 14)) * dt
  state.steer += clamp(reach, -most, most)
  // Never ask the tyres for more than they hold; braking takes some of it, the handbrake lets go.
  const hold = mostAngle(spec, speed, Math.sqrt(1 - 0.7 * braked * braked))
  const limit = input.handbrake ? hold * 2.2 : hold
  const angle = clamp(state.steer, -limit, limit)
  const turn = (speed / spec.wheelbaseM) * Math.tan(angle) * dt

  // Keep the world velocity while the body turns, then let the tyres remove the sideways part.
  const cos = Math.cos(turn)
  const sin = Math.sin(turn)
  const forward = speed * cos + state.lateral * sin
  const sideways = -speed * sin + state.lateral * cos
  state.heading = Math.atan2(Math.sin(state.heading + turn), Math.cos(state.heading + turn))
  const traction = input.handbrake ? spec.traction * 0.12 : spec.traction
  state.speed = forward
  state.lateral = sideways * Math.exp(-traction * dt)
  state.turning = turn / dt
}

function substep(state: VehicleState, spec: VehicleSpec, input: VehicleInput, world: CollisionWorld): void {
  const { x, z, heading } = state
  drive(state, spec, input, SUBSTEP_S)
  const fx = Math.sin(state.heading)
  const fz = -Math.cos(state.heading)
  // The rear axle runs straight on; whatever lies ahead of it swings to the side.
  const swing = state.turning * spec.rearM
  let vx = fx * state.speed - fz * (state.lateral + swing)
  let vz = fz * state.speed + fx * (state.lateral + swing)
  const movedX = x + vx * SUBSTEP_S
  const movedZ = z + vz * SUBSTEP_S

  // Try the full motion, then the motion without the rotation (wedged against a wall).
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const h = attempt === 0 ? state.heading : heading
    let px = movedX
    let pz = movedZ
    let nx = 0
    let nz = 0
    for (let iteration = 0; iteration < 4; iteration += 1) {
      setBox(spec, px, pz, h)
      if (!contacts(world)) {
        if (!centreAllowed(world, px, pz)) break
        state.x = px
        state.z = pz
        state.heading = h
        const length = Math.hypot(nx, nz)
        if (length > 1e-9) {
          // Remove the velocity into the wall; what is left slides along it.
          const into = (vx * nx + vz * nz) / length
          if (into < 0) {
            vx -= (into * nx) / length
            vz -= (into * nz) / length
            const ahead = Math.sin(h)
            const aheadZ = -Math.cos(h)
            state.speed = (vx * ahead + vz * aheadZ) * 0.995
            state.lateral = (-vx * aheadZ + vz * ahead - swing) * 0.995
          }
        }
        return
      }
      const length = Math.hypot(push.x, push.z)
      const scale = length > 0 ? (length + 1e-4) / length : 0
      px += push.x * scale
      pz += push.z * scale
      nx += push.x
      nz += push.z
    }
  }

  // Nowhere to go. A vehicle that started inside something may still move out.
  if (!vehicleFits(world, state.kind, { x, z, heading })) {
    state.x = movedX
    state.z = movedZ
    return
  }
  state.x = x
  state.z = z
  state.heading = heading
  state.speed = 0
  state.lateral = 0
  state.turning = 0
}

/** The most that is felt when something is hit, m/s². */
const MOST_JOLT = 14

/**
 * Advances the vehicle by dt seconds in fixed sub-steps, so the result does not
 * depend on the frame rate. Mutates and returns `state`. The vehicle stays inside
 * `world.boundary`; pass an empty boundary to let it leave.
 */
export function stepVehicle(state: VehicleState, input: VehicleInput, dt: number, world: CollisionWorld): VehicleState {
  const spec = VEHICLE_SPECS[state.kind]
  state.carry += clamp(dt, 0, MAX_STEP_S)
  const felt = 1 - Math.exp(-SUBSTEP_S / 0.05)
  while (state.carry >= SUBSTEP_S - 1e-9) {
    const before = state.speed
    substep(state, spec, input, world)
    state.along += (clamp((state.speed - before) / SUBSTEP_S, -MOST_JOLT, MOST_JOLT) - state.along) * felt
    state.aside += (clamp(state.speed * state.turning, -MOST_JOLT, MOST_JOLT) - state.aside) * felt
    state.carry -= SUBSTEP_S
  }
  return state
}

/** Circles covering a standing vehicle, for walkers and other vehicles to collide with. */
export function vehicleCircles(body: VehiclePose & { kind: VehicleKind }): { x: number; z: number; r: number }[] {
  const { lengthM, widthM } = VEHICLE_SPECS[body.kind]
  const r = widthM / 2
  const count = Math.max(1, Math.ceil((lengthM - widthM) / r) + 1)
  return Array.from({ length: count }, (_, i) => {
    const along = count === 1 ? 0 : (i / (count - 1) - 0.5) * (lengthM - widthM)
    return { x: body.x + Math.sin(body.heading) * along, z: body.z - Math.cos(body.heading) * along, r }
  })
}

/* ---- spawning and getting out ---- */

/**
 * The closest pose on a vehicle road, in the left-hand lane (India) and never against a one-way
 * road. `fits` can reject places where the vehicle would not stand clear; returns null if none passes.
 */
export function nearestRoadPose(
  life: LifeData,
  point: Vec2,
  area: 'campus' | 'outside' | 'any' = 'campus',
  fits?: (pose: VehiclePose) => boolean,
): VehiclePose | null {
  const candidates: (VehiclePose & { distance: number })[] = []
  for (const edge of life.edges) {
    if (edge.use !== 'vehicle' || (area !== 'any' && edge.area !== area)) continue
    const offset = edge.widthM / 4
    for (let i = 1; i < edge.points.length; i += 1) {
      const [ax, az] = edge.points[i - 1]
      const [bx, bz] = edge.points[i]
      const length = Math.hypot(bx - ax, bz - az)
      if (length < 0.01) continue
      const dx = (bx - ax) / length
      const dz = (bz - az) / length
      const nearest = clamp((point[0] - ax) * dx + (point[1] - az) * dz, 0, length)
      // Also offer places every 6 m, for when the nearest one is taken.
      for (let s = nearest % 6; s <= length; s += 6) {
        const side = edge.oneway || (point[0] - ax) * dz - (point[1] - az) * dx >= 0 ? 1 : -1
        const x = ax + dx * s + side * dz * offset
        const z = az + dz * s - side * dx * offset
        candidates.push({ x, z, heading: Math.atan2(side * dx, -side * dz), distance: Math.hypot(point[0] - x, point[1] - z) })
      }
    }
  }
  candidates.sort((a, b) => a.distance - b.distance)
  const found = candidates.find((pose) => !fits || fits(pose))
  return found ? { x: found.x, z: found.z, heading: found.heading } : null
}

/** A clear spot beside the vehicle for the person getting out: driver's side (right) first. */
export function exitPosition(vehicle: VehicleBody, world: CollisionWorld, radius = 0.4): Vec2 {
  const spec = VEHICLE_SPECS[vehicle.kind]
  const fx = Math.sin(vehicle.heading)
  const fz = -Math.cos(vehicle.heading)
  const clear = (x: number, z: number) => {
    box.x = x
    box.z = z
    box.fx = 0
    box.fz = -1
    box.hw = radius
    box.hl = radius
    box.reach = radius * Math.SQRT2
    return !contacts(world) && centreAllowed(world, x, z)
  }
  /** No wall between the seat and the spot. */
  const reachable = (x: number, z: number) => {
    for (let t = 0.1; t < 1; t += 0.1) {
      if (!centreAllowed(world, vehicle.x + (x - vehicle.x) * t, vehicle.z + (z - vehicle.z) * t)) return false
    }
    return true
  }
  for (let extra = 0.2; extra < 8; extra += 0.4) {
    const side = spec.widthM / 2 + radius + extra
    const end = spec.lengthM / 2 + radius + extra
    // [right, forward] offsets
    const spots = [[side, 0], [-side, 0], [side, spec.lengthM / 4], [-side, spec.lengthM / 4], [0, -end], [0, end]]
    for (const [right, forward] of spots) {
      const x = vehicle.x - fz * right + fx * forward
      const z = vehicle.z + fx * right + fz * forward
      if (clear(x, z) && reachable(x, z)) return [x, z]
    }
  }
  return [vehicle.x, vehicle.z]
}
