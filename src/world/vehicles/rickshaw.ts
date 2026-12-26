/**
 * An auto-rickshaw, orange-yellow under a black hood as seen in the campus video. Own shape after no
 * particular make; sizes are estimates. Levels as in car.ts.
 */
import type { Level } from './car'
import { Hull, wheelWell, type Place, type Stretch } from './hull'
import { curve, MADE, mix, pose, Shell, stuff, type Stuff, type V3 } from './shell'

export const RICKSHAW = { front: 1.05, rear: -0.85, track: 0.56, radius: 0.24 }
const ARCH = 0.3

const PAINT = stuff(MADE.paint, '#ffffff', 0.3)
const BLACK = stuff(MADE.solid, '#131416', 0.6)
const STEEL = stuff(MADE.metal, '#a9aeb1', 0.35)
const HOOD = stuff(MADE.canvas, '#17181a', 0.92)
const LINING = stuff(MADE.inside, '#3a3936', 0.95, 0.45)
const MAT = stuff(MADE.solid, '#232426', 0.9, 0.6)
const SEAT = stuff(MADE.solid, '#5c2522', 0.55, 0.6)
const WELL = stuff(MADE.inside, '#0b0c0d', 0.95, 0.25)

/** Shield in front of the driver's legs. */
const nose = new Hull(
  curve([[0.36, 0.34], [0.5, 0.45], [0.7, 0.5], [0.95, 0.52], [1.06, 0.52]]),
  curve([[0.36, 1.33], [0.5, 1.38], [0.7, 1.35], [0.9, 1.25], [1.06, 1.14]]),
  () => -2,
  { bow: 0.16, round: 0.24, power: 2.4 },
  { bow: 0, round: 0.1, power: 3 },
)
/** Tub round the passengers' bench. */
const tub = new Hull(
  curve([[0.3, 0.59], [0.42, 0.635], [0.65, 0.655], [0.85, 0.65], [1, 0.62]]),
  () => 2,
  curve([[0.3, -1.24], [0.45, -1.32], [0.75, -1.345], [1, -1.3]]),
  { bow: 0, round: 0.1, power: 3 },
  { bow: 0.05, round: 0.2, power: 2.8 },
)
/** Upper edge of the tub: an armrest that rises from the step to the back. */
const rail = curve([[-1.3, 0.98], [-0.72, 0.96], [-0.45, 0.82], [-0.28, 0.6]])

const list = <T,>(count: number, make: (index: number) => T) => Array.from({ length: count }, (_, i) => make(i))

export function rickshaw(level: Level): { body: Shell; glass?: Shell } {
  const shell = new Shell()
  const glass = new Shell()
  const sides = level === 0 ? 7 : 4
  const shares = [[0, 0.3, 0.6, 0.82, 0.95], [0, 0.6, 0.95], [0, 0.9]][level]
  const shield: Place[] = [...shares.map((nose_) => ({ nose: nose_ })), { z: 0.78 }]
  const rows = [[0.36, 0.42, 0.55, 0.72, 0.9, 1.06], [0.36, 0.6, 1.06], [0.36, 1.06]][level]
  const arch = list([9, 5, 0][level], (i) => RICKSHAW.rear + ARCH * Math.cos((i / [8, 4, 1][level]) * Math.PI))
  const side = [-0.28, -0.42, ...(level === 2 ? [-0.72] : [RICKSHAW.rear + ARCH + 0.015, ...arch, RICKSHAW.rear - ARCH - 0.015])]
  const around: Place[] = [...side.map((z) => ({ z })), ...[...shares].reverse().map((tail) => ({ tail }))]
  const sill = (place: Place) => {
    if (!('z' in place) || level === 2) return 0.32
    const off = Math.abs(place.z - RICKSHAW.rear)
    return Math.max(0.32, off < ARCH ? RICKSHAW.radius + Math.sqrt(ARCH * ARCH - off * off) : 0)
  }
  const top = (place: Place) => rail('z' in place ? place.z : -1.3)
  const patch = (hull: Hull, of: Stuff, run: readonly Stretch[], lift = 0.008) => hull.patch(shell, of, run, lift, level === 0 ? 3 : 2)

  shell.bothSides(() => {
    const steps = [[0, 0.12, 0.35, 0.65, 0.92, 1], [0, 0.5, 1], [0, 1]][level]
    shell.smooth().sheet(rows.map((y) => shield.map((place) => nose.at(place, y))), PAINT)
    shell.smooth().sheet(steps.map((t) => around.map((place) => tub.at(place, mix(sill(place), top(place), t)))), PAINT)

    // The hood: a bent cover, closed at the back and beside the bench.
    const over: V3[] = level === 0 ? [[0.655, 1.5, 0], [0.65, 1.58, 0], [0.6, 1.665, 0], [0.42, 1.72, 0], [0, 1.745, 0]] : [[0.655, 1.5, 0], [0.6, 1.665, 0], [0, 1.745, 0]]
    const ribs = [[0.98, 0.93, 0.5, 0.02, -0.46, -0.92, -1.2, -1.3], [0.98, 0, -1.3], [0.98, -1.3]][level]
    const drop = (z: number) => (z > 0.95 ? 0.05 : z > 0.6 ? 0.015 : z < -1.25 ? 0.05 : 0)
    const hood = over.map(([x, y]) => ribs.map((z): V3 => [x * (z < -1.25 ? 0.975 : 1), y - drop(z), z]))
    shell.smooth().sheet(hood, HOOD)
    const end = ribs.length - 1
    // Back and quarters hang down from its edge into the tub.
    const quarter: V3[] = [[0.668, 0.92, -0.72], [0.668, 0.92, -1.05], [0.65, 0.92, -1.24], [0.56, 0.92, -1.325], [0.42, 0.92, -1.345], [0, 0.92, -1.35]]
    const eaves: V3[] = [[0.657, 1.52, -0.78], [0.655, 1.52, -1.05], ...(level === 0 ? [1, 2, 3, 4] : [0, 1, 1, 2]).map((row) => hood[row][end])]
    const middle = quarter.map((low, i): V3 => [low[0] > 0 ? mix(low[0], eaves[i][0], 0.5) + 0.012 : 0, mix(low[1], eaves[i][1], 0.5), mix(low[2], eaves[i][2], 0.5) + (i > 3 ? -0.02 : 0)])
    shell.smooth().sheet(level === 0 ? [quarter, middle, eaves] : [quarter, eaves], HOOD)
    if (level === 2) {
      shell.flat().turned([[0, 0.665], [RICKSHAW.radius, 0.665], [RICKSHAW.radius, 0.5]], stuff(MADE.tyre, '#1b1c1e', 0.9), 7, [RICKSHAW.radius, RICKSHAW.rear])
      return
    }

    // Inner faces of shield, tub and hood.
    shell.smooth().sheet(rows.map((y) => shield.map((place) => nose.over(place, y, -0.025)).reverse()), LINING)
    shell.smooth().sheet(steps.slice(1).map((t) => around.map((place) => tub.over(place, mix(sill(place), top(place), t), -0.03)).reverse()), LINING)
    shell.smooth().sheet(hood.map((row) => row.map(([x, y, z]): V3 => [x * 0.97, y - 0.02, z]).reverse()), LINING)
    shell.smooth().sheet([quarter, eaves].map((row) => row.map(([x, y, z]): V3 => [x * 0.965, y, z + 0.02]).reverse()), LINING)
    shell.pipe(around.filter((place) => !('z' in place) || place.z > -0.5 || place.z < RICKSHAW.rear - ARCH + 0.1).map((place) => tub.over(place, top(place), -0.012)), 0.02, BLACK, { sides: 5 })

    // Floor with its step, posts, bench and wheels' wells.
    shell.flat()
    const step: [x: number, z: number][] = [[0.3, 1.14], [0.43, 0.84], [0.56, 0.62], [0.6, 0.3], [0.6, -0.32]]
    shell.sheet([step.map(([x, z]): V3 => [x, 0.345, z]), step.map(([, z]): V3 => [0, 0.345, z])], MAT)
    shell.sheet([step.map(([, z]): V3 => [0, 0.27, z]), step.map(([x, z]): V3 => [x, 0.27, z])], WELL)
    shell.face([[0, 0.27, -0.3], [0, 0.27, -1.25], [0.6, 0.27, -1.25], [0.6, 0.27, -0.3]], WELL)
    shell.pipe(step.map(([x, z]): V3 => [x + 0.005, 0.315, z]), 0.046, PAINT, { sides: level === 0 ? 8 : 4, steps: level === 0 ? 2 : 1 })
    shell.flat()
    shell.pipe([[0.52, 1.04, 0.99], [0.52, 1.52, 0.9]], 0.022, BLACK, { sides })
    shell.pipe([[0.632, 0.9, -0.56], [0.632, 1.54, -0.5]], 0.014, BLACK, { sides: 4 })
    shell.pipe([[0.6, 0.34, -0.1], [0.626, 0.8, -0.1], [0.626, 1.55, -0.1]], 0.014, BLACK, { sides: 4 })
    wheelWell(shell, side.slice(2).map((z) => tub.at({ z }, sill({ z }))), [RICKSHAW.radius, RICKSHAW.rear], 0.44, WELL)

    patch(nose, stuff(MADE.indicator, '#ffffff', 0.2), [[{ nose: 0.72 }, 0.82, 0.89], [{ nose: 0.86 }, 0.82, 0.89]])
    patch(tub, stuff(MADE.tailLamp, '#ffffff', 0.2), [[{ tail: 0.94 }, 0.56, 0.8], [{ tail: 0.8 }, 0.56, 0.8]])
    patch(tub, BLACK, [{ z: -1.165 }, ...[...shares].reverse().map((tail) => ({ tail }))].map((place): Stretch => [place, 0.325, 0.42]), 0.014)
    if (level > 0) return
    shell.pipe([[0.53, 1.14, 0.97], [0.68, 1.2, 1.02], [0.74, 1.24, 1.0]], 0.008, BLACK, { sides: 4 })
    shell.block([{ z: 0.985, y: 1.27, wide: 0.05, tall: 0.07, x: 0.75 }, { z: 1.015, y: 1.27, wide: 0.055, tall: 0.075, x: 0.75 }], BLACK, 3, 8)
    shell.flat().face([[0.712, 1.215, 0.983], [0.712, 1.325, 0.983], [0.788, 1.325, 0.983], [0.788, 1.215, 0.983]], stuff(MADE.metal, '#aab2b6', 0.06))
  })

  // Lamp in the middle, plates and the rear window of the hood.
  const y = 0.79
  const lamp = stuff(MADE.roundLamp, '#ffffff', 0.12)
  if (level === 2) {
    shell.round(0.1, [0, y, 1.33], lamp, 6)
    shell.flat().turned([[0, 0.05], [RICKSHAW.radius, 0.05], [RICKSHAW.radius, -0.05], [0, -0.05]], stuff(MADE.tyre, '#1b1c1e', 0.9), 7, [RICKSHAW.radius, RICKSHAW.front])
    shell.flat().face([[-0.52, 1.06, 1.0], [0.52, 1.06, 1.0], [0.52, 1.6, 0.93], [-0.52, 1.6, 0.93]], stuff(MADE.darkGlass, '#1c2326', 0.08))
    return { body: shell }
  }
  shell.round(0.088, [0, y, 1.35], lamp, level === 0 ? 18 : 8, STEEL, 0.045)
  const plate = stuff(MADE.plate, '#e6c23a', 0.4)
  const whole: [number, number][] = [[0, 0], [1, 0], [1, 1], [0, 1]]
  shell.flat().face([[-0.17, 0.555, 1.4], [0.17, 0.555, 1.4], [0.17, 0.64, 1.395], [-0.17, 0.64, 1.395]], plate, whole)
  shell.face([[0.17, 0.62, -1.365], [-0.17, 0.62, -1.365], [-0.17, 0.72, -1.37], [0.17, 0.72, -1.37]], plate, whole)
  shell.face([[0.3, 1.16, -1.356], [-0.3, 1.16, -1.356], [-0.3, 1.42, -1.352], [0.3, 1.42, -1.352]], stuff(MADE.darkGlass, '#20282b', 0.15))

  // Windscreen frame, benches and the box under the driver's seat.
  shell.pipe([[-0.52, 1.52, 0.9], [0.52, 1.52, 0.9]], 0.022, BLACK, { sides })
  shell.pipe([[-0.54, 1.06, 0.99], [0, 1.06, 1.09], [0.54, 1.06, 0.99]], 0.03, BLACK, { sides, steps: level === 0 ? 3 : 1 })
  shell.box([0.44, 0.17, 0.34], [0, 0.42, 0.12], MAT)
  shell.block([{ z: -0.06, y: 0.53, wide: 0.21, tall: 0.05 }, { z: 0.26, y: 0.535, wide: 0.22, tall: 0.055 }, { z: 0.31, y: 0.53, wide: 0.2, tall: 0.03 }], BLACK, 4, level === 0 ? 10 : 6)
  shell.block([{ z: -1.1, y: 0.605, wide: 0.57, tall: 0.055 }, { z: -0.56, y: 0.61, wide: 0.57, tall: 0.06 }, { z: -0.5, y: 0.6, wide: 0.55, tall: 0.035 }], SEAT, 6, level === 0 ? 10 : 6)
  shell.placed(pose([0, 0.62, -1.09], -0.12), () => shell.block([{ z: -0.05, y: 0.22, wide: 0.5, tall: 0.23 }, { z: 0.04, y: 0.22, wide: 0.54, tall: 0.23 }], SEAT, 6, level === 0 ? 10 : 6))
  shell.box([1.12, 0.22, 0.04], [0, 0.45, -0.5], MAT)
  shell.pipe([[-0.626, 1.0, -0.1], [0.626, 1.0, -0.1]], 0.013, BLACK, { sides: 5 })
  const pane: V3[] = [[-0.51, 1.07, 0.995], [0, 1.07, 1.075], [0.51, 1.07, 0.995]]
  const above = pane.map(([x, , z]): V3 => [x, 1.51, z - 0.1])
  if (level === 1) shell.smooth().sheet([pane, above], stuff(MADE.darkGlass, '#1c2326', 0.08))
  else {
    glass.smooth().sheet([pane, above], stuff(MADE.darkGlass, '#0d1214', 0.05, 0.22))
    glass.smooth().sheet([[...pane].reverse(), [...above].reverse()], stuff(MADE.darkGlass, '#0d1214', 0.05, 0.1))
    shell.pipe([[0.05, 1.5, 0.965], [-0.06, 1.3, 1.035], [-0.12, 1.16, 1.06]], 0.007, BLACK, { sides: 4 })
  }
  return level === 0 ? { body: shell, glass } : { body: shell }
}

/** What turns with the front wheel: its arm, the guard over it, and the handlebar on its column. */
export function rickshawFront(fine: boolean): Shell {
  const shell = new Shell()
  const sides = fine ? 7 : 4
  const grip = stuff(MADE.solid, '#17181a', 0.85)
  shell.guard(0.285, 0.075, stuff(MADE.paint, '#ffffff', 0.35), fine ? 10 : 5, [RICKSHAW.radius, RICKSHAW.front], 0.35, 2.85)
  shell.pipe([[0.09, 0.24, 1.05], [0.09, 0.42, 1.0], [0, 0.52, 0.93], [0, 0.94, 0.8]], 0.022, BLACK, { sides })
  shell.block([{ z: 0.72, y: 0.965, wide: 0.075, tall: 0.05 }, { z: 0.85, y: 0.985, wide: 0.085, tall: 0.055 }], BLACK, 4, fine ? 10 : 6)
  shell.bothSides(() => {
    shell.pipe([[0.05, 0.97, 0.78], [0.14, 0.99, 0.72], [0.2, 0.98, 0.675]], 0.013, STEEL, { sides, steps: fine ? 2 : 1 })
    shell.pipe([[0.18, 0.984, 0.69], [0.3, 0.968, 0.6]], 0.019, grip, { sides })
  })
  return shell
}
