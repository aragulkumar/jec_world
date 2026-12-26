/** Ponds, lakes and marsh with a shore that wanders, instead of the straight lines of the map. */
import type { Vec2 } from '../../data/campus'
import type { Mesher } from '../landmarks/mesher'
import type { KindName } from '../materials/kinds'
import { roadPieces } from './roads'

/** Width of the strip along the outline in which land turns into water. */
export const SHORE_M = 9
const RISE_M = 0.005

/** `ring` filled with water or marsh at height y, and the shore along its outline, which runs out on land at height `land`. */
export function buildShore(ground: Mesher, ring: Vec2[], y: number, land: number, surface: KindName) {
  ground.flat(ring, y, { color: '#ffffff', surface })
  const turning = ring.reduce((sum, [x, z], i) => sum + x * ring[(i + 1) % ring.length][1] - ring[(i + 1) % ring.length][0] * z, 0)
  for (const piece of roadPieces([{ surface: 'sand', points: [...ring, ring[0]] }], SHORE_M)) {
    if (!piece.laid) continue
    // The strip runs with its left side inside or outside, whichever way the outline goes round.
    const laid = piece.laid.map(([along, across]): Vec2 => [along, turning > 0 ? across - SHORE_M / 2 : SHORE_M / 2 - across])
    // Worn stands for a marsh: there land turns into reeds, not into open water.
    // Above the water as far as its outline, level with the land where the strip ends.
    const heightAt = (across: number) => y + (land - y) * (across / (SHORE_M / 2)) + RISE_M
    ground.sheet(piece.ring.map(([x, z], i) => [x, heightAt(laid[i][1]), z]), { color: '#ffffff', surface: 'shore', wear: surface === 'marsh' ? 0.9 : 0 }, laid)
  }
}
