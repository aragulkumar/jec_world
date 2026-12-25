import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import type { CampusData, Vec2 } from '../data/campus'
import { landmarks } from '../data/landmarks'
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
import { inRing } from './furniture'
import { extrudedGeometry, flatGeometry, ribbonGeometry } from './geometry'
import { addGrain, landTexture, landUv } from './ground'
import { useDisposable } from './resources'
import { asphaltDetail, grassDetail } from './textures'

interface GroundLayersProps {
  campus: CampusData
}

/** The courtyard cricket ground takes the place of the lawns and paths mapped there. */
const REPLACED = landmarks.surfaces.filter((surface) => surface.kind === 'cricket').map((surface) => surface.polygon)

const replaced = ([x, z]: Vec2) => REPLACED.some((ring) => inRing(x, z, ring))

/** The stretches of a polyline that lie outside replaced ground, to within half a metre. */
function remaining(points: Vec2[]): Vec2[][] {
  const runs: Vec2[][] = []
  let run: Vec2[] = []
  const close = () => {
    if (run.length > 1) runs.push(run)
    run = []
  }
  points.slice(1).forEach((end, index) => {
    const start = points[index]
    const steps = Math.max(1, Math.ceil(Math.hypot(end[0] - start[0], end[1] - start[1]) / 0.5))
    for (let step = index ? 1 : 0; step <= steps; step += 1) {
      const point: Vec2 = [start[0] + ((end[0] - start[0]) * step) / steps, start[1] + ((end[1] - start[1]) * step) / steps]
      if (replaced(point)) close()
      // Only the corners are kept, plus the first point after a gap.
      else if (step === steps || step === 0 || !run.length) run.push(point)
      else if (replaced([start[0] + ((end[0] - start[0]) * (step + 1)) / steps, start[1] + ((end[1] - start[1]) * (step + 1)) / steps])) run.push(point)
    }
  })
  close()
  return runs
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

  const detail = useDisposable(useMemo(() => [grassDetail(), asphaltDetail()], []))
  const [grassMap, asphaltMap] = detail
  const grass = useMemo(() => ({ map: grassMap, tileM: 4 }), [grassMap])
  const asphalt = useMemo(() => ({ map: asphaltMap, tileM: 3.5 }), [asphaltMap])

  const slabMaterials = useMemo(
    () => {
      const map = landTexture(campus.boundary, window.matchMedia('(pointer: coarse)').matches ? 1024 : 2048)
      const top = addGrain(standardMaterial('#ffffff'), 0.34, grass)
      top.map = map
      return [top, standardMaterial(COLORS.slabSide, 1)]
    },
    [campus.boundary, grass],
  )

  const areaGeometries = useMemo(
    () =>
      (['grass', 'park', 'track'] as const).flatMap((kind) => {
        const polygons = campus.areas
          .filter((area) => area.kind === kind)
          .flatMap((area) => area.polygons)
          .filter(([ring]) => !replaced([ring.reduce((sum, p) => sum + p[0], 0) / ring.length, ring.reduce((sum, p) => sum + p[1], 0) / ring.length]))
        return polygons.length ? [{ id: kind, kind, geometry: flatGeometry(polygons, AREA_LAYER_Y[kind]) }] : []
      }),
    [campus.areas],
  )

  const roadGroups = useMemo(() => {
    const groups = new Map<string, Vec2[][]>()
    for (const road of campus.roads) {
      const lines = groups.get(road.kind) ?? []
      lines.push(...remaining(road.points))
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
      grass: addGrain(standardMaterial(COLORS.grass), 0.45, grass),
      park: addGrain(standardMaterial(COLORS.park, 0.9), 0.14, asphalt),
      track: addGrain(standardMaterial(COLORS.track, 0.9), 0.2, asphalt),
      service: addGrain(standardMaterial(COLORS.serviceRoad, 0.92), 0.22, asphalt),
      footway: addGrain(standardMaterial(COLORS.footway, 0.95), 0.2, asphalt),
      trackLine: standardMaterial(COLORS.trackLine, 0.9),
      otherRoad: standardMaterial(COLORS.serviceRoad, 0.92),
    }),
    [asphalt, grass],
  )

  useEffect(
    () => () => {
      slabGeometry.dispose()
      trackLineGeometry?.dispose()
      for (const { geometry } of [...areaGeometries, ...roadGroups]) geometry.dispose()
      slabMaterials[0].map?.dispose()
      for (const material of [...slabMaterials, ...Object.values(materials)]) material.dispose()
    },
    [areaGeometries, materials, roadGroups, slabGeometry, slabMaterials, trackLineGeometry],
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
