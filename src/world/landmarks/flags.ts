/**
 * Flag masts. The cloth is kept flat in the geometry and rippled by the vertex shader (motion.ts),
 * so each vertex carries how far along the fly it is, its flag's phase and the ripple's size.
 * The college flag is drawn plain with a round gold disc, not with the college's emblem.
 */
import type { LandmarkStructure } from '../../contracts'
import type { Finish } from '../materials/kinds'
import type { Mesher, Point } from './mesher'
import { WIND } from './motionShaders'

const POLE: Finish = { color: '#e6e7e4', surface: 'paint', wear: 0.2 }
const COLLAR: Finish = { color: '#3a3d42', surface: 'paint', wear: 0.3 }
const KNOB: Finish = { color: '#d2a23a', surface: 'steel' }

const SAFFRON = '#f28a20'
const WHITE = '#f4f4f0'
const GREEN = '#178a2c'
const NAVY = '#152a70'
/** The college flags are dark with a gold emblem (k_069.5). */
const DARK = '#1c2140'
const EMBLEM = '#c9a645'

export function buildFlag(item: LandmarkStructure, solid: Mesher, cloth: Mesher, foot: number, detail: boolean) {
  const [wide, tall] = item.flagM ?? [item.heightM * 0.3, item.heightM * 0.2]
  const thick = item.widthM / 2
  solid.cylinder(item.x, item.z, foot, item.heightM, thick + 0.03, thick * 0.6, detail ? 8 : 6, POLE)
  solid.cylinder(item.x, item.z, foot, foot + 0.35, thick * 2.2, thick * 1.8, 8, COLLAR)
  solid.lathe(item.x, item.z, [[thick * 0.6, item.heightM], [thick * 1.7, item.heightM + 0.14], [0, item.heightM + 0.3]], 6, KNOB)

  const [dx, dz] = [Math.sin(WIND), -Math.cos(WIND)]
  const top = item.heightM - 0.25
  const phase = (item.x + item.z) * 0.37
  const ripple = wide * 0.07
  /** A point of the cloth: `u` along the fly, `v` down the hoist, `off` to one side of it. */
  const at = (u: number, v: number, off = 0): Point => [
    item.x + dx * (thick + u * wide) - dz * off,
    top - v * tall - u * u * tall * 0.34,
    item.z + dz * (thick + u * wide) + dx * off,
  ]
  /** A piece of cloth; each corner carries its own place along the fly. */
  const piece = (corners: [number, number][], look: string, off = 0) =>
    cloth.blended(corners.map(([u, v]) => ({ at: at(u, v, off), look, motion: [u, phase, ripple] })), [-dz, 0, dx])

  const columns = detail ? 14 : 8
  const bands = item.flag === 'india' ? [SAFFRON, WHITE, GREEN] : [DARK, DARK, DARK]
  for (let column = 0; column < columns; column += 1) {
    const [u0, u1] = [column / columns, (column + 1) / columns]
    bands.forEach((color, band) => piece([[u0, (band + 1) / 3], [u1, (band + 1) / 3], [u1, band / 3], [u0, band / 3]], color))
  }

  // India's wheel, or the plain gold disc, on both faces.
  const india = item.flag === 'india'
  const radius = india ? 0.14 : 0.24
  const ring = (angle: number, size: number): [number, number] => [0.5 + (Math.cos(angle) * size * tall) / wide, 0.5 + Math.sin(angle) * size]
  const sides = detail ? 16 : 10
  for (const off of [-0.03, 0.03]) {
    for (let side = 0; side < sides; side += 1) {
      const [a, b] = [(side / sides) * Math.PI * 2, ((side + 1) / sides) * Math.PI * 2]
      if (!india) {
        piece([[0.5, 0.5], ring(a, radius), ring(b, radius)], EMBLEM, off)
        continue
      }
      piece([ring(a, radius), ring(b, radius), ring(b, radius * 0.72), ring(a, radius * 0.72)], NAVY, off)
      if (side % 2 === 0) piece([[0.5, 0.5], ring(a - 0.07, radius * 0.75), ring(a + 0.07, radius * 0.75)], NAVY, off)
    }
  }
}
