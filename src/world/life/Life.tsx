/** Draws every vehicle that stands or drives on the campus, and whoever sits in one. */
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { Lighting, Quality } from '../../contracts'
import { runtimeState } from '../debug'
import { createPeople, STUDENT_LOOK } from '../people'
import { FRAME_ORDER } from './frameOrder'
import type { LifeStore } from './store'
import { VehicleRenderer } from './VehicleRenderer'

const DETAIL_M: Record<Quality, number> = { high: 220, low: 90 }
/** Triangles for everything on wheels; low quality stays within a phone's 22k for the whole layer. */
const VEHICLE_BUDGET: Record<Quality, number> = { high: 90_000, low: 12_000 }

/** Draw calls and triangles of the visible instanced meshes under these objects. */
function drawn(roots: THREE.Object3D[]) {
  const total = { calls: 0, triangles: 0 }
  for (const root of roots) {
    root.traverse((object) => {
      const mesh = object as THREE.InstancedMesh
      if (!mesh.isInstancedMesh || !mesh.visible || mesh.count === 0) return
      total.calls += 1
      total.triangles += ((mesh.geometry.index ?? mesh.geometry.getAttribute('position')).count / 3) * mesh.count
    })
  }
  return total
}

export function Life({ store, lighting, quality }: { store: LifeStore; lighting: Lighting; quality: Quality }) {
  const invalidate = useThree((state) => state.invalidate)
  const vehicles = useMemo(() => new VehicleRenderer(80), [])
  useEffect(() => () => vehicles.dispose(), [vehicles])
  const people = useMemo(() => createPeople(64, 'coarse'), [])
  useEffect(() => () => people.dispose(), [people])
  // The player is seen from just behind, so gets the rounder figure.
  const player = useMemo(() => createPeople(1, 'fine'), [])
  useEffect(() => () => player.dispose(), [player])
  const last = useRef(0)
  useEffect(() => invalidate(), [invalidate, lighting, quality])
  const view = useMemo(() => ({ frustum: new THREE.Frustum(), matrix: new THREE.Matrix4(), sphere: new THREE.Sphere() }), [])

  useEffect(() => {
    runtimeState.life = () => ({
      vehicles: store.fleet.map(({ id, kind, x, z }) => ({ id, kind, position: [x, z] })),
      traffic: [],
      people: [],
      drawn: drawn([vehicles.group, people.mesh, player.mesh]),
    })
    return () => {
      runtimeState.life = null
    }
  }, [player, people, store, vehicles])

  useFrame(({ camera }) => {
    const now = performance.now()
    const dt = last.current ? Math.min(1, (now - last.current) / 1000) : 0
    last.current = now
    people.reset()
    player.reset()
    view.frustum.setFromProjectionMatrix(view.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    const inView = (x: number, z: number, radius: number) => {
      view.sphere.center.set(x, 1.2, z)
      // Room to spare: in overview the camera may still move after this.
      view.sphere.radius = radius + 3
      return view.frustum.intersectsSphere(view.sphere)
    }
    vehicles.update(store.fleet, {
      viewer: camera.position,
      detailM: DETAIL_M[quality],
      dark: lighting !== 'day',
      dt,
      riderOf: (vehicle) => (vehicle === store.driving ? { look: STUDENT_LOOK, crowd: player } : null),
      inView,
      budget: VEHICLE_BUDGET[quality],
      lead: store.driving,
    })
    people.commit()
    player.commit()
  }, FRAME_ORDER.life)

  return (
    <>
      <primitive object={vehicles.group} dispose={null} />
      <primitive object={people.mesh} dispose={null} />
      <primitive object={player.mesh} dispose={null} />
    </>
  )
}
