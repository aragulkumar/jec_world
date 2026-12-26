/** The dark stepped platform in the plaza and the red letters standing on it. */
import type { LandmarkStructure } from '../../contracts'
import { localX } from './layout'
import { addLettering } from './letters'
import type { Finish } from '../materials/kinds'
import type { Mesher } from './mesher'

/** Dark polished stone, paler where it is walked on (k_016.8). */
const STONE: Finish = { color: '#4d5154', surface: 'stone', wear: 0.5 }
const TREAD: Finish = { color: '#74797b', surface: 'stone', wear: 0.45 }
const RED: Finish = { color: '#c4291c', surface: 'paint', wear: 0.2 }
/** The sides of lit letters. They shine less than the front, or the word would be one red block seen from beside. */
const RED_SIDE: Finish = { color: '#5a1410', surface: 'paint', wear: 0.2 }
const PLINTH: Finish = { color: '#6a6b68', surface: 'stone', wear: 0.6 }

/** Height of the platform under a point, or the ground. */
export function floorUnder(structures: LandmarkStructure[], x: number, z: number): number {
  const platform = structures.find((item) => {
    if (item.kind !== 'platform') return false
    const ahead = (x - item.x) * Math.sin(item.heading) - (z - item.z) * Math.cos(item.heading)
    return Math.abs(localX(item, [x, z])) <= item.widthM / 2 && Math.abs(ahead) <= item.depthM / 2
  })
  return platform?.heightM ?? 0
}

/** Three low steps down towards the front, a narrower margin at the sides and back. */
export function buildPlatform(item: LandmarkStructure, mesher: Mesher) {
  const half = item.widthM / 2
  const end = item.depthM / 2
  mesher.at(item.x, item.z, item.heading, () => {
    for (let level = 0; level < 3; level += 1) {
      const [x, back, front] = [half - level * 0.5, -end + level * 0.5, end - level * 1.05]
      const [low, high] = [(level * item.heightM) / 3, ((level + 1) * item.heightM) / 3]
      mesher.box(-x, x, low, high - 0.05, back, front, STONE)
      mesher.box(-x - 0.04, x + 0.04, high - 0.05, high, back - 0.04, front + 0.04, TREAD)
    }
  })
}

/** Letters on their own: the lit red ones of the plaza, or painted ones in front of a wall, on a plinth. */
export function buildLetterSign(item: LandmarkStructure, solid: Mesher, glow: Mesher, floor: number, detail: boolean) {
  const mesher = item.color ? solid : glow
  const plinth = item.plinthM ?? 0
  mesher.at(item.x, item.z, item.heading, () => {
    if (plinth) mesher.box(-item.widthM / 2 - 0.35, item.widthM / 2 + 0.35, 0, plinth, -0.3, 0.28, PLINTH)
    addLettering(mesher, item.text ?? '', {
      widthM: item.widthM,
      heightM: item.heightM,
      // From across the forecourt a small screen shows only the front of the small letters.
      depthM: item.color && !detail ? 0 : item.depthM,
      foot: floor + plinth,
      back: -item.depthM / 2,
      look: item.color ? { ...RED, color: item.color } : RED,
      flank: item.color ? undefined : RED_SIDE,
      bevel: detail && !item.color,
    })
  })
}
