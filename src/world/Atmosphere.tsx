import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import type { Lighting, Quality } from '../contracts'
import { focusView } from './focus'
import { Sky } from './Sky'
import { SKY } from './skyPresets'

/** Half-width of the area the sun shadow covers: the whole campus, or the close view. */
const WIDE_M = 620
const CLOSE_M = 80

export function Atmosphere({ lighting, quality }: { lighting: Lighting; quality: Quality }) {
  const invalidate = useThree((state) => state.invalidate)
  const preset = SKY[lighting]
  const sun = useRef<THREE.DirectionalLight>(null)

  const fitted = useRef('')

  // The scenery never moves, so the shadow map is redrawn only when the light, the detail or the
  // covered area changes.
  useEffect(() => {
    fitted.current = ''
    invalidate()
  }, [invalidate, lighting, quality])

  // Close up, the same shadow map covers a small area around the focus, so shadows turn sharp.
  useFrame(() => {
    const light = sun.current
    if (!light) return
    const { active, x, z } = focusView
    const key = active ? `${Math.round(x)},${Math.round(z)}` : 'wide'
    if (key === fitted.current) return
    fitted.current = key
    const half = active ? CLOSE_M : WIDE_M
    const direction = new THREE.Vector3(...preset.sunPosition).normalize()
    light.target.position.set(active ? x : 0, 0, active ? z : 0)
    light.target.updateMatrixWorld()
    light.position.copy(light.target.position).addScaledVector(direction, 600)
    const camera = light.shadow.camera
    camera.left = camera.bottom = -half
    camera.right = camera.top = half
    camera.updateProjectionMatrix()
    light.shadow.normalBias = active ? 0.12 : 0.7
    light.shadow.radius = active ? 3 : 1
    light.shadow.needsUpdate = true
    invalidate()
  })

  return (
    <>
      <color attach="background" args={[preset.horizon]} />
      <Sky lighting={lighting} />
      <hemisphereLight args={[preset.hemiSky, preset.hemiGround, preset.hemi]} />
      {/* The sun comes first: the walls read it at index 0. */}
      <directionalLight
        ref={sun}
        castShadow={quality === 'high'}
        shadow-autoUpdate={false}
        intensity={preset.sunIntensity}
        color={preset.sun}
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-near={20}
        shadow-camera-far={2400}
        shadow-bias={-0.0004}
      />
      {/* Soft fill from the opposite side so shaded white facades still read as white. */}
      <directionalLight
        position={[-preset.sunPosition[0], preset.sunPosition[1] * 0.6, -preset.sunPosition[2]]}
        intensity={preset.sunIntensity * preset.fill}
        color={preset.hemiSky}
      />
    </>
  )
}
