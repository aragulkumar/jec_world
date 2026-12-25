/**
 * Plain OpenStreetMap context outside the campus: unnamed, unlabelled and not selectable.
 * Building heights are not mapped, so every one gets the same low display height.
 */
import { useEffect, useMemo } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Lighting } from '../contracts'
import type { Vec2 } from '../data/campus'
import { surroundings, type SurroundingRoadClass } from '../data/surroundings'
import { SKY } from './skyPresets'
import { extrudedGeometry, flatGeometry, ribbonGeometry } from './geometry'
import { landTexture, landUv } from './ground'
import { useDisposable } from './resources'

const BUILDING_HEIGHT_M = 5
/** Width of the soft edge where the map extract runs out. */
const FADE_M = 260

/** Layers sit just under the campus slab, lowest first. */
const Y = { ground: -0.6, green: -0.45, water: -0.35, road: -0.2, rail: -0.12, rim: -0.04 }

const ROAD_WIDTH_M: Record<SurroundingRoadClass, number> = {
  primary: 11,
  primary_link: 7,
  tertiary: 8,
  residential: 5.5,
  living_street: 5,
  service: 3.5,
  footway: 1.8,
}

const PAINT = {
  green: '#6f8448',
  water: '#4f7582',
  wetland: '#5f7a66',
  road: '#6a6c68',
  path: '#b5a688',
  rail: '#857765',
  wall: '#c9c0ae',
  roof: '#a39d90',
  rim: '#e2d3ae',
}

/** Fills the colour attribute and drops what merged vertex-coloured meshes do not need. */
function paint(source: THREE.BufferGeometry, colorOf: (normalY: number) => THREE.Color): THREE.BufferGeometry {
  const geometry = source.index ? source.toNonIndexed() : source
  if (geometry !== source) source.dispose()
  geometry.deleteAttribute('uv')
  geometry.clearGroups()
  const normals = geometry.getAttribute('normal')
  const colors = new Float32Array(normals.count * 3)
  for (let index = 0; index < normals.count; index += 1) colorOf(normals.getY(index)).toArray(colors, index * 3)
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  return geometry
}

function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(parts) as THREE.BufferGeometry
  for (const part of parts) part.dispose()
  return merged
}

const solid = (hex: string) => {
  const color = new THREE.Color(hex)
  return () => color
}

function flatContext(): THREE.BufferGeometry {
  const { green, water, roads, railways } = surroundings
  const lines = (match: (kind: SurroundingRoadClass) => boolean) =>
    roads.filter((road) => match(road.kind)).map((road) => road.points)

  return merge([
    paint(flatGeometry(green.map((area) => area.rings), Y.green), solid(PAINT.green)),
    ...(['water', 'wetland'] as const).map((kind) =>
      paint(flatGeometry(water.filter((area) => area.kind === kind).map((area) => area.rings), Y.water), solid(PAINT[kind])),
    ),
    ...(Object.keys(ROAD_WIDTH_M) as SurroundingRoadClass[]).flatMap((kind) => {
      const points = lines((candidate) => candidate === kind)
      if (!points.length) return []
      const color = kind === 'footway' ? PAINT.path : PAINT.road
      return [paint(ribbonGeometry(points, ROAD_WIDTH_M[kind], Y.road), solid(color))]
    }),
    paint(ribbonGeometry(railways.map((line) => line.points), 6, Y.rail), solid(PAINT.rail)),
  ])
}

function landGeometry(): THREE.BufferGeometry {
  const { minX, maxX, minZ, maxZ } = surroundings.meta.extent
  const rectangle: Vec2[] = [
    [minX, minZ],
    [maxX, minZ],
    [maxX, maxZ],
    [minX, maxZ],
  ]
  const geometry = flatGeometry([[rectangle]], Y.ground)
  landUv(geometry)
  return geometry
}

function massing(): THREE.BufferGeometry {
  const wall = new THREE.Color(PAINT.wall)
  const roof = new THREE.Color(PAINT.roof)
  return merge(
    surroundings.buildings.map((polygon) =>
      paint(extrudedGeometry([polygon], BUILDING_HEIGHT_M), (normalY) => (normalY > 0.5 ? roof : wall)),
    ),
  )
}

export function Surroundings({ boundary, lighting }: { boundary: Vec2[]; lighting: Lighting }) {
  const invalidate = useThree((state) => state.invalidate)
  const sky = useMemo(() => ({ value: new THREE.Color() }), [])

  const resources = useDisposable(
    useMemo(() => {
      const { minX, maxX, minZ, maxZ } = surroundings.meta.extent
      const uniforms = {
        fadeSky: sky,
        fadeCentre: { value: new THREE.Vector2((minX + maxX) / 2, (minZ + maxZ) / 2) },
        fadeHalf: { value: new THREE.Vector2((maxX - minX) / 2, (maxZ - minZ) / 2) },
      }
      // Blend into the sky towards the edge of the extract, on a rounded rectangle.
      const faded = (parameters: THREE.MeshStandardMaterialParameters) => {
        const material = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, ...parameters })
        material.onBeforeCompile = (shader) => {
          Object.assign(shader.uniforms, uniforms)
          shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nvarying vec2 vFadeXZ;')
            .replace('#include <project_vertex>', '#include <project_vertex>\nvFadeXZ = (modelMatrix * vec4(transformed, 1.0)).xz;')
          shader.fragmentShader = shader.fragmentShader
            .replace(
              '#include <common>',
              '#include <common>\nuniform vec3 fadeSky;\nuniform vec2 fadeCentre;\nuniform vec2 fadeHalf;\nvarying vec2 vFadeXZ;',
            )
            .replace(
              '#include <dithering_fragment>',
              `#include <dithering_fragment>
              vec2 fadeQ = abs(vFadeXZ - fadeCentre) - (fadeHalf - vec2(${FADE_M.toFixed(1)}));
              float fadeAway = length(max(fadeQ, 0.0)) / ${FADE_M.toFixed(1)};
              gl_FragColor.rgb = mix(gl_FragColor.rgb, fadeSky, smoothstep(0.0, 1.0, fadeAway));`,
            )
        }
        return material
      }
      const landMap = landTexture(boundary, window.matchMedia('(pointer: coarse)').matches ? 1024 : 2048)
      return {
        flat: flatContext(),
        massing: massing(),
        rim: paint(ribbonGeometry([[...boundary, boundary[0]]], 5, Y.rim), solid(PAINT.rim)),
        material: faded({ vertexColors: true }),
        land: landGeometry(),
        landMap,
        landMaterial: faded({ map: landMap }),
      }
    }, [boundary, sky]),
  )

  useEffect(() => {
    // The shader mixes after colour-space conversion, so the uniform is given in sRGB.
    sky.value.set(SKY[lighting].horizon).convertLinearToSRGB()
    invalidate()
  }, [invalidate, lighting, sky])

  return (
    <group name="surroundings">
      <mesh name="context-land" geometry={resources.land} material={resources.landMaterial} dispose={null} />
      <mesh name="context-ground" geometry={resources.flat} material={resources.material} dispose={null} />
      <mesh name="context-buildings" geometry={resources.massing} material={resources.material} dispose={null} />
      <mesh name="campus-rim" geometry={resources.rim} material={resources.material} dispose={null} />
    </group>
  )
}
