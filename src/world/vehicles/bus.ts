/**
 * The college bus as the campus video shows it: orange-yellow, a dark band of windows, a wide dark
 * windscreen with the name on top, slim lamps with a dark band between them, mirrors on long arms
 * and a dusty pale roof with a hatch. The portrait on the real sides is left out. Own shape; sizes
 * are estimates. Levels as in car.ts.
 */
import type { Level } from './car'
import { Hull, lid, wheelWell, type Place, type Stretch } from './hull'
import { curve, MADE, mix, pose, Shell, stuff, type Stuff, type V3 } from './shell'

export const BUS = { front: 3.25, rear: -2.35, track: 1.05, radius: 0.48 }
const ARCH = 0.6
/** Middle of one post between the side windows and the way to the next, as drawn in vehicleShader.ts. */
const [POST, PITCH] = [-0.19, 1.23]

const PAINT = stuff(MADE.paint, '#ffffff', 0.32, 1, [2 / 255, 0])
const ARM = stuff(MADE.paint, '#ffffff', 0.36)
const BLACK = stuff(MADE.solid, '#101113', 0.55)
const PLASTIC = stuff(MADE.solid, '#1a1c1e', 0.75)
const ROOF = stuff(MADE.canvas, '#bcb7a8', 0.9)
const WELL = stuff(MADE.inside, '#0b0c0d', 0.95, 0.25)
/** The first number of `spot` has the lamps under the ceiling light it after dark. */
const inside = (color: string, rough: number, open: number) => stuff(MADE.inside, color, rough, open, [1, 0])
const FLOOR = inside('#4b4a46', 0.9, 0.4)
const WALL = inside('#9c9788', 0.9, 0.5)
const SEAT = inside('#2f3848', 0.95, 0.6)
const DASH = stuff(MADE.inside, '#232527', 0.8, 0.7)
/** Dark glass that one cannot look through, plain or with the frames of sliding windows. */
const PANE = stuff(MADE.darkGlass, '#0c1113', 0.06)
const SLIDING = stuff(MADE.darkGlass, '#0c1113', 0.06, 1, [1, 0])

const hull = new Hull(
  curve([[0.36, 1.2], [0.5, 1.235], [0.8, 1.25], [1.45, 1.25], [2.1, 1.237], [2.5, 1.22], [2.72, 1.18], [2.88, 1.1], [3.0, 0.97], [3.06, 0.86]]),
  curve([[0.36, 5.1], [0.5, 5.2], [0.75, 5.25], [1.1, 5.25], [1.3, 5.22], [2.0, 5.12], [2.62, 5.0], [2.76, 4.94], [2.9, 4.82], [3.0, 4.66], [3.06, 4.52]]),
  curve([[0.36, -5.12], [0.5, -5.2], [0.8, -5.25], [1.5, -5.25], [2.4, -5.18], [2.66, -5.12], [2.84, -5.0], [3.0, -4.8], [3.06, -4.66]]),
  { bow: 0.17, round: 0.3, power: 2.6 },
  { bow: 0.06, round: 0.16, power: 3 },
)

const list = <T,>(count: number, make: (index: number) => T) => Array.from({ length: count }, (_, i) => make(i))
const isFront = (place: Place) => 'nose' in place && place.nose < 0.9
const belt = (place: Place) => (isFront(place) ? 1.2 : 1.44)

function sill(place: Place, level: Level): number {
  if (!('z' in place) || level === 2) return 0.38
  const off = Math.min(Math.abs(place.z - BUS.front), Math.abs(place.z - BUS.rear))
  return off < ARCH - 0.002 ? BUS.radius + Math.sqrt(ARCH * ARCH - off * off) : off < ARCH + 0.002 ? BUS.radius : 0.38
}

type Then = 'glass' | 'black' | 'paint'
interface Column {
  place: Place
  then: Then
}

const NOSES = [[0, 0.25, 0.5, 0.72, 0.87, 0.97], [0, 0.5, 0.87, 0.97], [0, 0.95]] as const
/** as many as in front, since the roof runs from one to the other */
const TAILS = [[0.97, 0.88, 0.74, 0.5, 0.25, 0], [0.97, 0.74, 0.4, 0], [0.95, 0]] as const

/** Where the windows, posts and corners lie, from the middle of the windscreen round to the middle of the rear window. */
function windows(level: Level): Column[] {
  const nose = NOSES[level].map((share, i, all): Column => ({ place: { nose: share }, then: i < all.length - 2 ? 'glass' : 'black' }))
  const tail = TAILS[level].map((share): Column => ({ place: { tail: share }, then: share > 0.8 ? 'paint' : 'glass' }))
  const side: Column[] = [{ place: { z: 4.46 }, then: 'glass' }]
  if (level === 0) {
    for (let z = POST + 3 * PITCH; z > -4.5; z -= PITCH) side.push({ place: { z: z + 0.045 }, then: 'black' }, { place: { z: z - 0.045 }, then: 'glass' })
  } else side.push({ place: { z: 0 }, then: 'glass' })
  side.push({ place: { z: -4.88 }, then: 'paint' })
  return [...nose, ...side, ...tail]
}

/** Heights of the rows of the upper body: windscreen, side windows and rear window. */
const FRONT = [1.2, 1.226, 2.28, 2.62, 2.7, 2.84, 2.96, 3.06]
const SIDE = [1.44, 1.468, 2.2, 2.47, 2.56, 2.76, 2.94, 3.06]
const REAR = [1.44, 1.52, 2.2, 2.4, 2.54, 2.76, 2.94, 3.06]
const [SEAL, LOWER, UPPER] = [0, 1, 2]
const KEPT = [[0, 1, 2, 3, 4, 5, 6, 7], [0, 1, 3, 5, 7], [0, 1, 3, 7]] as const

/** A place left (+) or right (-) of the middle of the windscreen. */
const across = (share: number, y: number, lift: number): V3 => {
  const [x, height, z] = hull.over({ nose: Math.abs(share) }, y, lift)
  return [share < 0 ? -x : x, height, z]
}

export function bus(level: Level): { body: Shell; glass?: Shell } {
  const shell = new Shell()
  const glass = new Shell()
  const patch = (of: Stuff, run: readonly Stretch[], lift = 0.008, rows = level === 0 ? 3 : 2) => hull.patch(shell, of, run, lift, rows)
  const arches = (axle: number) => [axle + ARCH + 0.02, ...list([9, 5, 0][level], (i) => axle + ARCH * Math.cos((i / [8, 4, 1][level]) * Math.PI)), axle - ARCH - 0.02]
  const lower: Place[] = [
    ...NOSES[level].map((nose) => ({ nose })),
    ...(level === 2 ? [4.4, -4.8] : [4.4, ...arches(BUS.front), 1, -0.4, ...arches(BUS.rear), -4.88]).map((z) => ({ z })),
    ...TAILS[level].map((tail) => ({ tail })),
  ]
  const columns = windows(level)
  const kept = KEPT[level]
  const rowAt = (row: number, place: Place) => ('tail' in place ? REAR : isFront(place) ? FRONT : SIDE)[row]
  const made = (row: number, column: number): Stuff | null => {
    const [from, { place, then }] = [kept[row], columns[column]]
    if (from > UPPER) return PAINT
    if (from === SEAL) return 'tail' in place ? PAINT : BLACK
    if (then !== 'glass') return then === 'paint' ? PAINT : BLACK
    if (level === 0 && !(from === UPPER && isFront(place))) return null
    return 'z' in place && level > 0 ? SLIDING : PANE
  }

  shell.bothSides(() => {
    const steps = [[0, 0.1, 0.3, 0.6, 1], [0, 0.3, 1], [0, 1]][level]
    const body = steps.map((t) => lower.map((place) => hull.at(place, mix(sill(place, level), belt(place), t))))
    const skirt = body[0]
    shell.smooth().sheet(body, PAINT)
    const upper = kept.map((row) => columns.map(({ place }) => hull.at(place, rowAt(row, place))))
    shell.smooth().sheet(upper, made)
    const ring = upper[upper.length - 1]
    const [first, last] = [NOSES[level].length - 1, columns.length - TAILS[level].length]
    const roof = lid(ring.slice(first, last + 1), ring.slice(0, first + 1), ring.slice(last).reverse(), () => 0.09)
    shell.smooth().sheet(roof, ROOF)

    // Lamps with the dark band between them, the opening and lamps in the bumper.
    patch(stuff(MADE.grille, '#0d0e10', 0.5), [[{ nose: 0 }, 0.8, 1.0], [{ nose: 0.25 }, 0.83, 1.0], [{ nose: 0.48 }, 0.87, 1.0]])
    patch(stuff(MADE.headlamp, '#ffffff', 0.1), [[{ nose: 0.48 }, 0.85, 1.0], [{ nose: 0.68 }, 0.87, 1.03], [{ nose: 0.85 }, 0.92, 1.09], [{ nose: 0.95 }, 0.98, 1.14]])
    patch(PLASTIC, [[{ nose: 0 }, 0.45, 0.6], [{ nose: 0.3 }, 0.45, 0.6], [{ nose: 0.52 }, 0.47, 0.58]])
    patch(stuff(MADE.tailLamp, '#ffffff', 0.15), [[{ z: -5.08 }, 0.8, 1.2], [{ tail: 0.94 }, 0.8, 1.2], [{ tail: 0.82 }, 0.8, 1.2]])
    patch(stuff(MADE.grille, '#111214', 0.6), [[{ tail: 0.62 }, 0.78, 1.2], [{ tail: 0.3 }, 0.78, 1.2], [{ tail: 0 }, 0.78, 1.2]])
    patch(PLASTIC, [{ z: -4.98 }, ...TAILS[level].map((tail) => ({ tail }))].map((place): Stretch => [place, 0.4, 0.62]), 0.014, 4)

    // Mirrors that hang from arms reaching forward from the top corners.
    if (level < 2) {
      const sides = level === 0 ? 8 : 5
      shell.pipe([[0.98, 2.76, 4.56], [1.28, 2.86, 5.0], [1.47, 2.78, 5.3], [1.51, 2.4, 5.42]], [0.07, 0.075, 0.07, 0.06], ARM, { sides, steps: level === 0 ? 4 : 1 })
      const heads = [{ z: 5.33, wide: 0.11, tall: 0.26 }, { z: 5.38, wide: 0.13, tall: 0.29 }, { z: 5.48, wide: 0.11, tall: 0.26 }]
      shell.block((level === 0 ? heads : [heads[0], heads[2]]).map((part) => ({ ...part, x: 1.51, y: 2.16 })), BLACK, 4, level === 0 ? 10 : 6)
      shell.flat().face([[1.42, 1.93, 5.325], [1.42, 2.38, 5.325], [1.6, 2.38, 5.325], [1.6, 1.93, 5.325]], stuff(MADE.metal, '#aab2b6', 0.06))
    }

    if (level === 2) {
      for (const axle of [BUS.front, BUS.rear]) shell.flat().turned([[0, 1.262], [BUS.radius, 1.262], [BUS.radius, 1]], stuff(MADE.tyre, '#1b1c1e', 0.9), 8, [BUS.radius, axle])
      return
    }
    for (const axle of [BUS.front, BUS.rear]) wheelWell(shell, skirt.filter(([, , z]) => Math.abs(z - axle) < ARCH + 0.025), [BUS.radius, axle], 0.6, WELL)
    shell.flat().face([[0, 0.37, 5.0], [0, 0.37, -5.1], [1.18, 0.37, -5.1], [1.18, 0.37, 5.0]], WELL)
    if (level > 0) return

    patch(stuff(MADE.roundLamp, '#ffffff', 0.1), [[{ nose: 0.64 }, 0.47, 0.59], [{ nose: 0.7 }, 0.47, 0.59], [{ nose: 0.755 }, 0.47, 0.59]], 0.014)
    for (const z of [1.9, -3.4]) patch(stuff(MADE.indicator, '#ffffff', 0.2), [[{ z: z + 0.05 }, 1.3, 1.34], [{ z: z - 0.05 }, 1.3, 1.34]], 0.012, 2)

    // What can be seen inside: walls, floor, ceiling and rows of seats.
    const inner = (y: number, z: number): V3 => [hull.half(y) - 0.05, y, z]
    shell.flat()
    shell.face([inner(1.0, -5.0), inner(1.0, 4.4), inner(1.44, 4.4), inner(1.44, -5.0)], WALL)
    shell.face([inner(2.47, -5.0), inner(2.47, 4.4), inner(2.74, 4.4), inner(2.74, -5.0)], WALL)
    shell.face([[0, 1.0, 5.0], [1.2, 1.0, 5.0], [1.2, 1.0, -5.0], [0, 1.0, -5.0]], FLOOR)
    shell.face([[0, 2.76, -5.0], [1.13, 2.72, -5.0], [1.13, 2.72, 4.6], [0, 2.76, 4.6]], WALL)
    shell.face([[0, 1.0, -5.05], [1.2, 1.0, -5.05], [1.2, 1.5, -5.1], [0, 1.5, -5.1]], WALL)
    for (let z = 2.35; z > -4.9; z -= 0.8) {
      shell.placed(pose([0.72, 1.45, z], -0.2), () => shell.block([{ z: -0.05, y: 0.22, wide: 0.44, tall: 0.42 }, { z: 0.05, y: 0.22, wide: 0.42, tall: 0.4 }], SEAT, 6, 8))
    }
  })

  // The windows; the uprights of their sliding panes stand halfway between the posts.
  if (level === 0) {
    const phase = (((-POST / PITCH + 0.5) % 1) + 1) % 1
    const pane = (column: number) => {
      const { place, then } = columns[column]
      if (then !== 'glass') return null
      return 'z' in place ? stuff(MADE.darkGlass, '#0c1113', 0.05, 0.8, [1, phase]) : stuff(MADE.darkGlass, '#0c1113', 0.04, isFront(place) ? 0.52 : 0.8)
    }
    const rows = [LOWER, UPPER, UPPER + 1].map((row) => columns.map(({ place }) => hull.over(place, rowAt(row, place), -0.004)))
    glass.bothSides(() => glass.smooth().sheet(rows, (row, column) => (row > 0 && isFront(columns[column].place) ? null : pane(column))))
  }

  // The door is on the left, the kerb side in left-hand traffic.
  if (level < 2) {
    const [front, middle, back] = [4.72, 4.37, 4.02]
    patch(BLACK, [[{ z: front }, 0.5, 2.5], [{ z: middle }, 0.5, 2.5], [{ z: back }, 0.5, 2.5]], 0.008, 5)
    for (const [from, to] of [[front - 0.04, middle + 0.02], [middle - 0.02, back + 0.04]]) patch(PANE, [[{ z: from }, 0.62, 2.42], [{ z: to }, 0.62, 2.42]], 0.016, 5)
  }

  // The name, white on the windscreen and dark on the sides.
  const [white, dark] = [[0.5, 1], [0, 0.5]]
  const lettered = (of: Stuff, columnsAt: number, place: (u: number, v: number) => V3, [low, high]: number[]) => {
    shell.smooth()
    for (let i = 0; i < columnsAt; i += 1) {
      const [a, b] = [i / columnsAt, (i + 1) / columnsAt]
      shell.face([place(a, 0), place(b, 0), place(b, 1), place(a, 1)], of, [[a, low], [b, low], [b, high], [a, high]])
    }
  }
  // Seen from in front, the right side of the bus comes first.
  lettered(stuff(MADE.sign, '#0a0c0d', 0.2), [8, 4, 2][level], (u, v) => across(mix(-0.68, 0.68, u), mix(2.3, 2.6, v), 0.01), white)
  for (const side of [1, -1]) {
    lettered(stuff(MADE.sign, '#ffffff', 0.35, 0), 1, (u, v) => [side * (hull.half(1.2) + 0.006), mix(1.0, 1.38, v), -0.35 + side * mix(1.4, -1.4, u)], dark)
  }

  // Blank plates, hatch, wipers and what the driver has in front.
  const plate = stuff(MADE.plate, '#e9e8e2', 0.4)
  const whole: [number, number][] = [[0, 0], [1, 0], [1, 1], [0, 1]]
  if (level < 2) {
    const z = hull.front(0.66) + 0.012
    shell.flat().face([[-0.25, 0.61, z - 0.008], [0.25, 0.61, z - 0.008], [0.25, 0.72, z], [-0.25, 0.72, z]], plate, whole)
    const back = hull.back(0.66) - 0.014
    shell.face([[0.25, 0.64, back], [-0.25, 0.64, back], [-0.25, 0.75, back], [0.25, 0.75, back]], plate, whole)
    shell.block([{ z: 2.52, y: 3.15, wide: 0.42, tall: 0.05 }, { z: 3.28, y: 3.15, wide: 0.42, tall: 0.05 }], PLASTIC, 8, 8)
  }
  if (level === 0) {
    for (const [x, reach] of [[0.62, -0.5], [-0.1, -0.5]]) {
      const [from, to] = [across(x, 1.24, 0.03), across(x + reach, 1.42, 0.03)]
      shell.pipe([from, [mix(from[0], to[0], 0.6), 1.29, Math.max(from[2], to[2]) + 0.005], to], 0.011, BLACK, { sides: 4 })
    }
    shell.block([{ z: 4.42, y: 1.2, wide: 1.06, tall: 0.2 }, { z: 4.8, y: 1.18, wide: 1.06, tall: 0.18 }], DASH, 6, 10)
    shell.box([1.0, 1.55, 0.04], [-0.62, 1.8, 3.42], WALL)
    shell.placed(pose([-0.65, 1.7, 4.42], 0.5, Math.PI / 2), () => {
      const ring = list(7, (i): [number, number] => [0.22 + 0.014 * Math.cos((i / 6) * Math.PI * 2 + Math.PI / 2), 0.014 * Math.sin((i / 6) * Math.PI * 2 + Math.PI / 2)])
      shell.smooth().turned(ring, DASH, 16)
      shell.box([0.03, 0.04, 0.42], [0, 0, 0], DASH)
    })
    shell.box([0.42, 0.7, 0.1], [-0.65, 1.55, 3.7], SEAT)
  }
  return level === 0 ? { body: shell, glass } : { body: shell }
}
