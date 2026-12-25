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
export const LABEL_OFFSET_M = 3.1

/** Cartographic widths, not measured values. */
export const ROAD_WIDTH_M: Record<string, number> = {
  service: 4.6,
  footway: 1.8,
}
export const DEFAULT_ROAD_WIDTH_M = 3.6
export const TRACK_LINE_WIDTH_M = 3

export const HIGHLIGHT = '#ff9d1c'

export const COLORS = {
  slabSide: '#5e6f6d',
  grass: '#7f9450',
  // The mapped `park` areas are the paved plaza; its turf bands are drawn with the landmarks.
  park: '#cac9c3',
  track: '#b96f52',
  // The campus roads are pale concrete, and the tracks round the sports grounds dusty sand.
  concrete: '#c8c7c2',
  sandTrack: '#c9af92',
  footway: '#cdbb98',
  trackLine: '#b96f52',
  labelBackground: '#183039',
  labelText: '#fffdf7',
} as const
