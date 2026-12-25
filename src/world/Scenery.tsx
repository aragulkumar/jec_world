/** Trees, shrubs, lamps, gates, wetland and forecourt paving. All placement is estimated. */
import { useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Lighting, Quality } from '../contracts'
import type { BuildingView, CampusData, Vec2 } from '../data/campus'
import { siteDetails } from '../data/siteDetails'
import { appearance } from '../data/appearance'
import { clearForCamera } from './canopy'
import { entranceFrame, wallPoint } from './facade'
import { campusTrees, outsideTrees, type Tree } from './foliage'
import { flatGeometry } from './geometry'
import { Instances } from './Instances'
import { useDisposable, type InstanceSetup } from './resources'

const BROADLEAF_GREENS = ['#3f6b2e', '#4f7c33', '#5f8a37', '#365f2c', '#6d9140', '#45732f', '#7c8f3c', '#2f5529']
const green = (tint: number) => BROADLEAF_GREENS[Math.floor(tint * BROADLEAF_GREENS.length) % BROADLEAF_GREENS.length]

/** A lumpy ten-sided crown: round from above at a third of the triangles of an icosahedron. */
function crownGeometry(): THREE.BufferGeometry {
  const ring = [1, 0.82, 1.08, 0.86, 0.98].map((radius, index) => {
    const angle = (index / 5) * Math.PI * 2
    return [Math.cos(angle) * radius, (index % 2) * 0.16 - 0.1, Math.sin(angle) * radius]
  })
  const positions = ring.flatMap((point, index) => {
    const next = ring[(index + 1) % 5]
    return [0, 0.95, 0, ...next, ...point, 0, -0.7, 0, ...point, ...next]
  })
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.computeVertexNormals()
  return geometry
}
const LAMP_HEIGHT_M = 5

function palmCrownGeometry(): THREE.BufferGeometry {
  const positions: number[] = []
  const fronds = 7
  for (let index = 0; index < fronds; index += 1) {
    const angle = (index / fronds) * Math.PI * 2
    const [c, s] = [Math.cos(angle), Math.sin(angle)]
    const left = [c * 1.5 - s * 0.65, 0.55, s * 1.5 + c * 0.65]
    const right = [c * 1.5 + s * 0.65, 0.55, s * 1.5 - c * 0.65]
    const tip = [c * 3.4, -0.7, s * 3.4]
    positions.push(0, 0, 0, ...left, ...right, ...left, ...tip, ...right)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.computeVertexNormals()
  return geometry
}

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

function Vegetation({ campus, buildings, quality }: { campus: CampusData; buildings: BuildingView[]; quality: Quality }) {
  const resources = useDisposable(
    useMemo(() => {
      const trunk = new THREE.CylinderGeometry(0.2, 0.3, 1, 5, 1, true).translate(0, 0.5, 0)
      const palmTrunk = new THREE.CylinderGeometry(0.16, 0.28, 1, 5, 1, true).translate(0, 0.5, 0)
      return {
        trunk,
        palmTrunk,
        canopy: new THREE.IcosahedronGeometry(1, 0),
        crown: crownGeometry(),
        palmCrown: palmCrownGeometry(),
        shrub: new THREE.IcosahedronGeometry(1, 0),
        bark: clearForCamera(new THREE.MeshStandardMaterial({ color: '#7a5f45', roughness: 1 })),
        leaf: clearForCamera(new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true })),
        frond: clearForCamera(new THREE.MeshStandardMaterial({ color: '#557f34', roughness: 1, side: THREE.DoubleSide })),
      }
    }, []),
  )

  const items = useMemo(() => {
    const broadleaf = siteDetails.trees.filter((tree) => tree.kind === 'broadleaf')
    const palms = siteDetails.trees.filter((tree) => tree.kind === 'palm')
    return {
      trunks: broadleaf.map((tree): InstanceSetup => ({
        position: [tree.x, 0, tree.z],
        scale: [tree.scale, 3 * tree.scale, tree.scale],
      })),
      canopies: broadleaf.map((tree, index): InstanceSetup => ({
        position: [tree.x, 4.1 * tree.scale, tree.z],
        yaw: index * 2.4,
        scale: [2.5 * tree.scale, 2.1 * tree.scale, 2.5 * tree.scale],
        color: green((index * 0.618) % 1),
      })),
      palmTrunks: palms.map((tree): InstanceSetup => ({
        position: [tree.x, 0, tree.z],
        scale: [tree.scale, 6.5 * tree.scale, tree.scale],
      })),
      palmCrowns: palms.map((tree, index): InstanceSetup => ({
        position: [tree.x, 6.5 * tree.scale, tree.z],
        yaw: index * 1.7,
        scale: [tree.scale, tree.scale, tree.scale],
      })),
      shrubs: siteDetails.shrubs.map((shrub, index): InstanceSetup => ({
        position: [shrub.x, 0.45 * shrub.scale, shrub.z],
        yaw: index,
        scale: [0.9 * shrub.scale, 0.65 * shrub.scale, 0.9 * shrub.scale],
        color: green((index * 0.382) % 1),
      })),
    }
  }, [])
  const shrubs = useMemo(
    () => (quality === 'high' ? items.shrubs : items.shrubs.filter((_, index) => index % 2 === 0)),
    [items, quality],
  )
  const castShadow = quality === 'high'

  // Fill planting and the woods outside: one crown per tree, with trunks only where one can walk.
  const fill = useMemo(() => {
    const crown = (tree: Tree): InstanceSetup => ({
      position: [tree.x, 3.3 * tree.scale, tree.z],
      yaw: tree.tint * 40,
      scale: [3.3 * tree.scale, 2.5 * tree.scale, 3.3 * tree.scale],
      color: green(tree.tint),
    })
    const inside = campusTrees(campus, buildings)
    return {
      inside: inside.map(crown),
      trunks: inside.map((tree): InstanceSetup => ({
        position: [tree.x, 0, tree.z],
        scale: [tree.scale, 2.4 * tree.scale, tree.scale],
      })),
      outside: outsideTrees(campus.boundary).map(crown),
    }
  }, [campus, buildings])
  // Phones keep every campus tree (they are solid) and thin only the woods outside.
  const outside = useMemo(
    () => (quality === 'high' ? fill.outside : fill.outside.filter((_, index) => index % 2 === 0)),
    [fill, quality],
  )

  return (
    <group name="vegetation">
      <Instances name="tree-trunks" items={items.trunks} geometry={resources.trunk} material={resources.bark} />
      <Instances name="tree-canopies" items={items.canopies} geometry={resources.canopy} material={resources.leaf} castShadow={castShadow} />
      <Instances name="palm-trunks" items={items.palmTrunks} geometry={resources.palmTrunk} material={resources.bark} />
      <Instances name="palm-crowns" items={items.palmCrowns} geometry={resources.palmCrown} material={resources.frond} castShadow={castShadow} />
      <Instances name="fill-crowns" items={fill.inside} geometry={resources.crown} material={resources.leaf} castShadow={castShadow} />
      <Instances name="fill-trunks" items={fill.trunks} geometry={resources.palmTrunk} material={resources.bark} />
      <Instances name="woods" items={outside} geometry={resources.crown} material={resources.leaf} />
      <Instances name="shrubs" items={shrubs} geometry={resources.shrub} material={resources.leaf} />
    </group>
  )
}

/** Lamps glow with sprites and ground pools after dark; there are no per-lamp lights. */
function Lamps({ lighting }: { lighting: Lighting }) {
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
      pools: siteDetails.lamps.map((lamp): InstanceSetup => ({ position: [lamp.x, 0.34, lamp.z] })),
    }),
    [],
  )
  const glowing = lighting !== 'day'
  resources.lens.emissive.set(glowing ? '#ffcf7a' : '#000000')
  resources.halo.opacity = lighting === 'night' ? 1 : 0.55
  resources.light.opacity = lighting === 'night' ? 0.55 : 0.25

  return (
    <group name="lamps">
      <Instances name="lamp-posts" items={items.posts} geometry={resources.post} material={resources.metal} />
      <Instances name="lamp-heads" items={items.posts} geometry={resources.head} material={resources.lens} />
      {glowing && items.pools.length > 0 && (
        <>
          <Instances name="lamp-pools" items={items.pools} geometry={resources.pool} material={resources.light} />
          <points name="lamp-halos" geometry={resources.points} material={resources.halo} dispose={null} />
        </>
      )}
    </group>
  )
}

/** Gate pillars and beam, turned to straddle the nearest mapped road. */
function Gates({ campus }: { campus: CampusData }) {
  const resources = useDisposable(
    useMemo(() => {
      const parts = [
        new THREE.BoxGeometry(1.4, 6, 1.4).translate(-4.2, 3, 0),
        new THREE.BoxGeometry(1.4, 6, 1.4).translate(4.2, 3, 0),
        new THREE.BoxGeometry(9.8, 1.1, 0.8).translate(0, 6.3, 0),
      ]
      const gate = mergeGeometries(parts) as THREE.BufferGeometry
      for (const part of parts) part.dispose()
      return { gate, paint: new THREE.MeshStandardMaterial({ color: '#e6dcc0', roughness: 0.9 }) }
    }, []),
  )
  const items = useMemo(
    () =>
      siteDetails.gates.map((gate): InstanceSetup => {
        let nearest = Infinity
        let yaw = 0
        for (const road of campus.roads) {
          for (let index = 1; index < road.points.length; index += 1) {
            const [ax, az] = road.points[index - 1]
            const [bx, bz] = road.points[index]
            const length = Math.hypot(bx - ax, bz - az) || 1
            const t = THREE.MathUtils.clamp(((gate.x - ax) * (bx - ax) + (gate.z - az) * (bz - az)) / length ** 2, 0, 1)
            const distance = Math.hypot(ax + (bx - ax) * t - gate.x, az + (bz - az) * t - gate.z)
            if (distance < nearest) {
              nearest = distance
              // The beam (local X) lies across the road direction.
              yaw = Math.atan2(bx - ax, bz - az)
            }
          }
        }
        return { position: [gate.x, 0, gate.z], yaw }
      }),
    [campus.roads],
  )
  return <Instances name="gates" items={items} geometry={resources.gate} material={resources.paint} castShadow />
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
      <Lamps lighting={lighting} />
      <Gates campus={campus} />
    </>
  )
}
