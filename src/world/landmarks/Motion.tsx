/**
 * Runs the one clock behind the flags, the jets and the wind in the plants. Rendering is on demand, so frames are asked for only
 * while something that moves is near and in view; the low-quality overview never asks.
 */
import { useEffect, useRef, useState } from 'react'
import { addAfterEffect, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { Quality } from '../../contracts'
import { landmarks } from '../../data/landmarks'
import { canopyView } from '../canopy'
import { breeze, motionClock } from './motionShaders'

const FRAME_MS = 1000 / 30
/** Beyond these distances the flags and jets are too small to be worth drawing for. */
const RANGE_M = { orbit: 180, foot: 130 }

const MOVING = landmarks.structures
  .filter((item) => item.kind === 'flagpole' || item.kind === 'channel')
  .map((item) => new THREE.Sphere(new THREE.Vector3(item.x, item.heightM / 2, item.z), Math.max(item.widthM, item.depthM, item.heightM) / 2))

const REDUCED = '(prefers-reduced-motion: reduce)'

function useReducedMotion() {
  const [reduced, setReduced] = useState(() => window.matchMedia(REDUCED).matches)
  useEffect(() => {
    const query = window.matchMedia(REDUCED)
    const update = () => setReduced(query.matches)
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])
  return reduced
}

export function Motion({ quality }: { quality: Quality }) {
  const invalidate = useThree((state) => state.invalidate)
  const get = useThree((state) => state.get)
  const still = useReducedMotion()
  const last = useRef(0)

  useFrame(() => {
    const now = performance.now()
    const dt = Math.min(0.1, (now - last.current) / 1000)
    last.current = now
    if (!still && !document.hidden) motionClock.value += dt
  })

  useEffect(() => {
    let pending = 0
    const frustum = new THREE.Frustum()
    const matrix = new THREE.Matrix4()
    const ask = () => {
      pending = 0
      invalidate()
    }
    // Looked at after each frame is drawn, when the camera is where that frame showed it.
    const follow = () => {
      if (still || pending || document.hidden) return
      const onFoot = canopyView.active.value > 0.5
      if (!onFoot && quality === 'low') return
      const { camera } = get()
      frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
      const range = onFoot ? RANGE_M.foot : RANGE_M.orbit
      if (breeze.near || MOVING.some((sphere) => camera.position.distanceTo(sphere.center) < range + sphere.radius && frustum.intersectsSphere(sphere))) {
        pending = window.setTimeout(ask, FRAME_MS)
      }
    }
    const stop = addAfterEffect(follow)
    // Start again after the tab was hidden, or when a setting changes what may move.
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
  }, [get, invalidate, quality, still])

  return null
}
