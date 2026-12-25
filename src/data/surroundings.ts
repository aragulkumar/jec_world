/** Plain, unlabelled OpenStreetMap context outside the campus boundary. Not campus data. */
import raw from '../../data/generated/surroundings.json'
import type { Polygon, Vec2 } from './campus'

export type SurroundingRoadClass =
  | 'primary'
  | 'primary_link'
  | 'tertiary'
  | 'residential'
  | 'living_street'
  | 'service'
  | 'footway'

export interface SurroundingArea<Kind extends string> {
  kind: Kind
  /** [outer, ...holes], unclosed rings */
  rings: Polygon
}

export interface Surroundings {
  meta: {
    attribution: string
    licence: string
    boundary: string
    sha256: string
    /** rectangle of the OSM extract; all geometry lies within it */
    extent: { minX: number; maxX: number; minZ: number; maxZ: number }
  }
  /** each is [outer, ...holes]; heights are not known */
  buildings: Polygon[]
  roads: { kind: SurroundingRoadClass; points: Vec2[] }[]
  water: SurroundingArea<'water' | 'wetland'>[]
  green: SurroundingArea<'grass' | 'recreation_ground' | 'forest' | 'meadow' | 'farmland' | 'park' | 'pitch' | 'playground' | 'track' | 'wood' | 'grassland'>[]
  railways: { kind: 'rail' | 'construction'; points: Vec2[] }[]
}

export const surroundings = raw as unknown as Surroundings
