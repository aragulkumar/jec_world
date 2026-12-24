import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import type { Vec2 } from '../data/campus'
import { runtimeState } from './debug'

const FOV_DEGREES = 38
const MIN_DISTANCE = 55
const MAX_DISTANCE = 6500
const FIT_PADDING_TOP_M = 16
const TARGET = new THREE.Vector3(0, 0, 0)
const UP = new THREE.Vector3(0, 1, 0)

interface CameraRigProps {
  boundary: Vec2[]
  extent: { minX: number; maxX: number; minZ: number; maxZ: number }
  resetToken: number
}

interface FitResult {
  distance: number
}

interface ViewPreset {
  direction: THREE.Vector3
  fill: number
}

/** Portrait screens use a higher, more top-down view so the campus fills the available width. */
function viewPreset(aspect: number): ViewPreset {
  const compact = aspect < 0.85
  const azimuth = THREE.MathUtils.degToRad(compact ? 22 : 36)
  const polar = THREE.MathUtils.degToRad(compact ? 34 : 51)
  return {
    direction: new THREE.Vector3(
      Math.sin(polar) * Math.sin(azimuth),
      Math.cos(polar),
      Math.sin(polar) * Math.cos(azimuth),
    ),
    fill: compact ? 0.93 : 0.9,
  }
}

/** OrbitControls keeps damping momentum in private fields; clear it so Reset lands exactly on the fit. */
function clearOrbitMomentum(controls: OrbitControls) {
  const internals = controls as unknown as { _sphericalDelta?: THREE.Spherical; _panOffset?: THREE.Vector3 }
  internals._sphericalDelta?.set(0, 0, 0)
  internals._panOffset?.set(0, 0, 0)
}

function computeFit(boundary: Vec2[], aspect: number, direction: THREE.Vector3, fill: number): FitResult {
  const forward = direction.clone().negate()
  const right = new THREE.Vector3().crossVectors(forward, UP).normalize()
  const cameraUp = new THREE.Vector3().crossVectors(right, forward).normalize()
  const tanHalfVertical = Math.tan(THREE.MathUtils.degToRad(FOV_DEGREES) / 2)
  const tanVertical = tanHalfVertical * fill
  const tanHorizontal = tanHalfVertical * Math.max(aspect, 0.2) * fill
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

export function CameraRig({ boundary, extent, resetToken }: CameraRigProps) {
  const camera = useThree((state) => state.camera) as THREE.PerspectiveCamera
  const gl = useThree((state) => state.gl)
  const size = useThree((state) => state.size)
  const invalidate = useThree((state) => state.invalidate)
  const controlsRef = useRef<OrbitControls | null>(null)
  const sizeRef = useRef(size)
  sizeRef.current = size
  const clampBox = useMemo(
    () => ({
      minX: extent.minX - 80,
      maxX: extent.maxX + 80,
      minZ: extent.minZ - 80,
      maxZ: extent.maxZ + 80,
    }),
    [extent],
  )

  useEffect(() => {
    camera.fov = FOV_DEGREES
    camera.near = 5
    camera.far = 15000
    camera.updateProjectionMatrix()

    const controls = new OrbitControls(camera, gl.domElement)
    controls.target.copy(TARGET)
    controls.enableDamping = true
    controls.dampingFactor = 0.08
    controls.rotateSpeed = 0.58
    controls.zoomSpeed = 0.9
    controls.panSpeed = 0.8
    controls.screenSpacePanning = false
    controls.minDistance = MIN_DISTANCE
    controls.maxDistance = MAX_DISTANCE
    controls.minPolarAngle = 0.18
    controls.maxPolarAngle = Math.PI / 2 - 0.055
    controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN }
    controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN }
    controlsRef.current = controls

    const onChange = () => invalidate()
    controls.addEventListener('change', onChange)
    invalidate()

    return () => {
      controls.removeEventListener('change', onChange)
      controls.dispose()
      controlsRef.current = null
    }
  }, [camera, gl, invalidate])

  useEffect(() => {
    const controls = controlsRef.current
    if (!controls) return
    const { width, height } = sizeRef.current
    const aspect = width / Math.max(height, 1)
    const preset = viewPreset(aspect)
    const { distance } = computeFit(boundary, aspect, preset.direction, preset.fill)
    clearOrbitMomentum(controls)
    controls.target.copy(TARGET)
    camera.position.copy(TARGET).addScaledVector(preset.direction, distance)
    camera.near = Math.max(0.5, Math.min(120, distance * 0.02))
    camera.far = 15000
    camera.updateProjectionMatrix()
    camera.lookAt(TARGET)
    controls.update()
    invalidate()
  }, [boundary, camera, invalidate, resetToken])

  useFrame(() => {
    const controls = controlsRef.current
    if (!controls) return
    controls.update()
    runtimeState.target.copy(controls.target)

    const target = controls.target
    const clampedX = THREE.MathUtils.clamp(target.x, clampBox.minX, clampBox.maxX)
    const clampedZ = THREE.MathUtils.clamp(target.z, clampBox.minZ, clampBox.maxZ)
    const clampedY = THREE.MathUtils.clamp(target.y, 0, 24)
    if (clampedX !== target.x || clampedY !== target.y || clampedZ !== target.z) {
      const offset = camera.position.clone().sub(target)
      target.set(clampedX, clampedY, clampedZ)
      camera.position.copy(target).add(offset)
      controls.update()
      invalidate()
    }

    const distance = camera.position.distanceTo(target)
    const near = THREE.MathUtils.clamp(distance * 0.02, 0.5, 120)
    if (Math.abs(camera.near - near) > 0.01) {
      camera.near = near
      camera.updateProjectionMatrix()
    }
  })

  return null
}
