/**
 * Plain OpenStreetMap context outside the campus: unnamed, unlabelled and not selectable.
 * Building heights are not mapped, so every one gets the same low display height.
 */
import { useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Vec2 } from '../data/campus'
import { surroundings, type SurroundingRoadClass } from '../data/surroundings'
import { extrudedGeometry, flatGeometry, ribbonGeometry } from './geometry'
import { landTexture, landUv } from './ground'
import { patchMaterial, type MaterialPatch } from './materials/patch'
import { useDisposable } from './resources'

const BUILDING_HEIGHT_M = 5
/** Width of the soft edge where the map extract runs out. */
const FADE_M = 260
/** How far the unmapped land goes on, and from where it melts into the haze for good. */
const HORIZON_M = 13000
const MELT_M = 7000

/** Colour of the land nobody mapped for us: dry fields, scrub and roofs in broad patches. Made up, and too far away to tell. */
const OPEN_LAND = /* glsl */ `
vec3 openLand(vec2 at) {
  vec4 wide = macroAt(at / 5200.0 + 0.21);
  vec4 plots = macroAt(at / 1400.0 + 0.4);
  vec3 land = mix(vec3(0.105, 0.125, 0.05), vec3(0.24, 0.205, 0.12), smoothstep(0.35, 0.7, plots.x));
  land = mix(land, vec3(0.06, 0.085, 0.035), smoothstep(0.5, 0.7, plots.y));
  return mix(land, vec3(0.33, 0.31, 0.27), 0.65 * smoothstep(0.55, 0.7, wide.y) * smoothstep(0.45, 0.65, plots.w));
}`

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
  green: '#4b5835',
  water: '#46585a',
  road: '#61615e',
  path: '#a2957e',
  rail: '#766c61',
  wall: '#c5bfb1',
  roof: '#9b978e',
  rim: '#ada289',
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
    // Wetland is painted into the land texture, reeds and all.
    paint(flatGeometry(water.filter((area) => area.kind === 'water').map((area) => area.rings), Y.water), solid(PAINT.water)),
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

/** Level land around the extract, with the extract itself left out. */
function openLandGeometry(): THREE.BufferGeometry {
  const { minX, maxX, minZ, maxZ } = surroundings.meta.extent
  const rectangle = (a: number, b: number, c: number, d: number): Vec2[] => [[a, c], [b, c], [b, d], [a, d]]
  const [x, z] = [(minX + maxX) / 2, (minZ + maxZ) / 2]
  return flatGeometry([[rectangle(x - HORIZON_M, x + HORIZON_M, z - HORIZON_M, z + HORIZON_M), rectangle(minX, maxX, minZ, maxZ)]], Y.ground)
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

export function Surroundings({ boundary }: { boundary: Vec2[] }) {

  const resources = useDisposable(
    useMemo(() => {
      const { minX, maxX, minZ, maxZ } = surroundings.meta.extent
      const uniforms = {
        fadeCentre: { value: new THREE.Vector2((minX + maxX) / 2, (minZ + maxZ) / 2) },
        fadeHalf: { value: new THREE.Vector2((maxX - minX) / 2, (maxZ - minZ) / 2) },
      }
      // Thin out into the open land towards the edge of the extract, on a rounded rectangle.
      const fade: MaterialPatch = {
        key: 'context',
        uniforms,
        fragmentPars: `uniform vec2 fadeCentre;\nuniform vec2 fadeHalf;${OPEN_LAND}`,
        color: /* glsl */ `
{
  vec2 past = abs(vPlace.xz - fadeCentre) - (fadeHalf - ${FADE_M.toFixed(1)});
  float away = smoothstep(0.0, 1.0, length(max(past, 0.0)) / ${FADE_M.toFixed(1)});
  diffuseColor.rgb = mix(diffuseColor.rgb, openLand(vPlace.xz), away);
}`,
      }
      const faded = (parameters: THREE.MeshStandardMaterialParameters) =>
        patchMaterial(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, ...parameters }), fade)
      const landMap = landTexture(boundary, window.matchMedia('(pointer: coarse)').matches ? 1024 : 2048)
      return {
        flat: flatContext(),
        massing: massing(),
        rim: paint(ribbonGeometry([[...boundary, boundary[0]]], 5, Y.rim), solid(PAINT.rim)),
        material: faded({ vertexColors: true }),
        beyond: openLandGeometry(),
        beyondMaterial: patchMaterial(new THREE.MeshStandardMaterial({ roughness: 1 }), {
          key: 'open-land',
          fragmentPars: OPEN_LAND,
          color: 'diffuseColor.rgb = openLand(vPlace.xz);',
          output: /* glsl */ `
outgoingLight = mix(outgoingLight, skyAt(vec3(vPlace.x - cameraPosition.x, 0.0, vPlace.z - cameraPosition.z), 1.5), smoothstep(${MELT_M.toFixed(1)}, ${(HORIZON_M * 0.93).toFixed(1)}, length(vPlace.xz)));`,
        }),
        land: landGeometry(),
        landMap,
        landMaterial: faded({ map: landMap }),
      }
    }, [boundary]),
  )

  return (
    <group name="surroundings">
      <mesh name="open-land" geometry={resources.beyond} material={resources.beyondMaterial} renderOrder={900} dispose={null} />
      <mesh name="context-land" geometry={resources.land} material={resources.landMaterial} dispose={null} />
      <mesh name="context-ground" geometry={resources.flat} material={resources.material} dispose={null} />
      <mesh name="context-buildings" geometry={resources.massing} material={resources.material} dispose={null} />
      <mesh name="campus-rim" geometry={resources.rim} material={resources.material} dispose={null} />
    </group>
  )
}
