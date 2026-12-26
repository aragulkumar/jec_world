/**
 * A small five-door car. Own shape after no particular make; all sizes are estimates. Level 0 can be
 * looked into, level 1 has dark panes, level 2 is for far away and brings its own wheels.
 */
import { Hull, lid, wheelWell, type Place, type Stretch } from './hull'
import { add, curve, MADE, mix, pose, Shell, stuff, type Stuff, type V3 } from './shell'

export type Level = 0 | 1 | 2

export const CAR = { axle: 1.275, track: 0.755, radius: 0.315 }
const ARCH = 0.37

const PAINT = stuff(MADE.paint, '#ffffff', 0.2, 1, [1 / 255, 0])
const BLACK = stuff(MADE.solid, '#131416', 0.62)
const SEAL = stuff(MADE.solid, '#111214', 0.8, 0.35)
const PLASTIC = stuff(MADE.solid, '#1d1f22', 0.7)
const WELL = stuff(MADE.inside, '#0b0c0d', 0.95, 0.25)
const TUB = stuff(MADE.inside, '#26282b', 0.9, 0.45)
const SEAT = stuff(MADE.inside, '#4a4640', 0.95, 0.6)
const LINING = stuff(MADE.inside, '#b5b0a2', 0.95, 0.5)
const PANE = stuff(MADE.darkGlass, '#0d1214', 0.05)

const hull = new Hull(
  curve([[0.19, 0.78], [0.3, 0.832], [0.42, 0.853], [0.52, 0.855], [0.62, 0.866], [0.74, 0.875], [0.84, 0.872], [0.92, 0.856], [0.99, 0.82], [1.03, 0.79]]),
  curve([[0.19, 1.88], [0.27, 1.97], [0.38, 2.025], [0.5, 2.045], [0.6, 2.04], [0.68, 2.015], [0.75, 1.965], [0.8, 1.9], [0.86, 1.82]]),
  curve([[0.2, -1.86], [0.29, -1.98], [0.42, -2.045], [0.56, -2.045], [0.64, -2.01], [0.8, -1.985], [0.94, -1.955], [1.03, -1.92]]),
  { bow: 0.1, round: 0.29, power: 3 },
  { bow: 0.06, round: 0.2, power: 3 },
)

/** Height of the shoulder, where the side turns into bonnet and window line. */
const shoulderAlong = curve([[-1.95, 1.015], [-1.3, 1.002], [-0.5, 0.982], [0.3, 0.965], [0.8, 0.951], [1.275, 0.896], [1.64, 0.85], [1.8, 0.82]])
const shoulder = (place: Place) => ('nose' in place ? 0.775 + 0.055 * place.nose ** 2 : 'tail' in place ? 1.015 : shoulderAlong(place.z))

/** Lower edge: the sill, or the arch over a wheel. Far away the wheels stand in front of a straight one. */
function sill(place: Place, level: Level): number {
  if (level === 2) return 0.27
  if ('nose' in place) return 0.2
  if ('tail' in place) return 0.24
  const off = Math.abs(Math.abs(place.z) - CAR.axle)
  return off < ARCH - 0.002 ? CAR.radius + Math.sqrt(ARCH * ARCH - off * off) : off < ARCH + 0.002 ? CAR.radius : 0.225
}

const ENDS = [[0, 0.2, 0.4, 0.58, 0.72, 0.82, 0.9], [0, 0.36, 0.68, 0.9], [0, 0.7, 0.92]] as const
const ARCHES = [9, 5, 0] as const
const HEIGHTS = [[0, 0.1, 0.24, 0.4, 0.58, 0.76, 0.9, 1], [0, 0.3, 0.75, 1], [0, 0.55, 1]] as const

function sides(level: Level): number[] {
  const count = ARCHES[level]
  if (!count) return [1.2, 0.8, -1.2]
  const arch = (axle: number) => [axle + ARCH + 0.02, ...Array.from({ length: count }, (_, i) => axle + ARCH * Math.cos((i / (count - 1)) * Math.PI)), axle - ARCH - 0.02]
  return [...arch(CAR.axle), 0.8, ...(level === 0 ? [0.42, 0, -0.42] : [-0.1]), ...arch(-CAR.axle)]
}

/** How far across windscreen, roof and rear window their columns lie. */
const ACROSS = [[0, 0.3, 0.6, 0.83, 1], [0, 0.55, 1], [0, 1]] as const

interface Column {
  base: V3
  roof: V3
  /** the way the pane bulges */
  out: V3
  /** what lies between this column and the next */
  then: 'glass' | 'paint' | 'black'
}

/** The upper body from the middle of the windscreen round the left side to the middle of the rear window. */
function cabin(level: Level): Column[] {
  const across = ACROSS[level]
  const screen = across.map((u, i): Column => ({
    base: [0.725 * u, 0.992 - 0.028 * u * u, 0.9 - 0.2 * u * u],
    roof: [0.55 * u, 1.468 - 0.035 * u * u, 0.19 - 0.13 * u * u],
    out: [0, 0.4, 0.9],
    then: i === across.length - 1 ? 'paint' : 'glass',
  }))
  const side = (base: V3, roof: V3, then: Column['then']): Column => ({ base, roof, out: [1, 0.2, 0], then })
  const flank = [
    side([0.752, 0.962, 0.665], [0.574, 1.427, 0.03], 'paint'),
    side([0.782, 0.962, 0.585], [0.59, 1.43, -0.02], 'glass'),
    side([0.795, 0.966, 0.15], [0.6, 1.437, -0.17], 'glass'),
    side([0.797, 0.972, -0.27], [0.604, 1.441, -0.29], 'black'),
    side([0.797, 0.974, -0.37], [0.604, 1.441, -0.37], 'glass'),
    side([0.79, 0.984, -0.8], [0.6, 1.436, -0.76], 'glass'),
    side([0.78, 0.994, -1.17], [0.592, 1.427, -1.08], 'black'),
    side([0.772, 1.0, -1.25], [0.588, 1.424, -1.14], 'paint'),
    side([0.735, 1.015, -1.64], [0.56, 1.405, -1.46], 'paint'),
  ]
  const back = [...across].reverse().map((u): Column => ({
    base: [0.655 * u, 1.032 - 0.008 * u * u, -1.885 + 0.085 * u * u],
    roof: [0.495 * u, 1.432 - 0.035 * u * u, -1.645 + 0.06 * u * u],
    out: [0, 0.4, -0.9],
    then: 'glass',
  }))
  return [...screen, ...(level === 2 ? flank.filter((_, i) => i !== 0 && i !== 2 && i !== 5 && i !== 7) : flank), ...back]
}

const list = <T,>(count: number, make: (index: number) => T) => Array.from({ length: count }, (_, i) => make(i))

export function car(level: Level): { body: Shell; glass?: Shell } {
  const shell = new Shell()
  const glass = new Shell()
  const ends = ENDS[level]
  const places: Place[] = [...ends.map((nose) => ({ nose })), ...sides(level).map((z) => ({ z })), ...[...ends].reverse().map((tail) => ({ tail }))]
  const columns = cabin(level)
  const across = ACROSS[level]
  const patch = (of: Stuff, run: readonly Stretch[], lift?: number) => hull.patch(shell, of, run, lift, level === 0 ? 4 : 2)

  shell.bothSides(() => {
    // Side, nose and tail in one skin, then the bonnet on top of it.
    const rows = HEIGHTS[level].map((t) => places.map((place) => hull.at(place, mix(sill(place, level), shoulder(place), t))))
    const ring = rows[rows.length - 1]
    shell.smooth().sheet(rows, PAINT)
    const cowl = ring.findIndex((point) => point[2] <= 0.801 && point[2] > 0)
    const corner = ends.length - 1
    const rim = ring.slice(corner, cowl + 1)
    const front = ring.slice(0, corner + 1)
    const back = front.map((point): V3 => {
      const u = point[0] / front[corner][0]
      const edge = rim[rim.length - 1]
      return [edge[0] * u, edge[1] + 0.045 * (1 - u * u), edge[2] + 0.15 * (1 - u * u)]
    })
    const bonnet = lid(rim, front, back, (share) => 0.012 + 0.04 * Math.min(1, (1 - share) * 2.2))
    shell.sheet(bonnet, PAINT)

    // The ledge under the windows, and the black strip at the foot of the windscreen.
    const ledge = ring.slice(cowl)
    shell.smooth().sheet([ledge, ledge.map(([x, y, z]): V3 => [Math.max(0, x - 0.07), y + 0.012, z > -1.8 ? z : z + 0.05])], SEAL)
    if (level < 2) shell.smooth().sheet([back, back.map(([x, y, z]): V3 => [x * 0.93, y - 0.004, z - 0.1])], PLASTIC)

    // Upper body.
    const levels = [[0, 0.06, 0.5, 0.91, 1], [0, 0.06, 0.91, 1], [0, 0.91, 1]][level]
    const seal = level === 2 ? -1 : 0
    const upper = levels.map((t) => columns.map(({ base, roof, out }): V3 => add([mix(base[0], roof[0], t), mix(base[1], roof[1], t), mix(base[2], roof[2], t)], out, 0.02 * Math.sin(Math.PI * t))))
    const top = levels.length - 2
    const frame = (row: number, column: number): Stuff | null => {
      if (row === seal) return BLACK
      if (row === top) return PAINT
      const { then } = columns[column] ?? {}
      return then === 'paint' ? PAINT : then === 'black' ? BLACK : level === 0 ? null : PANE
    }
    shell.smooth().sheet(upper, frame)
    const roofRing = upper[upper.length - 1]
    const [left, right] = [across.length - 1, columns.length - across.length]
    const roof = lid(roofRing.slice(left, right + 1), roofRing.slice(0, left + 1), roofRing.slice(right).reverse(), () => 0.052)
    shell.sheet(roof, PAINT)

    // Lamps, grille and bumpers, laid on the skin.
    const bright = level === 2 ? [0.5, 0.9] : [0.44, 0.56, 0.68, 0.8, 0.9]
    patch(stuff(MADE.headlamp, '#ffffff', 0.08), [
      ...bright.map((nose, i): Stretch => [{ nose }, mix(0.632, 0.67, i / 4), mix(0.7, 0.775, i / 4)]),
      [{ z: 1.7 }, 0.69, 0.795],
    ])
    const tail = level === 2 ? [0.9, 0.6] : [0.92, 0.84, 0.74, 0.62]
    patch(stuff(MADE.tailLamp, '#ffffff', 0.12), [[{ z: -1.79 }, 0.8, 0.925], ...tail.map((share): Stretch => [{ tail: share }, 0.76, 0.935])])
    const wide = level === 2 ? [0, 0.6] : [0, 0.2, 0.4, 0.6]
    patch(stuff(MADE.grille, '#101113', 0.5), wide.map((nose): Stretch => [{ nose }, 0.3 + 0.02 * nose, 0.44 - 0.03 * nose]))
    if (level === 2) return
    patch(stuff(MADE.grille, '#0c0d0e', 0.4), [0, 0.2, 0.4].map((nose): Stretch => [{ nose }, 0.638, 0.7]))
    patch(BLACK, [0.42, 0.21, 0].map((share): Stretch => [{ tail: share }, 0.66, 0.8]), 0.005)
    patch(PLASTIC, [0, 0.2, 0.4, 0.58, 0.72, 0.84].map((share): Stretch => [{ tail: share }, 0.27, 0.42]).reverse())
    patch(PLASTIC, [{ z: 0.86 }, { z: 0.4 }, { z: 0 }, { z: -0.4 }, { z: -0.86 }].map((place): Stretch => [place, 0.227, 0.275]))
    if (level === 0) {
      patch(BLACK, [0.7, 0.78, 0.86].map((nose): Stretch => [{ nose }, 0.33, 0.42]))
      patch(stuff(MADE.roundLamp, '#ffffff', 0.1), [0.74, 0.79, 0.835].map((nose): Stretch => [{ nose }, 0.342, 0.408]), 0.008)
    }

    // Wells over the wheels, and what the bottom shows.
    for (const axle of [CAR.axle, -CAR.axle]) wheelWell(shell, rows[0].filter(([, , z]) => Math.abs(z - axle) < ARCH + 0.025), [CAR.radius, axle], 0.5, WELL)
    shell.flat().face([[0, 0.215, 1.86], [0, 0.215, -1.86], [0.74, 0.215, -1.86], [0.74, 0.215, 1.86]], WELL)

    // Mirrors and handles.
    const [mx, my, mz] = [0.915, 1.02, 0.555]
    shell.placed(pose([mx, my, mz], 0, 0.12), () => {
      const thick = level === 0 ? [[0.05, 0.055, 0.035], [0.025, 0.088, 0.06], [-0.03, 0.097, 0.068], [-0.062, 0.092, 0.064]] : [[0.04, 0.07, 0.05], [-0.06, 0.095, 0.066]]
      shell.block(thick.map(([z, wideAt, tall]) => ({ z, y: 0, wide: wideAt, tall })), PAINT, 3, level === 0 ? 12 : 6)
      shell.flat().face([[-0.072, -0.044, -0.0665], [-0.072, 0.046, -0.0665], [0.074, 0.046, -0.0665], [0.074, -0.044, -0.0665]], stuff(MADE.metal, '#aeb6ba', 0.06))
    })
    if (level > 0) return
    shell.box([0.1, 0.03, 0.05], [0.83, 0.985, 0.57], BLACK)
    for (const z of [0.0, -0.98]) {
      const [x] = hull.at({ z }, 0.85)
      shell.block([{ z: z - 0.085, y: 0.85, wide: 0.012, tall: 0.008, x }, { z: z - 0.06, y: 0.85, wide: 0.022, tall: 0.013, x }, { z: z + 0.06, y: 0.85, wide: 0.022, tall: 0.013, x }, { z: z + 0.085, y: 0.85, wide: 0.012, tall: 0.008, x }], PAINT, 3, 6)
    }

    // Panes, and the inner side of everything that frames them.
    glass.smooth()
    const inner = ([x, y, z]: V3): V3 => [x * 0.955, y - 0.012, z + (-0.6 - z) * 0.03]
    shell.smooth().sheet(
      upper.map((row) => row.map(inner).reverse()),
      (row, column) => (row === top || frame(row, columns.length - 2 - column) ? (row === top ? LINING : TUB) : null),
    )
    shell.smooth().sheet(roof.map((row) => row.map(([x, y, z]): V3 => [x * 0.955, y - 0.034, z + (-0.6 - z) * 0.03]).reverse()), LINING)
    // The tub of the cabin, open at the top.
    const [w, low, high, nose, end] = [0.765, 0.36, 0.985, 0.8, -1.8]
    shell.flat()
    shell.face([[w, low, end], [w, low, nose], [w, high, nose], [w, high, end]], TUB)
    shell.face([[0, low, nose], [0, high, nose], [w, high, nose], [w, low, nose]], TUB)
    shell.face([[0, low, end], [w, low, end], [w, high, end], [0, high, end]], TUB)
    shell.face([[0, low, nose], [w, low, nose], [w, low, end], [0, low, end]], TUB)
    // Shelf behind the rear seat, front seats and half the bench.
    shell.face([[0, 0.99, -1.3], [w, 0.985, -1.3], [w, 0.985, -1.84], [0, 1.0, -1.84]], TUB)
    const seat = (x: number, z: number, wideAt: number) => {
      shell.block([{ z: z - 0.24, y: 0.38, wide: wideAt, tall: 0.09, x }, { z: z + 0.2, y: 0.4, wide: wideAt, tall: 0.09, x }, { z: z + 0.27, y: 0.38, wide: wideAt * 0.95, tall: 0.05, x }], SEAT, 4, 8)
      shell.placed(pose([x, 0.45, z - 0.24], -0.26), () => {
        shell.block([{ z: -0.055, y: 0.27, wide: wideAt * 0.94, tall: 0.31 }, { z: 0.035, y: 0.27, wide: wideAt, tall: 0.32 }, { z: 0.075, y: 0.26, wide: wideAt * 0.8, tall: 0.27 }], SEAT, 5, 12)
      })
    }
    seat(0.36, -0.12, 0.24)
    shell.placed(pose([0.36, 0.45, -0.36], -0.26), () => shell.block([{ z: -0.035, y: 0.67, wide: 0.1, tall: 0.07 }, { z: 0.045, y: 0.67, wide: 0.12, tall: 0.085 }], SEAT, 3, 8))
    seat(0.33, -0.98, 0.33)
  })
  const plate = stuff(MADE.plate, '#e9e8e2', 0.4)
  if (level < 2) {
    const z = hull.front(0.5)
    shell.flat().face([[-0.25, 0.468, z + 0.012], [0.25, 0.468, z + 0.012], [0.25, 0.578, z + 0.014], [-0.25, 0.578, z + 0.014]], plate, [[0, 0], [1, 0], [1, 1], [0, 1]])
    const [low, high] = [hull.back(0.675) - 0.012, hull.back(0.785) - 0.012]
    shell.face([[0.25, 0.675, low], [-0.25, 0.675, low], [-0.25, 0.785, high], [0.25, 0.785, high]], plate, [[0, 0], [1, 0], [1, 1], [0, 1]])
  }
  if (level === 0) {
    // Dash, steering wheel on the right (India), wipers and aerial.
    shell.block([{ z: 0.5, y: 0.83, wide: 0.7, tall: 0.06 }, { z: 0.56, y: 0.84, wide: 0.74, tall: 0.115 }, { z: 0.88, y: 0.87, wide: 0.74, tall: 0.1 }], TUB, 5, 10)
    shell.placed(pose([-0.36, 0.84, 0.36], 0.42, Math.PI / 2), () => {
      const ring = list(7, (i): [number, number] => [0.178 + 0.014 * Math.cos((i / 6) * Math.PI * 2 + Math.PI / 2), 0.014 * Math.sin((i / 6) * Math.PI * 2 + Math.PI / 2)])
      shell.smooth().turned(ring, stuff(MADE.inside, '#17181a', 0.7, 0.7), 14)
      shell.box([0.03, 0.05, 0.34], [0, 0, 0], stuff(MADE.inside, '#17181a', 0.7, 0.7))
    })
    for (const [x, reach] of [[0.32, -0.5], [-0.28, -0.42]]) shell.pipe([[x, 1.0, 0.875], [x + reach * 0.6, 1.035, 0.84], [x + reach, 1.022, 0.8]], 0.008, BLACK, { sides: 4 })
    shell.pipe([[0, 1.475, -1.45], [0, 1.56, -1.56]], [0.012, 0.004], BLACK, { sides: 5 })
    glass.bothSides(() => {
      const rows = [0.06, 0.5, 0.91].map((t) => columns.map(({ base, roof, out }): V3 => add([mix(base[0], roof[0], t), mix(base[1], roof[1], t), mix(base[2], roof[2], t)], out, 0.02 * Math.sin(Math.PI * t) - 0.004)))
      glass.smooth().sheet(rows, (_, column) => (columns[column]?.then === 'glass' ? stuff(MADE.darkGlass, '#0d1214', 0.04, column < across.length - 1 ? 0.35 : 0.62) : null))
    })
  }
  if (level === 2) {
    shell.bothSides(() => {
      for (const axle of [CAR.axle, -CAR.axle]) shell.flat().turned([[0, 0.865], [CAR.radius, 0.865], [CAR.radius, 0.66]], stuff(MADE.tyre, '#1b1c1e', 0.9), 8, [CAR.radius, axle])
    })
  }
  return level === 0 ? { body: shell, glass } : { body: shell }
}
