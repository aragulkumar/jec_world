/** Walk mode: keyboard, joystick and drag-to-look input, collision, character and follow camera. */
import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { DriveBridge, WalkInput, WalkStatus } from '../contracts'
import { unnumberedStructures, type BuildingView, type Vec2 } from '../data/campus'
import { moveCircle } from '../data/collision'
import { siteDetails } from '../data/siteDetails'
import { canopyView } from './canopy'
import { runtimeState } from './debug'
import { FRAME_ORDER } from './life/frameOrder'
import type { LifeStore } from './life/store'
import { surfaceY } from './life/surface'
import { createPeople, STUDENT_LOOK } from './people'
import { contactShade } from './textures'
import { clearFraction, wallSegments } from './walkCamera'
import { walkStart } from './walkStart'

const WALK_SPEED = 3.6
const RUN_SPEED = 8.5
const RADIUS = 0.45
const BOOM_M = 8.5
const HEAD_M = 1.6
const LOOK_YAW = 0.0055
const LOOK_PITCH = 0.004
const STATUS_MS = 200
/** Longest stretch of held input applied in one frame, so a stalled tab cannot fling the walker. */
const MAX_STEP_S = 1

/** A movement key: `from` is when it went down (null once released), `owed` is time not yet walked. */
interface Held {
  from: number | null
  owed: number
}

const KEYS: Record<string, [number, number]> = {
  KeyW: [0, 1],
  ArrowUp: [0, 1],
  KeyS: [0, -1],
  ArrowDown: [0, -1],
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyD: [1, 0],
  ArrowRight: [1, 0],
}

/** Shortest signed turn from one angle to another. */
const turn = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from))

interface WalkerProps {
  buildings: BuildingView[]
  walkInput: RefObject<WalkInput>
  onWalkStatus: (status: WalkStatus) => void
  resetToken: number
  selectedId: string | null
  life: LifeStore
  onNear?: DriveBridge['onNear']
}

export function Walker({ buildings, walkInput, onWalkStatus, resetToken, selectedId, life, onNear }: WalkerProps) {
  const gl = useThree((state) => state.gl)
  const camera = useThree((state) => state.camera) as THREE.PerspectiveCamera
  const invalidate = useThree((state) => state.invalidate)
  const walls = useMemo(() => wallSegments([...buildings, ...unnumberedStructures]), [buildings])
  const student = useMemo(() => createPeople(1, 'fine'), [])
  useEffect(() => () => student.dispose(), [student])
  const shadeMap = useMemo(() => contactShade(), [])
  useEffect(() => () => shadeMap.dispose(), [shadeMap])
  const shade = useRef<THREE.Mesh>(null)
  const nearCallback = useRef(onNear)
  nearCallback.current = onNear
  const nearId = useRef<string | null>(null)
  const statusCallback = useRef(onWalkStatus)
  statusCallback.current = onWalkStatus
  // Read when walking begins; selecting another building mid-walk must not move the student.
  const selected = useRef(selectedId)
  selected.current = selectedId

  const state = useRef({
    position: [siteDetails.spawn.x, siteDetails.spawn.z] as Vec2,
    heading: siteDetails.spawn.heading,
    yaw: siteDetails.spawn.heading,
    pitch: 0.28,
    boom: BOOM_M,
    /** height of the ground under the student, eased over kerbs */
    lift: 0,
    stride: 0,
    amount: 0,
    last: 0,
    moved: true,
  })
  // Input is measured in time held, not sampled per frame: slow devices neither lose a short tap
  // nor walk in slow motion.
  const keys = useRef(new Map<string, Held>())
  const stickSince = useRef<number | null>(null)

  useLayoutEffect(() => {
    const walk = state.current
    // The camera still holds the orbit view here, which tells us where the visitor was looking.
    const target = runtimeState.target
    const building = buildings.find((candidate) => candidate.id === selected.current)
    const from: Vec2 = building ? building.geometry.anchor : [target.x, target.z]
    // Getting out of a vehicle puts the walker beside it.
    const start = life.exit ?? walkStart(
      life.worldWithVehicles(),
      buildings,
      building,
      [target.x, target.z],
      [camera.position.x - from[0], camera.position.z - from[1]],
      { position: [siteDetails.spawn.x, siteDetails.spawn.z], heading: siteDetails.spawn.heading },
    )
    walk.position = start.position
    walk.heading = walk.yaw = start.heading
    walk.pitch = 0.28
    walk.boom = BOOM_M
    walk.lift = surfaceY(...start.position)
    walk.moved = true
    invalidate()
  }, [buildings, camera, invalidate, life, resetToken])

  useEffect(() => {
    const previousFov = camera.fov
    camera.fov = 55
    camera.near = 0.6
    camera.updateProjectionMatrix()
    runtimeState.mode = 'walk'
    return () => {
      camera.fov = previousFov
      camera.near = 5
      camera.updateProjectionMatrix()
      runtimeState.mode = 'orbit'
      canopyView.active.value = 0
      runtimeState.walk = null
      nearId.current = null
      nearCallback.current?.(null)
    }
  }, [camera])

  useEffect(() => () => {
    life.player = null
  }, [life])

  useEffect(() => {
    const element = gl.domElement
    const pressed = keys.current
    let look: { id: number; x: number; y: number } | null = null

    const keyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return
      const target = event.target as HTMLElement | null
      if (target instanceof Element && target.closest('input, textarea, select, dialog, [contenteditable], #building-directory'))
        return
      if (!(event.code in KEYS) && !event.code.startsWith('Shift')) return
      if (event.code.startsWith('Arrow')) event.preventDefault()
      const held = pressed.get(event.code)
      if (!held) pressed.set(event.code, { from: event.timeStamp, owed: 0 })
      else held.from ??= event.timeStamp
      invalidate()
    }
    const keyUp = (event: KeyboardEvent) => {
      const held = pressed.get(event.code)
      if (held?.from == null) return
      held.owed += Math.max(0, event.timeStamp - Math.max(held.from, state.current.last))
      held.from = null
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
      const walk = state.current
      walk.yaw += (event.clientX - look.x) * LOOK_YAW
      walk.pitch = THREE.MathUtils.clamp(walk.pitch + (event.clientY - look.y) * LOOK_PITCH, -0.05, 1.15)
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

    // The scene renders on demand, so watch the joystick ref and report status from here.
    let request = 0
    let reported = 0
    const poll = (now: number) => {
      request = requestAnimationFrame(poll)
      const input = walkInput.current
      if (input.moveX || input.moveY) stickSince.current ??= now
      else stickSince.current = null
      if (pressed.size || input.moveX || input.moveY || input.lookDX || input.lookDY) invalidate()
      const walk = state.current
      if (walk.moved && now - reported >= STATUS_MS) {
        reported = now
        walk.moved = false
        const status: WalkStatus = { position: [walk.position[0], walk.position[1]], heading: walk.heading }
        runtimeState.walk = status
        statusCallback.current(status)
      }
    }
    request = requestAnimationFrame(poll)
    invalidate()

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
  }, [gl, invalidate, walkInput])

  const scratch = useMemo(() => ({ head: new THREE.Vector3(), eye: new THREE.Vector3() }), [])

  useFrame(() => {
    const walk = state.current
    const now = performance.now()
    // Own clock: the shared one reports the whole idle gap on the first frame after a pause.
    const previous = walk.last
    const dt = Math.min(0.1, previous ? (now - previous) / 1000 : 0.016)
    walk.last = now

    const input = walkInput.current
    walk.yaw += input.lookDX * LOOK_YAW
    walk.pitch = THREE.MathUtils.clamp(walk.pitch + input.lookDY * LOOK_PITCH, -0.05, 1.15)
    input.lookDX = 0
    input.lookDY = 0

    /** Seconds of movement an input held since `from` contributes to this frame. */
    const since = (from: number) => Math.max(0, now - Math.max(from, previous)) / 1000
    let time = 0
    let sumX = 0
    let sumY = 0
    let run = input.run
    for (const [code, held] of keys.current) {
      const seconds = Math.min(MAX_STEP_S, held.owed / 1000 + (held.from === null ? 0 : since(held.from)))
      held.owed = 0
      if (held.from === null) keys.current.delete(code)
      const axis = KEYS[code]
      if (!axis) {
        run = true // Shift
        continue
      }
      time = Math.max(time, seconds)
      sumX += axis[0] * seconds
      sumY += axis[1] * seconds
    }
    if (input.moveX || input.moveY) {
      const seconds = Math.min(MAX_STEP_S, stickSince.current === null ? dt : since(stickSince.current))
      time = Math.max(time, seconds)
      sumX += input.moveX * seconds
      sumY += input.moveY * seconds
    }
    const moveX = time > 0 ? sumX / time : 0
    const moveY = time > 0 ? sumY / time : 0
    const strength = Math.min(1, Math.hypot(moveX, moveY))
    let travelled = 0

    if (strength > 0.02) {
      const sin = Math.sin(walk.yaw)
      const cos = Math.cos(walk.yaw)
      const dx = sin * moveY + cos * moveX
      const dz = -cos * moveY + sin * moveX
      const length = Math.hypot(dx, dz) || 1
      const step = (run ? RUN_SPEED : WALK_SPEED) * strength * time
      // Short sub-steps keep slow devices from skipping past thin posts and corners.
      const pieces = Math.max(1, Math.ceil(step / 0.3))
      const world = life.worldWithVehicles()
      let next = walk.position
      for (let piece = 0; piece < pieces; piece += 1) {
        next = moveCircle(world, next, [(dx / length) * (step / pieces), (dz / length) * (step / pieces)], RADIUS)
      }
      travelled = Math.hypot(next[0] - walk.position[0], next[1] - walk.position[1])
      walk.position = next
      walk.heading += turn(walk.heading, Math.atan2(dx, -dz)) * Math.min(1, dt * 12)
      walk.moved = true
      runtimeState.walk = { position: [next[0], next[1]], heading: walk.heading }
    }

    if (travelled > 0.001) life.exit = null
    life.player = walk.position
    const near = life.near(walk.position)
    if ((near?.id ?? null) !== nearId.current) {
      nearId.current = near?.id ?? null
      nearCallback.current?.(near ? { id: near.id, kind: near.kind } : null)
    }
    walk.stride += travelled * (run ? 1.7 : 2.6)
    const wanted = travelled > 0.001 ? (run ? 1.25 : 1) : 0
    walk.amount += (wanted - walk.amount) * Math.min(1, dt * 10)

    const [x, z] = walk.position
    walk.lift += (surfaceY(x, z) - walk.lift) * Math.min(1, dt * 14)
    student.reset()
    student.add(STUDENT_LOOK, { x, y: walk.lift, z, heading: walk.heading, phase: walk.stride, amount: walk.amount })
    student.commit()
    shade.current?.position.set(x, walk.lift + 0.02, z)

    // Follow camera: pulled in immediately by a wall, eased back out afterwards.
    const { head, eye } = scratch
    head.set(x, HEAD_M, z)
    const flat = Math.cos(walk.pitch) * BOOM_M
    eye.set(x - Math.sin(walk.yaw) * flat, HEAD_M + Math.sin(walk.pitch) * BOOM_M, z + Math.cos(walk.yaw) * flat)
    const open = Math.min(clearFraction(walls, head, eye), clearFraction(life.busWalls(), head, eye))
    const free = Math.max(0.8, open * BOOM_M - 0.5)
    walk.boom = free < walk.boom ? free : walk.boom + (free - walk.boom) * Math.min(1, dt * 5)
    camera.position.copy(head).lerp(eye, walk.boom / BOOM_M)
    camera.position.y = Math.max(0.7, camera.position.y)
    camera.lookAt(head)
    camera.updateMatrixWorld()
    canopyView.active.value = 1
    canopyView.head.value.copy(head)

    const easing = Math.abs(wanted - walk.amount) > 0.01 || free - walk.boom > 0.05
    if (strength > 0.02 || easing) invalidate()
  }, FRAME_ORDER.mover)

  return (
    <group name="student">
      <primitive object={student.mesh} dispose={null} />
      <mesh ref={shade} name="student-shade" rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.95, 0.95]} />
        <meshBasicMaterial map={shadeMap} transparent depthWrite={false} polygonOffset polygonOffsetFactor={-4} polygonOffsetUnits={-4} />
      </mesh>
    </group>
  )
}
