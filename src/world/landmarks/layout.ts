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

/** The open ground round the gate, in its own frame: metres beyond each end of it, behind and in front. */
export const FORECOURT = { south: 4, north: 16, behind: 7, front: 42 }
/** South of the drive a green verge with the boards begins here; from the second place on it draws back to the road. */
const VERGE = { x: -11.6, to: 7.4, back: 14.6 }

/** The ground round the gate in convex pieces: gravel before and under it as far as the verge, concrete behind it. */
export function forecourtPieces(gate: { x: number; z: number; heading: number; widthM: number; depthM: number }): { gravel: Vec2[][]; concrete: Vec2[][] } {
  const [left, end, right] = [-gate.widthM / 2 - FORECOURT.south, gate.widthM / 2, gate.widthM / 2 + FORECOURT.north]
  const { behind, front } = FORECOURT
  const back = -gate.depthM / 2 - 0.3
  const place = (rings: Vec2[][]) => rings.map((ring) => ring.map(([lx, lz]) => toWorld(gate, lx, lz)))
  return {
    gravel: place([
      [[VERGE.x, back], [VERGE.x, front], [right, front], [right, back]],
      [[VERGE.x, VERGE.to], [left, VERGE.back], [left, front], [VERGE.x, front]],
    ]),
    concrete: place([[[VERGE.x, -behind], [VERGE.x, back], [end, back], [end, -behind]]]),
  }
}

/** The lamp under the beam of the gate's northern opening, in the gate's frame: across, up, ahead. */
export function gateLamp(gate: LandmarkStructure): [number, number, number] {
  const [, [, from], [to]] = gatePillars(gate)
  return [(from + to) / 2, (gate.clearM ?? gate.heightM - 0.8) - 0.04, 0.6]
}

/** Where the gate's pillars stand: [from, to] across the front, left to right. */
export function gatePillars(gate: LandmarkStructure): Vec2[] {
  const half = gate.widthM / 2
  const opening = gate.openingM ?? half / 2
  const centres = (gate.openings ?? []).map((point) => localX(gate, point)).sort((a, b) => a - b)
  const edges = [-half, ...centres.flatMap((centre) => [centre - opening / 2, centre + opening / 2]), half]
  return Array.from({ length: edges.length / 2 }, (_, index): Vec2 => [edges[index * 2], edges[index * 2 + 1]])
}
