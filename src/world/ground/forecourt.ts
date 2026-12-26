/** The open concrete before the photographed main block (k_023.4), as square tiles that keep off everything else. */
import { appearance } from '../../data/appearance'
import type { CampusData, Structure, Vec2 } from '../../data/campus'
import { entranceFrame, wallPoint } from '../facade'
import { inRing } from '../furniture'
import { onLandmark } from '../landmarks/keepout'

export const FORECOURT_Y = 0.18
const TILE_M = 2.6
/** Tiles to each side of the entrance, how far from the wall they begin, and rows of them. */
const HALF_WIDE = 9
const FROM_M = 7
const ROWS = 15

export function forecourtTiles(campus: CampusData, buildings: Structure[]): Vec2[][] {
  return buildings
    .filter((building) => appearance.buildings[building.id]?.style === 'university')
    .flatMap((building) => {
      const entrance = entranceFrame(building)
      if (!entrance) return []
      const others = buildings.filter((other) => other !== building).flatMap((other) => other.geometry.polygons.map(([ring]) => ring))
      const tiles: Vec2[][] = []
      for (let row = 0; row < ROWS; row += 1) {
        for (let column = -HALF_WIDE; column < HALF_WIDE; column += 1) {
          const corners = [[0, 0], [1, 0], [1, 1], [0, 1]].map(
            ([du, dd]): Vec2 => wallPoint(entrance.edge, entrance.u + (column + du) * TILE_M, FROM_M + (row + dd) * TILE_M),
          )
          const clear = corners.every(([x, z]) => inRing(x, z, campus.boundary) && !onLandmark(x, z, 0) && !others.some((ring) => inRing(x, z, ring)))
          if (clear) tiles.push(corners)
        }
      }
      return tiles
    })
}
