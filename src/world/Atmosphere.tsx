import { useEffect, useRef } from 'react'
import type * as THREE from 'three'
import { useThree } from '@react-three/fiber'
import type { Lighting, Quality } from '../contracts'

const PRESETS: Record<
  Lighting,
  { sky: string; hemiSky: string; hemiGround: string; hemi: number; sun: string; sunIntensity: number; sunPosition: [number, number, number] }
> = {
  day: {
    sky: '#cfe4ee',
    hemiSky: '#f2f6fb',
    hemiGround: '#c6c8bd',
    hemi: 1.45,
    sun: '#fff0da',
    sunIntensity: 2.3,
    sunPosition: [470, 420, 260],
  },
  dusk: {
    sky: '#e6ac8c',
    hemiSky: '#d9b7c4',
    hemiGround: '#5f5a58',
    hemi: 1,
    sun: '#ff9a55',
    sunIntensity: 2.2,
    sunPosition: [-620, 190, 200],
  },
  night: {
    sky: '#0d1830',
    hemiSky: '#6f86bd',
    hemiGround: '#1c2230',
    hemi: 0.65,
    sun: '#93aee6',
    sunIntensity: 0.45,
    sunPosition: [260, 520, -200],
  },
}

export function Atmosphere({ lighting, quality }: { lighting: Lighting; quality: Quality }) {
  const invalidate = useThree((state) => state.invalidate)
  const setDpr = useThree((state) => state.setDpr)
  const dpr = useThree((state) => state.viewport.dpr)
  const preset = PRESETS[lighting]
  const sun = useRef<THREE.DirectionalLight>(null)

  // The scenery never moves, so the shadow map is redrawn only when the light or detail changes.
  useEffect(() => {
    if (sun.current) sun.current.shadow.needsUpdate = true
    invalidate()
  }, [invalidate, lighting, quality])

  // The Canvas re-applies its own dpr prop when the app re-renders, so keep asserting ours.
  useEffect(() => {
    const wanted = quality === 'high' ? Math.min(window.devicePixelRatio, 1.75) : 1
    if (dpr !== wanted) setDpr(wanted)
  }, [dpr, quality, setDpr])

  return (
    <>
      <color attach="background" args={[preset.sky]} />
      <hemisphereLight args={[preset.hemiSky, preset.hemiGround, preset.hemi]} />
      {/* Soft fill from the opposite side so shaded white facades still read as white. */}
      <directionalLight
        position={[-preset.sunPosition[0], preset.sunPosition[1] * 0.6, -preset.sunPosition[2]]}
        intensity={preset.sunIntensity * 0.42}
        color={preset.hemiSky}
      />
      <directionalLight
        ref={sun}
        castShadow={quality === 'high'}
        shadow-autoUpdate={false}
        position={preset.sunPosition}
        intensity={preset.sunIntensity}
        color={preset.sun}
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-near={20}
        shadow-camera-far={2400}
        shadow-camera-left={-620}
        shadow-camera-right={620}
        shadow-camera-top={620}
        shadow-camera-bottom={-620}
        shadow-bias={-0.0004}
        shadow-normalBias={0.7}
      />
    </>
  )
}
