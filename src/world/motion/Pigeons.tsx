/**
 * Draws the pigeons of src/sim/birds.ts in two instanced calls, bodies and wings, under 1k triangles.
 * Frames are asked for only while the flock is near and in view.
 */
import { useEffect, useMemo, useRef } from 'react'
import { addAfterEffect, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { Lighting, Quality } from '../../contracts'
import { landmarks } from '../../data/landmarks'
import { GROUND_Y, pigeonFlock } from '../../sim/birds'
import { Mesher, type Point } from '../landmarks/mesher'
import { SURFACE_Y } from '../landmarks/plaza'
import { surfaceMaterial } from '../materials/surfaceShader'
import { useDisposable } from '../resources'
import { wantsCalm } from './calm'

const FRAME_MS = 1000 / 30
/** Further away than this a pigeon is under two pixels: low detail hides the flock and nothing animates. */
const RANGE_M = 260
/** A little over life size, so they can be made out from the plaza. */
const SIZE = 1.15
/** With reduced motion the flock sits still, at a time when all of it is on the ground. */
const STILL_AT_S = 30

type Triangle = [Point, Point, Point, string]

/** Closed shapes are seen from outside only, given with their middle; `thin` ones from both sides. */
function solid(closed: [middle: Point, faces: Triangle[]][], thin: Triangle[]): THREE.BufferGeometry {
  const mesh = new Mesher()
  for (const [middle, faces] of closed) {
    for (const [a, b, c, color] of faces) {
      const out = [0, 1, 2].map((axis) => (a[axis] + b[axis] + c[axis]) / 3 - middle[axis]) as Point
      mesh.faceTri(a, b, c, out, { color, surface: 'feather' })
    }
  }
  for (const [a, b, c, color] of thin) mesh.tri(a, b, c, { color, surface: 'feather' }).tri(a, c, b, { color, surface: 'feather' })
  return mesh.geometry()
}

/** Faces -Z, like the vehicles. The legs reach the paving when the bird stands at GROUND_Y. */
function bodyGeometry(): THREE.BufferGeometry {
  const [breast, rump, back, belly]: Point[] = [[0, 0.03, -0.17], [0, 0.02, 0.2], [0, 0.11, -0.02], [0, -0.08, -0.03]]
  const [left, right]: Point[] = [[-0.09, 0.01, -0.03], [0.09, 0.01, -0.03]]
  const [beak, nape, crown, throat]: Point[] = [[0, 0.13, -0.29], [0, 0.13, -0.11], [0, 0.2, -0.18], [0, 0.05, -0.14]]
  const [cheekLeft, cheekRight]: Point[] = [[-0.05, 0.13, -0.18], [0.05, 0.13, -0.18]]
  const feet = (GROUND_Y - SURFACE_Y) / SIZE
  const [grey, pale, dark] = ['#7b8494', '#a2a8b3', '#4d5b72']
  const body: Triangle[] = [
    [breast, back, left, grey],
    [breast, right, back, grey],
    [rump, left, back, grey],
    [rump, back, right, grey],
    [breast, left, belly, pale],
    [breast, belly, right, pale],
    [rump, belly, left, pale],
    [rump, right, belly, pale],
  ]
  const head: Triangle[] = [
    [beak, crown, cheekLeft, dark],
    [beak, cheekRight, crown, dark],
    [beak, cheekLeft, throat, dark],
    [beak, throat, cheekRight, dark],
    [nape, cheekLeft, crown, dark],
    [nape, crown, cheekRight, dark],
    [nape, throat, cheekLeft, dark],
    [nape, cheekRight, throat, dark],
  ]
  const tailAndLegs: Triangle[] = [
    [rump, [-0.07, 0.01, 0.31], [0.07, 0.01, 0.31], '#3f4654'],
    [[-0.035, -0.05, 0], [-0.025, -feet, -0.02], [-0.035, -0.05, -0.025], '#b0655a'],
    [[0.035, -0.05, 0], [0.025, -feet, -0.02], [0.035, -0.05, -0.025], '#b0655a'],
  ]
  return solid([[[0, 0.02, 0], body], [[0, 0.12, -0.18], head]], tailAndLegs)
}

/** One wing reaching along +X from its root; the same shape fore and aft, so it serves both sides. */
function wingGeometry(): THREE.BufferGeometry {
  const [front, back]: Point[] = [[0, 0, -0.09], [0, 0, 0.09]]
  const [midFront, midBack, tip]: Point[] = [[0.22, 0, -0.065], [0.22, 0, 0.065], [0.42, 0, 0]]
  return solid([], [
    [front, midBack, midFront, '#737b8a'],
    [front, back, midBack, '#737b8a'],
    [midFront, midBack, tip, '#4a505d'],
  ])
}

export function Pigeons({ lighting, quality }: { lighting: Lighting; quality: Quality }) {
  const invalidate = useThree((state) => state.invalidate)
  const get = useThree((state) => state.get)
  const flock = useMemo(() => pigeonFlock(landmarks), [])
  const centre = useMemo(() => new THREE.Sphere(new THREE.Vector3(...flock.centre), flock.radius), [flock])
  const resources = useDisposable(
    useMemo(() => {
      const material = surfaceMaterial()
      const body = bodyGeometry()
      const wing = wingGeometry()
      const bodies = new THREE.InstancedMesh(body, material, flock.count)
      const wings = new THREE.InstancedMesh(wing, material, flock.count * 2)
      // With a colour of their own they share the shader program of everything built.
      for (const mesh of [bodies, wings]) mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(mesh.count * 3).fill(1), 3)
      bodies.name = 'pigeons'
      wings.name = 'pigeon-wings'
      // Their bounds move every frame.
      bodies.frustumCulled = wings.frustumCulled = false
      bodies.castShadow = wings.castShadow = true
      bodies.userData.moves = wings.userData.moves = true
      return { material, body, wing, bodies, wings }
    }, [flock]),
  )
  const dummies = useMemo(() => {
    const [bird, wing] = [new THREE.Object3D(), new THREE.Object3D()]
    // Heading first, then pitch or lift.
    bird.rotation.order = wing.rotation.order = 'YXZ'
    return { bird, wing, matrix: new THREE.Matrix4(), pose: flock.pose(0, 0) }
  }, [flock])
  const clock = useRef({ seconds: 0, last: 0 })
  const still = useRef(false)

  useFrame(({ camera }) => {
    const now = performance.now()
    const dt = clock.current.last ? Math.min(0.1, (now - clock.current.last) / 1000) : 0
    clock.current.last = now
    still.current = wantsCalm()
    if (!still.current && !document.hidden) clock.current.seconds += dt

    const { bodies, wings } = resources
    // At night they roost, out of sight.
    const shown = lighting !== 'night' && (quality === 'high' || camera.position.distanceTo(centre.center) < RANGE_M)
    bodies.visible = wings.visible = shown
    if (!shown) return

    const { bird, wing, matrix, pose } = dummies
    for (let index = 0; index < flock.count; index += 1) {
      flock.pose(index, still.current ? STILL_AT_S : clock.current.seconds, pose)
      bird.position.set(pose.x, pose.y, pose.z)
      // Head down is a turn of the nose (-Z) towards the ground.
      bird.rotation.set(-pose.pitch, -pose.heading, 0)
      bird.scale.setScalar(SIZE)
      bird.updateMatrix()
      bodies.setMatrixAt(index, bird.matrix)
      // Folded wings lie back along the flanks.
      const folded = 1 - pose.spread
      for (let side = 0; side < 2; side += 1) {
        // The left wing is the right one turned half round, which keeps the lift upwards.
        wing.position.set((side ? -1 : 1) * (0.05 + 0.025 * folded), 0.035 + 0.035 * folded, -0.04 * folded - 0.01)
        wing.rotation.set(0, side * Math.PI + (side ? 1 : -1) * 1.45 * folded, pose.lift)
        wing.scale.set(1 - 0.4 * folded, 1, 1 - 0.55 * folded)
        wing.updateMatrix()
        wings.setMatrixAt(index * 2 + side, matrix.multiplyMatrices(bird.matrix, wing.matrix))
      }
    }
    bodies.instanceMatrix.needsUpdate = true
    wings.instanceMatrix.needsUpdate = true
  })

  // As for the flags: ask for the next frame only while there is something to see.
  useEffect(() => {
    let pending = 0
    const frustum = new THREE.Frustum()
    const matrix = new THREE.Matrix4()
    const ask = () => {
      pending = 0
      invalidate()
    }
    const stop = addAfterEffect(() => {
      if (still.current || pending || document.hidden || !resources.bodies.visible) return
      const { camera } = get()
      frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
      if (camera.position.distanceTo(centre.center) < RANGE_M && frustum.intersectsSphere(centre)) pending = window.setTimeout(ask, FRAME_MS)
    })
    const wake = () => {
      if (!document.hidden) invalidate()
    }
    document.addEventListener('visibilitychange', wake)
    wake()
    return () => {
      stop()
      document.removeEventListener('visibilitychange', wake)
      window.clearTimeout(pending)
    }
  }, [centre, get, invalidate, resources])

  return (
    <group name="pigeon-flock">
      <primitive object={resources.bodies} dispose={null} />
      <primitive object={resources.wings} dispose={null} />
    </group>
  )
}
