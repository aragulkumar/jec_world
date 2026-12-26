/** How whoever rides or drives each vehicle holds on to it. Places are in the vehicle's own frame, left first. */
import type { Hold } from '../people/figure'

type Point = [x: number, y: number, z: number]

/** `steer` is the angle of the front wheel, `rolled` the metres gone, `rest` 1 for a vehicle that stands and 0 on the move. */
export type Rider = (steer: number, rolled: number, rest: number) => Hold

/** What handlebars and steering wheels turn about: a line through a point, leaning back by `rake`, and turns for each turn of the wheel. */
export interface Axis {
  x: number
  y: number
  z: number
  rake: number
  gear: number
}

interface Posture {
  seat: Point
  /** the left hand and foot; the right ones mirror them about `middle` */
  hand: Point
  foot: Point
  lean: number
  middle?: number
  axis: Axis
  /** seat and left foot of someone who stands still with one foot on the ground */
  halt?: { seat: Point; foot: Point }
  /** pedals: how far out the cranks reach and how much of the wheel's turn they make */
  crank?: { y: number; z: number; reach: number; gear: number }
}

const mix = (a: number, b: number, share: number) => a + (b - a) * share

/** One hold, filled anew each time it is asked for. */
function rider({ seat, hand, foot, lean, middle = 0, axis, halt, crank }: Posture): Rider {
  const hold: Hold = { seat: [...seat], hands: [[...hand], [...hand]], feet: [[...foot], [...foot]], lean }
  const [up, back] = [Math.cos(axis.rake), -Math.sin(axis.rake)]
  return (steer, rolled, rest) => {
    const [c, s] = [Math.cos(steer * axis.gear), -Math.sin(steer * axis.gear)]
    for (const [index, side] of [1, -1].entries()) {
      // Turned about the axis (0, up, back) through its point.
      const [x, y, z] = [middle + hand[0] * side - axis.x, hand[1] - axis.y, hand[2] - axis.z]
      const along = (y * up + z * back) * (1 - c)
      hold.hands[index][0] = axis.x + x * c + (up * z - back * y) * s
      hold.hands[index][1] = axis.y + y * c + back * x * s + up * along
      hold.hands[index][2] = axis.z + z * c - up * x * s + back * along
      const down = hold.feet[index]
      down[0] = middle + foot[0] * side
      down[1] = foot[1]
      down[2] = foot[2]
      if (crank) {
        const turn = rolled * crank.gear + index * Math.PI
        down[1] = crank.y - crank.reach * Math.sin(turn)
        down[2] = crank.z + crank.reach * Math.cos(turn)
      }
      if (halt && index === 0) for (let i = 0; i < 3; i += 1) down[i] = mix(down[i], halt.foot[i], rest)
    }
    if (halt) for (let i = 0; i < 3; i += 1) hold.seat[i] = mix(seat[i], halt.seat[i], rest)
    return hold
  }
}

/** Steering axes of the vehicles, shared by the shapes that turn and the hands on them. */
export const AXES = {
  car: { x: -0.36, y: 0.84, z: 0.36, rake: 1.1, gear: 2.2 },
  motorbike: { x: 0, y: 0.84, z: 0.42, rake: 0.4, gear: 1 },
  rickshaw: { x: 0, y: 0.9, z: 0.82, rake: 0.25, gear: 1 },
  bicycle: { x: 0, y: 0.84, z: 0.35, rake: 0.36, gear: 1 },
  bus: { x: -0.65, y: 1.7, z: 4.42, rake: 0.5, gear: 1.6 },
} satisfies Record<string, Axis>

export const PEDALS = { y: 0.3, z: -0.02, reach: 0.17, gear: 1 / (0.34 * 2.4) }

export const RIDERS = {
  car: rider({ seat: [-0.36, 0.5, -0.24], hand: [0.17, 0.88, 0.34], foot: [0.12, 0.34, 0.6], lean: -0.14, middle: -0.36, axis: AXES.car }),
  motorbike: rider({
    seat: [0, 0.82, -0.26], hand: [0.3, 1.05, 0.24], foot: [0.16, 0.36, 0.05], lean: 0.16, axis: AXES.motorbike,
    halt: { seat: [0.02, 0.81, -0.2], foot: [0.3, 0, 0.02] },
  }),
  rickshaw: rider({ seat: [0, 0.6, 0.14], hand: [0.22, 0.98, 0.66], foot: [0.13, 0.4, 0.6], lean: 0.1, axis: AXES.rickshaw }),
  // The balls of the feet are on the pedals, the heels behind them.
  bicycle: rider({
    seat: [0, 0.91, -0.23], hand: [0.22, 1.09, 0.24], foot: [0.12, 0.36, -0.16], lean: 0.34, axis: AXES.bicycle,
    halt: { seat: [0.05, 0.8, -0.02], foot: [0.3, 0, 0] },
    crank: { y: PEDALS.y, z: PEDALS.z - 0.1, reach: PEDALS.reach, gear: PEDALS.gear },
  }),
  bus: rider({ seat: [-0.65, 1.2, 3.96], hand: [0.19, 1.74, 4.36], foot: [0.13, 1.03, 4.6], lean: 0.08, middle: -0.65, axis: AXES.bus }),
} satisfies Record<string, Rider>
