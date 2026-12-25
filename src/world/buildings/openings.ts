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
  behind: 'corridor' | 'glass' | 'void'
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
}

const ARCH: Opening = {
  width: 1.08,
  height: 1.8,
  sill: 0.82,
  gap: 0.3,
  level: 4.2,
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
  level: 4.2,
  rise: 0,
  reveal: 0.2,
  behind: 'glass',
  inner: '#46525a',
  depth: 0,
  trim: '#e4e0d6',
  ledge: 0,
  shade: 0.25,
}

export const OPENINGS = {
  /** pair of round arches opening onto a corridor, on every arcade block */
  arcade: ARCH,
  /** the same pair in an end wall or a roof room, with a dark room behind */
  arches: { ...ARCH, behind: 'void', inner: '#6f6c66' },
  /** classroom window under a thin shade, on the back of the arcade blocks */
  window: WINDOW,
  /** wide ground-floor doorway in a tower bay; the level is out of reach so that it never repeats */
  doorway: { ...ARCH, width: 2.7, height: 3.05, sill: 0, gap: 0, level: 60, rise: 0.35, behind: 'void', inner: '#7d756a', depth: 4, ledge: 0 },
} satisfies Record<string, Opening>

export type OpeningName = keyof typeof OPENINGS

const NAMES = Object.keys(OPENINGS) as OpeningName[]
/** vec4 slots per opening in the shader's table */
export const OPENING_SLOTS = 5
/** A head this flat is treated as straight. */
const FLAT_RADIUS_M = 1000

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
      new THREE.Vector4(item.level, radius, item.reveal, { corridor: 0, glass: 1, void: 2 }[item.behind]),
      new THREE.Vector4(...inner, item.depth),
      new THREE.Vector4(...trim, item.ledge),
      new THREE.Vector4(item.shade, 0, 0, 0),
    ]
  })
}
