/** Walk mode: keyboard, joystick and drag-to-look input, collision, character and follow camera. */
import { useEffect, useMemo, useRef, type RefObject } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { CollisionWorld, WalkInput, WalkStatus } from '../contracts'
import type { BuildingView, CampusData, Vec2 } from '../data/campus'
import { moveCircle } from '../data/collision'
import { siteDetails } from '../data/siteDetails'
import { runtimeState } from './debug'
import { facadeFor } from './facade'
import { poseStudent, Student, type StudentRig } from './Student'
import { clearFraction, wallSegments } from './walkCamera'

const WALK_SPEED = 3.6
const RUN_SPEED = 8.5
const RADIUS = 0.45
const BOOM_M = 8.5
const HEAD_M = 1.6
const LOOK_YAW = 0.0055
const LOOK_PITCH = 0.004
const STATUS_MS = 200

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

function collisionWorld(campus: CampusData, buildings: BuildingView[]): CollisionWorld {
  return {
    boundary: campus.boundary,
    polygons: buildings.flatMap((building) => building.geometry.polygons),
    circles: [
      ...siteDetails.trees.map((tree) => ({ x: tree.x, z: tree.z, r: 0.3 * tree.scale })),
      ...siteDetails.lamps.map((lamp) => ({ x: lamp.x, z: lamp.z, r: 0.15 })),
      ...buildings.flatMap((building) => facadeFor(building).obstacles),
    ],
  }
}

/** Shortest signed turn from one angle to another. */
const turn = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from))

interface WalkerProps {
  campus: CampusData
  buildings: BuildingView[]
  walkInput: RefObject<WalkInput>
  onWalkStatus: (status: WalkStatus) => void
  resetToken: number
}

export function Walker({ campus, buildings, walkInput, onWalkStatus, resetToken }: WalkerProps) {
  const gl = useThree((state) => state.gl)
  const camera = useThree((state) => state.camera) as THREE.PerspectiveCamera
  const invalidate = useThree((state) => state.invalidate)
  const world = useMemo(() => collisionWorld(campus, buildings), [campus, buildings])
  const walls = useMemo(() => wallSegments(buildings), [buildings])
  const group = useRef<THREE.Group>(null)
  const rig = useRef<Partial<StudentRig>>({})
  const statusCallback = useRef(onWalkStatus)
  statusCallback.current = onWalkStatus

  const state = useRef({
    position: [siteDetails.spawn.x, siteDetails.spawn.z] as Vec2,
    heading: siteDetails.spawn.heading,
    yaw: siteDetails.spawn.heading,
    pitch: 0.28,
    boom: BOOM_M,
    stride: 0,
    amount: 0,
    last: 0,
    moved: true,
  })
  const keys = useRef(new Set<string>())

  useEffect(() => {
    const walk = state.current
    walk.position = [siteDetails.spawn.x, siteDetails.spawn.z]
    walk.heading = walk.yaw = siteDetails.spawn.heading
    walk.pitch = 0.28
    walk.boom = BOOM_M
    walk.moved = true
    invalidate()
  }, [invalidate, resetToken])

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
      runtimeState.walk = null
    }
  }, [camera])

  useEffect(() => {
    const element = gl.domElement
    const pressed = keys.current
    let look: { id: number; x: number; y: number } | null = null

    const keyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return
      const target = event.target as HTMLElement | null
      if (target?.closest('input, textarea, select, dialog, [contenteditable], #building-directory')) return
      if (!(event.code in KEYS) && !event.code.startsWith('Shift')) return
      if (event.code.startsWith('Arrow')) event.preventDefault()
      pressed.add(event.code)
      invalidate()
    }
    const keyUp = (event: KeyboardEvent) => pressed.delete(event.code)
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
    const dt = Math.min(0.1, walk.last ? (now - walk.last) / 1000 : 0.016)
    walk.last = now

    const input = walkInput.current
    walk.yaw += input.lookDX * LOOK_YAW
    walk.pitch = THREE.MathUtils.clamp(walk.pitch + input.lookDY * LOOK_PITCH, -0.05, 1.15)
    input.lookDX = 0
    input.lookDY = 0

    let moveX = input.moveX
    let moveY = input.moveY
    for (const code of keys.current) {
      moveX += KEYS[code]?.[0] ?? 0
      moveY += KEYS[code]?.[1] ?? 0
    }
    const run = input.run || keys.current.has('ShiftLeft') || keys.current.has('ShiftRight')
    const strength = Math.min(1, Math.hypot(moveX, moveY))
    let travelled = 0

    if (strength > 0.02) {
      const sin = Math.sin(walk.yaw)
      const cos = Math.cos(walk.yaw)
      const dx = sin * moveY + cos * moveX
      const dz = -cos * moveY + sin * moveX
      const length = Math.hypot(dx, dz) || 1
      const step = (run ? RUN_SPEED : WALK_SPEED) * strength * dt
      // Short sub-steps keep slow devices from skipping past thin posts and corners.
      const pieces = Math.max(1, Math.ceil(step / 0.3))
      let next = walk.position
      for (let piece = 0; piece < pieces; piece += 1) {
        next = moveCircle(world, next, [(dx / length) * (step / pieces), (dz / length) * (step / pieces)], RADIUS)
      }
      travelled = Math.hypot(next[0] - walk.position[0], next[1] - walk.position[1])
      walk.position = next
      walk.heading += turn(walk.heading, Math.atan2(dx, -dz)) * Math.min(1, dt * 12)
      walk.moved = true
    }

    walk.stride += travelled * (run ? 1.7 : 2.6)
    const wanted = travelled > 0.001 ? (run ? 1.25 : 1) : 0
    walk.amount += (wanted - walk.amount) * Math.min(1, dt * 10)
    poseStudent(rig.current, walk.stride, walk.amount)

    const [x, z] = walk.position
    group.current?.position.set(x, 0, z)
    group.current?.rotation.set(0, Math.PI - walk.heading, 0)

    // Follow camera: pulled in immediately by a wall, eased back out afterwards.
    const { head, eye } = scratch
    head.set(x, HEAD_M, z)
    const flat = Math.cos(walk.pitch) * BOOM_M
    eye.set(x - Math.sin(walk.yaw) * flat, HEAD_M + Math.sin(walk.pitch) * BOOM_M, z + Math.cos(walk.yaw) * flat)
    const free = Math.max(0.8, clearFraction(walls, head, eye) * BOOM_M - 0.5)
    walk.boom = free < walk.boom ? free : walk.boom + (free - walk.boom) * Math.min(1, dt * 5)
    camera.position.copy(head).lerp(eye, walk.boom / BOOM_M)
    camera.position.y = Math.max(0.7, camera.position.y)
    camera.lookAt(head)
    camera.updateMatrixWorld()

    const easing = Math.abs(wanted - walk.amount) > 0.01 || free - walk.boom > 0.05
    if (strength > 0.02 || easing) invalidate()
  })

  return (
    <group ref={group} name="student">
      <Student rig={rig} />
    </group>
  )
}
