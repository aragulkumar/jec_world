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
import { Motion } from './Motion'
import { clothMaterial, sprayMaterial } from './motionShaders'

/** One square of netting, used as an alpha map: white threads on black. */
function netTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 32
  const context = canvas.getContext('2d') as CanvasRenderingContext2D
  context.fillStyle = '#000000'
  context.fillRect(0, 0, 32, 32)
  context.fillStyle = '#ffffff'
  context.fillRect(0, 0, 32, 3)
  context.fillRect(0, 0, 3, 32)
  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.anisotropy = 4
  return texture
}

/** One repeat of the avenue's kerb paint: a dark green block and a cream one. */
function kerbTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 2
  canvas.height = 1
  const context = canvas.getContext('2d') as CanvasRenderingContext2D
  context.fillStyle = '#2f5a3a'
  context.fillRect(0, 0, 1, 1)
  context.fillStyle = '#e4dfc4'
  context.fillRect(1, 0, 1, 1)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = THREE.RepeatWrapping
  texture.magFilter = THREE.NearestFilter
  texture.anisotropy = 4
  return texture
}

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
  const [mesh, stripes] = useDisposable(useMemo(() => [netTexture(), kerbTexture()], []))
  const materials = useDisposable(
    useMemo(
      () => ({
        solid: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86 }),
        glow: glowingPaint(),
        ground: addGrain(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), 0.24),
        water: sprayMaterial(),
        cloth: clothMaterial(),
        // Blended rather than cut out, so a distant net fades to a faint screen instead of shimmering.
        net: new THREE.MeshLambertMaterial({ vertexColors: true, alphaMap: mesh, transparent: true, depthWrite: false, side: THREE.DoubleSide }),
        kerbs: new THREE.MeshStandardMaterial({ map: stripes, roughness: 0.85 }),
      }),
      [mesh, stripes],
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
      <mesh name="landmarks-nets" geometry={geometry.net} material={materials.net} dispose={null} />
      <mesh name="landmarks-kerbs" geometry={geometry.kerbs} material={materials.kerbs} receiveShadow dispose={null} />
      <Motion quality={quality} />
    </group>
  )
}
