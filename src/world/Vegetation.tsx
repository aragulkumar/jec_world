/**
 * Trees, bushes and grass. Every plant has a cheap distant form; those around the focus (the walking
 * student, or a close orbit view) are swapped for detailed ones. All placement is estimated.
 */
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { Quality } from '../contracts'
import type { Structure, CampusData, Vec2 } from '../data/campus'
import { siteDetails } from '../data/siteDetails'
import { canopyView, clearForCamera } from './canopy'
import { runtimeState } from './debug'
import { focusView } from './focus'
import { campusTrees, noise, outsideTrees } from './foliage'
import { openGround, roadClearance, roadFurniture, segmentDistance } from './furniture'
import { useDisposable } from './resources'
import { barkTexture, contactShade, leafClump } from './textures'
import { bloomGeometry, farFrondGeometry, frondGeometry, leafCrownGeometry, trunkGeometry, tuftGeometry } from './treeGeometry'

const GREENS = ['#57892f', '#6a9c36', '#7daa3e', '#4a7d33', '#8fb248', '#619632', '#9bac42', '#437032']
const BLOOMS = ['#e0307a', '#c92a9b', '#ef5da0', '#f2f0ea', '#f08a24', '#d6224a']
const pick = <T,>(list: T[], value: number) => list[Math.floor(value * list.length) % list.length]

/** How far the camera may be from its target and still count as a close view. */
const CLOSE_ORBIT_M = 210
/** The focus moves this far before the near set is rebuilt. */
const REFRESH_M = 6
/**
 * On phones a tree far from the focus can still be close to the camera. Up to this many of the
 * nearest ones in view, within this range of the camera, keep a round crown and a trunk.
 */
const ROUND = { trees: 380, range: 170, refreshM: 15, turn: 0.9 }

const DETAIL = {
  high: { radius: 85, midRange: Infinity, trees: 220, trunkRange: Infinity, cards: 40, fronds: 12, tufts: 26, blooms: 34 },
  low: { radius: 46, midRange: 120, trees: 46, trunkRange: 130, cards: 22, fronds: 9, tufts: 17, blooms: 16 },
}

interface Plant {
  x: number
  z: number
  /** crown centre height and radii */
  y: number
  rx: number
  ry: number
  yaw: number
  girth: number
  color: THREE.Color
  bloom: THREE.Color | null
}

interface Plants {
  broad: Plant[]
  palms: Plant[]
  woods: Plant[]
  bushes: Plant[]
}

/** Outside trees this near the wall are drawn like campus trees, with trunks and round crowns. */
const BESIDE_M = 60

const WOODS_M = 180

function within(boundary: Vec2[], x: number, z: number, reach: number): boolean {
  return boundary.some((a, i) => segmentDistance(x, z, a, boundary[(i + 1) % boundary.length]) < reach)
}

function plantList(campus: CampusData, buildings: Structure[], thin: boolean): Plants {
  const color = (hex: string) => new THREE.Color(hex)
  const site = siteDetails.trees
  const broad: Plant[] = [
    ...site
      .filter((tree) => tree.kind === 'broadleaf')
      .map((tree, index): Plant => ({
        x: tree.x,
        z: tree.z,
        y: 4.1 * tree.scale,
        rx: 2.5 * tree.scale,
        ry: 2.1 * tree.scale,
        yaw: index * 2.4,
        girth: tree.scale,
        color: color(pick(GREENS, (index * 0.618) % 1)),
        bloom: index % 11 === 3 ? color(pick(['#e8632a', '#f2b21f', '#d9447c'], (index * 0.37) % 1)) : null,
      })),
    ...campusTrees(campus, buildings).map((tree): Plant => {
      // Three habits: round, tall and spreading.
      const habit = Math.floor(noise(tree.x, tree.z, 61) * 3)
      const [wide, tall] = [[1, 1], [0.82, 1.3], [1.15, 0.85]][habit]
      return {
        x: tree.x,
        z: tree.z,
        y: 3.6 * tree.scale * (habit === 1 ? 1.12 : 1),
        rx: 3.3 * tree.scale * wide,
        ry: 2.4 * tree.scale * tall,
        yaw: tree.tint * 40,
        girth: tree.scale,
        color: color(pick(GREENS, tree.tint)),
        bloom: noise(tree.x, tree.z, 62) < 0.06 ? color(pick(['#e8632a', '#f2b21f', '#d9447c'], tree.tint)) : null,
      }
    }),
  ]
  const palms = site
    .filter((tree) => tree.kind === 'palm')
    .map((tree, index): Plant => ({
      x: tree.x,
      z: tree.z,
      y: 6.5 * tree.scale,
      rx: tree.scale,
      ry: tree.scale,
      yaw: index * 1.7,
      girth: tree.scale * 0.7,
      color: color(pick(['#5f9436', '#74a03c', '#4f8432'], (index * 0.618) % 1)),
      bloom: null,
    }))
  const outside = outsideTrees(campus.boundary)
  const near = new Set(outside.filter((tree) => within(campus.boundary, tree.x, tree.z, BESIDE_M)))
  // Phones draw every second one, and leave out the woods far from the wall.
  const edge = [...near].filter((_, index) => !thin || index % 2 === 0)
  broad.push(
    ...edge.map((tree): Plant => ({
      x: tree.x,
      z: tree.z,
      y: 3.4 * tree.scale,
      rx: 2.9 * tree.scale,
      ry: 2.3 * tree.scale,
      yaw: tree.tint * 40,
      girth: tree.scale,
      color: color(pick(GREENS, tree.tint)),
      bloom: null,
    })),
  )
  const woods = outside.filter((tree) => !near.has(tree) && (!thin || within(campus.boundary, tree.x, tree.z, WOODS_M))).map((tree): Plant => ({
    x: tree.x,
    z: tree.z,
    y: 3.3 * tree.scale,
    rx: 3.3 * tree.scale,
    ry: 2.5 * tree.scale,
    yaw: tree.tint * 40,
    girth: tree.scale,
    color: color(pick(GREENS, tree.tint)),
    bloom: null,
  }))
  const bush = (x: number, z: number, scale: number, tint: number, flower: number | null): Plant => ({
    x,
    z,
    y: 0.42 * scale,
    rx: 0.95 * scale,
    ry: 0.75 * scale,
    yaw: tint * 30 + x,
    girth: 0,
    color: color(pick(GREENS, tint)),
    bloom: flower === null ? null : color(pick(BLOOMS, flower)),
  })
  const bushes = [
    ...siteDetails.shrubs.map((shrub, index) =>
      bush(shrub.x, shrub.z, shrub.scale, (index * 0.382) % 1, index % 3 === 0 ? (index * 0.21) % 1 : null),
    ),
    ...roadFurniture(campus, buildings).bushes.map((item) =>
      bush(item.x, item.z, item.scale, noise(item.x, item.z, 63), item.tint),
    ),
  ]
  return { broad, palms, woods, bushes }
}

const dummy = new THREE.Object3D()

/** An instanced mesh with room for `capacity` copies whose set changes as the focus moves. */
function pool(name: string, geometry: THREE.BufferGeometry, material: THREE.Material, capacity: number, castShadow: boolean) {
  const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, capacity))
  mesh.name = name
  mesh.castShadow = castShadow
  mesh.receiveShadow = false
  mesh.frustumCulled = false
  mesh.count = 0
  return mesh
}

function add(
  mesh: THREE.InstancedMesh,
  x: number,
  y: number,
  z: number,
  yaw: number,
  sx: number,
  sy: number,
  sz: number,
  color?: THREE.Color,
) {
  if (mesh.count >= mesh.instanceMatrix.count) return
  dummy.position.set(x, y, z)
  dummy.rotation.set(0, yaw, 0)
  dummy.scale.set(sx, sy, sz)
  dummy.updateMatrix()
  mesh.setMatrixAt(mesh.count, dummy.matrix)
  if (color) mesh.setColorAt(mesh.count, color)
  mesh.count += 1
}

/** Crossed cards are lit like a solid mass from both sides. */
function solidLit(material: THREE.MeshStandardMaterial) {
  const hide = clearForCamera(material)
  const before = hide.onBeforeCompile
  hide.onBeforeCompile = (shader, renderer) => {
    before.call(hide, shader, renderer)
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\nnormal = normalize(vNormal);',
    )
  }
  hide.customProgramCacheKey = () => 'canopy-leaves'
  return hide
}

export function Vegetation({ campus, buildings, quality }: { campus: CampusData; buildings: Structure[]; quality: Quality }) {
  const invalidate = useThree((state) => state.invalidate)
  const camera = useThree((state) => state.camera)
  const gl = useThree((state) => state.gl)
  const scene = useThree((state) => state.scene)
  const high = quality === 'high'
  const detail = DETAIL[quality]
  const plants = useMemo(() => plantList(campus, buildings, !high), [campus, buildings, high])

  const resources = useDisposable(
    useMemo(() => {
      const leaf = leafClump()
      const bark = barkTexture()
      const shadeMap = contactShade()
      const stem = (sides: number) => new THREE.CylinderGeometry(0.2, 0.32, 1, sides, 1, true).translate(0, 0.5, 0)
      const palmCrown = high ? frondGeometry(8) : farFrondGeometry(7)
      return {
        leaf,
        barkMap: bark,
        shadeMap,
        farTrunk: stem(high ? 5 : 3),
        farCrown: rounded(new THREE.IcosahedronGeometry(1, 0)),
        lowCrown: rounded(farCrownGeometry(high ? 5 : 4)),
        // Phones draw distant bushes, a few pixels across, in the simplest form.
        dotCrown: rounded(farCrownGeometry(high ? 5 : 3)),
        farPalm: palmCrown,
        nearTrunk: trunkGeometry(),
        nearPalmTrunk: stem(8),
        nearCrown: leafCrownGeometry(detail.cards),
        nearPalm: frondGeometry(detail.fronds),
        bush: high ? leafCrownGeometry(16) : leafCrownGeometry(7, new THREE.OctahedronGeometry(0.4, 0)),
        bloom: bloomGeometry(detail.blooms),
        tuft: tuftGeometry(),
        shade: new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
        bark: clearForCamera(new THREE.MeshStandardMaterial({ map: bark, roughness: 1 }), 3),
        foliage: clearForCamera(new THREE.MeshStandardMaterial({ roughness: 1 })),
        leaves: solidLit(
          new THREE.MeshStandardMaterial({ map: leaf, alphaTest: 0.45, roughness: 1, side: THREE.DoubleSide }),
        ),
        fronds: clearForCamera(new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide })),
        petals: clearForCamera(new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide })),
        grass: new THREE.MeshStandardMaterial({ color: '#9dbb55', roughness: 1, side: THREE.DoubleSide }),
        blob: new THREE.MeshBasicMaterial({ map: shadeMap, transparent: true, depthWrite: false, opacity: 0.7 }),
      }
    }, [detail, high]),
  )

  const meshes = useMemo(() => {
    const r = resources
    const { broad, palms, woods, bushes } = plants
    const near = detail.trees
    return {
      farTrunks: pool('tree-trunks', r.farTrunk, r.bark, broad.length + palms.length + woods.length, false),
      farCrowns: pool('tree-canopies', r.lowCrown, r.foliage, broad.length, high),
      midCrowns: pool('mid-canopies', r.farCrown, r.foliage, broad.length + woods.length, high),
      farPalms: pool('palm-crowns', r.farPalm, r.fronds, palms.length, high),
      woods: pool('woods', r.lowCrown, r.foliage, woods.length, false),
      farBushes: pool('shrubs', high ? r.farCrown : r.dotCrown, r.foliage, bushes.length, false),
      trunks: pool('near-trunks', r.nearTrunk, r.bark, near, high),
      palmTrunks: pool('near-palm-trunks', r.nearPalmTrunk, r.bark, near, high),
      crowns: pool('near-canopies', r.nearCrown, r.leaves, near, high),
      palmCrowns: pool('near-palm-crowns', r.nearPalm, r.fronds, near, high),
      bushes: pool('near-shrubs', r.bush, r.leaves, bushes.length, high),
      blooms: pool('blossom', r.bloom, r.petals, bushes.length + 60, false),
      tufts: pool('grass-tufts', r.tuft, r.grass, Math.ceil(detail.tufts * detail.tufts * 4), false),
      shade: pool('contact-shade', r.shade, r.blob, near + bushes.length, false),
    }
  }, [detail, high, plants, resources])
  useEffect(
    () => () => {
      for (const mesh of Object.values(meshes)) mesh.dispose()
    },
    [meshes],
  )

  const last = useRef<{ x: number; z: number; active: boolean; meshes: unknown; eye: THREE.Vector3; ahead: THREE.Vector3 } | null>(null)
  const ahead = useMemo(() => new THREE.Vector3(), [])
  useEffect(() => {
    last.current = null
    invalidate()
  }, [invalidate, meshes])

  useFrame(() => {
    // Walking wins; otherwise a close orbit view focuses its target.
    const walking = canopyView.active.value > 0.5
    const target = runtimeState.target
    const close = !walking && camera.position.distanceTo(target as THREE.Vector3) < CLOSE_ORBIT_M
    const active = walking || close
    const x = walking ? canopyView.head.value.x : target.x
    const z = walking ? canopyView.head.value.z : target.z
    const seen = last.current
    camera.getWorldDirection(ahead)
    // Phones also follow the camera, for the round crowns close to it.
    const turned = !high && seen !== null && (camera.position.distanceTo(seen.eye) > ROUND.refreshM || ahead.dot(seen.ahead) < ROUND.turn)
    if (seen && !turned && seen.active === active && (!active || Math.hypot(seen.x - x, seen.z - z) < REFRESH_M)) return
    last.current = { x, z, active, meshes, eye: camera.position.clone(), ahead: ahead.clone() }
    focusView.active = active
    focusView.x = x
    focusView.z = z
    rebuild(active, x, z)
    gl.shadowMap.needsUpdate = true
    scene.traverse((object) => {
      const light = object as THREE.DirectionalLight
      if (light.isDirectionalLight && light.castShadow) light.shadow.needsUpdate = true
    })
    invalidate()
  })

  function rebuild(active: boolean, x: number, z: number) {
    const m = meshes
    for (const mesh of Object.values(m)) mesh.count = 0
    const distance = (plant: Plant) => (active ? Math.hypot(plant.x - x, plant.z - z) : Infinity)

    // The nearest trees get the detailed form, up to the cap.
    const candidates = active
      ? [...plants.broad, ...plants.palms]
          .map((plant) => [distance(plant), plant] as const)
          .filter(([d]) => d < detail.radius)
          .sort((a, b) => a[0] - b[0])
          .slice(0, detail.trees)
      : []
    const nearSet = new Set(candidates.map(([, plant]) => plant))
    const trunkAlways = high
    const shadeTree = (plant: Plant, size: number) => add(m.shade, plant.x, 0.33, plant.z, 0, size, 1, size)

    // Phones draw every second tree of the distant woods.
    const woods = high ? plants.woods : plants.woods.filter((_, index) => index % 2 === 0)
    const round = new Set(
      high
        ? []
        : [...plants.broad, ...woods]
            .filter((plant) => !nearSet.has(plant) && distance(plant) >= detail.midRange)
            .map((plant) => {
              const [dx, dy, dz] = [plant.x - camera.position.x, plant.y - camera.position.y, plant.z - camera.position.z]
              const d = Math.hypot(dx, dy, dz)
              const inView = dx * ahead.x + dy * ahead.y + dz * ahead.z > d * 0.5
              return [inView ? d : Infinity, plant] as const
            })
            .filter(([d]) => d < ROUND.range)
            .sort((a, b) => a[0] - b[0])
            .slice(0, ROUND.trees)
            .map(([, plant]) => plant),
    )

    for (const plant of plants.broad) {
      if (nearSet.has(plant)) {
        add(m.trunks, plant.x, 0, plant.z, plant.yaw, plant.girth, plant.y, plant.girth)
        add(m.crowns, plant.x, plant.y + plant.ry * 0.15, plant.z, plant.yaw, plant.rx * 1.08, plant.ry * 1.1, plant.rx * 1.08, plant.color)
        if (plant.bloom) add(m.blooms, plant.x, plant.y + plant.ry * 0.15, plant.z, plant.yaw, plant.rx, plant.ry, plant.rx, plant.bloom)
        if (!high) shadeTree(plant, plant.rx * 1.25)
      } else {
        // Rounder crowns in the middle distance, where the outline still shows.
        const crowns = high || distance(plant) < detail.midRange || round.has(plant) ? m.midCrowns : m.farCrowns
        add(crowns, plant.x, plant.y, plant.z, plant.yaw, plant.rx, plant.ry, plant.rx, plant.color)
        if (trunkAlways || distance(plant) < detail.trunkRange || round.has(plant)) {
          add(m.farTrunks, plant.x, 0, plant.z, 0, plant.girth, plant.y, plant.girth)
        }
      }
    }
    for (const plant of plants.palms) {
      if (nearSet.has(plant)) {
        add(m.palmTrunks, plant.x, 0, plant.z, 0, plant.girth, plant.y, plant.girth)
        add(m.palmCrowns, plant.x, plant.y, plant.z, plant.yaw, plant.rx, plant.ry, plant.rx, plant.color)
        if (!high) shadeTree(plant, plant.rx * 1.6)
      } else {
        add(m.farPalms, plant.x, plant.y, plant.z, plant.yaw, plant.rx, plant.ry, plant.rx, plant.color)
        if (trunkAlways || distance(plant) < detail.trunkRange) {
          add(m.farTrunks, plant.x, 0, plant.z, 0, plant.girth, plant.y, plant.girth)
        }
      }
    }
    // Every campus tree stays because it is solid.
    for (const plant of woods) {
      add(round.has(plant) ? m.midCrowns : m.woods, plant.x, plant.y, plant.z, plant.yaw, plant.rx, plant.ry, plant.rx, plant.color)
      if (round.has(plant)) add(m.farTrunks, plant.x, 0, plant.z, 0, plant.girth, plant.y, plant.girth)
    }
    plants.bushes.forEach((plant, index) => {
      const d = distance(plant)
      if (d < detail.radius * 0.75) {
        add(m.bushes, plant.x, plant.y, plant.z, plant.yaw, plant.rx, plant.ry, plant.rx, plant.color)
        if (plant.bloom) add(m.blooms, plant.x, plant.y, plant.z, plant.yaw, plant.rx * 0.9, plant.ry * 0.9, plant.rx * 0.9, plant.bloom)
        if (!high) shadeTree(plant, plant.rx * 1.2)
      } else if (high || index % 2 === 0) {
        // A flowering bush keeps a touch of its colour from a distance.
        const tint = plant.bloom ? plant.color.clone().lerp(plant.bloom, 0.5) : plant.color
        add(m.farBushes, plant.x, plant.y, plant.z, plant.yaw, plant.rx, plant.ry, plant.rx, tint)
      }
    })

    if (active) {
      const spacing = 1.5
      const reach = detail.tufts * spacing
      for (let gx = Math.floor((x - reach) / spacing); gx * spacing < x + reach; gx += 1) {
        for (let gz = Math.floor((z - reach) / spacing); gz * spacing < z + reach; gz += 1) {
          if (noise(gx, gz, 65) > 0.3) continue
          const px = (gx + noise(gx, gz, 66) - 0.5) * spacing
          const pz = (gz + noise(gx, gz, 67) - 0.5) * spacing
          if (Math.hypot(px - x, pz - z) > reach) continue
          if (roadClearance(campus, px, pz) < 0.5 || !openGround(campus, buildings, px, pz, 0.4)) continue
          const size = 0.7 + noise(gx, gz, 68) * 0.8
          add(m.tufts, px, 0.06, pz, noise(gx, gz, 69) * 6, size, size, size)
        }
      }
    }

    for (const mesh of Object.values(m)) {
      mesh.visible = mesh.count > 0
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
  }

  return (
    <group name="vegetation">
      {Object.values(meshes).map((mesh) => (
        <primitive key={mesh.uuid} object={mesh} dispose={null} />
      ))}
    </group>
  )
}

/** Normals pointing away from the centre, so a few facets shade like a round mass. */
function rounded(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const position = geometry.getAttribute('position')
  const normal = geometry.getAttribute('normal')
  const vector = new THREE.Vector3()
  for (let index = 0; index < position.count; index += 1) {
    vector.fromBufferAttribute(position, index)
    vector.y += 0.3
    vector.normalize()
    normal.setXYZ(index, vector.x, vector.y, vector.z)
  }
  return geometry
}

/**
 * A lumpy crown of two cones over a ring of `sides` points: round enough from above at a fraction of
 * the triangles of an icosahedron. Fewer sides are drawn wider, to cover the same ground.
 */
function farCrownGeometry(sides: number): THREE.BufferGeometry {
  const wide = sides >= 5 ? 1 : sides === 4 ? 1.08 : 1.2
  const ring = [1, 0.82, 1.08, 0.86, 0.98].slice(0, sides).map((radius, index) => {
    const angle = (index / sides) * Math.PI * 2
    return [Math.cos(angle) * radius * wide, (index % 2) * 0.16 - 0.1, Math.sin(angle) * radius * wide]
  })
  const positions = ring.flatMap((point, index) => {
    const next = ring[(index + 1) % sides]
    return [0, 0.95, 0, ...next, ...point, 0, -0.7, 0, ...point, ...next]
  })
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.computeVertexNormals()
  return geometry
}
