/** Steps and draws what moves or waits on the campus: vehicles, whoever sits in them, and people. */
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { Lighting, Quality, ViewMode } from '../../contracts'
import { runtimeState } from '../debug'
import { Cast } from './cast'
import { FRAME_ORDER } from './frameOrder'
import type { FleetVehicle, LifeStore } from './store'
import { SunPatches } from './sunPatches'
import { Vehicles } from '../vehicles/vehicles'

/** In overview, movement is only worth drawing from this close, and then at an easy pace. */
const CLOSE_VIEW_M = 260
const IDLE_FRAME_MS = 80

/** Draw calls and triangles of vehicles, people and their shade. */
function drawn(vehicles: Vehicles, { mesh }: SunPatches, { people }: Cast) {
  return {
    calls: vehicles.drawn.calls + (people.mesh.visible ? 1 : 0) + (mesh.visible ? 1 : 0),
    triangles: vehicles.drawn.triangles + (people.mesh.visible ? people.triangles : 0) + mesh.count * 2,
  }
}

interface LifeProps {
  store: LifeStore
  lighting: Lighting
  quality: Quality
  mode: ViewMode
}

export function Life({ store, lighting, quality, mode }: LifeProps) {
  const invalidate = useThree((state) => state.invalidate)
  const vehicles = useMemo(() => new Vehicles(), [])
  useEffect(() => () => vehicles.dispose(), [vehicles])
  const cast = useMemo(() => new Cast(), [])
  useEffect(() => () => cast.dispose(), [cast])
  const sunPatches = useMemo(() => new SunPatches(200), [])
  useEffect(() => () => sunPatches.dispose(), [sunPatches])
  const view = useMemo(() => ({ frustum: new THREE.Frustum(), matrix: new THREE.Matrix4(), sphere: new THREE.Sphere() }), [])
  const clock = useRef({ last: 0, timer: 0, ran: 0 })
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
      seconds: clock.current.ran,
      drawn: drawn(vehicles, sunPatches, cast),
    })
    runtimeState.quiet = (quiet) => {
      store.quiet = quiet
      invalidate()
    }
    return () => {
      runtimeState.life = null
      runtimeState.quiet = null
    }
  }, [cast, invalidate, store, sunPatches, vehicles])

  useFrame(({ camera, size }) => {
    const now = performance.now()
    const dt = clock.current.last ? Math.min(0.25, (now - clock.current.last) / 1000) : 0
    clock.current.last = now
    // People move while someone walks or drives, or looks closely, unless less motion is wanted.
    const animate =
      (mode !== 'orbit' || camera.position.distanceTo(runtimeState.target) < CLOSE_VIEW_M) &&
      !document.hidden &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (animate) {
      store.step(dt)
      clock.current.ran += dt
    }

    view.frustum.setFromProjectionMatrix(view.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    const inView = (x: number, z: number, radius: number) => {
      view.sphere.center.set(x, 1.2, z)
      // Room to spare: in overview the camera may still move after this.
      view.sphere.radius = radius + 3
      return view.frustum.intersectsSphere(view.sphere)
    }
    // Stuck traffic may only be moved from and to places that cannot be seen.
    store.onScreen = (x, z) => Math.hypot(x - camera.position.x, z - camera.position.z) < 250 && inView(x, z, 6)
    sunPatches.reset()
    cast.begin({
      camera: camera as THREE.PerspectiveCamera,
      heightPx: size.height,
      quality,
      now: now / 1000,
      moving: animate,
      inView,
      shadow: (x, y, z, width, length, heading) => vehicles.shadow(x, y, z, width, length, heading),
      sunPatches,
    })
    const traffic = new Set<FleetVehicle>(store.quiet ? [] : store.traffic)
    vehicles.update([...store.fleet, ...traffic], {
      camera: camera as THREE.PerspectiveCamera,
      heightPx: size.height,
      quality,
      dark: lighting === 'dusk' || lighting === 'night',
      now: now / 1000,
      dt,
      cast,
      sunPatches,
      ridden: (vehicle) => vehicle === store.driving || traffic.has(vehicle),
      inView,
      lead: store.driving,
    })
    const settled = !store.player || cast.student(store.player)
    if (!store.quiet) cast.crowd(store.people)
    vehicles.commit()
    cast.commit()
    sunPatches.commit()

    // The student finishes the last step even where nothing else moves.
    if (!settled) invalidate()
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
      <group name="life-sun-patches">
        <primitive object={sunPatches.mesh} dispose={null} />
      </group>
      <primitive object={cast.people.mesh} dispose={null} />
    </>
  )
}
