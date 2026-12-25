/** Planting, streets, lamps, wetland and forecourt paving. All placement is estimated. */
import { useMemo } from 'react'
import * as THREE from 'three'
import type { Lighting, Quality } from '../contracts'
import type { BuildingView, CampusData, Vec2 } from '../data/campus'
import { siteDetails } from '../data/siteDetails'
import { appearance } from '../data/appearance'
import { entranceFrame, wallPoint } from './facade'
import { flatGeometry } from './geometry'
import { Instances } from './Instances'
import { onLandmark } from './landmarks/keepout'
import { isPlazaLamp } from './landmarks/plaza'
import { useDisposable, type InstanceSetup } from './resources'
import { Streets } from './Streets'
import { Vegetation } from './Vegetation'

const LAMP_HEIGHT_M = 5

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

/** Lamps glow with sprites and ground pools after dark; there are no per-lamp lights. */
function Lamps({ campus, lighting }: { campus: CampusData; lighting: Lighting }) {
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
      const additive = { map, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }
      return {
        map,
        points,
        post: new THREE.CylinderGeometry(0.09, 0.13, LAMP_HEIGHT_M, 5, 1, true).translate(0, LAMP_HEIGHT_M / 2, 0),
        head: new THREE.BoxGeometry(0.55, 0.35, 0.55).translate(0, LAMP_HEIGHT_M, 0),
        pool: new THREE.PlaneGeometry(15, 15).rotateX(-Math.PI / 2),
        metal: new THREE.MeshStandardMaterial({ color: '#3d4a4f', roughness: 0.7 }),
        lens: new THREE.MeshStandardMaterial({ color: '#e8e4d4', roughness: 0.6 }),
        halo: new THREE.PointsMaterial({ ...additive, size: 9, sizeAttenuation: true }),
        light: new THREE.MeshBasicMaterial({ ...additive, opacity: 0.55 }),
      }
    }, []),
  )
  const items = useMemo(
    () => ({
      posts: siteDetails.lamps.map((lamp): InstanceSetup => ({ position: [lamp.x, 0, lamp.z] })),
      // Beside the plaza the landmarks draw two-arm heads instead.
      heads: siteDetails.lamps.filter((lamp) => !isPlazaLamp(campus, lamp)).map((lamp): InstanceSetup => ({ position: [lamp.x, 0, lamp.z] })),
      pools: siteDetails.lamps.map((lamp): InstanceSetup => ({ position: [lamp.x, 0.34, lamp.z] })),
    }),
    [campus],
  )
  const glowing = lighting !== 'day'
  resources.lens.emissive.set(glowing ? '#ffcf7a' : '#000000')
  resources.halo.opacity = lighting === 'night' ? 1 : 0.55
  resources.light.opacity = lighting === 'night' ? 0.55 : 0.25

  return (
    <group name="lamps">
      <Instances name="lamp-posts" items={items.posts} geometry={resources.post} material={resources.metal} />
      <Instances name="lamp-heads" items={items.heads} geometry={resources.head} material={resources.lens} />
      {glowing && items.pools.length > 0 && (
        <>
          <Instances name="lamp-pools" items={items.pools} geometry={resources.pool} material={resources.light} />
          <points name="lamp-halos" geometry={resources.points} material={resources.halo} dispose={null} />
        </>
      )}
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

/** Chequered forecourt lawn in front of the photographed main block. */
function Forecourt({ campus, buildings }: { campus: CampusData; buildings: BuildingView[] }) {
  const resources = useDisposable(
    useMemo(() => {
      const positions: number[] = []
      const colors: number[] = []
      const color = new THREE.Color()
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
            color.set((row + column) % 2 === 0 ? '#e2d3a8' : '#7fa453')
            // Wind each tile so its front face points up whichever way the wall runs.
            const [a, b, , d] = corners
            const up = (b[1] - a[1]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[1] - a[1]) > 0
            for (const index of up ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) {
              positions.push(corners[index][0], 0.18, corners[index][1])
              colors.push(color.r, color.g, color.b)
            }
          }
        }
      }
      const geometry = new THREE.BufferGeometry()
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
      geometry.setAttribute('normal', new THREE.Float32BufferAttribute(positions.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
      return {
        geometry,
        material: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }),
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
        new THREE.MeshStandardMaterial({
          color: '#6d9187',
          roughness: 0.55,
          metalness: 0.05,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -8,
        }),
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
  buildings: BuildingView[]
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
      <Lamps campus={campus} lighting={lighting} />
    </>
  )
}
