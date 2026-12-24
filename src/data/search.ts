import type { BuildingView } from './campus'

const words = (text: string): string[] =>
  text
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/\bdept\b/g, 'department')
    .split(/[^a-z0-9]+/)
    .filter(Boolean)

/** Spellings derived only from the supplied name, e.g. "AI & DS" also matches "aids" and "ai ds". */
function aliases(name: string): string[] {
  const all = words(name)
  return [all.join(''), all.filter((word) => word !== 'and').join('')]
}

function score(building: BuildingView, query: string): number | null {
  const numeric = /^\s*(?:(?:building|block)\s*)?#?\s*(\d+)\s*$/i.exec(query)
  if (numeric) {
    const wanted = String(Number(numeric[1]))
    if (String(building.number) === wanted) return 0
    return String(building.number).startsWith(wanted) ? 1 : null
  }

  const wanted = words(query)
  if (!/[a-z0-9]/i.test(query) || !building.name) return null
  const named = words(building.name)
  const compact = wanted.join('')
  if (aliases(building.name).some((alias) => alias.startsWith(compact))) return 2
  return wanted.every((word) => named.some((candidate) => candidate.startsWith(word))) ? 3 : null
}

/**
 * Finds buildings by number or supplied name, best match first. A blank query
 * returns everything in number order. Words match from their start, so "it"
 * finds the IT Department and not every name containing those letters.
 */
export function searchBuildings(buildings: BuildingView[], query: string): BuildingView[] {
  if (!query.trim()) return [...buildings].sort((a, b) => a.number - b.number)
  return buildings
    .flatMap((building) => {
      const rank = score(building, query)
      return rank === null ? [] : [{ building, rank }]
    })
    .sort((a, b) => a.rank - b.rank || a.building.number - b.building.number)
    .map((match) => match.building)
}
