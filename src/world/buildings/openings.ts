/**
 * The openings the facade shader can draw. Sizes are metres read from the campus video by eye, so
 * they are good to about 10 %. Colours are the paint, before light and shade.
 */
import * as THREE from 'three'

export interface Opening {
  width: number
  height: number
  /** above the floor of each level */
  sill: number
  /** wall between the two openings of a pair; 0 draws one opening per bay */
  gap: number
  /** floor to floor */
  level: number
  /** height of the curved head: half the width is a half circle, 0 is flat */
  rise: number
  /** wall thickness seen in the jambs */
  reveal: number
  /** `curtain` is mirror glass; an opening taller than two panes shows the grid of the glass wall behind it */
  behind: 'corridor' | 'glass' | 'void' | 'curtain'
  /** back wall of the corridor, or the pane */
  inner: string
  /** depth of the corridor behind the wall */
  depth: number
  /** ledge under the opening, window frame and shade */
  trim: string
  /** height of the projecting ledge, 0 for none */
  ledge: number
  /** thin concrete shade over the opening: how far it reaches past each side, 0 for none */
  shade: number
  /** height of the cladding panels round the opening, for their level joints */
  joints?: number
  /** height of the thin moulding that runs along the wall where the arches begin to curve */
  band?: number
  /** half the width of the pilasters on the bay lines; the wall beside them lies in their shade */
  pier?: number
}

const ARCH: Opening = {
  width: 1.08,
  height: 1.8,
  sill: 0.82,
  gap: 0.3,
  level: 4.1,
  rise: 0.54,
  reveal: 0.32,
  behind: 'corridor',
  inner: '#d2cbbf',
  depth: 2.3,
  trim: '#f1ece1',
  ledge: 0.12,
  shade: 0,
}

const WINDOW: Opening = {
  width: 1.45,
  height: 1.25,
  sill: 1.05,
  gap: 0,
  level: 4.1,
  rise: 0,
  reveal: 0.2,
  behind: 'glass',
  inner: '#46525a',
  depth: 0,
  trim: '#e4e0d6',
  ledge: 0,
  shade: 0.25,
}

const TALL: Opening = { ...ARCH, width: 1.16, height: 2.15, rise: 0.58, gap: 0.32 }
/** Seen in the photo of building 13, and drawn on the other blocks of its family. */
const MOULDING = { band: 0.09, pier: 0.25 }
const DOORWAY: Opening = { ...ARCH, width: 2.5, height: 3.2, sill: 0, gap: 0, level: 60, rise: 0.12, behind: 'void', inner: '#7d756a', depth: 4, ledge: 0 }

/** Height of a pane and of a cladding panel on the Blue Building. */
export const PANE_M = 1.18
const PANE: Opening = {
  width: 1.63, height: PANE_M - 0.06, sill: 0.03, gap: 0, level: PANE_M, rise: 0, reveal: 0.04,
  behind: 'curtain', inner: '#3863a8', depth: 0, trim: '#24386a', ledge: 0, shade: 0,
}

export const OPENINGS = {
  /** pair of round arches opening onto a corridor, on every arcade block */
  arcade: { ...ARCH, ...MOULDING },
  /** the same pair in an end wall with a dark room behind, and in a roof room, where daylight comes in from above */
  arches: { ...ARCH, behind: 'void', inner: '#8b8780' },
  roomArches: { ...ARCH, behind: 'void', inner: '#d3dadc' },
  /** the taller arches of buildings 13 and 14 */
  tallArcade: { ...TALL, ...MOULDING },
  tallArches: { ...TALL, behind: 'void', inner: '#8b8780' },
  /** classroom window under a thin shade, and the same between the pilasters on the back of the arcade blocks */
  window: WINDOW,
  backWindow: { ...WINDOW, pier: 0.25 },
  /** small window under a deep shade, on the maroon side of building 15; the shade itself is geometry */
  slit: { ...WINDOW, width: 0.95, height: 1.15, sill: 1.05, shade: 0, inner: '#30373b', trim: '#5d504d', pier: 0.17 },
  /** wide louvred panel between the windows of a tower */
  louvre: { ...WINDOW, width: 1.75, height: 0.62, sill: 1.6, behind: 'void', inner: '#453a38', reveal: 0.1, depth: 0.3, shade: 0, pier: 0.17 },
  /** ground-floor doorway in a tower bay; the level is out of reach so that it never repeats */
  doorway: { ...DOORWAY, pier: 0.25 },
  /** open bays behind a porch, with the rooms of the corridor in view */
  portal: { ...DOORWAY, width: 2.75, height: 3.05, rise: 0.4, behind: 'corridor', inner: ARCH.inner, depth: ARCH.depth, pier: 0.25 },
  /** Blue Building: panes of the glass wall, the slots and arches of its white frames, and the glass of its tower */
  pane: PANE,
  glassSlot: { ...PANE, width: 1.46, height: 11.3, sill: 0.25, level: 60, reveal: 1.25, joints: PANE_M },
  glassArch: { ...PANE, width: 2.98, height: 12.2, sill: 0.25, level: 60, rise: 1, reveal: 1.25, joints: PANE_M },
  towerPane: { ...PANE, width: 0.77, height: 3.25, sill: 0, level: 4.3, reveal: 0.06, joints: PANE_M },
  lantern: { ...PANE, width: 0.62, height: 1.75, sill: 0.1, level: 60, inner: '#6f8f80', trim: '#aeb8ae' },
  /** glazed doors at the back of its open ground floor */
  shopfront: { ...WINDOW, width: 3.1, height: 2.9, sill: 0.05, level: 60, reveal: 0.1, shade: 0, inner: '#3a464b', trim: '#8d9291' },
  /** University Building: glazed slots through all storeys, the glass, open floors of its porch, and its small windows */
  tallSlot: { ...PANE, width: 1.5, height: 12.8, sill: 0.6, level: 60, reveal: 0.25, inner: '#8b9692', trim: '#4f4a46' },
  porchPane: { ...PANE, width: 0.98, height: 0.9, sill: 0.03, level: 0.96, inner: '#b4cfcc', trim: '#6c8586' },
  openFloor: { ...WINDOW, width: 1.9, height: 1.35, sill: 0.95, level: 2.8, behind: 'void', inner: '#a08a7d', reveal: 0.25, depth: 3, shade: 0 },
  loggia: { ...ARCH, width: 1.12, height: 1.7, sill: 1.1, gap: 0, level: 4.5, rise: 0.3, reveal: 0.25, behind: 'void', inner: '#8f8e8a', ledge: 0 },
  smallPair: { ...WINDOW, width: 0.85, height: 1.25, sill: 1.2, gap: 0.45, level: 4.5, shade: 0.12 },
  /** glass building by the avenue: its long upper window and its shop windows */
  bandGlass: { ...PANE, width: 2.04, height: 3.1, sill: 0.03, level: 60, reveal: 0.12, inner: '#31435a', trim: '#25303a' },
  shopPane: { ...PANE, width: 2.1, height: 2.94, sill: 0.03, level: 60, inner: '#6f8f8e', trim: '#8fa09f' },
  /** round arches along the one-storey hall */
  hallArch: { ...DOORWAY, width: 2.6, height: 3.8, sill: 0.45, rise: 1.3, reveal: 0.4, inner: '#6d675f', ledge: 0.1 },
  /** plain cladding with level joints and no opening */
  cladding: { ...PANE, width: 0, height: 0, joints: PANE_M },
} satisfies Record<string, Opening>

export type OpeningName = keyof typeof OPENINGS

const NAMES = Object.keys(OPENINGS) as OpeningName[]
/** vec4 slots per opening in the shader's table */
export const OPENING_SLOTS = 5
/** A head this flat is treated as straight. */
const FLAT_RADIUS_M = 1000

/** Floor-to-floor height an opening was drawn for; walls with other levels stretch to it. */
export const openingLevel = (name: OpeningName) => OPENINGS[name].level

/** Table index used in the vertex data; 0 means a plain surface. */
export const openingIndex = (name: OpeningName) => NAMES.indexOf(name) + 1

/** Packs the library for the shader; see facadeMaterial.ts for the layout. */
export function openingTable(): THREE.Vector4[] {
  const color = new THREE.Color()
  return NAMES.flatMap((name) => {
    const item: Opening = OPENINGS[name]
    const half = item.width / 2
    const radius = item.rise > 0 ? (half * half + item.rise * item.rise) / (2 * item.rise) : FLAT_RADIUS_M
    const inner = color.set(item.inner).toArray() as [number, number, number]
    const trim = color.set(item.trim).toArray() as [number, number, number]
    return [
      new THREE.Vector4(half, item.height, item.sill, item.gap > 0 ? (item.gap + item.width) / 2 : 0),
      new THREE.Vector4(item.level, radius, item.reveal, { corridor: 0, glass: 1, void: 2, curtain: 3 }[item.behind]),
      new THREE.Vector4(...inner, item.depth),
      new THREE.Vector4(...trim, item.ledge),
      new THREE.Vector4(item.shade, item.joints ?? 0, item.band ?? 0, item.pier ?? 0),
    ]
  })
}
