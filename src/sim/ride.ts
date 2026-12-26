/**
 * How a vehicle rides: wheels follow the ground, the body rests on springs above them. It dives when
 * braking, squats when pulling away, rolls outwards in a bend and rocks on after a stop. Two-wheelers
 * lean into the bend instead. Only what shows; where a vehicle goes is worked out in vehicle.ts.
 *
 * Seen in the vehicle's own frame (+Z ahead, +X to the left): positive pitch lowers the nose,
 * positive roll lifts the left side.
 */
import type { VehicleKind } from '../contracts'

const G = 9.81
const STEP_S = 1 / 120

interface Springs {
  /** swings per second of the free body, and how much of each swing is damped */
  hertz: number
  damping: number
  /** radians of tilt for each m/s² of braking, and of cornering */
  dive: number
  roll: number
}

const SPRINGS: Record<VehicleKind, Springs> = {
  car: { hertz: 1.5, damping: 0.36, dive: 0.0062, roll: 0.0085 },
  bus: { hertz: 1.05, damping: 0.3, dive: 0.0058, roll: 0.017 },
  rickshaw: { hertz: 1.9, damping: 0.28, dive: 0.012, roll: 0.016 },
  motorbike: { hertz: 2.1, damping: 0.42, dive: 0.009, roll: 0 },
  bicycle: { hertz: 3.2, damping: 0.6, dive: 0.0015, roll: 0 },
}

/** Kinds that balance on two wheels. */
export const TWO_WHEELED: Record<VehicleKind, boolean> = { car: false, bus: false, rickshaw: false, motorbike: true, bicycle: true }
/** On its stand a two-wheeler leans to the left; with a rider and one foot down it leans less. */
export const ON_STAND = -0.16
const FOOT_DOWN = -0.07
const MOST_LEAN = 0.7
/** Balance is found quickly, but not in one go. */
const BALANCE_HERTZ = 1.5

type Four = [number, number, number, number]

/** Height above the ground's datum, and tilt, each with its speed. */
export interface Ride {
  y: number
  vy: number
  pitch: number
  vPitch: number
  roll: number
  vRoll: number
  /** heights of the wheels: front left, front right, rear left, rear right */
  readonly wheels: Four
  carry: number
}

export interface RideInput {
  /** m/s, forwards positive */
  speed: number
  /** m/s² forwards, and to the right */
  along: number
  aside: number
  /** ground under each wheel, in the order of `Ride.wheels` */
  ground: Readonly<Four>
  wheelbaseM: number
  trackM: number
  /** 1 for one that stands, 0 on the move */
  rest: number
  ridden: boolean
}

export function createRide(ground: Readonly<Four>, kind: VehicleKind, ridden: boolean): Ride {
  const wheels: Four = [...ground]
  const roll = TWO_WHEELED[kind] ? (ridden ? FOOT_DOWN : ON_STAND) : 0
  return { y: (wheels[0] + wheels[1] + wheels[2] + wheels[3]) / 4, vy: 0, pitch: 0, vPitch: 0, roll, vRoll: 0, wheels, carry: 0 }
}

/** Mutates `ride`, in fixed steps so that it looks the same at every frame rate. */
export function stepRide(ride: Ride, kind: VehicleKind, input: RideInput, dt: number): void {
  const { hertz, damping, dive, roll } = SPRINGS[kind]
  const { wheels } = ride
  const { speed, along, aside, ground, wheelbaseM, trackM, rest, ridden } = input
  const spring = (2 * Math.PI * hertz) ** 2
  const damper = 2 * damping * Math.sqrt(spring)
  const balance = (2 * Math.PI * BALANCE_HERTZ) ** 2
  // A wheel rolls up a step over about its own radius, not at once.
  const climb = 1 - Math.exp(-STEP_S * (3 + Math.abs(speed) / 0.16))
  const lean = Math.max(-MOST_LEAN, Math.min(MOST_LEAN, Math.atan(aside / G))) * (1 - rest) + (ridden ? FOOT_DOWN : ON_STAND) * rest
  ride.carry = Math.min(0.25, ride.carry + dt)
  while (ride.carry >= STEP_S) {
    ride.carry -= STEP_S
    for (let i = 0; i < 4; i += 1) wheels[i] += (ground[i] - wheels[i]) * climb
    const front = (wheels[0] + wheels[1]) / 2
    const rear = (wheels[2] + wheels[3]) / 2
    ride.vy += (spring * ((front + rear) / 2 - ride.y) - damper * ride.vy) * STEP_S
    ride.y += ride.vy * STEP_S
    ride.vPitch += (spring * ((rear - front) / wheelbaseM - along * dive - ride.pitch) - damper * ride.vPitch) * STEP_S
    ride.pitch += ride.vPitch * STEP_S
    if (TWO_WHEELED[kind]) ride.vRoll += (balance * (lean - ride.roll) - 1.6 * Math.sqrt(balance) * ride.vRoll) * STEP_S
    else {
      const slope = (wheels[0] + wheels[2] - wheels[1] - wheels[3]) / (2 * trackM)
      ride.vRoll += (spring * (slope - aside * roll - ride.roll) - damper * ride.vRoll) * STEP_S
    }
    ride.roll += ride.vRoll * STEP_S
  }
}
