/** The five vehicles as sets of shapes: what each is made of, which parts turn, and who sits where. */
import type { VehicleKind } from '../../contracts'
import { AXES, PEDALS, RIDERS, type Axis, type Rider } from '../life/holds'
import { BICYCLE, bicycle, bicycleFront, bicycleStand, MOTORBIKE, motorbike, motorbikeFront, motorbikeStand, pedals } from './bikes'
import { bus, BUS } from './bus'
import { car, CAR } from './car'
import { RICKSHAW, rickshaw, rickshawFront } from './rickshaw'
import { MADE, type Shell } from './shell'
import { disc, spoked, wired } from './wheels'

export interface WheelSpot {
  x: number
  z: number
  radius: number
  steers: boolean
  /** closer and further shape; far away the wheels belong to the body */
  shapes: readonly [Shell, Shell]
}

export interface Model {
  /** near, middling and far */
  bodies: readonly [Shell, Shell, Shell]
  /** glass one can look through, for the near body */
  panes?: Shell
  /** fork, bars and lamp of a vehicle that has them, near and middling, and the axis they turn about */
  front?: { shapes: readonly [Shell, Shell]; axis: Axis }
  /** pedals, near and middling, with the axle they turn on and their turns for each turn of the wheel */
  crank?: { shapes: readonly [Shell, Shell]; y: number; z: number; gear: number }
  /** what holds it up while nobody rides it */
  stand?: Shell
  wheels: readonly WheelSpot[]
  /** how whoever rides or drives it holds on, and whether they can be seen from further off too */
  rider: Rider
  openAir: boolean
}

const fineAndPlain = (make: (fine: boolean) => Shell) => [make(true), make(false)] as const

function carModel(): Model {
  const near = car(0)
  const shapes = fineAndPlain((fine) => disc(CAR.radius, 0.212, 0.195, MADE.alloy, '#b9bdc0', 0.02, fine))
  return {
    bodies: [near.body, car(1).body, car(2).body],
    panes: near.glass,
    wheels: [1, -1].flatMap((side) => [CAR.axle, -CAR.axle].map((z) => ({ x: side * CAR.track, z, radius: CAR.radius, steers: z > 0, shapes }))),
    rider: RIDERS.car,
    openAir: false,
  }
}

function busModel(): Model {
  const near = bus(0)
  const steel = '#b7b3a8'
  const front = fineAndPlain((fine) => disc(BUS.radius, 0.29, 0.28, MADE.steelWheel, steel, -0.02, fine))
  // Two tyres side by side at the back, their disc far in.
  const rear = fineAndPlain((fine) => disc(BUS.radius, 0.29, 0.5, MADE.steelWheel, steel, 0.13, fine))
  return {
    bodies: [near.body, bus(1).body, bus(2).body],
    panes: near.glass,
    wheels: [1, -1].flatMap((side) => [
      { x: side * BUS.track, z: BUS.front, radius: BUS.radius, steers: true, shapes: front },
      { x: side * (BUS.track - 0.11), z: BUS.rear, radius: BUS.radius, steers: false, shapes: rear },
    ]),
    rider: RIDERS.bus,
    openAir: false,
  }
}

function rickshawModel(): Model {
  const near = rickshaw(0)
  const { radius, front, rear, track } = RICKSHAW
  const wheel = (dish: number) => fineAndPlain((fine) => disc(radius, 0.125, 0.11, MADE.steelWheel, '#aeb2b2', dish, fine))
  const [ahead, behind] = [wheel(0), wheel(0.01)]
  return {
    bodies: [near.body, rickshaw(1).body, rickshaw(2).body],
    panes: near.glass,
    front: { shapes: fineAndPlain(rickshawFront), axis: AXES.rickshaw },
    wheels: [
      { x: 0, z: front, radius, steers: true, shapes: ahead },
      { x: track, z: rear, radius, steers: false, shapes: behind },
      { x: -track, z: rear, radius, steers: false, shapes: behind },
    ],
    rider: RIDERS.rickshaw,
    openAir: true,
  }
}

function motorbikeModel(): Model {
  const { axle, radius } = MOTORBIKE
  const [front, rear] = [0.082, 0.098].map((wide) => fineAndPlain((fine) => spoked(radius, 0.225, wide, '#1b1d1f', fine)))
  return {
    bodies: [motorbike(0), motorbike(1), motorbike(2)],
    front: { shapes: fineAndPlain(motorbikeFront), axis: AXES.motorbike },
    stand: motorbikeStand(),
    wheels: [
      { x: 0, z: axle, radius, steers: true, shapes: front },
      { x: 0, z: -axle, radius, steers: false, shapes: rear },
    ],
    rider: RIDERS.motorbike,
    openAir: true,
  }
}

function bicycleModel(): Model {
  const { axle, radius } = BICYCLE
  const shapes = fineAndPlain((fine) => wired(radius, fine))
  return {
    bodies: [bicycle(0), bicycle(1), bicycle(2)],
    front: { shapes: fineAndPlain(bicycleFront), axis: AXES.bicycle },
    crank: { shapes: fineAndPlain((fine) => pedals(PEDALS.reach, fine)), y: PEDALS.y, z: PEDALS.z, gear: PEDALS.gear },
    stand: bicycleStand(),
    wheels: [
      { x: 0, z: axle, radius, steers: true, shapes },
      { x: 0, z: -axle, radius, steers: false, shapes },
    ],
    rider: RIDERS.bicycle,
    openAir: true,
  }
}

export const MODELS: Record<VehicleKind, () => Model> = { car: carModel, bus: busModel, rickshaw: rickshawModel, motorbike: motorbikeModel, bicycle: bicycleModel }
