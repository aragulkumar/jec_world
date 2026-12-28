/**
 * Picks the builder that draws a building and keeps its model. Everything here is a display estimate
 * made from the mapped footprint and data/appearance.json; nothing is surveyed.
 */
import type * as THREE from 'three'
import type { BuildingAppearance, FacadeStyle, Quality } from '../contracts'
import { appearance } from '../data/appearance'
import type { Structure } from '../data/campus'
import { buildArcade } from './buildings/arcade'
import { buildBlue } from './buildings/blue'
import { buildGlasshouse } from './buildings/glasshouse'
import { facingEdge, type Edge } from './buildings/frames'
import type { FinialPlacement, Obstacle, Parts, SignPlacement } from './buildings/parts'
import { buildPlain } from './buildings/plain'
import { Solid } from './buildings/solid'
import { buildUniversity } from './buildings/university'
import { lend } from './lend'

export { ringEdges, wallPoint, type Edge } from './buildings/frames'
export type { FinialPlacement, SignPlacement } from './buildings/parts'

const FALLBACK_STYLE: FacadeStyle = {
  wall: '#f2efe7',
  trim: '#d9a441',
  roof: '#aaa59a',
  glass: '#34434d',
  bayM: 3.8,
  arched: true,
  pilasters: false,
  finials: false,
}

export function styleFor(id: string): FacadeStyle {
  const entry: BuildingAppearance | undefined = appearance.buildings[id]
  return (entry && appearance.styles[entry.style]) || appearance.styles.plain || FALLBACK_STYLE
}

export interface FacadeModel {
  geometry: THREE.BufferGeometry
  finials: FinialPlacement[]
  signs: SignPlacement[]
  /** walk-mode circles for parts that stand proud of the footprint */
  obstacles: Obstacle[]
}

/** Footprint of an entrance portico, used to keep paving in front of the right wall. */
export interface EntranceFrame {
  edge: Edge
  u: number
}

export function entranceFrame(building: Structure): EntranceFrame | null {
  const facing = appearance.buildings[building.id]?.portico?.facing
  const edge = facing && facingEdge(building.geometry.polygons, facing)
  return edge && edge.length > 14 ? { edge, u: edge.length / 2 } : null
}

/** `near` adds what only shows from the path in front of a building. */
export type FacadeDetail = 'coarse' | 'fine' | 'near'
/** The one that is drawn from anywhere else. */
export const FACADE_DETAIL: Record<Quality, FacadeDetail> = { high: 'fine', low: 'coarse' }
/** What a tap on a building is measured by. */
const TAPPED = ['position', 'index']

const cache = new WeakMap<Structure, Map<FacadeDetail, FacadeModel>>()

/**
 * Facades are built once per building and level of detail, and shared by the renderer and walk-mode
 * collision; the obstacles are the same at every detail.
 */
export function facadeFor(building: Structure, detail: FacadeDetail = 'coarse'): FacadeModel {
  let models = cache.get(building)
  if (!models) cache.set(building, (models = new Map()))
  let model = models.get(detail)
  if (!model) models.set(detail, (model = build(building, detail)))
  return model
}

/** Lets go of a model that is no longer drawn; it is built again when somebody comes back to it. */
export function dropFacade(building: Structure, detail: FacadeDetail) {
  const models = cache.get(building)
  models?.get(detail)?.geometry.dispose()
  models?.delete(detail)
}

function build(building: Structure, detail: FacadeDetail): FacadeModel {
  const { solid, ...placements } = partsOf(building, detail)
  const { facade: geometry } = lend(() => ({ facade: partsOf(building, detail).solid.build() }), TAPPED, { facade: solid.build() })
  return { geometry, ...placements }
}

function partsOf(building: Structure, detail: FacadeDetail): Parts {
  const fine = detail !== 'coarse'
  const entry: BuildingAppearance | undefined = appearance.buildings[building.id]
  const parts: Parts = { solid: new Solid(), finials: [], signs: [], obstacles: [] }
  const style = styleFor(building.id)
  const { polygons } = building.geometry
  if (entry?.model === 'blue') buildBlue(polygons, style, parts, fine)
  else if (entry?.model === 'university') buildUniversity(building.id, polygons, style, parts, fine)
  else if (entry?.model === 'shops' || entry?.model === 'annex') buildGlasshouse(entry.model, polygons, style, parts)
  else if (entry?.arcade && entry.levels && entry.levelM) {
    const { arcade: look, levels, levelM } = entry
    buildArcade({ id: building.id, number: building.number ?? 0, polygons, levels, levelM, style, look, fine, near: detail === 'near' }, parts)
  } else buildPlain(entry?.model ?? building.heightM, polygons, style, parts, fine)
  return parts
}
