import { useMemo } from 'react'
import * as THREE from 'three'
import type { CampusData, Vec2 } from '../data/campus'
import {
  AREA_LAYER_Y,
  COLORS,
  DEFAULT_ROAD_WIDTH_M,
  ROAD_LAYER_Y,
  ROAD_WIDTH_M,
  SLAB_DEPTH_M,
  TRACK_LINE_LAYER_Y,
  TRACK_LINE_WIDTH_M,
} from './config'
import { extrudedGeometry, flatGeometry, ribbonGeometry } from './geometry'

interface GroundLayersProps {
  campus: CampusData
}

function standardMaterial(color: string, roughness = 0.96) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness: 0 })
}

export function GroundLayers({ campus }: GroundLayersProps) {
  const slabGeometry = useMemo(() => {
    const geometry = extrudedGeometry([[campus.boundary]], SLAB_DEPTH_M)
    geometry.translate(0, -SLAB_DEPTH_M, 0)
    return geometry
  }, [campus.boundary])

  const slabMaterials = useMemo(
    () => [standardMaterial(COLORS.campusGround), standardMaterial(COLORS.slabSide, 1)],
    [],
  )

  const areaGeometries = useMemo(
    () =>
      campus.areas.map((area) => ({
        id: area.id,
        kind: area.kind,
        geometry: flatGeometry(area.polygons, AREA_LAYER_Y[area.kind]),
      })),
    [campus.areas],
  )

  const roadGroups = useMemo(() => {
    const groups = new Map<string, Vec2[][]>()
    for (const road of campus.roads) {
      const lines = groups.get(road.kind) ?? []
      lines.push(road.points)
      groups.set(road.kind, lines)
    }
    return [...groups.entries()].map(([kind, lines]) => ({
      kind,
      geometry: ribbonGeometry(
        lines,
        ROAD_WIDTH_M[kind] ?? DEFAULT_ROAD_WIDTH_M,
        ROAD_LAYER_Y[kind as keyof typeof ROAD_LAYER_Y] ?? 0.21,
      ),
    }))
  }, [campus.roads])

  const trackLineGeometry = useMemo(
    () =>
      campus.trackLines.length
        ? ribbonGeometry(
            campus.trackLines.map((line) => line.points),
            TRACK_LINE_WIDTH_M,
            TRACK_LINE_LAYER_Y,
          )
        : null,
    [campus.trackLines],
  )

  const materials = useMemo(
    () => ({
      grass: standardMaterial(COLORS.grass),
      park: standardMaterial(COLORS.park),
      track: standardMaterial(COLORS.track, 0.9),
      service: standardMaterial(COLORS.serviceRoad, 0.92),
      footway: standardMaterial(COLORS.footway, 0.95),
      trackLine: standardMaterial(COLORS.trackLine, 0.9),
      otherRoad: standardMaterial(COLORS.serviceRoad, 0.92),
    }),
    [],
  )

  return (
    <group name="ground-and-areas">
      <mesh
        name="campus-slab"
        geometry={slabGeometry}
        material={slabMaterials}
        receiveShadow
      />
      {areaGeometries.map((area) => (
        <mesh
          key={area.id}
          name={`area-${area.id}`}
          geometry={area.geometry}
          material={materials[area.kind]}
          receiveShadow
        />
      ))}
      {roadGroups.map((group) => (
        <mesh
          key={group.kind}
          name={`roads-${group.kind}`}
          geometry={group.geometry}
          material={materials[group.kind as keyof typeof materials] ?? materials.otherRoad}
          receiveShadow
        />
      ))}
      {trackLineGeometry && (
        <mesh
          name="track-line"
          geometry={trackLineGeometry}
          material={materials.trackLine}
          receiveShadow
        />
      )}
    </group>
  )
}
