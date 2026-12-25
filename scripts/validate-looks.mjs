/** Checks the parts of data/appearance.json that say how a building is drawn. */
import { facingWall } from './site-geometry.mjs'

export const COLOR = /^#[0-9a-f]{6}$/i
const VIDEO_SECONDS = 75
/** Bay width that still reads as the arcade pattern, metres. */
const BAY_M = [2.8, 4.6]

/** Checks the drawing data read from the video: where it was seen, plausible heights and a front that fits its wall. */
export function lookErrors(item, building) {
  const errors = []
  const times = item.seenAt ?? []
  if (times.some((time) => !(time >= 0 && time <= VIDEO_SECONDS))) errors.push('seenAt: outside the video')
  if ((item.evidence === 'video') !== times.length > 0 && item.evidence !== 'photo') errors.push('seenAt must be given for video evidence only')
  const { levels, levelM, topM, arcade } = item
  if (levels !== undefined || arcade) {
    if (!(Number.isInteger(levels) && levels >= 1 && levels <= 6)) errors.push('levels: out of range')
    if (!(levelM >= 2.5 && levelM <= 8)) errors.push('levelM: out of range')
    if (!(topM > levels * levelM && topM < levels * levelM + 15)) errors.push('topM: does not fit the levels')
  }
  if (!arcade || !building) return errors
  const wall = facingWall(building.polygons, arcade.front)
  if (!wall) return [...errors, `no wall faces ${arcade.front}`]
  const bays = arcade.runs.reduce((sum, run) => sum + run.bays, 0)
  const bay = wall.length / bays
  if (!(bay >= BAY_M[0] && bay <= BAY_M[1])) errors.push(`arcade: ${bays} bays of ${bay.toFixed(2)} m`)
  for (const run of arcade.runs) {
    if (!(Number.isInteger(run.bays) && run.bays > 0)) errors.push('arcade: a run needs whole bays')
    if (run.tower !== undefined && !['gable', 'flat'].includes(run.tower)) errors.push(`arcade: unknown tower ${run.tower}`)
    if (run.door !== undefined && !(run.door >= 0 && run.door < run.bays)) errors.push('arcade: door outside its run')
  }
  for (const end of ['left', 'right']) if (!COLOR.test(arcade[end]?.wall)) errors.push(`arcade.${end}: not a hex colour`)
  if (!['arches', 'door'].includes(arcade.towerSides)) errors.push('arcade: unknown towerSides')
  if (arcade.porch && !(arcade.porch.bays < bays && arcade.porch.depthM > 1.5 && arcade.porch.depthM < 12)) errors.push('arcade: porch does not fit')
  return errors
}
