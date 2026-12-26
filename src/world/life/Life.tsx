/** Steps and draws what moves or waits on the campus: vehicles, whoever sits in them, and people. */
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { Lighting, Quality, ViewMode } from '../../contracts'
import { runtimeState } from '../debug'
import { createPeople, personLook, STUDENT_LOOK } from '../people'
import { drawCrowd } from './drawCrowd'
import { FRAME_ORDER } from './frameOrder'
import type { LifeStore } from './store'
import { VehicleRenderer } from './VehicleRenderer'

const DETAIL_M: Record<Quality, number> = { high: 220, low: 90 }
/** Triangle budgets: on low quality the whole layer and the student stay within a phone's 22k. */
const VEHICLE_BUDGET: Record<Quality, number> = { high: 90_000, low: 12_000 }
const CROWD: Record<Quality, { nearM: number; farM: number; budget: number }> = {
  high: { nearM: 90, farM: 450, budget: 40_000 },
  low: { nearM: 40, farM: 260, budget: 7000 },
}
/** In overview, movement is only worth drawing from this close, and then at an easy pace. */
const CLOSE_VIEW_M = 260
const IDLE_FRAME_MS = 80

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

interface LifeProps {
  store: LifeStore
  lighting: Lighting
  quality: Quality
  mode: ViewMode
}

export function Life({ store, lighting, quality, mode }: LifeProps) {
  const invalidate = useThree((state) => state.invalidate)
  const vehicles = useMemo(() => new VehicleRenderer(80), [])
  useEffect(() => () => vehicles.dispose(), [vehicles])
  // The player is seen from just behind, so gets the rounder figure.
  const player = useMemo(() => createPeople(1, 'fine'), [])
  useEffect(() => () => player.dispose(), [player])
  const full = useMemo(() => createPeople(112, 'coarse'), [])
  useEffect(() => () => full.dispose(), [full])
  const silhouettes = useMemo(() => createPeople(112, 'far'), [])
  useEffect(() => () => silhouettes.dispose(), [silhouettes])
  const view = useMemo(() => ({ frustum: new THREE.Frustum(), matrix: new THREE.Matrix4(), sphere: new THREE.Sphere() }), [])
  // Drivers of the traffic, each always dressed the same.
  const drivers = useMemo(() => new Map(store.traffic.map((vehicle, index) => [vehicle, personLook(index + 200)])), [store])
  const clock = useRef({ last: 0, timer: 0 })
  useEffect(() => invalidate(), [invalidate, lighting, mode, quality])

  // A hidden tab stops asking for frames, so ask again when it comes back.
  useEffect(() => {
    const wake = () => {
      if (!document.hidden) invalidate()
    }
    const running = clock.current
    document.addEventListener('visibilitychange', wake)
    return () => {
      document.removeEventListener('visibilitychange', wake)
      window.clearTimeout(running.timer)
    }
  }, [invalidate])

  useEffect(() => {
    runtimeState.life = () => ({
      vehicles: store.fleet.map(({ id, kind, x, z }) => ({ id, kind, position: [x, z] })),
      traffic: (store.quiet ? [] : store.traffic).map(({ id, kind, x, z }) => ({ id, kind, position: [x, z] })),
      people: (store.quiet ? [] : store.people).map(({ x, z }) => [x, z]),
      drawn: drawn([vehicles.group, player.mesh, full.mesh, silhouettes.mesh]),
    })
    runtimeState.quiet = (quiet) => {
      store.quiet = quiet
      invalidate()
    }
    return () => {
      runtimeState.life = null
      runtimeState.quiet = null
    }
  }, [full, invalidate, player, silhouettes, store, vehicles])

  useFrame(({ camera }) => {
    const now = performance.now()
    const dt = clock.current.last ? Math.min(0.25, (now - clock.current.last) / 1000) : 0
    clock.current.last = now
    // People move while someone walks or drives, or looks closely, unless less motion is wanted.
    const animate =
      (mode !== 'orbit' || camera.position.distanceTo(runtimeState.target) < CLOSE_VIEW_M) &&
      !document.hidden &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (animate) store.step(dt)

    view.frustum.setFromProjectionMatrix(view.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    const inView = (x: number, z: number, radius: number) => {
      view.sphere.center.set(x, 1.2, z)
      // Room to spare: in overview the camera may still move after this.
      view.sphere.radius = radius + 3
      return view.frustum.intersectsSphere(view.sphere)
    }
    // Stuck traffic may only be moved from and to places that cannot be seen.
    store.onScreen = (x, z) => Math.hypot(x - camera.position.x, z - camera.position.z) < 250 && inView(x, z, 6)
    player.reset()
    full.reset()
    silhouettes.reset()
    vehicles.update(store.quiet ? store.fleet : [...store.fleet, ...store.traffic], {
      viewer: camera.position,
      detailM: DETAIL_M[quality],
      dark: lighting === 'dusk' || lighting === 'night',
      dt,
      riderOf: (vehicle) => {
        if (vehicle === store.driving) return { look: STUDENT_LOOK, crowd: player }
        const look = drivers.get(vehicle)
        return look ? { look, crowd: full, far: silhouettes } : null
      },
      inView,
      budget: VEHICLE_BUDGET[quality],
      lead: store.driving,
    })
    drawCrowd(store.quiet ? [] : store.people, {
      viewer: camera.position,
      inView,
      ...CROWD[quality],
      full,
      silhouettes,
      shadow: (x, y, z) => vehicles.shadow(x, y, z, 0.8, 0.8),
    })
    vehicles.commit()
    player.commit()
    full.commit()
    silhouettes.commit()

    if (!animate) return
    if (mode !== 'orbit') invalidate()
    else {
      window.clearTimeout(clock.current.timer)
      clock.current.timer = window.setTimeout(() => invalidate(), IDLE_FRAME_MS)
    }
  }, FRAME_ORDER.life)

  return (
    <>
      <primitive object={vehicles.group} dispose={null} />
      <primitive object={player.mesh} dispose={null} />
      <primitive object={full.mesh} dispose={null} />
      <primitive object={silhouettes.mesh} dispose={null} />
    </>
  )
}
