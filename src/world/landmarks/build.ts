/** Turns data/landmarks.json into merged geometry. */
import { landmarks } from '../../data/landmarks'
import { buildGate } from './gate'
import { Mesher } from './mesher'

export function buildLandmarks(detail: boolean) {
  const solid = new Mesher()
  const glow = new Mesher()
  for (const item of landmarks.structures) {
    if (item.kind === 'gate') buildGate(item, solid, glow, detail)
  }
  return { solid: solid.geometry(), glow: glow.geometry() }
}
