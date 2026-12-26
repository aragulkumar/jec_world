/** The open concrete before the photographed main block (k_023.4), in rows of square slabs that keep off everything else. */
import { appearance } from '../../data/appearance'
import type { CampusData, Structure, Vec2 } from '../../data/campus'
import { entranceFrame, wallPoint } from '../facade'
import { onLandmark } from '../landmarks/keepout'
import { pointInRing } from './outline'

export const FORECOURT_SLAB_M = 2.6
/** Slabs to each side of the entrance, how far from the wall they begin, and rows of them. */
const HALF_WIDE = 9
const FROM_M = 7
const ROWS = 15

/** One four-cornered piece for each run of slabs that nothing interrupts, its first side along the wall. */
export function forecourtRows(campus: CampusData, buildings: Structure[]): Vec2[][] {
  return buildings
    .filter((building) => appearance.buildings[building.id]?.style === 'university')
    .flatMap((building) => {
      const entrance = entranceFrame(building)
      if (!entrance) return []
      const others = buildings.filter((other) => other !== building).flatMap((other) => other.geometry.polygons.map(([ring]) => ring))
      const corner = (column: number, row: number): Vec2 => wallPoint(entrance.edge, entrance.u + column * FORECOURT_SLAB_M, FROM_M + row * FORECOURT_SLAB_M)
      const clear = ([x, z]: Vec2) => pointInRing(x, z, campus.boundary) && !onLandmark(x, z, 0) && !others.some((ring) => pointInRing(x, z, ring))
      const rows: Vec2[][] = []
      for (let row = 0; row < ROWS; row += 1) {
        let from: number | null = null
        for (let column = -HALF_WIDE; column <= HALF_WIDE; column += 1) {
          const free = column < HALF_WIDE && [corner(column, row), corner(column + 1, row), corner(column + 1, row + 1), corner(column, row + 1)].every(clear)
          if (free && from === null) from = column
          if (free || from === null) continue
          rows.push([corner(from, row), corner(column, row), corner(column, row + 1), corner(from, row + 1)])
          from = null
        }
      }
      return rows
    })
}
