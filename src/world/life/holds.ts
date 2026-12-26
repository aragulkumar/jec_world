/** How whoever rides or drives each vehicle holds on to it. Places are in the vehicle's own frame, left first. */
import type { Hold } from '../people/figure'

type Point = [x: number, y: number, z: number]

/** `steer` is the angle of the front wheel, `rolled` the metres gone, `rest` 1 for a vehicle that stands and 0 on the move. */
export type Rider = (steer: number, rolled: number, rest: number) => Hold

interface Posture {
  seat: Point
  /** the left hand and foot; the right ones mirror them about `middle` */
  hand: Point
  foot: Point
  lean: number
  middle?: number
  /** the hands turn with what they hold about an upright axis at this z, so many times as far as the wheel */
  axis: number
  gear: number
  /** seat and left foot of someone who stands still with one foot on the ground */
  halt?: { seat: Point; foot: Point }
  /** pedals: how far out the cranks reach and how much of the wheel's turn they make */
  crank?: { y: number; z: number; reach: number; gear: number }
}

const mix = (a: number, b: number, share: number) => a + (b - a) * share

/** One hold, filled anew each time it is asked for. */
function rider({ seat, hand, foot, lean, middle = 0, axis, gear, halt, crank }: Posture): Rider {
  const hold: Hold = { seat: [...seat], hands: [[...hand], [...hand]], feet: [[...foot], [...foot]], lean }
  return (steer, rolled, rest) => {
    const [c, s] = [Math.cos(steer * gear), -Math.sin(steer * gear)]
    for (const [index, side] of [1, -1].entries()) {
      const [x, z] = [hand[0] * side, hand[2] - axis]
      hold.hands[index][0] = middle + x * c + z * s
      hold.hands[index][2] = axis - x * s + z * c
      const down = hold.feet[index]
      down[0] = middle + foot[0] * side
      down[1] = foot[1]
      down[2] = foot[2]
      if (crank) {
        const turn = rolled * crank.gear + (index * Math.PI)
        down[1] = crank.y + crank.reach * Math.sin(turn)
        down[2] = crank.z + crank.reach * Math.cos(turn)
      }
      if (halt && index === 0) for (let i = 0; i < 3; i += 1) down[i] = mix(down[i], halt.foot[i], rest)
    }
    if (halt) for (let i = 0; i < 3; i += 1) hold.seat[i] = mix(seat[i], halt.seat[i], rest)
    return hold
  }
}

export const RIDERS = {
  motorbike: rider({
    seat: [0, 0.82, -0.26], hand: [0.3, 1.09, 0.28], foot: [0.16, 0.36, 0.05], lean: 0.16, axis: 0.46, gear: 1,
    halt: { seat: [0.02, 0.81, -0.2], foot: [0.3, 0, 0.02] },
  }),
  rickshaw: rider({ seat: [0, 0.6, 0.14], hand: [0.22, 0.98, 0.66], foot: [0.13, 0.4, 0.6], lean: 0.1, axis: 0.74, gear: 1 }),
  // The balls of the feet are on the pedals, the heels behind them.
  bicycle: rider({
    seat: [0, 0.91, -0.23], hand: [0.22, 1.09, 0.24], foot: [0.12, 0.36, -0.16], lean: 0.34, axis: 0.3, gear: 1,
    halt: { seat: [0.05, 0.8, -0.02], foot: [0.3, 0, 0] },
    crank: { y: 0.36, z: -0.16, reach: 0.17, gear: 1 / (0.34 * 2.4) },
  }),
  bus: rider({ seat: [-0.65, 1.2, 4.24], hand: [0.17, 1.71, 4.66], foot: [0.13, 1.33, 4.8], lean: 0.08, middle: -0.65, axis: 4.72, gear: 1.6 }),
} satisfies Record<string, Rider>
