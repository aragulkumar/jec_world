import generatedCampus from '../../data/generated/campus.json'
import generatedBuildings from '../../data/buildings.json'
import { FLOOR_HEIGHT_M, PARAPET_HEIGHT_M } from '../world/config'
import { drawnTopM } from './appearance'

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
      unnumberedBuildings: number
      excludedBuildings: string[]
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
  /** drawn and solid, but without a number, name, label or entry in any list */
  unnumberedBuildings: GeneratedBuilding[]
  roads: GeneratedRoad[]
  trackLines: GeneratedTrackLine[]
  areas: GeneratedArea[]
}

export interface BuildingPhoto {
  src: string
  alt: string
  caption?: string
  credit: string
  licence: string
  date?: string
}

/** Resolve a public photo path against Vite's base so it works at root or a subpath. */
export function photoUrl(src: string): string {
  const base = import.meta.env.BASE_URL.endsWith('/') ? import.meta.env.BASE_URL : `${import.meta.env.BASE_URL}/`
  return `${base}${src.replace(/^\/+/, '')}`
}

export interface BuildingRecord {
  number: number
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

/** Anything drawn as a building and solid to walkers, vehicles, planting and the camera. */
export interface Structure {
  id: string
  geometry: GeneratedBuilding
  /** null for the glass building by the avenue, which the owner left without a number */
  number: number | null
  floors: number
  /** top of the drawn model: labels float above it and the camera frames it */
  heightM: number
}

export interface BuildingView extends Structure {
  record: BuildingRecord
  number: number
  name: string
  floorsEstimated: boolean
}

export interface CampusSummary {
  buildings: number
  numbered: number
  estimatedFloors: number
  blankNames: number
  assumedFloors: number
}

export const campus = generatedCampus as unknown as CampusData
export const buildingsFile = generatedBuildings as unknown as BuildingsFile
export const assumedFloors = buildingsFile.defaults.assumedFloors

/** The glass building by the avenue. Lists, labels, search and selection never see it. */
export const unnumberedStructures: Structure[] = campus.unnumberedBuildings.map((geometry) => ({
  id: geometry.id,
  geometry,
  number: null,
  floors: 2,
  heightM: drawnTopM(geometry.id) ?? 2 * FLOOR_HEIGHT_M + PARAPET_HEIGHT_M,
}))

export function buildBuildingViews(): BuildingView[] {
  const records = new Map(buildingsFile.buildings.map((record) => [record.osm_id, record]))

  return campus.buildings.flatMap((geometry) => {
    const record = records.get(geometry.id)
    if (!record) throw new Error(`Missing data/buildings.json entry for ${geometry.id}`)
    if (typeof record.number !== 'number' || !Number.isInteger(record.number) || record.number < 1) {
      throw new Error(`Invalid building number for ${geometry.id}`)
    }
    if (record.remove) return []

    const floorsConfirmed = typeof record.floors === 'number' && Number.isFinite(record.floors) && record.floors > 0
    const floors = floorsConfirmed ? (record.floors as number) : assumedFloors
    const heightM = drawnTopM(geometry.id) ?? floors * FLOOR_HEIGHT_M + PARAPET_HEIGHT_M

    return [
      {
        id: geometry.id,
        geometry,
        record,
        number: record.number,
        name: record.name.trim(),
        floors,
        floorsEstimated: !floorsConfirmed,
        heightM,
      },
    ]
  })
}

export function summarizeBuildings(buildings: BuildingView[]): CampusSummary {
  return {
    buildings: buildings.length,
    numbered: buildings.length,
    estimatedFloors: buildings.filter((building) => building.floorsEstimated).length,
    blankNames: buildings.filter((building) => building.name === '').length,
    assumedFloors,
  }
}
