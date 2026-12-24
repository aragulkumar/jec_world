/** Shared contracts between the world (3D), interface (UI) and data layers. Change only via the lead. */
import type { RefObject } from 'react'
import type { BuildingView, CampusData, Vec2 } from './data/campus'

export type ViewMode = 'orbit' | 'walk'
export type Lighting = 'day' | 'dusk' | 'night'
export type Quality = 'high' | 'low'

/** Request to fly the orbit camera to a building. A new token re-triggers the same id. */
export interface FocusRequest { id: string; token: number }

/** Written by touch/keyboard UI, read by the walk controller every frame. */
export interface WalkInput {
  /** -1..1, right is positive */
  moveX: number
  /** -1..1, forward is positive */
  moveY: number
  run: boolean
  /** accumulated look drag in pixels; the reader resets to 0 after use */
  lookDX: number
  lookDY: number
}

export interface WalkStatus {
  position: Vec2
  /** radians, 0 faces grid north (-Z), positive turns east */
  heading: number
}

export interface CampusSceneProps {
  campus: CampusData
  buildings: BuildingView[]
  labelElements: RefObject<Map<string, HTMLButtonElement>>
  resetToken: number
  selectedId: string | null
  onSelect: (id: string | null) => void
  mode: ViewMode
  focus: FocusRequest | null
  lighting: Lighting
  quality: Quality
  walkInput: RefObject<WalkInput>
  /** throttled to about 5 Hz while walking */
  onWalkStatus: (status: WalkStatus) => void
}

/* ---- data/appearance.json ---- */
export type EvidenceLevel = 'photo' | 'estimated'
export interface FacadeStyle {
  wall: string
  trim: string
  roof: string
  glass: string
  /** horizontal window spacing, metres */
  bayM: number
  arched: boolean
  pilasters: boolean
  finials: boolean
}
export interface BuildingAppearance {
  style: string
  evidence: EvidenceLevel
  /** private reference photo ids, empty when estimated */
  photos: string[]
  /** entrance portico with pediment on the longest wall facing this compass direction */
  portico?: { facing: 'N' | 'E' | 'S' | 'W'; sign?: string }
}
export interface AppearanceFile {
  styles: Record<string, FacadeStyle>
  buildings: Record<string, BuildingAppearance> // keyed by OSM id
}

/* ---- data/generated/site-details.json (always estimated placement) ---- */
export interface TreePlacement { x: number; z: number; kind: 'broadleaf' | 'palm'; scale: number }
export interface LampPlacement { x: number; z: number }
export interface SiteDetails {
  seed: number
  trees: TreePlacement[]
  lamps: LampPlacement[]
  shrubs: { x: number; z: number; scale: number }[]
  gates: { x: number; z: number; id: string }[]
  wetlands: { id: string; polygons: [number, number][][][] }[]
  /** walk-mode start point on open ground; a gameplay choice, not a real entrance */
  spawn: { x: number; z: number; heading: number }
}

/* ---- src/data/collision.ts must export these ---- */
export interface CollisionWorld {
  boundary: Vec2[]
  /** footprint polygons: [outer, ...holes] */
  polygons: Vec2[][][]
  circles: { x: number; z: number; r: number }[]
}
/** moveCircle(world, from, delta, radius) returns the new position, sliding along walls. */
export type MoveCircle = (world: CollisionWorld, from: Vec2, delta: Vec2, radius: number) => Vec2
