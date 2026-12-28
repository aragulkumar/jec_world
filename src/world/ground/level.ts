/** Height of what is underfoot. Roads and paving stand a little above the open ground, with a bank of soil at their edges. */
import { buildBuildingViews, campus, unnumberedStructures, type Vec2 } from '../../data/campus'
import { inRing, lengthOf } from '../../data/plane'
import { boxOf, type Box } from './outline'
import { groundOf } from './pads'

/** The soil against the edge of a road: how far it reaches, and its height there as a share of the road's, at some steps outwards. */
export const BANK_M = 1.15
export const BANK: readonly (readonly [out: number, rise: number])[] = [[0, 0.72], [0.34, 0.42], [1, 0]]

interface Layer {
  /** height at a place, or null outside */
  at: (x: number, z: number) => number | null
  y: number
  road: boolean
  box: Box
}

const CELL_M = 8
const keyOf = (x: number, z: number) => Math.floor(x / CELL_M) * 4096 + Math.floor(z / CELL_M)

const flat = (ring: Vec2[], y: number, road = false): Layer => ({ at: (x, z) => (inRing(x, z, ring) ? y : null), y, road, box: boxOf(ring) })

/** Soil beside an open edge, sloping down to the open ground. */
const bank = ([ax, az]: Vec2, [bx, bz]: Vec2, top: number): Layer => {
  const dx = bx - ax
  const dz = bz - az
  const long2 = dx * dx + dz * dz || 1
  return {
    at: (x, z) => {
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / long2))
      const out = lengthOf(x - ax - dx * t, z - az - dz * t) / BANK_M
      if (out >= 1) return null
      let step = 1
      while (BANK[step][0] <= out) step += 1
      const near = BANK[step - 1]
      const far = BANK[step]
      return top * (near[1] + ((far[1] - near[1]) * (out - near[0])) / (far[0] - near[0]))
    },
    y: top * BANK[0][1],
    road: false,
    box: boxOf([[ax, az], [bx, bz]], BANK_M),
  }
}

/** Everything made, sorted into squares of ground with the highest first. */
function lay(): Map<number, Layer[]> {
  const { pads, tracks, edges } = groundOf(campus, [...buildBuildingViews(), ...unnumberedStructures])
  const layers = [
    ...pads.map(({ ring, y, road }) => flat(ring, y, road)),
    ...edges.filter(({ foot }) => foot === null).map(({ a, b, top }) => bank(a, b, top)),
    ...tracks.map((ring) => flat(ring, 0, true)),
  ]
  const cells = new Map<number, Layer[]>()
  for (const layer of layers.sort((a, b) => b.y - a.y)) {
    const [minX, maxX, minZ, maxZ] = layer.box
    for (let x = Math.floor(minX / CELL_M); x <= Math.floor(maxX / CELL_M); x += 1) {
      for (let z = Math.floor(minZ / CELL_M); z <= Math.floor(maxZ / CELL_M); z += 1) {
        const key = keyOf(x * CELL_M, z * CELL_M)
        const cell = cells.get(key)
        if (cell) cell.push(layer)
        else cells.set(key, [layer])
      }
    }
  }
  return cells
}

let cells: Map<number, Layer[]> | null = null
const NOTHING: readonly Layer[] = []
const around = (x: number, z: number) => (cells ??= lay()).get(keyOf(x, z)) ?? NOTHING

/** Height of the ground, road or paving at a place on the campus, metres. */
export function groundLevel(x: number, z: number): number {
  let highest = 0
  for (const layer of around(x, z)) {
    // Nothing further down the list reaches higher.
    if (layer.y <= highest) break
    highest = Math.max(highest, layer.at(x, z) ?? 0)
  }
  return highest
}

/** Whether a place lies on a road or a track, where traffic has to heed whatever stands there. */
export const onRoad = (x: number, z: number) => around(x, z).some((layer) => layer.road && layer.at(x, z) !== null)
