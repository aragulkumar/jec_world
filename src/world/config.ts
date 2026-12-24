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
  campusGround: '#b7c2a8',
  grass: '#98ad80',
  park: '#88a474',
  track: '#c67f63',
  serviceRoad: '#7f8789',
  footway: '#ddcfb8',
  trackLine: '#c67f63',
  labelBackground: '#183039',
  labelText: '#fffdf7',
} as const
