/**
 * The University block's courtyard as the video shows it: a cricket ground of red soil and patchy
 * grass, the pitch in the middle, practice lanes in the south-west corner and a floodlight mast
 * near each corner. It replaces the lawns and paths mapped there.
 */
import type { Vec2 } from '../../data/campus'
import { noise } from '../foliage'
import { plot, type Plot } from './ground-frame'
import type { Mesher } from './mesher'
import { netting, paint } from './sports'

const SOIL = '#a75d3d'
const PATCHES = ['#6f7a33', '#81833a', '#5d7030', '#96703f', '#b06a45']
const PITCH_WORN = '#bd8254'
const PITCH = '#d2ac7e'
const MAT = '#3f7a48'
const STEEL = '#6a6f74'
const LAMP = '#f3f0d8'

/** A rough, roughly round patch. */
function patch(ground: Mesher, area: Plot, east: number, north: number, radius: number, color: string, y: number, seed: number) {
  const ring: Vec2[] = Array.from({ length: 7 }, (_, i) => {
    const angle = (i / 7) * Math.PI * 2
    const reach = radius * (0.6 + noise(seed, i, 91) * 0.7)
    const limit = (value: number, half: number) => Math.max(-half + 1, Math.min(half - 1, value))
    return area.at(limit(east + Math.cos(angle) * reach, area.wide / 2), limit(north + Math.sin(angle) * reach, area.tall / 2))
  })
  ground.flat(ring, y, color)
}

export function buildCourtyard(solid: Mesher, ground: Mesher, net: Mesher, glow: Mesher) {
  const area = plot('courtyard-cricket')
  if (!area) return
  const half = area.wide / 2
  const side = area.tall / 2
  ground.flat([area.at(-half, -side), area.at(half, -side), area.at(half, side), area.at(-half, side)], 0.12, SOIL)

  const columns = 6
  for (let column = 0; column < columns; column += 1) {
    for (let row = 0; row < columns; row += 1) {
      const seed = column * columns + row
      const east = -half + ((column + 0.2 + noise(seed, 1, 92) * 0.6) * area.wide) / columns
      const north = -side + ((row + 0.2 + noise(seed, 2, 92) * 0.6) * area.tall) / columns
      patch(ground, area, east, north, 5 + noise(seed, 3, 92) * 7, PATCHES[Math.floor(noise(seed, 4, 92) * PATCHES.length)], 0.121 + seed * 0.00012, seed)
    }
  }
  // The greener stretch just west of the pitch.
  for (const [east, north] of [[-13, -4], [-14, 5], [-11, 11]]) patch(ground, area, east, north, 6.5, '#4f7a2e', 0.127, east + north)

  // The pitch runs north to south.
  const strip = (w: number, t: number, y: number, color: string) =>
    ground.flat([area.at(-w, -t), area.at(w, -t), area.at(w, t), area.at(-w, t)], y, color)
  strip(4.5, 14, 0.13, PITCH_WORN)
  strip(1.6, 11, 0.133, PITCH)
  for (const end of [-1, 1]) {
    paint(ground, area.at(-1.6, end * 8.8), area.at(1.6, end * 8.8))
    paint(ground, area.at(-1.6, end * 10), area.at(1.6, end * 10))
    for (const stump of [-0.12, 0, 0.12]) {
      const [x, z] = area.at(stump, end * 10.05)
      solid.bar([x, 0, z], [x, 0.72, z], 0.035, '#e9e2c6')
    }
  }

  // Four practice lanes in the south-west corner.
  const [west, south, width, length] = [-half + 3.5, -side + 3.5, 3.4, 17]
  for (let lane = 0; lane <= 4; lane += 1) {
    const east = west + lane * width
    const [a, b] = [area.at(east, south), area.at(east, south + length)]
    netting(net, a, b, 0, 3, 0.28, '#36564a')
    for (const [x, z] of [a, b]) solid.bar([x, 0, z], [x, 3.05, z], 0.08, STEEL)
    solid.bar([a[0], 3, a[1]], [b[0], 3, b[1]], 0.05, STEEL)
    if (lane === 4) break
    const mat = [area.at(east + 0.5, south + 0.6), area.at(east + width - 0.5, south + 0.6), area.at(east + width - 0.5, south + length), area.at(east + 0.5, south + length)]
    ground.flat(mat, 0.135, MAT)
  }
  netting(net, area.at(west, south), area.at(west + width * 4, south), 0, 3, 0.28, '#36564a')

  // Floodlight masts, their lamp banks turned towards the pitch.
  for (const [ex, ny] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const [x, z] = area.at(ex * (half - 2.5), ny * (side - 2.5))
    const heading = Math.atan2(area.centre[0] - x, -(area.centre[1] - z))
    solid.cylinder(x, z, 0, 18, 0.24, 0.13, 6, STEEL)
    solid.at(x, z, heading, () => solid.box(-1.35, 1.35, 17.6, 19, -0.12, 0.14, '#4b4f55', true))
    glow.at(x, z, heading, () => {
      for (const column of [-0.85, 0, 0.85]) {
        for (const row of [17.95, 18.6]) glow.box(column - 0.33, column + 0.33, row - 0.24, row + 0.24, 0.14, 0.22, LAMP)
      }
    })
  }
}
