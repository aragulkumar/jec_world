import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { CampusData, Vec2 } from '../data/campus'
import {
  AREA_LAYER_Y,
  COLORS,
  ROAD_LAYER_Y,
  ROAD_WIDTH_M,
  SLAB_DEPTH_M,
  TRACK_LINE_LAYER_Y,
  TRACK_LINE_WIDTH_M,
} from './config'
import { extrudedGeometry, flatGeometry, ribbonGeometry } from './geometry'
import { addGrain, landTexture, landUv } from './ground'
import { landmarks } from '../data/landmarks'
import { forecourtRing, isUnderCricket, outsideAvenue, PAVED, plazaApron, roadStretches, type RoadStretch } from './landmarks/replaced'
import { patchMaterial } from './materials/patch'
import { useDisposable } from './resources'
import { asphaltDetail, grassDetail } from './textures'

interface GroundLayersProps {
  campus: CampusData
}

/** The plaza paving carried across the walk between its two halves; hidden under them elsewhere. */
function walkPaving([a, b]: Vec2[]): Vec2[] {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
  const [nx, nz] = [(-(b[1] - a[1]) / length) * 7, ((b[0] - a[0]) / length) * 7]
  return [[a[0] + nx, a[1] + nz], [b[0] + nx, b[1] + nz], [b[0] - nx, b[1] - nz], [a[0] - nx, a[1] - nz]]
}

/** A flat polygon with the same attributes as a road ribbon, so that the two can be merged. */
function paving(ring: Vec2[], y: number) {
  const geometry = flatGeometry([[ring]], y)
  const open = geometry.toNonIndexed()
  geometry.dispose()
  open.deleteAttribute('uv')
  return open
}

/** Concrete roads, forecourt and avenue; sandy tracks; paths. */
function roadGeometries(campus: CampusData, stretches: RoadStretch[]) {
  const lines = (surface: RoadStretch['surface']) =>
    stretches.filter((stretch) => stretch.surface === surface).flatMap((stretch) => outsideAvenue(stretch.points))
  const concrete = [
    ribbonGeometry(lines('concrete'), ROAD_WIDTH_M.service, ROAD_LAYER_Y.service),
    paving(forecourtRing(campus), ROAD_LAYER_Y.service + 0.002),
    ...PAVED.map((strip) => paving(strip, ROAD_LAYER_Y.service + 0.004)),
  ]
  const merged = mergeGeometries(concrete) as THREE.BufferGeometry
  for (const part of concrete) part.dispose()
  return [
    // Below the plaza's own paving and turf, which cover the middle of it.
    { kind: 'apron' as const, geometry: flatGeometry(plazaApron(campus).map((ring) => [ring]), AREA_LAYER_Y.park - 0.02) },
    { kind: 'concrete' as const, geometry: merged },
    // Just under the concrete, which wins where the two meet.
    { kind: 'sand' as const, geometry: ribbonGeometry(lines('sand'), ROAD_WIDTH_M.service, ROAD_LAYER_Y.service - 0.008) },
    { kind: 'footway' as const, geometry: ribbonGeometry(lines('footway'), ROAD_WIDTH_M.footway, ROAD_LAYER_Y.footway) },
  ]
}

/** The plaza's slabs are laid square to its long sides. */
const PAVING_TURN = landmarks.structures.find((item) => item.id === 'plaza-letters')?.heading ?? Math.PI / 2
/** One repeat of the paving texture: three slabs by three. */
const PAVING_REPEAT_M = 3.6

/** Pale stone slabs with darker joints, slightly uneven in tone. */
function pavingTexture() {
  const size = 192
  const slab = size / 3
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const context = canvas.getContext('2d') as CanvasRenderingContext2D
  context.fillStyle = '#c4c4c4'
  context.fillRect(0, 0, size, size)
  const tones = [255, 243, 250, 238, 252, 246, 241, 255, 236]
  tones.forEach((tone, index) => {
    context.fillStyle = `rgb(${tone},${tone},${tone})`
    context.fillRect((index % 3) * slab + 1.5, Math.floor(index / 3) * slab + 1.5, slab - 3, slab - 3)
  })
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.anisotropy = 8
  return texture
}

/** Lays the paving texture over a flat geometry, turned to the plaza. */
function pavingUv(geometry: THREE.BufferGeometry) {
  const position = geometry.getAttribute('position')
  const [sin, cos] = [Math.sin(PAVING_TURN) / PAVING_REPEAT_M, Math.cos(PAVING_TURN) / PAVING_REPEAT_M]
  const uv = new Float32Array(position.count * 2)
  for (let i = 0; i < position.count; i += 1) {
    const [x, z] = [position.getX(i), position.getZ(i)]
    uv[i * 2] = x * sin - z * cos
    uv[i * 2 + 1] = x * cos + z * sin
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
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
      return [top, patchMaterial(standardMaterial(COLORS.slabSide, 1))]
    },
    [campus.boundary, grass],
  )

  const stretches = useMemo(() => roadStretches(campus), [campus])
  const slabs = useMemo(pavingTexture, [])
  useEffect(() => () => slabs.dispose(), [slabs])

  const areaGeometries = useMemo(
    () =>
      (['grass', 'park', 'track'] as const).flatMap((kind) => {
        const polygons = campus.areas
          .filter((area) => area.kind === kind)
          .flatMap((area) => area.polygons)
          .filter(([ring]) => !isUnderCricket(ring))
        if (kind === 'park') polygons.push(...stretches.filter((stretch) => stretch.surface === 'walk').map((stretch) => [walkPaving(stretch.points)]))
        if (!polygons.length) return []
        const geometry = flatGeometry(polygons, AREA_LAYER_Y[kind])
        if (kind === 'park') pavingUv(geometry)
        return [{ id: kind, kind, geometry }]
      }),
    [campus.areas, stretches],
  )

  const roadGroups = useMemo(() => roadGeometries(campus, stretches), [campus, stretches])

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
      park: Object.assign(addGrain(standardMaterial(COLORS.park, 0.9), 0.1), { map: slabs }),
      track: addGrain(standardMaterial(COLORS.track, 0.9), 0.2, asphalt),
      concrete: addGrain(standardMaterial(COLORS.concrete, 0.93), 0.2),
      apron: addGrain(standardMaterial(COLORS.concrete, 0.93), 0.2),
      sand: addGrain(standardMaterial(COLORS.sandTrack, 0.98), 0.34),
      footway: addGrain(standardMaterial(COLORS.footway, 0.95), 0.2, asphalt),
      trackLine: patchMaterial(standardMaterial(COLORS.trackLine, 0.9)),
    }),
    [asphalt, grass, slabs],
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
          material={materials[group.kind]}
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
