/**
 * Between the visitor's hands and the vehicle. Held on, the brake goes over into reverse; a tap on a pedal
 * still moves the vehicle; nobody is ever driven into, and whoever is in the way can always be backed away
 * from; a vehicle that does not get anywhere is noticed. Pure, so that tests can put drivers at the wheel.
 */
import type { CollisionWorld } from '../contracts'
import { curvature, stepVehicle, VEHICLE_SPECS, type VehicleInput, type VehiclePose, type VehicleState } from './vehicle.ts'

/** Somebody on foot. */
type Person = Readonly<{ x: number; z: number }>

/** Long pictures are driven in slices, so that slow devices do not drive in slow motion. */
const SLICE_S = 0.1
/** m/s below which a vehicle stands, and from which on the brake has to stop it before it can reverse. */
const STOPPED = 0.05
const ROLLING = 0.4
/** The brake, held on, keeps the vehicle it has stopped where it is for this long, then puts it into reverse. */
const REVERSE_AFTER_S = 0.5
/** A tap on a pedal counts for this long: enough to see what the pedal does. */
const TAP_S = 0.3
/** Half a person's width, and what is left free between them and the vehicle: in front of it, and beside its way. */
const PERSON_M = 0.25
const FREE_AHEAD_M = 0.5
const FREE_BESIDE_M = 0.1
/** Share of full braking that stopping for somebody counts on, and the time the foot needs. */
const FIRM = 0.8
const FOOT_S = 0.07
/** Pedals pressed for this long without getting that far away: the vehicle is stuck. */
const STUCK_S = 3.5
const STUCK_M = 1.5
/** m/s that people believe a vehicle to do whose driver wants to go, and one that sounds its horn. */
const EAGER = 2
const HONKING = 5

export interface Pilot {
  /** the pedal that was pressed last, 1 to go and -1 to brake, how far, and for how long */
  way: number
  depth: number
  pressedS: number
  /** the brake is stopping, or holding, a vehicle that was moving forwards; and for how long it has stood */
  stopping: boolean
  stoodS: number
  /** where the vehicle was when it last got anywhere, and how long the pedals have been pressed since */
  fromX: number
  fromZ: number
  tryingS: number
  /** the vehicle does not get away from where it is */
  stuck: boolean
  /** brake lamps */
  braking: boolean
}

export function createPilot({ x, z }: VehiclePose): Pilot {
  return { way: 0, depth: 0, pressedS: 0, stopping: false, stoodS: 0, fromX: x, fromZ: z, tryingS: 0, stuck: false, braking: false }
}

/** What people on foot take the vehicle to do, m/s: they make way for one that wants to go, and more so for its horn. */
export function intent({ speed }: { speed: number }, throttle: number, horn: boolean): number {
  const way = Math.abs(speed) > ROLLING ? Math.sign(speed) : Math.sign(throttle) || (horn ? 1 : 0)
  return way * Math.max(Math.abs(speed), horn ? HONKING : throttle ? EAGER : 0)
}

/** Metres between the outline of a vehicle and a point; negative inside it. */
function distanceTo({ kind, x, z, heading }: VehiclePose & Pick<VehicleState, 'kind'>, person: Person): number {
  const { lengthM, widthM } = VEHICLE_SPECS[kind]
  const [fx, fz] = [Math.sin(heading), -Math.cos(heading)]
  const [dx, dz] = [person.x - x, person.z - z]
  const along = Math.abs(dx * fx + dz * fz) - lengthM / 2
  const aside = Math.abs(dz * fx - dx * fz) - widthM / 2
  return along <= 0 && aside <= 0 ? Math.max(along, aside) : Math.hypot(Math.max(0, along), Math.max(0, aside))
}

/** Free metres in front of the bumper, `way` 1 ahead and -1 behind, up to the first person on the way the wheels lead. */
export function roomFor(state: VehicleState, way: number, people: readonly Person[]): number {
  const { lengthM, widthM, rearM } = VEHICLE_SPECS[state.kind]
  const [fx, fz] = [Math.sin(state.heading), -Math.cos(state.heading)]
  const bend = curvature(state)
  /** from the rear axle, which runs along the bend, to the bumper that goes first */
  const bumper = way > 0 ? lengthM / 2 + rearM : lengthM / 2 - rearM
  const half = widthM / 2 + PERSON_M + FREE_BESIDE_M
  let room = Infinity
  for (const person of people) {
    const [dx, dz] = [person.x - state.x, person.z - state.z]
    if (Math.abs(dx) > 60 || Math.abs(dz) > 60) continue
    let along = dx * fx + dz * fz + rearM
    let aside = dz * fx - dx * fz
    if (Math.abs(bend) > 1e-3) {
      const radius = 1 / bend
      const side = Math.sign(radius)
      const away = Math.hypot(aside - radius, along)
      along = Math.abs(radius) * Math.atan2(along, (radius - aside) * side)
      aside = radius - side * away
    }
    const ahead = along * way - bumper
    // Those beside the vehicle are not in its way; nothing but touching them is ruled out, below.
    if (ahead > 0 && Math.abs(aside) < half) room = Math.min(room, ahead - PERSON_M)
  }
  return room
}

/** One slice of driving. */
function slice(pilot: Pilot, state: VehicleState, input: VehicleInput, dt: number, world: CollisionWorld, people: readonly Person[]): void {
  let { throttle } = input
  // A tap goes on for a moment after the pedal has been let go.
  if (input.handbrake) pilot.way = 0
  else if (throttle) {
    if (Math.sign(throttle) !== pilot.way) pilot.pressedS = 0
    pilot.way = Math.sign(throttle)
    pilot.depth = throttle
    pilot.pressedS += dt
  } else if (pilot.way && pilot.pressedS < TAP_S) {
    throttle = pilot.depth
    pilot.pressedS += dt
  } else pilot.way = 0

  // The brake stops the vehicle and holds it for a moment before it reverses.
  if (throttle >= 0 || input.handbrake) pilot.stopping = false
  else if (state.speed > ROLLING) {
    pilot.stopping = true
    pilot.stoodS = 0
  }
  const wanted = throttle
  if (pilot.stopping && state.speed <= STOPPED) {
    pilot.stoodS += dt
    if (pilot.stoodS < REVERSE_AFTER_S) throttle = 0
    else pilot.stopping = false
  }

  // Stops short of people.
  const { brake } = VEHICLE_SPECS[state.kind]
  const pace = Math.abs(state.speed)
  const way = pace > STOPPED ? Math.sign(state.speed) : Math.sign(throttle)
  const needed = FREE_AHEAD_M + pace * FOOT_S + (pace * pace) / (2 * brake * FIRM)
  const yielding = way !== 0 && roomFor(state, way, people) < needed
  if (yielding) throttle = pace > STOPPED ? -way : 0

  const before = { kind: state.kind, x: state.x, z: state.z, heading: state.heading }
  const forwards = state.speed > 0
  stepVehicle(state, { steer: input.steer, throttle, handbrake: input.handbrake }, dt, world)
  // Neither the brake nor somebody in the way makes a vehicle go the other way.
  if ((yielding || pilot.stopping) && (forwards ? state.speed <= STOPPED : state.speed >= -STOPPED)) Object.assign(state, { speed: 0, lateral: 0 })
  // Whatever the driver does, nobody is touched: only what leads away from them is possible.
  for (const person of people) {
    if (Math.abs(person.x - state.x) > 8 || Math.abs(person.z - state.z) > 8) continue
    const now = distanceTo(state, person)
    if (now < PERSON_M - 0.05 && now < distanceTo(before, person) - 1e-6) {
      Object.assign(state, before, { speed: 0, lateral: 0, turning: 0 })
      break
    }
  }
  pilot.braking = input.handbrake || pilot.stopping || (yielding && pace > STOPPED) || wanted * state.speed < -STOPPED

  // Stuck is who presses the pedals and gets nowhere.
  if (Math.hypot(state.x - pilot.fromX, state.z - pilot.fromZ) > STUCK_M) {
    pilot.fromX = state.x
    pilot.fromZ = state.z
    pilot.tryingS = 0
  } else if (input.throttle) pilot.tryingS += dt
  pilot.stuck = pilot.tryingS > STUCK_S
}

/** Lets the visitor drive for `dt` seconds. Mutates `pilot` and `state`. `people` are those who must not be hurt. */
export function stepPilot(pilot: Pilot, state: VehicleState, input: VehicleInput, dt: number, world: CollisionWorld, people: readonly Person[]): void {
  for (let left = dt; left > 1e-4; left -= SLICE_S) slice(pilot, state, input, Math.min(SLICE_S, left), world, people)
}
