/**
 * What built things are made of. One table serves walls, landmarks and street furniture, so the same
 * plaster looks the same everywhere. The kind and the wear of a face travel in the fourth value of
 * its vertex colour.
 */
import * as THREE from 'three'
import { SURFACE } from './surfaceMaps'

interface Kind {
  /** layer of the surface maps, and metres one repeat of it covers */
  layer: number
  tileM: number
  /** strength of its relief and of its change of tone, 0 to 1 */
  relief: number
  tone: number
  /** roughness and metalness, as measured charts give them for the clean material */
  rough: number
  metal: number
  /** how strongly rain, dust and handling show on it */
  ageing: number
  /** metres that grass grows on it at most */
  grass?: number
}

const KIND = {
  /** cement plaster under matt paint */
  plaster: { layer: SURFACE.plaster, tileM: 1.7, relief: 0.4, tone: 0.7, rough: 0.92, metal: 0, ageing: 1 },
  /** cast concrete */
  concrete: { layer: SURFACE.concrete, tileM: 2.1, relief: 0.55, tone: 0.8, rough: 0.88, metal: 0, ageing: 1 },
  /** roof screed */
  roof: { layer: SURFACE.roof, tileM: 5.6, relief: 0.9, tone: 1, rough: 0.95, metal: 0, ageing: 1 },
  /** coated sheet and window frames */
  metal: { layer: SURFACE.plaster, tileM: 1.1, relief: 0.05, tone: 0.2, rough: 0.46, metal: 0, ageing: 0.35 },
  /** flamed granite */
  stone: { layer: SURFACE.stone, tileM: 1.5, relief: 0.4, tone: 0.8, rough: 0.72, metal: 0, ageing: 0.7 },
  /** polished stone and glazed tile */
  tile: { layer: SURFACE.stone, tileM: 1.2, relief: 0.05, tone: 0.45, rough: 0.24, metal: 0, ageing: 0.4 },
  /** iron and steel under gloss paint */
  paint: { layer: SURFACE.concrete, tileM: 0.7, relief: 0.1, tone: 0.25, rough: 0.38, metal: 0, ageing: 0.3 },
  /** bare or galvanised steel, and gilding */
  steel: { layer: SURFACE.concrete, tileM: 0.8, relief: 0.05, tone: 0.3, rough: 0.36, metal: 0.85, ageing: 0.3 },
  /** planting beds */
  soil: { layer: SURFACE.soil, tileM: 1.6, relief: 0.9, tone: 1, rough: 0.98, metal: 0, ageing: 0 },
  /** still water in a basin */
  water: { layer: SURFACE.plaster, tileM: 1.3, relief: 0.35, tone: 0, rough: 0.07, metal: 0, ageing: 0 },
  /** boards of benches */
  wood: { layer: SURFACE.plaster, tileM: 0.4, relief: 0.25, tone: 0.9, rough: 0.66, metal: 0, ageing: 0.5 },
  /** a wall hung with artificial leaves */
  leaves: { layer: SURFACE.turf, tileM: 0.9, relief: 1, tone: 1, rough: 0.95, metal: 0, ageing: 0 },
  /** plaster of the buildings round the campus, with rows of plain windows that nobody has counted */
  windows: { layer: SURFACE.plaster, tileM: 1.7, relief: 0.4, tone: 0.7, rough: 0.92, metal: 0, ageing: 1 },
  /** of things that move: anything with a grain would swim through it */
  feather: { layer: SURFACE.plaster, tileM: 1, relief: 0, tone: 0, rough: 0.95, metal: 0, ageing: 0 },

  // What only lies level; see ground/groundShader.ts.
  /** open ground of no colour of its own: soil, sand, scrub and grass as they come at each place */
  open: { layer: SURFACE.soil, tileM: 2.1, relief: 0.8, tone: 1, rough: 1, metal: 0, ageing: 0, grass: 0.34 },
  /** reeds and mud with pools between them, and the strip in which land turns into water */
  marsh: { layer: SURFACE.soil, tileM: 2.1, relief: 0.8, tone: 1, rough: 1, metal: 0, ageing: 0, grass: 0.34 },
  shore: { layer: SURFACE.soil, tileM: 2.1, relief: 0.8, tone: 1, rough: 1, metal: 0, ageing: 0, grass: 0.34 },
  /** soil and whatever grows on it, as green as its colour says */
  land: { layer: SURFACE.soil, tileM: 2.1, relief: 0.8, tone: 1, rough: 1, metal: 0, ageing: 0, grass: 0.34 },
  /** grass that is looked after */
  lawn: { layer: SURFACE.soil, tileM: 2.1, relief: 0.8, tone: 1, rough: 1, metal: 0, ageing: 0, grass: 0.1 },
  /** artificial grass; worn, it shows the rolls it was laid in */
  turf: { layer: SURFACE.turf, tileM: 0.64, relief: 0.5, tone: 0.6, rough: 0.95, metal: 0, ageing: 0, grass: 0.045 },
  /** rolled clay of courts and running tracks */
  clay: { layer: SURFACE.soil, tileM: 1.3, relief: 0.3, tone: 0.55, rough: 0.97, metal: 0, ageing: 0 },
  /** dusty tracks and bare yards */
  sand: { layer: SURFACE.soil, tileM: 2.3, relief: 0.75, tone: 0.9, rough: 1, metal: 0, ageing: 0 },
  gravel: { layer: SURFACE.asphalt, tileM: 0.9, relief: 1, tone: 1.1, rough: 0.96, metal: 0, ageing: 0 },
  asphalt: { layer: SURFACE.asphalt, tileM: 1.5, relief: 0.8, tone: 1, rough: 0.9, metal: 0, ageing: 0 },
  /** concrete covers over a drain, with wide gaps and holes to lift them by */
  drain: { layer: SURFACE.concrete, tileM: 1.7, relief: 0.6, tone: 0.8, rough: 0.92, metal: 0, ageing: 0 },
  /** slabs of stone or cast stone */
  paving: { layer: SURFACE.concrete, tileM: 1.7, relief: 0.4, tone: 0.75, rough: 0.8, metal: 0, ageing: 0 },
} satisfies Record<string, Kind>

export type KindName = keyof typeof KIND

/** Colour and make of a surface. */
export interface Finish {
  color: string
  /** 0 is freshly painted, 0.9 is streaked and stained */
  wear?: number
  /** painted plaster where not given */
  surface?: KindName
}

const NAMES = Object.keys(KIND) as KindName[]
const INDEX = Object.fromEntries(NAMES.map((name, index) => [name, index])) as Record<KindName, number>
export const KIND_COUNT = NAMES.length
/** Room in the code for more kinds; the shader multiplies by it. */
export const KIND_STEPS = 32

/** Kind and wear as one number below 1. */
export const kindCode = (name: KindName, wear = 0) => (INDEX[name] + 0.01 + 0.98 * Math.min(0.99, wear)) / KIND_STEPS

/** Number of a kind, for shader code. */
export const kindIndex = (name: KindName) => INDEX[name]

/** Two vec4 per kind: layer, repeat, relief, tone; roughness, metalness, ageing, height of grass. */
export const kindTable = () =>
  NAMES.flatMap((name) => {
    const { layer, tileM, relief, tone, rough, metal, ageing, grass = 0 }: Kind = KIND[name]
    return [new THREE.Vector4(layer, tileM, relief, tone), new THREE.Vector4(rough, metal, ageing, grass)]
  })
