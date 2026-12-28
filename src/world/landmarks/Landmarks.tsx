/**
 * The landmarks seen in the owner's campus video and pictures, placed from data/landmarks.json. Everything is
 * merged into a few vertex-coloured meshes so that phones pay very few draw calls for it.
 */
import { useMemo } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { Quality } from '../../contracts'
import type { CampusData } from '../../data/campus'
import { signMaterial } from '../BuildingMassing'
import { groundMaterial } from '../ground/groundShader'
import { GROUND_ORDER } from '../GroundLayers'
import { Instances } from '../Instances'
import { lend } from '../lend'
import { patchMaterial } from '../materials/patch'
import { surfaceMaterial } from '../materials/surfaceShader'
import { useDisposable } from '../resources'
import { drawingSheet } from '../textures'
import { boardFaces, boardPrint } from './boards'
import { buildLandmarks } from './build'
import { Motion } from './Motion'
import { clothMaterial, clothShade, sprayMaterial } from './motionShaders'
import { THREAD } from './sports'

/** One square of netting, used as an alpha map: white threads on black. */
function netTexture() {
  const context = drawingSheet(32)
  context.fillStyle = '#000000'
  context.fillRect(0, 0, 32, 32)
  context.fillStyle = '#ffffff'
  context.fillRect(0, 0, 32, 32 * THREAD)
  context.fillRect(0, 0, 32 * THREAD, 32)
  const texture = new THREE.CanvasTexture(context.canvas)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.anisotropy = 4
  return texture
}

/** Blended rather than cut out, so a distant net fades to a faint screen instead of shimmering. */
export const netMaterial = (alphaMap: THREE.Texture) =>
  patchMaterial(new THREE.MeshLambertMaterial({ vertexColors: true, alphaMap, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }))

/** Drawn into the shadow map of what moves. */
const MOVES = { moves: true }

export function Landmarks({ campus, quality }: { campus: CampusData; quality: Quality }) {
  const gl = useThree((state) => state.gl)
  const detail = quality === 'high'
  const geometry = useDisposable(useMemo(() => lend(() => buildLandmarks(campus, detail)), [campus, detail]))
  const [mesh] = useDisposable(useMemo(() => [netTexture()], []))
  const boards = useDisposable(
    useMemo(() => {
      const print = boardPrint(gl, detail)
      return { print, faces: boardFaces(), paper: signMaterial(print, 0) }
    }, [gl, detail]),
  )
  const materials = useDisposable(
    useMemo(
      () => ({
        solid: surfaceMaterial(),
        glow: surfaceMaterial({ emissive: '#ffffff', emissiveIntensity: 0.8 }),
        ground: groundMaterial(),
        water: sprayMaterial(),
        cloth: clothMaterial(),
        clothShade: clothShade(),
        net: netMaterial(mesh),
      }),
      [mesh],
    ),
  )

  return (
    <group name="landmarks">
      <mesh name="landmarks-ground" geometry={geometry.ground} material={materials.ground} receiveShadow renderOrder={GROUND_ORDER - 1} dispose={null} />
      <Instances name="landmarks-solid" geometry={geometry.solid} material={materials.solid} castShadow receiveShadow />
      <Instances name="landmarks-glow" geometry={geometry.glow} material={materials.glow} castShadow />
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
      <mesh name="landmarks-boards" geometry={boards.faces} material={boards.paper} dispose={null} />
      <mesh name="landmarks-nets" geometry={geometry.net} material={materials.net} dispose={null} />
      <Motion quality={quality} />
    </group>
  )
}
