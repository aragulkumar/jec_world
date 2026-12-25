import { useEffect, useRef } from 'react'
import type * as THREE from 'three'
import { useThree } from '@react-three/fiber'
import type { Lighting, Quality } from '../contracts'

const PRESETS: Record<
  Lighting,
  { sky: string; hemiSky: string; hemiGround: string; hemi: number; sun: string; sunIntensity: number; sunPosition: [number, number, number] }
> = {
  // Low, warm morning sun: long shadows and golden walls.
  day: {
    sky: '#d9e0dc',
    hemiSky: '#e8edf6',
    hemiGround: '#b7a686',
    hemi: 1.25,
    sun: '#ffdca6',
    sunIntensity: 2.7,
    sunPosition: [520, 290, 250],
  },
  dusk: {
    sky: '#e5ab84',
    hemiSky: '#d8bccb',
    hemiGround: '#7a6c60',
    hemi: 1.3,
    sun: '#ff9a55',
    sunIntensity: 2.3,
    sunPosition: [-620, 220, 180],
  },
  night: {
    sky: '#0d1830',
    hemiSky: '#6f86bd',
    hemiGround: '#1c2230',
    hemi: 0.9,
    sun: '#93aee6',
    sunIntensity: 0.45,
    sunPosition: [260, 520, -200],
  },
}

export const SKY: Record<Lighting, string> = { day: PRESETS.day.sky, dusk: PRESETS.dusk.sky, night: PRESETS.night.sky }

export function Atmosphere({ lighting, quality }: { lighting: Lighting; quality: Quality }) {
  const invalidate = useThree((state) => state.invalidate)
  const preset = PRESETS[lighting]
  const sun = useRef<THREE.DirectionalLight>(null)

  // The scenery never moves, so the shadow map is redrawn only when the light or detail changes.
  useEffect(() => {
    if (sun.current) sun.current.shadow.needsUpdate = true
    invalidate()
  }, [invalidate, lighting, quality])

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
