/** Planting, streets, lamps, wetland and forecourt paving. All placement is estimated. */
import { useMemo } from 'react'
import * as THREE from 'three'
import type { Lighting, Quality } from '../contracts'
import type { Structure, CampusData, Vec2 } from '../data/campus'
import { siteDetails } from '../data/siteDetails'
import { appearance } from '../data/appearance'
import { COLORS } from './config'
import { entranceFrame, wallPoint } from './facade'
import { flatGeometry } from './geometry'
import { Instances } from './Instances'
import { onLandmark } from './landmarks/keepout'
import { isPlazaLamp } from './landmarks/plaza'
import { LAMP_HEIGHT_M } from './light/lamps'
import { patchMaterial } from './materials/patch'
import { surfaceMaterial } from './materials/surfaceShader'
import { useDisposable, type InstanceSetup } from './resources'
import { lampHeadGeometry, lampPostGeometry } from './streetGeometry'
import { Streets } from './Streets'
import { Vegetation } from './Vegetation'

function glowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const context = canvas.getContext('2d') as CanvasRenderingContext2D
  const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32)
  gradient.addColorStop(0, 'rgba(255,230,170,1)')
  gradient.addColorStop(0.3, 'rgba(255,200,110,0.45)')
  gradient.addColorStop(1, 'rgba(255,180,80,0)')
  context.fillStyle = gradient
  context.fillRect(0, 0, 64, 64)
  return new THREE.CanvasTexture(canvas)
}

/** The posts and heads of the street lamps, and their glow in the haze after dark. What they light up is worked out in light/lamps.ts. */
function Lamps({ campus, lighting, quality }: { campus: CampusData; lighting: Lighting; quality: Quality }) {
  const resources = useDisposable(
    useMemo(() => {
      const map = glowTexture()
      const points = new THREE.BufferGeometry()
      points.setAttribute(
        'position',
        new THREE.Float32BufferAttribute(
          siteDetails.lamps.flatMap((lamp) => [lamp.x, LAMP_HEIGHT_M, lamp.z]),
          3,
        ),
      )
      return {
        map,
        points,
        post: lampPostGeometry(LAMP_HEIGHT_M, quality === 'high'),
        head: lampHeadGeometry(LAMP_HEIGHT_M, quality === 'high'),
        metal: surfaceMaterial({ vertexColors: true }, { panel: true }),
        lens: surfaceMaterial({ vertexColors: true, emissive: '#ffcf7a', emissiveIntensity: 3 }, { panel: true, glows: true }),
        halo: patchMaterial(
          new THREE.PointsMaterial({ map, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, size: 5, sizeAttenuation: true }),
        ),
      }
    }, [quality]),
  )
  const items = useMemo(
    () => ({
      posts: siteDetails.lamps.map((lamp): InstanceSetup => ({ position: [lamp.x, 0, lamp.z] })),
      // Beside the plaza the landmarks draw two-arm heads instead.
      heads: siteDetails.lamps.filter((lamp) => !isPlazaLamp(campus, lamp)).map((lamp): InstanceSetup => ({ position: [lamp.x, 0, lamp.z] })),
    }),
    [campus],
  )
  const glowing = lighting === 'dusk' || lighting === 'night'
  resources.halo.opacity = lighting === 'night' ? 0.5 : 0.3

  return (
    <group name="lamps">
      <Instances name="lamp-posts" items={items.posts} geometry={resources.post} material={resources.metal} castShadow />
      <Instances name="lamp-heads" items={items.heads} geometry={resources.head} material={resources.lens} castShadow />
      {glowing && <points name="lamp-halos" geometry={resources.points} material={resources.halo} dispose={null} />}
    </group>
  )
}

function insideRing([x, z]: Vec2, ring: Vec2[]): boolean {
  let inside = false
  for (let index = 0, previous = ring.length - 1; index < ring.length; previous = index, index += 1) {
    const [ax, az] = ring[index]
    const [bx, bz] = ring[previous]
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside
  }
  return inside
}

/** Plain pale concrete in front of the photographed main block (k_023.4). */
function Forecourt({ campus, buildings }: { campus: CampusData; buildings: Structure[] }) {
  const resources = useDisposable(
    useMemo(() => {
      const positions: number[] = []
      for (const building of buildings) {
        if (appearance.buildings[building.id]?.style !== 'university') continue
        const entrance = entranceFrame(building)
        if (!entrance) continue
        const size = 2.6
        for (let row = 0; row < 15; row += 1) {
          for (let column = -9; column < 9; column += 1) {
            const corners = [
              [0, 0],
              [1, 0],
              [1, 1],
              [0, 1],
            ].map(([du, dd]) => wallPoint(entrance.edge, entrance.u + (column + du) * size, 7 + (row + dd) * size))
            const clear = corners.every(
              (corner) =>
                insideRing(corner, campus.boundary) &&
                !onLandmark(corner[0], corner[1], 0) &&
                !buildings.some((other) => other.geometry.polygons.some((polygon) => insideRing(corner, polygon[0]) && other !== building)),
            )
            if (!clear) continue
            // Wind each tile so its front face points up whichever way the wall runs.
            const [a, b, , d] = corners
            const up = (b[1] - a[1]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[1] - a[1]) > 0
            for (const index of up ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) {
              positions.push(corners[index][0], 0.18, corners[index][1])
            }
          }
        }
      }
      const geometry = new THREE.BufferGeometry()
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
      geometry.setAttribute('normal', new THREE.Float32BufferAttribute(positions.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
      return {
        geometry,
        material: patchMaterial(new THREE.MeshStandardMaterial({ color: COLORS.concrete, roughness: 1 })),
      }
    }, [buildings, campus.boundary]),
  )
  return <mesh name="forecourt" geometry={resources.geometry} material={resources.material} receiveShadow dispose={null} />
}

function Wetlands() {
  const resources = useDisposable(
    useMemo(
      () => [
        ...siteDetails.wetlands.map((wetland) => flatGeometry(wetland.polygons, 0.12)),
        // Offset in depth too: phones view it from kilometres away, where small gaps flicker.
        patchMaterial(
          new THREE.MeshStandardMaterial({
            // Still, murky water: what is seen in it is mostly the sky.
            color: '#3a463a',
            roughness: 0.16,
            polygonOffset: true,
            polygonOffsetFactor: -2,
            polygonOffsetUnits: -8,
          }),
        ),
      ],
      [],
    ),
  )
  const material = resources[resources.length - 1] as THREE.Material
  return (
    <group name="wetlands">
      {(resources.slice(0, -1) as THREE.BufferGeometry[]).map((geometry, index) => (
        <mesh key={index} geometry={geometry} material={material} receiveShadow dispose={null} />
      ))}
    </group>
  )
}

interface SceneryProps {
  campus: CampusData
  buildings: Structure[]
  lighting: Lighting
  quality: Quality
}

export function Scenery({ campus, buildings, lighting, quality }: SceneryProps) {
  return (
    <>
      <Wetlands />
      <Forecourt campus={campus} buildings={buildings} />
      <Vegetation campus={campus} buildings={buildings} quality={quality} />
      <Streets campus={campus} buildings={buildings} quality={quality} />
      <Lamps campus={campus} lighting={lighting} quality={quality} />
    </>
  )
}
