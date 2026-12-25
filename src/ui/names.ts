import type { BuildingView } from '../data/campus'

const areaFormat = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 })

/** No name is made up for a building that has none. */
export const displayName = (building: BuildingView) => building.name || 'Unnamed building'

export const mappedArea = (building: BuildingView) => `${areaFormat.format(building.geometry.areaM2)} m²`

/** Named buildings alphabetically, then the unnamed ones from largest to smallest. */
export function byName(left: BuildingView, right: BuildingView): number {
  if (left.name && right.name) return left.name.localeCompare(right.name)
  if (left.name || right.name) return left.name ? -1 : 1
  return right.geometry.areaM2 - left.geometry.areaM2
}
