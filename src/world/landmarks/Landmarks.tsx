/**
 * The landmarks seen in the owner's campus video, placed from data/landmarks.json. Everything is
 * merged into a few vertex-coloured meshes so that phones pay very few draw calls for it.
 */
import { useEffect, useMemo } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { Lighting, Quality } from '../../contracts'
import type { CampusData } from '../../data/campus'
import { addGrain } from '../ground'
import { useDisposable } from '../resources'
import { buildLandmarks } from './build'
import { clothMaterial, sprayMaterial } from './motion'

const SIGN_GLOW: Record<Lighting, number> = { day: 0, dusk: 0.35, night: 0.8 }

/** Signs and lamp heads keep their own colour when they light up after dark. */
function glowingPaint() {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, emissive: '#ffffff', emissiveIntensity: 0 })
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vColor.rgb;',
    )
  }
  material.customProgramCacheKey = () => 'landmark-glow'
  return material
}

export function Landmarks({ campus, lighting, quality }: { campus: CampusData; lighting: Lighting; quality: Quality }) {
  const invalidate = useThree((state) => state.invalidate)
  const detail = quality === 'high'
  const geometry = useDisposable(useMemo(() => buildLandmarks(campus, detail), [campus, detail]))
  const materials = useDisposable(
    useMemo(
      () => ({
        solid: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86 }),
        glow: glowingPaint(),
        ground: addGrain(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), 0.24),
        water: sprayMaterial(),
        cloth: clothMaterial(),
      }),
      [],
    ),
  )

  useEffect(() => {
    materials.glow.emissiveIntensity = SIGN_GLOW[lighting]
    invalidate()
  }, [invalidate, lighting, materials])

  return (
    <group name="landmarks">
      <mesh name="landmarks-ground" geometry={geometry.ground} material={materials.ground} receiveShadow dispose={null} />
      <mesh name="landmarks-solid" geometry={geometry.solid} material={materials.solid} castShadow receiveShadow dispose={null} />
      <mesh name="landmarks-glow" geometry={geometry.glow} material={materials.glow} castShadow dispose={null} />
      <mesh name="landmarks-water" geometry={geometry.water} material={materials.water} dispose={null} />
      <mesh name="landmarks-flags" geometry={geometry.cloth} material={materials.cloth} castShadow={detail} dispose={null} />
    </group>
  )
}
