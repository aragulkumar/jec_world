/** Placement arithmetic shared by drawing and walk collision. Everything comes from data/landmarks.json. */
import type { LandmarkStructure } from '../../contracts'
import type { Vec2 } from '../../data/campus'

/** World position of a point given in a structure's own frame (see Mesher). */
export function toWorld({ x, z, heading }: { x: number; z: number; heading: number }, lx: number, lz: number): Vec2 {
  return [x - lx * Math.cos(heading) + lz * Math.sin(heading), z - lx * Math.sin(heading) - lz * Math.cos(heading)]
}

/** Local x of a world point, to the right of someone facing the structure's front. */
export function localX({ x, z, heading }: { x: number; z: number; heading: number }, [px, pz]: Vec2): number {
  return -(px - x) * Math.cos(heading) - (pz - z) * Math.sin(heading)
}

/** How far the iron leaves stand open: enough for a bus, still visible from outside. */
const LEAF_OPEN = (75 * Math.PI) / 180

export interface GateLeaf {
  hinge: Vec2
  /** unit direction from the hinge to the free edge, in the gate's frame */
  along: Vec2
  length: number
}

export interface GateLayout {
  /** [from, to] across the front, left to right */
  pillars: Vec2[]
  leaves: GateLeaf[]
}

export function gateLayout(gate: LandmarkStructure): GateLayout {
  const half = gate.widthM / 2
  const opening = gate.openingM ?? half / 2
  const centres = (gate.openings ?? []).map((point) => localX(gate, point)).sort((a, b) => a - b)
  const pillars: Vec2[] = []
  const leaves: GateLeaf[] = []
  let from = -half
  for (const centre of centres) {
    pillars.push([from, centre - opening / 2])
    from = centre + opening / 2
    for (const side of [1, -1]) {
      leaves.push({
        hinge: [centre - (side * opening) / 2 + side * 0.14, gate.depthM / 2 - 0.45],
        along: [side * Math.cos(LEAF_OPEN), -Math.sin(LEAF_OPEN)],
        length: opening / 2 - 0.18,
      })
    }
  }
  pillars.push([from, half])
  return { pillars, leaves }
}
