/** Display-only defaults. None of these are survey measurements; see docs/DATA-PROVENANCE.md. */
export const FLOOR_HEIGHT_M = 3.2
export const PARAPET_HEIGHT_M = 0.9

/** Small vertical separations (metres) keep flat map layers from z-fighting. */
export const AREA_LAYER_Y: Record<'grass' | 'park' | 'track', number> = {
  grass: 0.05,
  park: 0.1,
  track: 0.15,
}
export const ROAD_LAYER_Y: Record<'service' | 'footway', number> = {
  service: 0.2,
  footway: 0.25,
}
export const TRACK_LINE_LAYER_Y = 0.22
export const SLAB_DEPTH_M = 9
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
  slabSide: '#5c5a4c',
  grass: '#526338',
  // The mapped `park` areas are the paved plaza; its turf bands are drawn with the landmarks.
  park: '#aaa7a0',
  track: '#8b6550',
  // The campus roads are pale concrete, and the tracks round the sports grounds dusty sand.
  concrete: '#adaba3',
  sandTrack: '#aa9780',
  footway: '#a89f8b',
  trackLine: '#8b6550',
  // Surfaces drawn with the landmarks.
  plazaTurf: '#425f30',
  plazaPath: '#b1aea6',
  footballTurf: '#385733',
  footballBand: '#46653a',
  netTurf: '#35593f',
  clay: '#9b6748',
  gravel: '#8b8984',
  earth: '#ad9e90',
  cricket: '#7d6440',
  labelBackground: '#183039',
  labelText: '#fffdf7',
} as const
