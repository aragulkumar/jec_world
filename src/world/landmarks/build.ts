/** Turns data/landmarks.json into a few merged geometries. */
import type { CampusData } from '../../data/campus'
import { landmarks } from '../../data/landmarks'
import { buildGate } from './gate'
import { Mesher } from './mesher'
import { buildPlaza } from './plaza'

export function buildLandmarks(campus: CampusData, detail: boolean) {
  const solid = new Mesher()
  const glow = new Mesher()
  const ground = new Mesher()
  buildPlaza(campus, solid, ground, glow)
  for (const item of landmarks.structures) {
    if (item.kind === 'gate') buildGate(item, solid, glow, detail)
  }
  return { solid: solid.geometry(), glow: glow.geometry(), ground: ground.geometry() }
}
