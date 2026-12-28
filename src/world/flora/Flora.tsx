/**
 * Trees, palms and bushes. Those near the viewer are grown plants with limbs and leaves that move in
 * the wind; all others are pictures of the same plants. The pictures of all plants are one draw call
 * that never changes, the grown ones another.
 */
import { useCallback, useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { Quality } from '../../contracts'
import type { CampusData, Structure } from '../../data/campus'
import { pastMap } from '../ground/country'
import { lend } from '../lend'
import { shadeState } from '../light/shade'
import { contactShade } from '../textures'
import { usePainted } from '../usePainted'
import { breeze } from '../wind'
import { FarPictures, farGeometry } from './distant'
import { floraMaterials, floraUniforms, packLook } from './floraShader'
import { footGeometry, footMaterial } from './footShade'
import { grow } from './grow'
import { leafTexture } from './leafPictures'
import { plantsOf, type Plant } from './plants'
import { crownOf, SHAPES, SPECIES } from './species'

const DETAIL = {
  /** texels of a far picture and of the leaves, most grown plants at once, and how far they reach at most */
  high: { view: 128, leaves: 1024, plants: 300, reachM: [34, 92] },
  low: { view: 88, leaves: 512, plants: 80, reachM: [24, 44] },
} as const
/** A picture takes over when the plant is about this many times as tall on the screen as in the picture. */
const STRETCH = 1.15
/** The set of grown plants is looked through again after the viewer has moved this far. */
const STEP_M = 3
/** Metres over which one fades into the other, for a plant that is told apart from its picture at full reach. */
const FADE_M = 5

const place = new THREE.Object3D()
const look = new THREE.Vector4()
const canvas = new THREE.Vector2()

/** The grown plants: a fixed number of seats, taken and left as the viewer moves. */
class Grove {
  readonly mesh: THREE.BatchedMesh
  private readonly shapes: number[]
  private readonly seats = new Map<Plant, number>()
  private readonly free: number[] = []

  constructor(grown: () => THREE.BufferGeometry[], material: THREE.Material, shade: THREE.Material, size: number) {
    const pack = () => {
      const geometries = grown()
      const sum = (read: (geometry: THREE.BufferGeometry) => number) => geometries.reduce((total, geometry) => total + read(geometry), 0)
      const mesh = new THREE.BatchedMesh(size, sum((g) => g.getAttribute('position').count), sum((g) => g.index?.count ?? 0), material)
      return { mesh, shapes: geometries.map((geometry) => mesh.addGeometry(geometry)) }
    }
    const { mesh, shapes } = pack()
    // A batch looks at its index in every picture, for the size of one number.
    lend(() => ({ plants: pack().mesh.geometry }), ['index'], { plants: mesh.geometry })
    this.mesh = mesh
    this.shapes = shapes
    this.mesh.name = 'plants-near'
    for (let seat = 0; seat < size; seat += 1) {
      this.free.push(this.mesh.addInstance(this.shapes[0]))
      this.mesh.setVisibleAt(seat, false)
      this.mesh.setColorAt(seat, look.set(0, 0, 0, 0))
    }
    this.mesh.castShadow = true
    this.mesh.receiveShadow = true
    this.mesh.frustumCulled = false
    this.mesh.customDepthMaterial = shade
  }

  /** Seats exactly these plants and tells whether anything changed. */
  seat(plants: Set<Plant>): boolean {
    let changed = false
    for (const [plant, seat] of this.seats) {
      if (plants.has(plant)) continue
      this.mesh.setVisibleAt(seat, false)
      this.seats.delete(plant)
      this.free.push(seat)
      changed = true
    }
    for (const plant of plants) {
      if (this.seats.has(plant)) continue
      const seat = this.free.pop()
      if (seat === undefined) break
      this.seats.set(plant, seat)
      place.position.set(plant.x, plant.base, plant.z)
      place.rotation.set(0, plant.yaw, 0)
      place.scale.set(plant.sx, plant.sy, plant.sx)
      place.updateMatrix()
      this.mesh.setGeometryIdAt(seat, this.shapes[plant.shape])
      this.mesh.setMatrixAt(seat, place.matrix)
      this.mesh.setColorAt(seat, look.set(plant.color.r, plant.color.g, plant.color.b, packLook(plant.shape, plant.bloom)))
      this.mesh.setVisibleAt(seat, true)
      changed = true
    }
    this.mesh.visible = this.seats.size > 0
    return changed
  }

  get count() {
    return this.seats.size
  }
}

const growAll = (fine: boolean) => SHAPES.map(({ name, variant }, index) => grow(SPECIES[name], variant, fine, index + 1).geometry())

function build(gl: THREE.WebGLRenderer, plants: Plant[], quality: Quality) {
  const fine = quality === 'high'
  const { view, leaves, plants: most } = DETAIL[quality]
  const leafMap = leafTexture(gl, leaves, fine ? 8 : 4)
  floraUniforms.leaves.value = leafMap
  // Grown once at the start, for the pictures and, on computers, for the grove.
  let ready: THREE.BufferGeometry[] | null = growAll(true)
  ready.forEach((geometry, index) => {
    const at = geometry.getAttribute('position')
    let wide = 0
    for (let point = 0; point < at.count; point += 1) wide = Math.max(wide, Math.hypot(at.getX(point), at.getZ(point)))
    const tall = geometry.boundingBox?.max.y ?? 1
    // Small plants are small on the screen sooner.
    const { y, rx, ry } = crownOf(SPECIES[SHAPES[index].name])
    floraUniforms.shapeSize.value[index].set(wide, tall, rx, Math.min(1, Math.max(0.42, tall / 6.5)))
    floraUniforms.shapeCrown.value[index].set(y, ry)
  })
  const pictures = new FarPictures(view)
  const materials = floraMaterials(fine)
  const grove = new Grove(() => (fine && ready) || growAll(fine), materials.near, materials.nearShade, most)
  const flat = lend(() => {
    // Phones do without the trees at the edge of the map.
    const seen = plants.filter(({ small, x, z }) => !small && (fine || pastMap(x, z) < -190))
    return { far: farGeometry(seen), foot: footGeometry(seen) }
  })
  const far = new THREE.Mesh(flat.far, materials.far)
  far.name = 'plants-far'
  far.castShadow = true
  far.receiveShadow = true
  far.frustumCulled = false
  far.customDepthMaterial = materials.farShade
  const soft = footMaterial(contactShade())
  const foot = new THREE.Mesh(flat.foot, soft)
  foot.name = 'plants-foot'
  foot.frustumCulled = false
  return {
    grove,
    far,
    foot,
    paint(renderer: THREE.WebGLRenderer) {
      pictures.paint(renderer, ready ?? growAll(true))
      ready = null
    },
    dispose() {
      for (const part of [leafMap, pictures, grove.mesh, far.geometry, foot.geometry, soft, soft.map, ...Object.values(materials)]) part?.dispose()
    },
  }
}

export function Flora({ campus, buildings, quality }: { campus: CampusData; buildings: Structure[]; quality: Quality }) {
  const gl = useThree((state) => state.gl)
  const plants = useMemo(() => plantsOf(campus, buildings), [campus, buildings])
  const flora = useMemo(() => build(gl, plants, quality), [gl, plants, quality])
  useEffect(() => () => flora.dispose(), [flora])

  usePainted(
    useCallback(
      (renderer: THREE.WebGLRenderer) => {
        flora.paint(renderer)
        shadeState.stale = shadeState.campus = true
      },
      [flora],
    ),
  )

  const last = useRef<{ flora: unknown; at: THREE.Vector3; reach: number } | null>(null)
  useFrame(({ camera }) => {
    const at = camera.position
    floraUniforms.viewerAt.value.copy(at)
    // How tall a plant of eight metres stands on the screen decides from where on a picture will do.
    const { view, reachM, plants: most } = DETAIL[quality]
    const tall = gl.getDrawingBufferSize(canvas).y / (2 * Math.tan(((camera as THREE.PerspectiveCamera).fov * Math.PI) / 360))
    const wanted = Math.min(reachM[1], Math.max(reachM[0], (tall * 8) / (view * STRETCH)))
    const seen = last.current
    if (seen && seen.flora === flora && seen.at.distanceTo(at) < STEP_M && Math.abs(seen.reach - wanted) < 1) return
    last.current = { flora, at: at.clone(), reach: wanted }

    const { shapeSize, floraReach } = floraUniforms
    const found: { plant: Plant; far: number }[] = []
    for (const plant of plants) {
      const dx = plant.x - at.x
      if (Math.abs(dx) > wanted + 9) continue
      const dz = plant.z - at.z
      if (Math.abs(dz) > wanted + 9) continue
      const size = shapeSize.value[plant.shape]
      const up = plant.base + size.y * plant.sy * 0.5 - at.y
      const far = Math.max(0, Math.sqrt(dx * dx + up * up + dz * dz) - STEP_M - 0.5) / size.w
      if (far < wanted) found.push({ plant, far })
    }
    // Where too many stand close together the pictures start sooner.
    let reach = wanted
    if (found.length > most) {
      found.sort((a, b) => a.far - b.far)
      reach = found[most].far
      found.length = most
    }
    floraReach.value.set(Math.max(0, reach - FADE_M), reach)
    if (flora.grove.seat(new Set(found.map(({ plant }) => plant)))) shadeState.stale = true
    breeze.near = found.length > 0
  })

  return (
    <group name="plants">
      <primitive object={flora.grove.mesh} dispose={null} />
      <primitive object={flora.far} dispose={null} />
      <primitive object={flora.foot} dispose={null} />
    </group>
  )
}
