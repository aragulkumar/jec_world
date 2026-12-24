/** Minimal local matcher; to be replaced by src/data/search.ts when it is merged. */
import type { BuildingView } from '../data/campus'

export function filterBuildings(buildings: BuildingView[], query: string): BuildingView[] {
  const ordered = [...buildings].sort((left, right) => left.number - right.number)
  const text = query.trim().toLowerCase()
  if (!text) return ordered
  const digits = /^(?:building\s*|#)?(\d+)$/.exec(text)?.[1]
  if (digits) {
    const matches = ordered.filter((building) => String(building.number).startsWith(digits))
    return matches.sort((left, right) => Number(String(right.number) === digits) - Number(String(left.number) === digits))
  }
  return ordered.filter((building) => building.name.toLowerCase().includes(text))
}
