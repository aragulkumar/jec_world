/**
 * The landmarks seen in the owner's campus video, placed from data/landmarks.json. Everything is
 * merged into a few vertex-coloured meshes so that phones pay very few draw calls for it.
 */
import { useMemo } from 'react'
import * as THREE from 'three'
import type { Quality } from '../../contracts'
import type { CampusData } from '../../data/campus'
import { groundMaterial } from '../ground/groundShader'
import { GROUND_ORDER } from '../GroundLayers'
import { patchMaterial } from '../materials/patch'
import { surfaceMaterial } from '../materials/surfaceShader'
import { useDisposable } from '../resources'
import { buildLandmarks } from './build'
import { Motion } from './Motion'
import { clothMaterial, clothShade, sprayMaterial } from './motionShaders'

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

/** Drawn into the shadow map of what moves. */
const MOVES = { moves: true }

export function Landmarks({ campus, quality }: { campus: CampusData; quality: Quality }) {
  const detail = quality === 'high'
  const geometry = useDisposable(useMemo(() => buildLandmarks(campus, detail), [campus, detail]))
  const [mesh, stripes] = useDisposable(useMemo(() => [netTexture(), kerbTexture()], []))
  const materials = useDisposable(
    useMemo(
      () => ({
        solid: surfaceMaterial({ vertexColors: true }, { panel: true }),
        glow: surfaceMaterial({ vertexColors: true, emissive: '#ffffff', emissiveIntensity: 0.8 }, { panel: true, glows: true }),
        ground: groundMaterial(),
        water: sprayMaterial(),
        cloth: clothMaterial(),
        clothShade: clothShade(),
        // Blended rather than cut out, so a distant net fades to a faint screen instead of shimmering.
        net: patchMaterial(new THREE.MeshLambertMaterial({ vertexColors: true, alphaMap: mesh, transparent: true, depthWrite: false, side: THREE.DoubleSide })),
        kerbs: surfaceMaterial({ vertexColors: true, map: stripes }, { panel: true }),
      }),
      [mesh, stripes],
    ),
  )

  return (
    <group name="landmarks">
      <mesh name="landmarks-ground" geometry={geometry.ground} material={materials.ground} receiveShadow renderOrder={GROUND_ORDER - 1} dispose={null} />
      <mesh name="landmarks-solid" geometry={geometry.solid} material={materials.solid} castShadow receiveShadow dispose={null} />
      <mesh name="landmarks-glow" geometry={geometry.glow} material={materials.glow} castShadow dispose={null} />
      <mesh name="landmarks-water" geometry={geometry.water} material={materials.water} dispose={null} />
      <mesh
        name="landmarks-flags"
        geometry={geometry.cloth}
        material={materials.cloth}
        customDepthMaterial={materials.clothShade}
        castShadow
        userData={MOVES}
        dispose={null}
      />
      <mesh name="landmarks-nets" geometry={geometry.net} material={materials.net} dispose={null} />
      <mesh name="landmarks-kerbs" geometry={geometry.kerbs} material={materials.kerbs} receiveShadow dispose={null} />
      <Motion quality={quality} />
    </group>
  )
}
