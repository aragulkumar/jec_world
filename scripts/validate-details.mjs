#!/usr/bin/env node
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { roadWidth } from './generate-site-details.mjs'
import { CLEARANCE, facingWall, inForecourt, obstruction, porticoForecourts, ringDistance, pointInRing } from './site-geometry.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const read = (path) => JSON.parse(readFileSync(resolve(ROOT, path), 'utf8'))
const COLOR = /^#[0-9a-f]{6}$/i

export function validateAppearance(appearance, campus) {
  const errors = []
  const ids = new Set(campus.buildings.map((building) => building.id))
  for (const id of ids) if (!appearance.buildings[id]) errors.push(`appearance: missing ${id}`)
  for (const [name, style] of Object.entries(appearance.styles)) {
    for (const key of ['wall', 'trim', 'roof', 'glass']) if (!COLOR.test(style[key])) errors.push(`style ${name}.${key}: not a hex colour`)
    for (const key of ['pilaster', 'side', 'rear']) if (style[key] !== undefined && !COLOR.test(style[key])) errors.push(`style ${name}.${key}: not a hex colour`)
    if (!(style.bayM > 1 && style.bayM < 10)) errors.push(`style ${name}.bayM: out of range`)
    for (const key of ['arched', 'pilasters', 'finials']) if (typeof style[key] !== 'boolean') errors.push(`style ${name}.${key}: not boolean`)
  }
  for (const [id, item] of Object.entries(appearance.buildings)) {
    if (!ids.has(id)) errors.push(`appearance: unknown building ${id}`)
    if (!appearance.styles[item.style]) errors.push(`${id}: unknown style ${item.style}`)
    if (!['photo', 'video', 'estimated'].includes(item.evidence)) errors.push(`${id}: bad evidence`)
    if (!Array.isArray(item.photos) || (item.evidence === 'photo') !== item.photos.length > 0) {
      errors.push(`${id}: photos must be listed for photo evidence and empty otherwise`)
    }
    const building = campus.buildings.find((entry) => entry.id === id)
    if (item.portico && building && !facingWall(building.polygons, item.portico.facing)) errors.push(`${id}: no wall faces ${item.portico.facing}`)
    errors.push(...lookErrors(item, building).map((message) => `${id}: ${message}`))
  }
  return errors
}

const VIDEO_SECONDS = 75
/** Bay width that still reads as the arcade pattern, metres. */
const BAY_M = [2.8, 4.6]

/** Checks the drawing data read from the video: where it was seen, plausible heights and a front that fits its wall. */
function lookErrors(item, building) {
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

export function validateDetails(details, campus, appearance, planters = read('data/landmarks.json').planting.planters) {
  const errors = []
  const forecourts = porticoForecourts(campus, appearance)
  // The video shows planter rows across the porticoes: they only leave the way to the door clear.
  const planted = new Set(planters.map(([x, z]) => `${x},${z}`))
  const doorways = forecourts.map((court) => ({ ...court, width: 18 }))
  for (const [label, list] of [['tree', details.trees], ['shrub', details.shrubs], ['lamp', details.lamps]]) {
    list.forEach((item, index) => {
      const areas = label === 'tree' && planted.has(`${item.x},${item.z}`) ? doorways : forecourts
      const court = areas.find((entry) => inForecourt([item.x, item.z], entry))
      if (court) errors.push(`${label}[${index}] stands in the forecourt of ${court.id}`)
    })
  }
  const check = (label, list, clearance) => {
    list.forEach((item, index) => {
      const blocked = obstruction(campus, roadWidth, details.wetlands, [item.x, item.z], clearance)
      if (blocked) errors.push(`${label}[${index}] overlaps ${blocked}`)
    })
  }
  check('tree', details.trees, CLEARANCE.tree)
  check('shrub', details.shrubs, CLEARANCE.shrub)
  check('lamp', details.lamps, CLEARANCE.lamp)
  check('spawn', [details.spawn], CLEARANCE.spawn)
  if (details.trees.length > 900) errors.push(`too many trees: ${details.trees.length}`)
  for (const gate of details.gates) {
    if (!pointInRing([gate.x, gate.z], campus.boundary)) errors.push(`${gate.id}: outside boundary`)
  }
  for (const area of details.wetlands) {
    for (const point of area.polygons.flat(2)) {
      if (!pointInRing(point, campus.boundary) && ringDistance(point, campus.boundary) > 0.02) {
        errors.push(`${area.id}: vertex outside boundary`)
      }
    }
  }
  return errors
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const campus = read('data/generated/campus.json')
  const appearance = read('data/appearance.json')
  const errors = [
    ...validateAppearance(appearance, campus),
    ...validateDetails(read('data/generated/site-details.json'), campus, appearance),
  ]
  if (errors.length) {
    console.error(errors.join('\n'))
    process.exit(1)
  }
  console.log('Appearance and site details are valid')
}
