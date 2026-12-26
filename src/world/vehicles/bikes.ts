/** A small motorbike and a roadster bicycle. Own shapes after no particular make; sizes are estimates. Levels as in car.ts. */
import type { Level } from './car'
import { MADE, pose, Shell, stuff, type V3 } from './shell'

export const MOTORBIKE = { axle: 0.67, radius: 0.3 }
export const BICYCLE = { axle: 0.55, radius: 0.34 }

const PAINT = stuff(MADE.paint, '#ffffff', 0.2)
const BLACK = stuff(MADE.solid, '#131416', 0.5)
const RUBBER = stuff(MADE.solid, '#17181a', 0.88)
const LEATHER = stuff(MADE.solid, '#1c1c1e', 0.7)
const STEEL = stuff(MADE.metal, '#b9bec1', 0.28)
const CAST = stuff(MADE.metal, '#7f8386', 0.5)
const DARK_CAST = stuff(MADE.solid, '#34373a', 0.55)
const FINS = stuff(MADE.fins, '#8a8e90', 0.5)
const LAMP = stuff(MADE.roundLamp, '#ffffff', 0.1)
const TAIL = stuff(MADE.tailLamp, '#ffffff', 0.15, 1, [0.8, 0.8])
const AMBER = stuff(MADE.indicator, '#ffffff', 0.2)
const PLATE = stuff(MADE.plate, '#e9e8e2', 0.4)
const GLASS = stuff(MADE.metal, '#aab2b6', 0.06)
const TYRE = stuff(MADE.tyre, '#1b1c1e', 0.9)
const WHOLE: [number, number][] = [[0, 0], [1, 0], [1, 1], [0, 1]]

type Section = readonly [z: number, y: number, wide: number, tall: number]
const sections = (rows: readonly Section[]) => rows.map(([z, y, wide, tall]) => ({ z, y, wide, tall }))

/** Wheel of a bike far away: a flat ring one sees through would only flicker. */
const farWheel = (shell: Shell, radius: number, z: number, half: number) =>
  shell.flat().turned([[0, half], [radius, half], [radius, -half], [0, -half]], TYRE, 8, [radius, z])

export function motorbike(level: Level): Shell {
  const shell = new Shell()
  const sides = [12, 6, 4][level]
  const thin = level === 0 ? 7 : 4
  const { axle, radius } = MOTORBIKE
  shell.block(sections(level === 0
    ? [[0.4, 0.83, 0.055, 0.05], [0.34, 0.85, 0.105, 0.09], [0.2, 0.87, 0.14, 0.112], [0.04, 0.855, 0.13, 0.105], [-0.06, 0.825, 0.09, 0.07], [-0.1, 0.81, 0.05, 0.04]]
    : [[0.4, 0.84, 0.07, 0.06], [0.18, 0.87, 0.14, 0.11], [-0.1, 0.82, 0.08, 0.06]]), PAINT, 2.6, sides)
  shell.block(sections(level === 0
    ? [[-0.04, 0.785, 0.075, 0.03], [-0.14, 0.78, 0.115, 0.038], [-0.32, 0.785, 0.135, 0.042], [-0.52, 0.812, 0.13, 0.045], [-0.74, 0.84, 0.115, 0.042], [-0.84, 0.845, 0.08, 0.024]]
    : [[-0.04, 0.785, 0.09, 0.035], [-0.4, 0.795, 0.13, 0.045], [-0.84, 0.845, 0.08, 0.03]]), LEATHER, 3.4, sides)
  // Side covers run back into the tail.
  shell.block(sections(level === 0
    ? [[-0.06, 0.64, 0.06, 0.06], [-0.16, 0.655, 0.115, 0.095], [-0.34, 0.68, 0.125, 0.085], [-0.56, 0.735, 0.115, 0.06], [-0.8, 0.79, 0.09, 0.045], [-0.93, 0.815, 0.05, 0.026]]
    : [[-0.06, 0.65, 0.09, 0.08], [-0.45, 0.71, 0.12, 0.08], [-0.93, 0.815, 0.06, 0.03]]), PAINT, 3, sides)

  if (level === 2) {
    shell.box([0.24, 0.3, 0.36], [0, 0.42, 0.08], DARK_CAST)
    shell.box([0.09, 0.8, 0.07], [0, 0.64, 0.56], BLACK)
    shell.box([0.62, 0.04, 0.06], [0, 1.05, 0.28], BLACK)
    shell.round(0.09, [0, 0.93, 0.6], LAMP, 6)
    for (const z of [axle, -axle]) farWheel(shell, radius, z, 0.04)
    return shell
  }

  // Engine: crankcase with round covers, a cylinder with fins, exhaust on the right.
  shell.block(sections([[-0.16, 0.36, 0.085, 0.07], [-0.1, 0.36, 0.12, 0.1], [0.12, 0.35, 0.125, 0.105], [0.2, 0.36, 0.09, 0.075]]), CAST, 5, level === 0 ? 10 : 6)
  shell.placed(pose([0, 0.46, 0.13], 0.28), () => {
    shell.box([0.17, 0.2, 0.17], [0, 0.08, 0], FINS)
    if (level === 0) shell.box([0.15, 0.06, 0.15], [0, 0.21, 0], CAST)
  })
  if (level === 0) {
    for (const side of [1, -1]) {
      const cover: [number, number][] = [[0, 0.158], [0.07, 0.156], [0.088, 0.14], [0.09, 0.11]]
      const mirrored = cover.map(([r, x]): [number, number] => [r, -x]).reverse()
      shell.smooth().turned(side > 0 ? cover : mirrored, side > 0 ? DARK_CAST : CAST, 14, [0.36, side > 0 ? -0.05 : 0.02])
    }
    shell.pipe([[0, 0.8, 0.36], [0, 0.55, 0.33], [0, 0.3, 0.24], [0, 0.24, 0.12]], 0.018, BLACK, { sides: thin })
    // Seat rails, foot pegs, gear lever and brake pedal.
    shell.bothSides(() => {
      shell.pipe([[0.05, 0.76, 0.1], [0.095, 0.7, -0.3], [0.09, 0.79, -0.78]], 0.013, BLACK, { sides: 5 })
      shell.pipe([[0.09, 0.32, -0.06], [0.23, 0.32, -0.06]], 0.017, RUBBER, { sides: 6 })
      shell.pipe([[0.11, 0.42, -0.42], [0.2, 0.42, -0.42]], 0.014, RUBBER, { sides: 5 })
      shell.pipe([[0.11, 0.33, -0.02], [0.15, 0.3, 0.12], [0.19, 0.32, 0.14]], 0.007, STEEL, { sides: 4 })
    })
    shell.pipe([[0.1, 0.78, -0.62], [0.13, 0.87, -0.82], [0.09, 0.9, -0.99], [-0.09, 0.9, -0.99], [-0.13, 0.87, -0.82], [-0.1, 0.78, -0.62]], 0.011, STEEL, { sides: 6, steps: 3 })
  }
  // Swinging arm, springs, chain case and what the exhaust gases go through.
  shell.bothSides(() => {
    shell.pipe([[0.08, 0.36, -0.08], [0.1, radius, -axle - 0.03]], level === 0 ? 0.02 : 0.024, BLACK, { sides: thin })
    shell.pipe([[0.128, 0.33, -0.62], [0.125, 0.5, -0.54]], 0.017, STEEL, { sides: thin })
    shell.pipe([[0.125, 0.48, -0.55], [0.12, 0.72, -0.44]], 0.029, stuff(MADE.fins, '#26282b', 0.5), { sides: thin })
  })
  shell.box([0.03, 0.075, 0.46], [0.085, 0.335, -0.36], DARK_CAST)
  shell.pipe([[-0.04, 0.55, 0.22], [-0.07, 0.42, 0.33], [-0.11, 0.24, 0.24], [-0.14, 0.23, -0.02], [-0.155, 0.27, -0.24]], 0.02, STEEL, { sides: thin, steps: level === 0 ? 3 : 1 })
  shell.pipe([[-0.155, 0.265, -0.2], [-0.16, 0.28, -0.3], [-0.175, 0.35, -0.8], [-0.176, 0.355, -0.86]], [0.022, 0.042, 0.046, 0.034], level === 0 ? stuff(MADE.metal, '#8f9497', 0.3) : BLACK, { sides: level === 0 ? 9 : 5 })

  // Guard over the rear wheel with plate, lamp and indicators.
  shell.guard(radius + 0.045, 0.07, BLACK, level === 0 ? 9 : 5, [radius, -axle], 1.2, 3.25)
  shell.flat().face([[0.1, 0.5, -0.988], [-0.1, 0.5, -0.988], [-0.1, 0.62, -0.945], [0.1, 0.62, -0.945]], PLATE, WHOLE)
  shell.face([[0.055, 0.735, -0.965], [-0.055, 0.735, -0.965], [-0.05, 0.8, -0.955], [0.05, 0.8, -0.955]], TAIL)
  for (const side of [1, -1]) {
    shell.pipe([[0, 0.72, -0.93], [side * 0.14, 0.725, -0.93]], 0.007, BLACK, { sides: 4, caps: false })
    shell.block([{ z: -0.965, y: 0.725, wide: 0.034, tall: 0.022, x: side * 0.15 }, { z: -0.91, y: 0.725, wide: 0.026, tall: 0.017, x: side * 0.15 }], AMBER, 2.4, 6)
  }
  return shell
}

/** Fork, front guard, lamp and handlebar of the motorbike. */
export function motorbikeFront(fine: boolean): Shell {
  const shell = new Shell()
  const { axle, radius } = MOTORBIKE
  const thin = fine ? 7 : 4
  shell.bothSides(() => {
    shell.pipe([[0.082, radius - 0.02, axle + 0.005], [0.082, 0.62, 0.535]], 0.026, CAST, { sides: thin })
    shell.pipe([[0.082, 0.6, 0.545], [0.082, 0.98, 0.385]], 0.017, STEEL, { sides: thin })
    shell.pipe([[0, 1.0, 0.36], [0.1, 1.02, 0.36], [0.17, 1.065, 0.33], [0.27, 1.055, 0.25], [0.36, 1.045, 0.2]], 0.012, STEEL, { sides: thin, steps: fine ? 2 : 1 })
    shell.pipe([[0.255, 1.057, 0.263], [0.37, 1.043, 0.195]], 0.018, RUBBER, { sides: thin })
    // Mirrors.
    shell.pipe([[0.22, 1.06, 0.3], [0.27, 1.17, 0.31], [0.32, 1.23, 0.29]], 0.006, BLACK, { sides: 4 })
    shell.block([{ z: 0.265, y: 1.27, wide: 0.058, tall: 0.036, x: 0.335 }, { z: 0.29, y: 1.27, wide: 0.048, tall: 0.028, x: 0.335 }], BLACK, 2.6, fine ? 10 : 6)
    shell.pipe([[0.06, 0.9, 0.47], [0.16, 0.9, 0.49]], 0.007, BLACK, { sides: 4, caps: false })
    shell.block([{ z: 0.47, y: 0.9, wide: 0.026, tall: 0.017, x: 0.17 }, { z: 0.52, y: 0.9, wide: 0.034, tall: 0.022, x: 0.17 }], AMBER, 2.4, 6)
    if (!fine) return
    shell.flat().face([[0.285, 1.243, 0.262], [0.285, 1.298, 0.262], [0.385, 1.298, 0.262], [0.385, 1.243, 0.262]], GLASS)
    // Brake and clutch levers.
    shell.pipe([[0.23, 1.055, 0.31], [0.35, 1.04, 0.25]], 0.005, STEEL, { sides: 4 })
  })
  shell.guard(radius + 0.035, 0.062, PAINT, fine ? 10 : 5, [radius, axle], 0.15, 2.5)
  // Lamp in its cowl, with the clocks behind it.
  shell.block(sections(fine ? [[0.42, 0.96, 0.08, 0.07], [0.5, 0.945, 0.115, 0.115], [0.565, 0.925, 0.1, 0.105]] : [[0.42, 0.96, 0.09, 0.08], [0.565, 0.925, 0.105, 0.11]]), PAINT, 3, fine ? 12 : 6)
  shell.round(0.082, [0, 0.922, 0.572], LAMP, fine ? 16 : 8, fine ? BLACK : undefined, 0.02)
  if (fine) {
    shell.placed(pose([0, 1.03, 0.42], 0.5), () => {
      shell.box([0.17, 0.035, 0.09], [0, 0, 0], BLACK)
      shell.flat().face([[-0.07, 0.019, 0.035], [0.07, 0.019, 0.035], [0.07, 0.019, -0.035], [-0.07, 0.019, -0.035]], stuff(MADE.solid, '#5b6163', 0.15))
    })
    shell.pipe([[0, 0.7, 0.51], [0, 1.0, 0.375]], 0.03, BLACK, { sides: 7 })
  }
  return shell
}

/** Side stand, down while nobody rides. */
export function motorbikeStand(): Shell {
  return new Shell().pipe([[0.09, 0.3, -0.06], [0.215, 0.02, -0.02], [0.25, 0.005, 0]], 0.011, BLACK, { sides: 5 })
}

export function bicycle(level: Level): Shell {
  const shell = new Shell()
  const { axle, radius } = BICYCLE
  const sides = level === 0 ? 7 : 3
  const pipes: { points: V3[]; thick: number }[] = [
    { points: [[0, 0.83, 0.345], [0, 0.83, -0.19]], thick: 0.014 },
    { points: [[0, 0.65, 0.415], [0, 0.3, -0.02]], thick: 0.015 },
    { points: [[0, 0.28, -0.015], [0, 0.89, -0.21]], thick: 0.015 },
  ]
  const stays: V3[][] = [[[0.022, 0.3, -0.04], [0.055, radius, -axle]], [[0.018, 0.8, -0.18], [0.055, radius, -axle]]]
  for (const { points, thick } of pipes) shell.pipe(points, level === 0 ? thick : thick * 1.2, PAINT, { sides })
  shell.block(sections(level === 0
    ? [[-0.4, 0.935, 0.085, 0.03], [-0.33, 0.94, 0.105, 0.036], [-0.22, 0.935, 0.06, 0.03], [-0.1, 0.93, 0.022, 0.018]]
    : [[-0.4, 0.935, 0.095, 0.035], [-0.1, 0.93, 0.03, 0.02]]), LEATHER, 2.5, level === 0 ? 10 : 5)
  if (level === 2) {
    farWheel(shell, radius, axle, 0.014)
    farWheel(shell, radius, -axle, 0.014)
    shell.pipe([[0, radius, axle], [0, 0.95, 0.33]], 0.018, PAINT, { sides: 3 })
    shell.box([0.5, 0.03, 0.05], [0, 1.06, 0.22], BLACK)
    return shell
  }
  shell.bothSides(() => {
    for (const points of stays) shell.pipe(points, level === 0 ? 0.008 : 0.01, PAINT, { sides })
    if (level === 0) shell.pipe([[0.06, 0.73, -0.24], [0.065, 0.735, -0.86]], 0.007, STEEL, { sides: 4 })
    if (level === 0) shell.pipe([[0.06, 0.73, -0.74], [0.055, radius, -axle]], 0.006, STEEL, { sides: 4 })
  })
  shell.guard(radius + 0.028, 0.032, BLACK, level === 0 ? 14 : 6, [radius, -axle], 0.75, 3.35)
  // Case round the chain, on the right.
  shell.block([{ z: -0.62, y: 0.335, wide: 0.012, tall: 0.05, x: -0.062 }, { z: -0.1, y: 0.305, wide: 0.014, tall: 0.085, x: -0.062 }, { z: 0.07, y: 0.3, wide: 0.014, tall: 0.07, x: -0.062 }], PAINT, 3, level === 0 ? 10 : 6)
  if (level === 0) {
    // Carrier, saddle springs, lamp reflector and bell.
    for (const z of [-0.36, -0.52, -0.68, -0.84]) shell.pipe([[-0.065, 0.735, z], [0.065, 0.735, z]], 0.005, STEEL, { sides: 4, caps: false })
    shell.bothSides(() => shell.pipe([[0.045, 0.86, -0.38], [0.045, 0.92, -0.37]], 0.014, STEEL, { sides: 6 }))
    shell.pipe([[0, 0.86, -0.2], [0, 0.93, -0.22]], 0.012, STEEL, { sides: 6 })
  }
  shell.flat().face([[0.028, 0.5, -0.89], [-0.028, 0.5, -0.89], [-0.028, 0.565, -0.858], [0.028, 0.565, -0.858]], TAIL)
  return shell
}

/** Fork, guard, stem and handlebar of the bicycle. */
export function bicycleFront(fine: boolean): Shell {
  const shell = new Shell()
  const { axle, radius } = BICYCLE
  const sides = fine ? 7 : 3
  shell.pipe([[0, 0.62, 0.43], [0, 0.88, 0.335]], 0.02, PAINT, { sides })
  shell.pipe([[0, 0.86, 0.343], [0, 1.02, 0.285]], 0.012, STEEL, { sides })
  shell.bothSides(() => {
    shell.pipe([[0.02, 0.64, 0.425], [0.048, 0.56, 0.455], [0.052, radius, axle]], fine ? 0.01 : 0.012, PAINT, { sides })
    shell.pipe([[0, 1.02, 0.285], [0.08, 1.03, 0.32], [0.19, 1.075, 0.33], [0.245, 1.085, 0.24], [0.225, 1.08, 0.12]], 0.011, STEEL, { sides, steps: fine ? 3 : 1 })
    shell.pipe([[0.24, 1.085, 0.215], [0.224, 1.08, 0.1]], 0.016, RUBBER, { sides })
    if (fine) shell.pipe([[0.244, 1.08, 0.25], [0.232, 1.052, 0.22], [0.215, 1.045, 0.13]], 0.005, STEEL, { sides: 4 })
  })
  shell.guard(radius + 0.028, 0.032, BLACK, fine ? 12 : 5, [radius, axle], 0.5, 2.75)
  shell.block([{ z: 0.4, y: 0.93, wide: 0.035, tall: 0.035 }, { z: 0.455, y: 0.93, wide: 0.047, tall: 0.047 }], BLACK, 2, fine ? 10 : 6)
  shell.round(0.044, [0, 0.93, 0.457], LAMP, fine ? 12 : 6)
  shell.pipe([[0, 0.9, 0.33], [0, 0.915, 0.42]], 0.009, BLACK, { sides: 4 })
  if (fine) shell.block([{ z: 0.24, y: 1.07, wide: 0.022, tall: 0.014, x: 0.1 }, { z: 0.29, y: 1.07, wide: 0.022, tall: 0.014, x: 0.1 }], STEEL, 2, 8)
  return shell
}

/** Cranks with their pedals, round their own axle; the left one points ahead. */
export function pedals(reach: number, fine: boolean): Shell {
  const shell = new Shell()
  shell.pipe([[-0.085, 0, 0], [0.085, 0, 0]], 0.012, STEEL, { sides: fine ? 6 : 3 })
  for (const side of [1, -1]) {
    shell.pipe([[side * 0.08, 0, 0], [side * 0.085, 0, side * reach]], fine ? 0.009 : 0.011, STEEL, { sides: fine ? 6 : 3 })
    shell.box([0.09, 0.022, 0.06], [side * 0.135, 0, side * reach], RUBBER)
  }
  if (fine) shell.smooth().turned([[0.095, -0.05], [0.095, -0.053]], STEEL, 16)
  return shell
}

/** Stand of the bicycle at its rear wheel, down while nobody rides. */
export function bicycleStand(): Shell {
  return new Shell().pipe([[0.06, 0.32, -0.54], [0.17, 0.005, -0.5]], 0.009, STEEL, { sides: 5 })
}
