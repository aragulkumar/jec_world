import { useEffect, useMemo } from 'react'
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
import { addGrain, landTexture, landUv } from './ground'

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
    landUv(geometry)
    return geometry
  }, [campus.boundary])

  const slabMaterials = useMemo(
    () => {
      const map = landTexture(campus.boundary, window.matchMedia('(pointer: coarse)').matches ? 1024 : 2048)
      const top = addGrain(standardMaterial('#ffffff'), 0.34)
      top.map = map
      return [top, standardMaterial(COLORS.slabSide, 1)]
    },
    [campus.boundary],
  )

  const areaGeometries = useMemo(
    () =>
      (['grass', 'park', 'track'] as const).flatMap((kind) => {
        const polygons = campus.areas.filter((area) => area.kind === kind).flatMap((area) => area.polygons)
        return polygons.length ? [{ id: kind, kind, geometry: flatGeometry(polygons, AREA_LAYER_Y[kind]) }] : []
      }),
    [campus.areas],
  )

  // Pale kerbs: a slightly wider ribbon just under the service roads.
  const kerbGeometry = useMemo(
    () =>
      ribbonGeometry(
        campus.roads.filter((road) => road.kind === 'service').map((road) => road.points),
        (ROAD_WIDTH_M.service ?? DEFAULT_ROAD_WIDTH_M) + 1.4,
        ROAD_LAYER_Y.service - 0.02,
      ),
    [campus.roads],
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
      grass: addGrain(standardMaterial(COLORS.grass), 0.45),
      park: addGrain(standardMaterial(COLORS.park), 0.45),
      track: addGrain(standardMaterial(COLORS.track, 0.9), 0.2),
      service: addGrain(standardMaterial(COLORS.serviceRoad, 0.92), 0.22),
      footway: addGrain(standardMaterial(COLORS.footway, 0.95), 0.2),
      kerb: standardMaterial(COLORS.kerb, 0.9),
      trackLine: standardMaterial(COLORS.trackLine, 0.9),
      otherRoad: standardMaterial(COLORS.serviceRoad, 0.92),
    }),
    [],
  )

  useEffect(
    () => () => {
      slabGeometry.dispose()
      kerbGeometry.dispose()
      trackLineGeometry?.dispose()
      for (const { geometry } of [...areaGeometries, ...roadGroups]) geometry.dispose()
      slabMaterials[0].map?.dispose()
      for (const material of [...slabMaterials, ...Object.values(materials)]) material.dispose()
    },
    [areaGeometries, kerbGeometry, materials, roadGroups, slabGeometry, slabMaterials, trackLineGeometry],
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
      <mesh name="kerbs" geometry={kerbGeometry} material={materials.kerb} receiveShadow />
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
