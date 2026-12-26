/** Ponds, lakes and marsh with a shore that wanders, instead of the straight lines of the map. */
import type { Vec2 } from '../../data/campus'
import type { Mesher } from '../landmarks/mesher'
import type { KindName } from '../materials/kinds'
import { roadPieces } from './roads'

/** Width of the strip along the outline in which land turns into water. */
const SHORE_M = 9
const RISE_M = 0.01

/** `ring` filled with water or marsh at height y, and the shore along its outline, laid out across from the land side. */
export function buildShore(ground: Mesher, ring: Vec2[], y: number, surface: KindName) {
  ground.flat(ring, y, { color: '#ffffff', surface })
  const turning = ring.reduce((sum, [x, z], i) => sum + x * ring[(i + 1) % ring.length][1] - ring[(i + 1) % ring.length][0] * z, 0)
  for (const piece of roadPieces([{ surface: 'sand', points: [...ring, ring[0]] }], SHORE_M)) {
    if (!piece.laid) continue
    // The strip runs with its left side inside or outside, whichever way the outline goes round.
    const laid = piece.laid.map(([along, across]): Vec2 => [along, turning > 0 ? across - SHORE_M / 2 : SHORE_M / 2 - across])
    // Worn stands for a marsh: there land turns into reeds, not into open water.
    ground.flat(piece.ring, y + RISE_M, { color: '#ffffff', surface: 'shore', wear: surface === 'marsh' ? 0.9 : 0 }, false, laid)
  }
}
