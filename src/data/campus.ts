import generatedCampus from '../../data/generated/campus.json'
import generatedBuildings from '../../data/buildings.json'
import { FLOOR_HEIGHT_M, PARAPET_HEIGHT_M } from '../world/config'

export type Vec2 = [number, number]
export type Ring = Vec2[]
export type Polygon = Ring[]
export type MultiPolygon = Polygon[]

export interface GeneratedBuilding {
  id: string
  sourceType: 'way' | 'relation'
  polygons: MultiPolygon
  areaM2: number
  anchor: Vec2
}

export interface GeneratedRoad {
  id: string
  kind: string
  name?: string
  surface?: string
  access?: string
  oneway?: string
  points: Vec2[]
}

export interface GeneratedArea {
  id: string
  kind: 'grass' | 'park' | 'track'
  polygons: MultiPolygon
  areaM2: number
}

export interface GeneratedTrackLine {
  id: string
  kind: 'track'
  points: Vec2[]
}

export interface CampusData {
  meta: {
    source: {
      file: string
      sha256: string
      boundary: string
      attribution: string
      licence: string
    }
    projection: {
      crs: string
      proj: string
      origin: { easting: number; northing: number; lon: number; lat: number }
      axes: string
      units: string
    }
    boundary: { osmId: string; vertices: number; areaM2: number }
    extent: { minX: number; maxX: number; minZ: number; maxZ: number; widthM: number; depthM: number }
    counts: {
      buildings: number
      buildingWays: number
      buildingRelations: number
      roads: number
      roadKinds: Record<string, number>
      trackAreas: number
      trackLines: number
      parks: number
      grassAreas: number
    }
  }
  boundary: Ring
  buildings: GeneratedBuilding[]
  roads: GeneratedRoad[]
  trackLines: GeneratedTrackLine[]
  areas: GeneratedArea[]
}

export interface BuildingPhoto {
  src: string
  caption?: string
  credit?: string
  licence?: string
}

export interface BuildingRecord {
  number: number | null
  remove: boolean
  name: string
  osm_id: string
  floors: number | null
  photos: BuildingPhoto[]
}

export interface BuildingsFile {
  defaults: { assumedFloors: number }
  buildings: BuildingRecord[]
}

export interface BuildingView {
  id: string
  geometry: GeneratedBuilding
  record: BuildingRecord | null
  number: number | null
  label: string
  unnumbered: boolean
  name: string
  floors: number
  floorsEstimated: boolean
  heightM: number
}

export interface CampusSummary {
  footprints: number
  numbered: number
  unnumbered: number
  estimatedFloors: number
  blankNames: number
  assumedFloors: number
}

export const campus = generatedCampus as unknown as CampusData
export const buildingsFile = generatedBuildings as unknown as BuildingsFile
export const assumedFloors = buildingsFile.defaults.assumedFloors

export function buildBuildingViews(): BuildingView[] {
  const records = new Map(buildingsFile.buildings.map((record) => [record.osm_id, record]))

  return campus.buildings.flatMap((geometry) => {
    const record = records.get(geometry.id) ?? null
    if (record?.remove) return []

    const numbered = typeof record?.number === 'number'
    const floorsConfirmed = typeof record?.floors === 'number' && Number.isFinite(record.floors) && record.floors > 0
    const floors = floorsConfirmed ? (record?.floors as number) : assumedFloors
    const heightM = floors * FLOOR_HEIGHT_M + PARAPET_HEIGHT_M

    return [
      {
        id: geometry.id,
        geometry,
        record,
        number: numbered ? (record?.number as number) : null,
        label: numbered ? String(record?.number) : 'Unnumbered',
        unnumbered: !numbered,
        name: record?.name.trim() ?? '',
        floors,
        floorsEstimated: !floorsConfirmed,
        heightM,
      },
    ]
  })
}

export function summarizeBuildings(buildings: BuildingView[]): CampusSummary {
  const unnumbered = buildings.filter((building) => building.unnumbered).length
  return {
    footprints: buildings.length,
    numbered: buildings.length - unnumbered,
    unnumbered,
    estimatedFloors: buildings.filter((building) => building.floorsEstimated).length,
    blankNames: buildings.filter((building) => building.number !== null && building.name === '').length,
    assumedFloors,
  }
}
