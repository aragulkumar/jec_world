/** Display-only defaults. None of these are survey measurements; see docs/DATA-PROVENANCE.md. */
export const FLOOR_HEIGHT_M = 3.2
export const PARAPET_HEIGHT_M = 0.9

/**
 * Height of made ground above the open ground, metres. Roads and paving are cast about a hand's
 * breadth thick; sports grounds are only levelled. Small steps keep pieces that overlap from flickering.
 */
export const AREA_LAYER_Y: Record<'grass' | 'park' | 'track', number> = {
  grass: 0.03,
  park: 0.1,
  track: 0.04,
}
export const ROAD_LAYER_Y: Record<'service' | 'footway', number> = {
  service: 0.1,
  footway: 0.12,
}
export const TRACK_LINE_LAYER_Y = 0.055
/** Level of the land outside the boundary; the campus lies at 0. */
export const OUTSIDE_LEVEL_M = -0.6
export const LABEL_OFFSET_M = 3.1

/** Cartographic widths, not measured values. */
export const ROAD_WIDTH_M: Record<string, number> = {
  service: 4.6,
  footway: 1.8,
}
export const DEFAULT_ROAD_WIDTH_M = 3.6
export const TRACK_LINE_WIDTH_M = 3

export const HIGHLIGHT = '#ff9d1c'

/**
 * Colours are the share of light a surface sends back, as measured charts give it for the material:
 * aged concrete about 0.4, dusty earth 0.35, dry lawn 0.12, artificial turf 0.09. The light does the rest.
 */
export const COLORS = {
  grass: '#526338',
  // Open ground on average, soil and grass together: on the campus, and outside.
  openGround: '#7d755a',
  scrub: '#6d6a4c',
  // The mapped `park` areas are the paved plaza; its turf bands are drawn with the landmarks.
  park: '#aaa7a0',
  track: '#8b6550',
  // The campus roads are pale concrete, and the tracks round the sports grounds dusty sand.
  concrete: '#adaba3',
  // Crushed stone and its dust before the main gate, pressed firm by wheels.
  stoneDust: '#9a9284',
  sandTrack: '#a39482',
  footway: '#a89f8b',
  trackLine: '#8b6550',
  // Surfaces drawn with the landmarks.
  plazaTurf: '#53633c',
  plazaPath: '#b1aea6',
  footballTurf: '#385733',
  footballBand: '#46653a',
  netTurf: '#35593f',
  clay: '#9c6047',
  gravel: '#8b8984',
  earth: '#ad9e90',
  cricket: '#7d6440',
  labelBackground: '#183039',
  labelText: '#fffdf7',
} as const
