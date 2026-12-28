/** Shared contracts between the world (3D), interface (UI) and data layers. Change only via the lead. */
import type { RefObject } from 'react'
import type { BuildingView, CampusData, Vec2 } from './data/campus'

export type ViewMode = 'orbit' | 'walk' | 'drive'
/** Time of day; what each one looks like is in world/light/moments.ts. */
export type Lighting = 'day' | 'noon' | 'golden' | 'dusk' | 'night'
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

/* ---- driving ---- */
export type VehicleKind = 'car' | 'bicycle' | 'motorbike' | 'rickshaw' | 'bus'

/** Written by touch UI; the drive controller adds the keyboard itself (W A S D, arrows, Space, G). */
export interface DriveInput {
  /** -1..1, right is positive */
  steer: number
  /** -1..1, forward is positive; negative brakes, then reverses */
  throttle: number
  /** the pedal pressed last, so that a tap between two pictures counts; the reader resets to 0 after use */
  tapped: number
  handbrake: boolean
  horn: boolean
  /** accumulated look drag in pixels; the reader resets to 0 after use */
  lookDX: number
  lookDY: number
}
export interface DriveStatus {
  vehicleId: string
  kind: VehicleKind
  position: Vec2
  /** same convention as WalkStatus */
  heading: number
  /** signed, negative in reverse */
  speedKmh: number
  /** engine load 0..1, for sound */
  load: number
  horn: boolean
  /** the pedals are pressed and the vehicle does not get away from where it is */
  stuck: boolean
}
export interface NearVehicle { id: string; kind: VehicleKind }

/**
 * App owns the mode. mode 'drive' takes over `vehicleId`, or when null brings a `kind` to the campus
 * road nearest the selection or view. Leaving drive for walk puts the walker beside the vehicle,
 * which stays where it was left.
 */
export interface DriveBridge {
  input: RefObject<DriveInput>
  request: { vehicleId: string | null; kind: VehicleKind; /** puts the vehicle that is being driven back on the road */ back?: boolean }
  /** throttled to about 10 Hz while driving */
  onStatus: (status: DriveStatus) => void
  /** a free vehicle within reach while walking; called only when it changes */
  onNear: (vehicle: NearVehicle | null) => void
}

/* ---- data/generated/life.json (roads from OSM; parking and people are estimates) ---- */
export interface RoadNode { x: number; z: number; edges: number[] }
export interface RoadEdge {
  a: number
  b: number
  points: Vec2[]
  lengthM: number
  widthM: number
  use: 'vehicle' | 'foot'
  area: 'campus' | 'outside'
  /** set where the map has a one-way road, driven from `a` to `b` */
  oneway?: true
}
export interface LifeData {
  nodes: RoadNode[]
  edges: RoadEdge[]
  parking: { id: string; kind: VehicleKind; x: number; z: number; heading: number }[]
  /** standing or sitting groups on open ground */
  gatherings: { x: number; z: number; count: number; pose: 'stand' | 'sit' }[]
  /** the two who watch the main gate, and the way they face */
  guards: { x: number; z: number; heading: number }[]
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
  /** optional until the driving interface is merged */
  drive?: DriveBridge
  /** a new token starts a camera flight; any drag, wheel, key or tap hands control back */
  flight?: FlightRequest | null
  /** called once when a flight finishes or is interrupted */
  onFlightEnd?: () => void
}

/** 'opening' raises the campus from its plan on first load; 'tour' flies over it like a drone. */
export interface FlightRequest { kind: 'opening' | 'tour'; token: number }

/* ---- data/appearance.json ---- */
export type EvidenceLevel = 'photo' | 'video' | 'estimated'
/** Compass side of a building; the campus grid is turned about 12 degrees from grid north. */
export type Facing = 'N' | 'E' | 'S' | 'W'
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
  /** arcade blocks: pilasters, side walls of towers, and the back of the block */
  pilaster?: string
  side?: string
  rear?: string
}
/** Equal bays of an arcade front. Runs are listed left to right as seen from outside. */
export interface ArcadeRun {
  bays: number
  /** one level taller than the rest and as deep as the block */
  tower?: 'gable' | 'flat'
  /** bay with a doorway on the ground, counted from 0 at the left of the run */
  door?: number
  /** a projecting box round that doorway, or a blank blue board over it */
  doorFrame?: 'box' | 'board'
  /** roof room set back behind the tower front, or with `open` only its raised parapet */
  room?: { riseM: number; open?: boolean }
  /** outside stair to the tower roof, on the side facing the middle of the block */
  stair?: boolean
}
export interface ArcadeEnd {
  wall: string
  /** paired arches on every level beside the front corner */
  arches: boolean
  /** 0 clean to 0.9 heavily stained */
  wear?: number
  /** second colour of broad upright stripes over the whole wall */
  stripes?: string
}
/** The pattern shared by most teaching blocks: paired round arches between pilasters, with taller towers. */
export interface ArcadeLook {
  front: Facing
  runs: ArcadeRun[]
  /** ground floor above the ground outside */
  baseM: number
  arches: 'round' | 'tall'
  /** onion-shaped turrets on the parapet above each pilaster between the towers */
  finials: 'front' | 'both' | 'none'
  left: ArcadeEnd
  right: ArcadeEnd
  /** what opens in the side walls of the towers, above the main roof */
  towerSides: 'arches' | 'door'
  /** colours of the back where they differ from the style; its windows then have deep pale shades */
  back?: { wall: string; pilaster: string }
  /** one-storey porch in the middle of the front; `columns` are bays from its left end */
  porch?: { bays: number; depthM: number; columns: number[]; round?: boolean; sign?: string; board?: { ground: string; ink: string[] } }
  /** white rooms on the back half of the main roof, by the share of the front they span */
  sheds?: { from: number; to: number; riseM: number }[]
  /** bays left of a step in the mapped front, which is then drawn as two blocks side by side */
  stepAfter?: number
}
export type BuildingModel = 'blue' | 'university' | 'shops' | 'annex' | 'hostel' | 'hall' | 'block' | 'kiosk'
export interface BuildingAppearance {
  style: string
  evidence: EvidenceLevel
  /** private reference photo ids, empty when estimated */
  photos: string[]
  /** entrance portico with pediment on the longest wall facing this compass direction */
  portico?: { facing: Facing; sign?: string }
  /** seconds in the owner's video where the look was read, see docs/VIDEO-SURVEY.md */
  seenAt?: number[]
  /** levels and floor-to-floor height used for drawing only; never a confirmed floor count */
  levels?: number
  levelM?: number
  /** top of the highest drawn part above ground, for labels and camera framing */
  topM?: number
  arcade?: ArcadeLook
  /** one of a kind: drawn by its own builder in src/world/buildings */
  model?: BuildingModel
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

/* ---- data/landmarks.json (measured from the owner's video and pictures, see docs/VIDEO-SURVEY.md) ---- */
export interface LandmarkSurface {
  id: string
  kind: 'turf' | 'path' | 'concrete' | 'clay' | 'gravel' | 'earth' | 'cricket' | 'sports-turf'
  polygon: Vec2[]
}
export interface LandmarkStructure {
  id: string
  kind: 'gate' | 'letters' | 'platform' | 'flagpole' | 'obelisk' | 'pavilion' | 'channel' | 'shed' | 'net' | 'goal' | 'board' | 'post' | 'shelter'
  x: number
  z: number
  /** the way the front faces, same convention as WalkStatus */
  heading: number
  /** across the front */
  widthM: number
  /** along the heading */
  depthM: number
  heightM: number
  text?: string
  /** letters only: their paint, red if left out, and the height of the plinth they stand on */
  color?: string
  plinthM?: number
  flag?: 'india' | 'college'
  /** flag length and height */
  flagM?: [number, number]
  /** gate only: centres of the drive-through openings, their width and clear height */
  openings?: Vec2[]
  openingM?: number
  clearM?: number
  globeM?: number
  domeM?: number
  deckM?: number
}
export interface LandmarkLine {
  id: string
  kind: 'net-fence' | 'mesh-fence' | 'white-wall' | 'post-wall' | 'palm-median' | 'green-wall' | 'bar-fence' | 'kerb'
  points: Vec2[]
  heightM: number
  widthM?: number
  spacingM?: number
}
export interface LandmarkFile {
  source: string
  surfaces: LandmarkSurface[]
  structures: LandmarkStructure[]
  lines: LandmarkLine[]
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
