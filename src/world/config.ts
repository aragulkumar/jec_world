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
  unnumberedBackground: '#fff4e2',
  unnumberedBorder: '#9a642b',
  unnumberedText: '#6f451a',
  unnumberedRoof: '#bd8348',
  unnumberedFacade: '#eed8ba',
} as const

export interface BuildingStyle {
  facade: string
  roof: string
}

export const BUILDING_STYLES: BuildingStyle[] = [
  { facade: '#ece5d7', roof: '#65777d' },
  { facade: '#e7dcc9', roof: '#8b6b57' },
  { facade: '#e4e7e1', roof: '#5e7370' },
  { facade: '#eae0d2', roof: '#a0725d' },
  { facade: '#e1e5e8', roof: '#748590' },
  { facade: '#e8dece', roof: '#7d7467' },
]

export function buildingStyle(id: string, unnumbered: boolean): BuildingStyle {
  if (unnumbered) return { facade: COLORS.unnumberedFacade, roof: COLORS.unnumberedRoof }
  let hash = 0
  for (let index = 0; index < id.length; index += 1) hash = (hash * 31 + id.charCodeAt(index)) >>> 0
  return BUILDING_STYLES[hash % BUILDING_STYLES.length]
}
