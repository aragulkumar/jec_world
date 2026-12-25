/** Turns data/landmarks.json into a few merged geometries. */
import type { CampusData } from '../../data/campus'
import { landmarks } from '../../data/landmarks'
import { buildChannel } from './channel'
import { buildGate } from './gate'
import { Mesher } from './mesher'
import { buildPavilion } from './pavilion'
import { buildPlaza } from './plaza'

export function buildLandmarks(campus: CampusData, detail: boolean) {
  const solid = new Mesher()
  const glow = new Mesher()
  const ground = new Mesher()
  const water = new Mesher({ motion: true })
  buildPlaza(campus, solid, ground, glow)
  for (const item of landmarks.structures) {
    if (item.kind === 'gate') buildGate(item, solid, glow, detail)
    else if (item.kind === 'pavilion') buildPavilion(item, solid, detail)
    else if (item.kind === 'channel') buildChannel(item, solid, water, detail)
  }
  return { solid: solid.geometry(), glow: glow.geometry(), ground: ground.geometry(), water: water.geometry() }
}
