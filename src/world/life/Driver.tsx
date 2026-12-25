/** Drive mode: keyboard and touch input, vehicle physics, chase camera and headlight pool. */
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { DriveBridge, Lighting } from '../../contracts'
import type { Structure, Vec2 } from '../../data/campus'
import { createVehicle, exitPosition, stepVehicle, VEHICLE_SPECS, type VehicleInput, type VehicleState } from '../../sim/vehicle'
import { canopyView } from '../canopy'
import { runtimeState } from '../debug'
import { patchMaterial } from '../materials/patch'
import { clearFraction, wallSegments } from '../walkCamera'
import { FRAME_ORDER } from './frameOrder'
import type { FleetVehicle, LifeStore } from './store'

const STATUS_MS = 100
/** Most held input simulated in one frame, so slow devices do not drive in slow motion. */
const MAX_FRAME_S = 1
const LOOK_YAW = 0.0055
const LOOK_PITCH = 0.004
/** m/s below which the vehicle counts as standing */
const STOPPED = 0.05

const CHASE: Record<FleetVehicle['kind'], { boom: number; aim: number }> = {
  car: { boom: 8.5, aim: 1.2 },
  bicycle: { boom: 6, aim: 1.3 },
  motorbike: { boom: 6.5, aim: 1.3 },
  rickshaw: { boom: 7.5, aim: 1.4 },
  bus: { boom: 17, aim: 2.4 },
}

const KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'KeyG'])

const turn = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from))

interface DriverProps {
  drive: DriveBridge
  store: LifeStore
  buildings: Structure[]
  lighting: Lighting
  /** where to bring a new vehicle when none was being driven */
  from: () => Vec2
}

export function Driver({ drive, store, buildings, lighting, from }: DriverProps) {
  const camera = useThree((state) => state.camera) as THREE.PerspectiveCamera
  const gl = useThree((state) => state.gl)
  const invalidate = useThree((state) => state.invalidate)
  const walls = useMemo(() => wallSegments(buildings), [buildings])
  const bridge = useRef(drive)
  bridge.current = drive
  const origin = useRef(from)
  origin.current = from
  const car = useRef<{ fleet: FleetVehicle; state: VehicleState } | null>(null)
  const keys = useRef(new Set<string>())
  // `over` is the pitch in use, raised above `pitch` while a bus is in the way.
  const view = useRef({ yaw: 0, look: 0, pitch: 0.24, over: 0.24, boom: 0, last: 0, looked: 0, speed: 0 })
  // Set while a brake pedal that stopped a forward-moving vehicle is still held down.
  const holding = useRef(false)
  const pool = useRef<THREE.Mesh>(null)

  // A new request object brings or takes over a vehicle, also while already driving.
  useLayoutEffect(() => {
    const { vehicleId, kind } = drive.request
    const current = car.current?.fleet
    const point: Vec2 = current ? [current.x, current.z] : origin.current()
    if (current) Object.assign(current, { speed: 0, braking: false })
    const fleet = (vehicleId && store.find(vehicleId)) || store.summon(kind, point)
    car.current = { fleet, state: createVehicle(fleet.kind, fleet) }
    store.driving = fleet
    store.exit = null
    holding.current = false
    Object.assign(view.current, { yaw: fleet.heading, look: 0, pitch: 0.24, over: 0.24, boom: CHASE[fleet.kind].boom, speed: 0 })
    invalidate()
  }, [drive.request, invalidate, store])

  // Leaving drive parks the vehicle where it is and puts the walker beside it.
  useLayoutEffect(
    () => () => {
      const driven = car.current?.fleet
      if (!driven) return
      Object.assign(driven, { speed: 0, steer: 0, braking: false })
      store.exit = { position: exitPosition(driven, store.worldWithVehicles(driven.id)), heading: driven.heading }
      store.driving = null
      car.current = null
    },
    [store],
  )

  useEffect(() => {
    const previousFov = camera.fov
    camera.fov = 58
    camera.near = 0.6
    camera.updateProjectionMatrix()
    runtimeState.mode = 'drive'
    return () => {
      camera.fov = previousFov
      camera.near = 5
      camera.updateProjectionMatrix()
      runtimeState.mode = 'orbit'
      runtimeState.drive = null
      canopyView.active.value = 0
      bridge.current.onNear(null)
    }
  }, [camera])

  useEffect(() => {
    const element = gl.domElement
    const pressed = keys.current
    let look: { id: number; x: number; y: number } | null = null
    const keyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || !KEYS.has(event.code)) return
      const target = event.target as HTMLElement | null
      if (target instanceof Element && target.closest('input, textarea, select, dialog, [contenteditable], #building-directory'))
        return
      if (event.code.startsWith('Arrow') || event.code === 'Space') event.preventDefault()
      pressed.add(event.code)
      invalidate()
    }
    const keyUp = (event: KeyboardEvent) => {
      pressed.delete(event.code)
      // Noted here too: on a slow device a release and a new press can fall between two frames.
      if (event.code === 'KeyS' || event.code === 'ArrowDown') holding.current = false
      invalidate()
    }
    const blur = () => pressed.clear()
    const down = (event: PointerEvent) => {
      if (look) return
      look = { id: event.pointerId, x: event.clientX, y: event.clientY }
      element.setPointerCapture?.(event.pointerId)
    }
    const move = (event: PointerEvent) => {
      if (look?.id !== event.pointerId) return
      const state = view.current
      state.look += (event.clientX - look.x) * LOOK_YAW
      state.pitch = THREE.MathUtils.clamp(state.pitch + (event.clientY - look.y) * LOOK_PITCH, 0, 1.1)
      state.looked = performance.now()
      look = { id: look.id, x: event.clientX, y: event.clientY }
      invalidate()
    }
    const up = (event: PointerEvent) => {
      if (look?.id === event.pointerId) look = null
    }
    window.addEventListener('keydown', keyDown)
    window.addEventListener('keyup', keyUp)
    window.addEventListener('blur', blur)
    element.addEventListener('pointerdown', down)
    element.addEventListener('pointermove', move)
    element.addEventListener('pointerup', up)
    element.addEventListener('pointercancel', up)
    element.addEventListener('lostpointercapture', up)

    let request = 0
    let reported = 0
    const report = (now: number) => {
      request = requestAnimationFrame(report)
      const driven = car.current
      if (!driven || now - reported < STATUS_MS) return
      reported = now
      const { fleet, state } = driven
      const input = bridge.current.input.current
      const status = {
        vehicleId: fleet.id,
        kind: fleet.kind,
        position: [state.x, state.z] as Vec2,
        heading: state.heading,
        speedKmh: state.speed * 3.6,
        load: state.load,
        horn: pressed.has('KeyG') || input.horn,
      }
      runtimeState.drive = status
      bridge.current.onStatus(status)
    }
    request = requestAnimationFrame(report)
    return () => {
      cancelAnimationFrame(request)
      pressed.clear()
      window.removeEventListener('keydown', keyDown)
      window.removeEventListener('keyup', keyUp)
      window.removeEventListener('blur', blur)
      element.removeEventListener('pointerdown', down)
      element.removeEventListener('pointermove', move)
      element.removeEventListener('pointerup', up)
      element.removeEventListener('pointercancel', up)
      element.removeEventListener('lostpointercapture', up)
    }
  }, [gl, invalidate])

  const scratch = useMemo(() => ({ head: new THREE.Vector3(), eye: new THREE.Vector3() }), [])

  useFrame(() => {
    const driven = car.current
    if (!driven) return
    const { fleet, state } = driven
    const memory = view.current
    const now = performance.now()
    const elapsed = memory.last ? Math.min(MAX_FRAME_S, (now - memory.last) / 1000) : 0.016
    memory.last = now
    const dt = Math.min(0.1, elapsed)

    const touch = bridge.current.input.current
    const held = (...codes: string[]) => (codes.some((code) => keys.current.has(code)) ? 1 : 0)
    const steer = held('KeyD', 'ArrowRight') - held('KeyA', 'ArrowLeft')
    const throttle = held('KeyW', 'ArrowUp') - held('KeyS', 'ArrowDown')
    const input: VehicleInput = {
      steer: steer || touch.steer,
      throttle: throttle || touch.throttle,
      handbrake: keys.current.has('Space') || touch.handbrake,
    }
    memory.look += touch.lookDX * LOOK_YAW
    memory.pitch = THREE.MathUtils.clamp(memory.pitch + touch.lookDY * LOOK_PITCH, 0, 1.1)
    if (touch.lookDX || touch.lookDY) memory.looked = now
    touch.lookDX = 0
    touch.lookDY = 0

    // The brake stops the vehicle and holds it there; reverse needs the pedal pressed again.
    if (input.throttle >= 0) holding.current = false
    else if (state.speed > STOPPED) holding.current = true

    const world = store.worldWithVehicles(fleet.id)
    for (let left = elapsed; left > 1e-4; left -= 0.1) {
      const slice = Math.min(0.1, left)
      const before = { x: state.x, z: state.z, heading: state.heading }
      const blocked = store.personAhead(state)
      const pedals = holding.current && state.speed <= STOPPED ? { ...input, throttle: 0 } : input
      // Never through people: brake hard, and stop dead if someone is still in the way.
      stepVehicle(state, blocked ? { steer: input.steer, throttle: 0, handbrake: true } : pedals, slice, world)
      if (blocked && store.personAhead(state)) {
        Object.assign(state, before, { speed: 0, lateral: 0 })
      }
      if (holding.current && state.speed <= STOPPED) Object.assign(state, { speed: 0, lateral: 0 })
    }
    Object.assign(fleet, {
      x: state.x,
      z: state.z,
      heading: state.heading,
      speed: state.speed,
      steer: state.steer,
      braking: input.handbrake || holding.current || (input.throttle < 0 && state.speed > 0.05) || (input.throttle > 0 && state.speed < -0.05),
    })

    // Chase camera: swings round behind the car with a slight lag, and backs off with speed.
    const chase = CHASE[fleet.kind]
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const follow = reduced ? 1 : 1 - Math.exp(-5 * elapsed)
    memory.yaw += turn(memory.yaw, state.heading) * follow
    if (now - memory.looked > 1500 && Math.abs(state.speed) > 1) memory.look += turn(memory.look, 0) * (1 - Math.exp(-2 * elapsed))
    memory.speed += (Math.abs(state.speed) - memory.speed) * (reduced ? 0 : follow)
    const boom = chase.boom * (1 + memory.speed * 0.012)
    const yaw = memory.yaw + memory.look
    const { head, eye } = scratch
    head.set(state.x, chase.aim, state.z)
    const aimFrom = (pitch: number) => {
      const flat = Math.cos(pitch) * boom
      return eye.set(state.x - Math.sin(yaw) * flat, chase.aim + 0.4 + Math.sin(pitch) * boom, state.z + Math.cos(yaw) * flat)
    }
    // A bus behind would swallow the camera: climb until it can be seen over.
    const buses = store.busWalls()
    const over = [memory.pitch, 0.55, 0.8].find((pitch) => pitch >= memory.pitch && clearFraction(buses, head, aimFrom(pitch)) === 1) ?? 1.1
    memory.over += (over - memory.over) * (reduced ? 1 : 1 - Math.exp(-4 * elapsed))
    aimFrom(memory.over)
    // A building wall behind brings the camera closer to the vehicle's centre.
    const share = (boom - 0.6) / boom
    const flat = Math.cos(memory.over) * boom
    const open = clearFraction(walls, head, eye)
    const room = Math.max(0.3, Math.min(flat * share, open < 1 ? open * flat - 0.6 : Infinity))
    memory.boom = room < memory.boom ? room : memory.boom + (room - memory.boom) * Math.min(1, dt * 5)
    // With no room left the camera climbs, so that the vehicle stays in view below it, never around it.
    const level = chase.aim + (eye.y - chase.aim) * share
    const reach = VEHICLE_SPECS[fleet.kind].lengthM / 2 + 2.8
    const near = Math.sqrt(Math.max(0, reach ** 2 - (level - chase.aim) ** 2))
    camera.position.set(
      state.x - Math.sin(yaw) * memory.boom,
      memory.boom < near ? chase.aim + Math.sqrt(reach ** 2 - memory.boom ** 2) : level,
      state.z + Math.cos(yaw) * memory.boom,
    )
    camera.lookAt(head.x, head.y + 0.2, head.z)
    // Tilted up a little when close, to keep the way ahead in the picture.
    camera.rotateX(0.22 * Math.max(0, 1 - memory.boom / Math.max(near, 0.1)))
    camera.updateMatrixWorld()
    canopyView.active.value = 1
    canopyView.head.value.set(state.x, chase.aim, state.z)

    if (pool.current) {
      const reach = VEHICLE_SPECS[fleet.kind].lengthM / 2 + 6
      pool.current.position.set(state.x + Math.sin(state.heading) * reach, 0.36, state.z - Math.cos(state.heading) * reach)
      pool.current.rotation.set(-Math.PI / 2, 0, -state.heading)
    }
    invalidate()
  }, FRAME_ORDER.mover)

  const glow = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 64
    const context = canvas.getContext('2d') as CanvasRenderingContext2D
    const gradient = context.createRadialGradient(32, 40, 2, 32, 32, 32)
    gradient.addColorStop(0, 'rgba(255,238,190,0.9)')
    gradient.addColorStop(1, 'rgba(255,220,150,0)')
    context.fillStyle = gradient
    context.fillRect(0, 0, 64, 64)
    return new THREE.CanvasTexture(canvas)
  }, [])
  useEffect(() => () => glow.dispose(), [glow])

  const light = useMemo(
    () => patchMaterial(new THREE.MeshBasicMaterial({ map: glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })),
    [glow],
  )
  useEffect(() => () => light.dispose(), [light])
  light.opacity = lighting === 'night' ? 0.55 : 0.25

  // Headlamps light the road with a glowing patch rather than a real light.
  return lighting !== 'dusk' && lighting !== 'night' ? null : (
    <mesh ref={pool} name="headlight-pool" material={light}>
      <planeGeometry args={[7, 12]} />
    </mesh>
  )
}
