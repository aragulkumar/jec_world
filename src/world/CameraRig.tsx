import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import type { FlightRequest, FocusRequest } from '../contracts'
import { appearance } from '../data/appearance'
import type { BuildingView, Vec2 } from '../data/campus'
import { ORBIT_LIMITS, type Pose } from '../sim/flight'
import { runtimeState } from './debug'
import { measureFraming } from './framing'
import { wantsCalm } from './motion/calm'
import { useFlight } from './motion/useFlight'

const FOV_DEGREES = 38
const { minDistance: MIN_DISTANCE, maxDistance: MAX_DISTANCE, slackM: SLACK_M } = ORBIT_LIMITS
const FIT_PADDING_TOP_M = 16
const TARGET = new THREE.Vector3(0, 0, 0)
const FLIGHT_MS = 900
const SHIFT_MS = 350
/** The view glides on after a drag. This much of the way is still ahead of it a sixtieth of a second later. */
const GLIDE = 0.92
const FACING_AZIMUTH: Record<string, number> = { S: 0, E: Math.PI / 2, N: Math.PI, W: -Math.PI / 2 }
const UP = new THREE.Vector3(0, 1, 0)

interface CameraRigProps {
  boundary: Vec2[]
  extent: { minX: number; maxX: number; minZ: number; maxZ: number }
  resetToken: number
  buildings: BuildingView[]
  focus: FocusRequest | null
  selectedId: string | null
  /** walk mode owns the camera; the orbit view is remembered and restored afterwards */
  walking: boolean
  /** the opening or the tour; see useFlight */
  flight?: FlightRequest | null
  onFlightEnd?: () => void
  /** the flight waits at its beginning */
  held: boolean
}

interface Flight {
  start: number
  fromTarget: THREE.Vector3
  toTarget: THREE.Vector3
  from: THREE.Spherical
  to: THREE.Spherical
}

interface FitResult {
  distance: number
}

interface ViewPreset {
  direction: THREE.Vector3
  fillX: number
  fillY: number
}

/**
 * Landscape uses a fixed three-quarter view. Portrait searches for the compass heading that
 * makes the campus largest on a narrow screen, keeping clear of the HUD above and legend below.
 */
function viewPreset(boundary: Vec2[], aspect: number): ViewPreset {
  const compact = aspect < 0.85
  const polar = THREE.MathUtils.degToRad(compact ? 30 : 51)
  const direction = (azimuth: number) =>
    new THREE.Vector3(Math.sin(polar) * Math.sin(azimuth), Math.cos(polar), Math.sin(polar) * Math.cos(azimuth))
  if (!compact) return { direction: direction(THREE.MathUtils.degToRad(36)), fillX: 0.9, fillY: 0.9 }

  let best: ViewPreset = { direction: direction(0), fillX: 0.91, fillY: 0.56 }
  let bestDistance = Infinity
  for (let degrees = -180; degrees < 180; degrees += 5) {
    const candidate = { ...best, direction: direction(THREE.MathUtils.degToRad(degrees)) }
    // A small penalty breaks near-ties in favour of the more north-up heading.
    const distance = computeFit(boundary, aspect, candidate).distance * (1 + Math.abs(degrees) / 6000)
    if (distance < bestDistance) {
      bestDistance = distance
      best = candidate
    }
  }
  return best
}

/** OrbitControls keeps damping momentum in private fields; clear it so Reset lands exactly on the fit. */
function clearOrbitMomentum(controls: OrbitControls) {
  const internals = controls as unknown as { _sphericalDelta?: THREE.Spherical; _panOffset?: THREE.Vector3 }
  internals._sphericalDelta?.set(0, 0, 0)
  internals._panOffset?.set(0, 0, 0)
}

function computeFit(boundary: Vec2[], aspect: number, { direction, fillX, fillY }: ViewPreset): FitResult {
  const forward = direction.clone().negate()
  const right = new THREE.Vector3().crossVectors(forward, UP).normalize()
  const cameraUp = new THREE.Vector3().crossVectors(right, forward).normalize()
  const tanHalfVertical = Math.tan(THREE.MathUtils.degToRad(FOV_DEGREES) / 2)
  const tanVertical = tanHalfVertical * fillY
  const tanHorizontal = tanHalfVertical * Math.max(aspect, 0.2) * fillX
  let distance = 0
  const offset = new THREE.Vector3()

  for (const [x, z] of boundary) {
    for (const y of [0, FIT_PADDING_TOP_M]) {
      offset.set(x, y, z).sub(TARGET)
      const alongForward = offset.dot(forward)
      distance = Math.max(
        distance,
        Math.abs(offset.dot(right)) / tanHorizontal - alongForward,
        Math.abs(offset.dot(cameraUp)) / tanVertical - alongForward,
      )
    }
  }
  return { distance: THREE.MathUtils.clamp(distance, MIN_DISTANCE, MAX_DISTANCE) }
}

/** The view of the whole campus: what the app opens on and Reset returns to. */
function overviewPose(boundary: Vec2[], aspect: number): Pose & { distance: number } {
  const preset = viewPreset(boundary, aspect)
  const { distance } = computeFit(boundary, aspect, preset)
  return { position: TARGET.clone().addScaledVector(preset.direction, distance).toArray(), target: TARGET.toArray(), distance }
}

export function CameraRig({ boundary, extent, resetToken, buildings, focus, selectedId, walking, flight, onFlightEnd, held }: CameraRigProps) {
  const camera = useThree((state) => state.camera) as THREE.PerspectiveCamera
  const gl = useThree((state) => state.gl)
  const size = useThree((state) => state.size)
  const invalidate = useThree((state) => state.invalidate)
  const controlsRef = useRef<OrbitControls | null>(null)
  const flightRef = useRef<Flight | null>(null)
  const walkingRef = useRef(walking)
  walkingRef.current = walking
  const shift = useRef({ x: 0, y: 0, goalX: 0, goalY: 0, fromX: 0, fromY: 0, toX: 0, toY: 0, start: 0, applied: '' })
  const savedPose = useRef<THREE.Vector3 | null>(null)
  const sizeRef = useRef(size)
  sizeRef.current = size
  const clampBox = useMemo(
    () => ({
      minX: extent.minX - SLACK_M,
      maxX: extent.maxX + SLACK_M,
      minZ: extent.minZ - SLACK_M,
      maxZ: extent.maxZ + SLACK_M,
    }),
    [extent],
  )
  const flyStep = useFlight({
    flight,
    onFlightEnd,
    held,
    walking,
    buildings,
    controls: controlsRef,
    overview: () => overviewPose(boundary, sizeRef.current.width / Math.max(sizeRef.current.height, 1)),
  })

  useEffect(() => {
    camera.fov = FOV_DEGREES
    camera.near = 5
    camera.far = 15000
    camera.updateProjectionMatrix()

    const controls = new OrbitControls(camera, gl.domElement)
    controls.target.copy(TARGET)
    controls.enableDamping = true
    controls.dampingFactor = 1 - GLIDE
    controls.rotateSpeed = 0.58
    controls.zoomSpeed = 0.9
    controls.panSpeed = 0.8
    controls.screenSpacePanning = false
    controls.minDistance = MIN_DISTANCE
    controls.maxDistance = MAX_DISTANCE
    controls.minPolarAngle = ORBIT_LIMITS.minPolar
    controls.maxPolarAngle = ORBIT_LIMITS.maxPolar
    controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN }
    controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN }
    controlsRef.current = controls

    // Any direct input takes the camera back from a running fly-to.
    const cancelFlight = () => {
      flightRef.current = null
    }
    gl.domElement.addEventListener('pointerdown', cancelFlight)
    gl.domElement.addEventListener('wheel', cancelFlight, { passive: true })

    const onChange = () => invalidate()
    controls.addEventListener('change', onChange)
    invalidate()

    return () => {
      gl.domElement.removeEventListener('pointerdown', cancelFlight)
      gl.domElement.removeEventListener('wheel', cancelFlight)
      controls.removeEventListener('change', onChange)
      controls.dispose()
      controlsRef.current = null
    }
  }, [camera, gl, invalidate])

  useEffect(() => {
    const controls = controlsRef.current
    if (!controls) return
    const { width, height } = sizeRef.current
    const { position: home, distance } = overviewPose(boundary, width / Math.max(height, 1))
    flightRef.current = null
    shift.current.goalX = shift.current.goalY = 0
    clearOrbitMomentum(controls)
    controls.target.copy(TARGET)
    const position = new THREE.Vector3(...home)
    if (walkingRef.current) {
      savedPose.current = position
      return
    }
    camera.position.copy(position)
    camera.near = Math.max(0.5, Math.min(120, distance * 0.02))
    camera.far = 15000
    camera.updateProjectionMatrix()
    camera.lookAt(TARGET)
    controls.update()
    // Report the move now rather than on the next frame, which can be a while away on a slow device.
    runtimeState.target.copy(controls.target)
    invalidate()
  }, [boundary, camera, invalidate, resetToken])

  useEffect(() => {
    const controls = controlsRef.current
    if (!controls || !walking) return
    flightRef.current = null
    clearOrbitMomentum(controls)
    controls.enabled = false
    savedPose.current ??= camera.position.clone()
    return () => {
      controls.enabled = true
      if (savedPose.current) camera.position.copy(savedPose.current)
      savedPose.current = null
      camera.lookAt(controls.target)
      controls.update()
      invalidate()
    }
  }, [camera, invalidate, walking])

  // A tour takes the whole canvas: drop a fly-to and momentum that would fight it.
  useEffect(() => {
    if (!flight || !controlsRef.current) return
    flightRef.current = null
    shift.current.goalX = shift.current.goalY = 0
    clearOrbitMomentum(controlsRef.current)
  }, [flight])

  // A layout effect so the very next frame already shows the move, however slow frames are.
  useLayoutEffect(() => {
    const controls = controlsRef.current
    if (!controls || !focus || walkingRef.current) return
    const building = buildings.find((candidate) => candidate.id === focus.id)
    if (!building) return

    const points = building.geometry.polygons.flatMap((polygon) => polygon[0])
    const xs = points.map((point) => point[0])
    const zs = points.map((point) => point[1])
    const toTarget = new THREE.Vector3(
      (Math.min(...xs) + Math.max(...xs)) / 2,
      building.heightM / 2,
      (Math.min(...zs) + Math.max(...zs)) / 2,
    )
    const radius = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs), building.heightM) / 2
    // Fit inside whatever the details and directory panels leave uncovered.
    const framing = measureFraming(gl.domElement)
    const pixels = Math.tan(THREE.MathUtils.degToRad(FOV_DEGREES) / 2) / Math.max(sizeRef.current.height, 1)
    const halfAngle = Math.atan(pixels * Math.min(framing.width, framing.height))

    const from = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target))
    // Look at the entrance side when one is described, otherwise keep the current heading.
    const facing = appearance.buildings[building.id]?.portico?.facing
    let theta = facing ? FACING_AZIMUTH[facing] + 0.35 : from.theta
    theta = from.theta + Math.atan2(Math.sin(theta - from.theta), Math.cos(theta - from.theta))
    const to = new THREE.Spherical(
      THREE.MathUtils.clamp((radius / Math.sin(halfAngle)) * 1.08, MIN_DISTANCE, MAX_DISTANCE),
      THREE.MathUtils.degToRad(62),
      theta,
    )

    clearOrbitMomentum(controls)
    const reduced = wantsCalm()
    shift.current.goalX = framing.shiftX
    shift.current.goalY = framing.shiftY
    if (reduced) {
      // Move now rather than on the next frame, which can be a while away on a slow device.
      flightRef.current = null
      controls.target.copy(toTarget)
      camera.position.setFromSpherical(to).add(toTarget)
      controls.update()
      runtimeState.target.copy(controls.target)
    } else {
      flightRef.current = { start: performance.now(), fromTarget: controls.target.clone(), toTarget, from, to }
    }
    invalidate()
    // focus.token re-triggers a request for the same building.
  }, [buildings, camera, focus, gl, invalidate])

  // Closing the panel gives the full canvas back.
  useEffect(() => {
    if (selectedId === null) shift.current.goalX = shift.current.goalY = 0
    invalidate()
  }, [invalidate, selectedId])

  useFrame((_, seconds) => {
    // Ease the optical centre by wall-clock time, so it settles promptly even at low frame rates.
    // Walk mode always uses the plain centred projection.
    const offset = shift.current
    const goalX = walkingRef.current ? 0 : offset.goalX
    const goalY = walkingRef.current ? 0 : offset.goalY
    const now = performance.now()
    if (goalX !== offset.toX || goalY !== offset.toY) {
      const instant = walkingRef.current || wantsCalm()
      Object.assign(offset, { fromX: offset.x, fromY: offset.y, toX: goalX, toY: goalY, start: instant ? -Infinity : now })
    }
    const progress = THREE.MathUtils.clamp((now - offset.start) / SHIFT_MS, 0, 1)
    const blend = progress * progress * (3 - 2 * progress)
    offset.x = THREE.MathUtils.lerp(offset.fromX, offset.toX, blend)
    offset.y = THREE.MathUtils.lerp(offset.fromY, offset.toY, blend)
    runtimeState.offset = [offset.x, offset.y]
    if (progress < 1) invalidate()
    const { width, height } = sizeRef.current
    const key = `${offset.x.toFixed(1)},${offset.y.toFixed(1)},${width},${height}`
    if (key !== offset.applied) {
      offset.applied = key
      if (offset.x || offset.y) camera.setViewOffset(width, height, offset.x, offset.y, width, height)
      else camera.clearViewOffset()
    }

    const controls = controlsRef.current
    const flying = flyStep()
    if (!controls || walkingRef.current) return
    if (flying) {
      runtimeState.target.copy(controls.target)
      setNear(camera.position.distanceTo(controls.target))
      return
    }
    const move = flightRef.current
    if (move) {
      const t = THREE.MathUtils.clamp((performance.now() - move.start) / FLIGHT_MS, 0, 1)
      const eased = t * t * (3 - 2 * t)
      controls.target.lerpVectors(move.fromTarget, move.toTarget, eased)
      const spherical = new THREE.Spherical(
        THREE.MathUtils.lerp(move.from.radius, move.to.radius, eased),
        THREE.MathUtils.lerp(move.from.phi, move.to.phi, eased),
        THREE.MathUtils.lerp(move.from.theta, move.to.theta, eased),
      )
      camera.position.setFromSpherical(spherical).add(controls.target)
      if (t >= 1) flightRef.current = null
      invalidate()
    }
    // The controls count in pictures: with four a second instead of sixty the view would creep on for half a minute.
    controls.dampingFactor = 1 - GLIDE ** (60 * Math.min(seconds, 0.3))
    controls.update()
    runtimeState.target.copy(controls.target)

    const target = controls.target
    const clampedX = THREE.MathUtils.clamp(target.x, clampBox.minX, clampBox.maxX)
    const clampedZ = THREE.MathUtils.clamp(target.z, clampBox.minZ, clampBox.maxZ)
    const clampedY = THREE.MathUtils.clamp(target.y, 0, ORBIT_LIMITS.maxTargetY)
    if (clampedX !== target.x || clampedY !== target.y || clampedZ !== target.z) {
      const offset = camera.position.clone().sub(target)
      target.set(clampedX, clampedY, clampedZ)
      camera.position.copy(target).add(offset)
      controls.update()
      invalidate()
    }

    setNear(camera.position.distanceTo(target))
  })

  /** The near plane follows the distance, which keeps depth precision both far out and close in. */
  function setNear(distance: number) {
    const near = THREE.MathUtils.clamp(distance * 0.02, 0.5, 120)
    if (Math.abs(camera.near - near) > 0.01) {
      camera.near = near
      camera.updateProjectionMatrix()
    }
  }

  return null
}
