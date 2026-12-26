/**
 * The University block's courtyard as the video shows it: a cricket ground of red soil and patchy
 * grass, the pitch in the middle, practice lanes in the south-west corner and a floodlight mast
 * near each corner. It replaces the lawns and paths mapped there.
 */
import * as THREE from 'three'
import { clump } from '../foliage'
import { blendedGround, plot } from './ground-frame'
import type { Finish } from '../materials/kinds'
import type { Mesher } from './mesher'
import { netting, paint } from './sports'

const SOIL = new THREE.Color('#95624a')
const OLIVE = new THREE.Color('#666442')
const GREENER = new THREE.Color('#4b5a31')
const BRIGHT = new THREE.Color('#4a6a30')
const PITCH_WORN: Finish = { color: '#a57a5a', surface: 'sand' }
const PITCH: Finish = { color: '#b49a7a', surface: 'clay' }
const MAT: Finish = { color: '#35603c', surface: 'turf' }
const STEEL: Finish = { color: '#7d8287', surface: 'steel', wear: 0.4 }
const BANK: Finish = { color: '#4b4f55', surface: 'paint', wear: 0.3 }
const STUMP: Finish = { color: '#e9e2c6', surface: 'wood' }
const LAMP: Finish = { color: '#f3f0d8', surface: 'tile' }

/** Cells along each side of the ground; each corner gets its own colour, so nothing has a hard edge. */
const CELLS = 22

const smooth = (from: number, to: number, value: number) => {
  const t = Math.max(0, Math.min(1, (value - from) / (to - from)))
  return t * t * (3 - 2 * t)
}

/** The colour of the ground at a spot: red soil, olive grass, greener at the edges and west of the pitch. */
function soilAt(east: number, north: number, half: number, side: number): string {
  const rough = clump(east, north, 17) * 0.65 + clump(east + 31, north - 17, 7) * 0.35
  const edge = smooth(16, 2, Math.min(half - Math.abs(east), side - Math.abs(north)))
  // The south half is barer than the north (k_033.9).
  const grass = smooth(0.36, 0.66, rough + edge * 0.22 + (north / side) * 0.14)
  const color = SOIL.clone().lerp(OLIVE, grass)
  color.lerp(GREENER, edge * grass * 0.85)
  const patch = Math.hypot((east + 13) / 9, (north - 3) / 15) + (clump(east, north, 6) - 0.5) * 0.7
  color.lerp(BRIGHT, smooth(1.15, 0.45, patch) * 0.95)
  return `#${color.getHexString()}`
}

export function buildCourtyard(solid: Mesher, ground: Mesher, net: Mesher, glow: Mesher) {
  const area = plot('courtyard-cricket')
  if (!area) return
  const half = area.wide / 2
  const side = area.tall / 2
  blendedGround(ground, area, CELLS, 0.12, (east, north) => soilAt(east, north, half, side))

  // The pitch runs north to south.
  const strip = (w: number, t: number, y: number, look: Finish) =>
    ground.flat([area.at(-w, -t), area.at(w, -t), area.at(w, t), area.at(-w, t)], y, look)
  strip(4.5, 14, 0.13, PITCH_WORN)
  strip(1.6, 11, 0.133, PITCH)
  for (const end of [-1, 1]) {
    paint(ground, area.at(-1.6, end * 8.8), area.at(1.6, end * 8.8), 'clay')
    paint(ground, area.at(-1.6, end * 10), area.at(1.6, end * 10), 'clay')
    for (const stump of [-0.12, 0, 0.12]) {
      const [x, z] = area.at(stump, end * 10.05)
      solid.bar([x, 0, z], [x, 0.72, z], 0.035, STUMP)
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
    solid.cylinder(x, z, 0, 18, 0.24, 0.13, 8, STEEL)
    solid.at(x, z, heading, () => solid.box(-1.35, 1.35, 17.6, 19, -0.12, 0.14, BANK, true))
    glow.at(x, z, heading, () => {
      for (const column of [-0.85, 0, 0.85]) {
        for (const row of [17.95, 18.6]) glow.box(column - 0.33, column + 0.33, row - 0.24, row + 0.24, 0.14, 0.22, LAMP)
      }
    })
  }
}
