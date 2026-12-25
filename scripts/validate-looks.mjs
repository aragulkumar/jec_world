/** Checks the parts of data/appearance.json that say how a building is drawn. */
import { facingWall } from './site-geometry.mjs'

export const COLOR = /^#[0-9a-f]{6}$/i
const VIDEO_SECONDS = 75
/** Bay width that still reads as the arcade pattern, metres. */
const BAY_M = [2.8, 4.6]
const CHOICES = {
  tower: ['gable', 'flat'],
  doorFrame: ['box', 'board'],
  arches: ['round', 'tall'],
  finials: ['front', 'both', 'none'],
  towerSides: ['arches', 'door'],
}
const MODELS = ['blue', 'university', 'shops', 'annex', 'hostel', 'hall', 'block', 'kiosk']
const OPTIONAL = { tower: true, doorFrame: true }

/** Checks the drawing data read from the video: where it was seen, plausible heights and a front that fits its wall. */
export function lookErrors(item, building) {
  const errors = []
  const times = item.seenAt ?? []
  if (times.some((time) => !(time >= 0 && time <= VIDEO_SECONDS))) errors.push('seenAt: outside the video')
  if ((item.evidence === 'video') !== times.length > 0 && item.evidence !== 'photo') errors.push('seenAt must be given for video evidence only')
  const { levels, levelM, topM, arcade, model } = item
  if (model !== undefined && !MODELS.includes(model)) errors.push(`unknown model ${model}`)
  if (model && arcade) errors.push('give either arcade or model')
  if (levels !== undefined || arcade || model) {
    if (!(Number.isInteger(levels) && levels >= 1 && levels <= 6)) errors.push('levels: out of range')
    if (!(levelM >= 2.5 && levelM <= 8)) errors.push('levelM: out of range')
    if (!(topM > levels * levelM && topM < levels * levelM + 15)) errors.push('topM: does not fit the levels')
  }
  if (!arcade || !building) return errors
  const wall = facingWall(building.polygons, arcade.front)
  if (!wall) return [...errors, `no wall faces ${arcade.front}`]
  const bays = arcade.runs.reduce((sum, run) => sum + run.bays, 0)
  const step = arcade.stepAfter
  if (step !== undefined) {
    let count = 0
    if (!arcade.runs.slice(0, -1).some((run) => (count += run.bays) === step)) errors.push('arcade: stepAfter must fall between two runs')
    if (arcade.porch || arcade.sheds) errors.push('arcade: a stepped front takes no porch or sheds')
  }
  // On a stepped front the longest wall is the stretch right of the step.
  const bay = wall.length / (bays - (step ?? 0))
  if (!(bay >= BAY_M[0] && bay <= BAY_M[1])) errors.push(`arcade: ${bays} bays of ${bay.toFixed(2)} m`)
  if (!(arcade.baseM >= 0 && arcade.baseM <= 1.5)) errors.push('arcade: baseM out of range')
  for (const run of arcade.runs) {
    if (!(Number.isInteger(run.bays) && run.bays > 0)) errors.push('arcade: a run needs whole bays')
    if (run.door !== undefined && !(run.door >= 0 && run.door < run.bays)) errors.push('arcade: door outside its run')
    if (run.room && !(run.room.riseM > 0.5 && run.room.riseM < 6)) errors.push('arcade: roof room out of range')
    if (!run.tower && (run.door !== undefined || run.room || run.stair)) errors.push('arcade: only towers have doors, roof rooms and stairs')
  }
  for (const [name, value] of [['tower', arcade.runs.map((run) => run.tower)], ['doorFrame', arcade.runs.map((run) => run.doorFrame)], ['arches', [arcade.arches]], ['finials', [arcade.finials]], ['towerSides', [arcade.towerSides]]]) {
    for (const item of value) if (!(CHOICES[name].includes(item) || (item === undefined && name in OPTIONAL))) errors.push(`arcade: unknown ${name} ${item}`)
  }
  const paints = { left: arcade.left?.wall, right: arcade.right?.wall, ...(arcade.back && { back: arcade.back.wall, 'back pilaster': arcade.back.pilaster }) }
  for (const [name, paint] of Object.entries(paints)) if (!COLOR.test(paint)) errors.push(`arcade.${name}: not a hex colour`)
  for (const shed of arcade.sheds ?? []) {
    if (!(shed.from >= 0 && shed.to <= 1 && shed.to > shed.from && shed.riseM > 1 && shed.riseM < 6)) errors.push('arcade: shed out of range')
  }
  const inks = [arcade.left?.stripes, arcade.right?.stripes, arcade.porch?.board?.ground, ...(arcade.porch?.board?.ink ?? [])]
  for (const ink of inks) if (ink !== undefined && !COLOR.test(ink)) errors.push(`arcade: ${ink} is not a hex colour`)
  const { porch } = arcade
  if (porch) {
    if (!(porch.bays < bays && porch.depthM > 1.5 && porch.depthM < 12)) errors.push('arcade: porch does not fit')
    if (!(porch.columns?.length > 1 && porch.columns.every((column) => column >= 0 && column <= porch.bays))) errors.push('arcade: porch columns outside the porch')
  }
  return errors
}
