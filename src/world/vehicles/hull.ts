/**
 * The outer skin of a body, described by its outline seen from above at every height: a rounded
 * nose and tail and a side between them. Everything on the skin, from door sill to lamp, is placed
 * on it through `at`.
 */
import { mix, type Shell, type Stuff, type V3 } from './shell'

/** How far an end bows out in the middle, how round its corners are and how squarely they turn. */
interface End {
  bow: number
  round: number
  power: number
}

/** A place round the left half of the outline: by the share of the half width at an end, or along the side. */
export type Place = { nose: number } | { tail: number } | { z: number }

type ByHeight = (y: number) => number

/** A place on the skin and the heights between which something is laid there. */
export type Stretch = readonly [Place, low: number, high: number]

/** Places along the side end here, short of where the outline turns into the nose or the tail. */
const CORNER = 0.97

const fall = (share: number, { bow, round, power }: End) => bow * share * share + round * (1 - (1 - Math.min(1, share) ** power) ** (1 / power))

/** Share of the half width at which an end has fallen back this far. */
function shareAt(back: number, end: End): number {
  if (back >= end.bow + end.round) return 1
  let [low, high] = [0, 1]
  for (let i = 0; i < 24; i += 1) {
    const middle = (low + high) / 2
    if (fall(middle, end) < back) low = middle
    else high = middle
  }
  return (low + high) / 2
}

export class Hull {
  constructor(
    readonly half: ByHeight,
    readonly front: ByHeight,
    readonly back: ByHeight,
    readonly nose: End,
    readonly tail: End,
  ) {}

  at(place: Place, y: number): V3 {
    const wide = this.half(y)
    if ('nose' in place) return [wide * place.nose, y, this.front(y) - fall(place.nose, this.nose)]
    if ('tail' in place) return [wide * place.tail, y, this.back(y) + fall(place.tail, this.tail)]
    const z = Math.max(Math.min(place.z, this.front(y) - fall(CORNER, this.nose)), this.back(y) + fall(CORNER, this.tail))
    const share = Math.min(shareAt(this.front(y) - z, this.nose), shareAt(z - this.back(y), this.tail))
    return [wide * share, y, z]
  }

  /** The same, lifted off the skin. */
  over(place: Place, y: number, lift: number): V3 {
    const step = 0.012
    const aside = (by: number): Place =>
      'nose' in place ? { nose: Math.min(0.995, Math.max(0, place.nose + by)) } : 'tail' in place ? { tail: Math.min(0.995, Math.max(0, place.tail - by)) } : { z: place.z - by }
    const [a, b] = [this.at(aside(-step), y), this.at(aside(step), y)]
    const [c, d] = [this.at(place, y - step), this.at(place, y + step)]
    const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
    const [vx, vy, vz] = [d[0] - c[0], d[1] - c[1], d[2] - c[2]]
    const normal = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]
    const long = Math.hypot(...normal) || 1
    const [x, , z] = this.at(place, y)
    return [x + (normal[0] / long) * lift, y + (normal[1] / long) * lift, z + (normal[2] / long) * lift]
  }

  /** Lays something on the skin over a run of places, between two heights at each; its picture covers the whole of it. */
  patch(shell: Shell, of: Stuff, run: readonly Stretch[], lift = 0.006, rows = 2) {
    const points = Array.from({ length: rows }, (_, row) => run.map(([place, low, high]) => this.over(place, mix(low, high, row / (rows - 1)), lift)))
    shell.smooth().sheet(points, of, { spread: true })
  }
}

/** Skin of a bonnet or roof: between a front edge, a rear edge and the rim on its left that joins them. All rows run from the middle outwards. `rise` lifts its middle. */
export function lid(rim: readonly V3[], front: readonly V3[], back: readonly V3[], rise: (share: number) => number): V3[][] {
  const [first, last] = [rim[0], rim[rim.length - 1]]
  return rim.map((edge, row) => {
    if (row === 0) return [...front]
    if (row === rim.length - 1) return [...back]
    const share = (edge[2] - last[2]) / (first[2] - last[2])
    return front.map((point, i): V3 => {
      const u = point[0] / first[0]
      return i === front.length - 1 ? edge : [edge[0] * u, edge[1] + rise(share) * (1 - u * u), mix(back[i][2], point[2], share)]
    })
  })
}

/** Lines the opening over a wheel, from the edge of the skin (front to back) in to a flat wall at x = `wall`. */
export function wheelWell(shell: Shell, edge: readonly V3[], hub: readonly [y: number, z: number], wall: number, of: Stuff) {
  const inner = edge.map(([, y, z]): V3 => [wall, y, z])
  shell.smooth().sheet([inner, edge], of)
  shell.flat().sheet([inner.map((): V3 => [wall, ...hub]), inner], of)
}
