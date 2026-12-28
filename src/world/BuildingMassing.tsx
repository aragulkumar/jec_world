/** Buildings with their signs and finials. Those close to the viewer change to a more detailed model. */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { Quality } from '../contracts'
import type { Structure } from '../data/campus'
import { facadeMaterials } from './buildings/facadeMaterial'
import { finialGeometry } from './buildings/finial'
import { HIGHLIGHT } from './config'
import { dropFacade, FACADE_DETAIL, facadeFor, type FinialPlacement, type SignPlacement } from './facade'
import { ribbonGeometry } from './geometry'
import { Instances } from './Instances'
import { shadeState } from './light/shade'
import { patchMaterial, type MaterialPatch } from './materials/patch'
import { surfaceMaterial } from './materials/surfaceShader'
import { useDisposable, type InstanceSetup } from './resources'
import { drawingSheet, drawnTexture } from './textures'

interface BuildingMassingProps {
  buildings: Structure[]
  selectedId: string | null
  quality: Quality
}

/** Distance at which a building changes to its near model, and how much farther out it changes back. */
const NEAR_M: Record<Quality, number> = { high: 95, low: 45 }
const HYSTERESIS_M = 15

function drawSign(sign: SignPlacement, width: number, height: number): HTMLCanvasElement {
  const context = drawingSheet(width, height)
  const { canvas } = context
  if (sign.ground !== null) {
    context.fillStyle = sign.ground ?? '#fbfaf5'
    context.fillRect(0, 0, canvas.width, canvas.height)
  }
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  const lines = sign.text.toUpperCase().split('\n')
  // Free-standing letters fill their whole height and are spread over the width.
  const free = sign.ground === null
  let size = (canvas.height * (free ? 1.3 : 0.72)) / lines.length
  const setFont = () => (context.font = `700 ${size}px "Instrument Sans Variable", sans-serif`)
  setFont()
  const widest = Math.max(...lines.map((line) => context.measureText(line).width))
  if (widest > canvas.width * 0.94) size *= (canvas.width * 0.94) / widest
  else if (free) context.letterSpacing = `${Math.floor((canvas.width * 0.94 - widest) / sign.text.length)}px`
  setFont()
  const inks = [sign.ink ?? '#1d4c8f'].flat()
  lines.forEach((line, index) => {
    context.fillStyle = inks[index % inks.length]
    context.fillText(line, canvas.width / 2, ((index + 0.5) * canvas.height) / lines.length)
  })
  return canvas
}

function signTexture(gl: THREE.WebGLRenderer, sign: SignPlacement): THREE.Texture {
  const width = sign.ground === null ? 2048 : 1024
  const height = Math.max(64, Math.round((width * sign.height) / sign.width))
  const texture = drawnTexture(gl, () => drawSign(sign, width, height), width, height)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

/** Painted boards and letters, lit a little by their own lamp after dark; `emissive` is how much of it falls on them. */
const SIGN: MaterialPatch = { key: 'sign', color: 'totalEmissiveRadiance = diffuseColor.rgb * emissive * lampLevel * 0.16;' }

/** Only free letters are cut out and seen from behind, but this way boards share their shader program. */
export const signMaterial = (map: THREE.Texture, lit = 1) =>
  patchMaterial(new THREE.MeshStandardMaterial({ map, color: '#e8e6e0', emissive: new THREE.Color(lit, lit, lit), roughness: 0.55, alphaTest: 0.4, side: THREE.DoubleSide }), SIGN)

function Sign({ sign }: { sign: SignPlacement }) {
  const gl = useThree((state) => state.gl)
  const parts = useDisposable(
    useMemo(() => {
      const map = signTexture(gl, sign)
      return { map, geometry: new THREE.PlaneGeometry(sign.width, sign.height), material: signMaterial(map) }
    }, [gl, sign]),
  )
  return (
    <mesh
      name={`sign-${sign.id}`}
      position={[sign.x, sign.y, sign.z]}
      rotation={[0, sign.yaw, 0]}
      geometry={parts.geometry}
      material={parts.material}
      dispose={null}
    />
  )
}

function SelectionOutline({ building }: { building: Structure }) {
  const geometry = useMemo(() => {
    const rings = building.geometry.polygons.map((polygon) => [...polygon[0], polygon[0][0]])
    // Half of the ribbon sits under the walls, leaving a thin rim around the base.
    return ribbonGeometry(rings, 2.6, 0.4)
  }, [building.geometry.polygons])
  useEffect(() => () => geometry.dispose(), [geometry])
  return (
    <mesh name="selection-outline" geometry={geometry}>
      <meshBasicMaterial color={HIGHLIGHT} side={THREE.DoubleSide} toneMapped={false} />
    </mesh>
  )
}

const finialSetup = ({ x, y, z, yaw, color }: FinialPlacement): InstanceSetup => ({ position: [x, y, z], yaw, color })

export function BuildingMassing({ buildings, selectedId, quality }: BuildingMassingProps) {
  const invalidate = useThree((state) => state.invalidate)
  const base = FACADE_DETAIL[quality]
  const models = useMemo(() => buildings.map((building) => ({ building, facade: facadeFor(building, base) })), [buildings, base])
  useEffect(
    () => () => {
      for (const { building, facade } of models) {
        facade.geometry.dispose()
        dropFacade(building, base)
      }
    },
    [base, models],
  )

  /** Buildings now shown with their near model. */
  const [close, setClose] = useState<ReadonlySet<Structure>>(new Set())
  const shown = useRef(close)
  // Only once the coarser model is in place: a shape that is drawn once more after it has gone would go up to the card again.
  const kept = useRef(close)
  useEffect(() => {
    for (const building of kept.current) if (!close.has(building)) dropFacade(building, 'near')
    kept.current = close
  }, [close])
  useEffect(
    () => () => {
      for (const building of kept.current) dropFacade(building, 'near')
    },
    [],
  )
  useFrame(({ camera }) => {
    const before = shown.current
    const now = models.filter(({ building, facade }) => {
      if (!facade.geometry.boundingBox) facade.geometry.computeBoundingBox()
      const reach = NEAR_M[quality] + (before.has(building) ? HYSTERESIS_M : 0)
      return (facade.geometry.boundingBox as THREE.Box3).distanceToPoint(camera.position) < reach
    })
    if (now.length === before.size && now.every(({ building }) => before.has(building))) return
    shown.current = new Set(now.map(({ building }) => building))
    setClose(shown.current)
  })

  const finials = useMemo(() => {
    const near: InstanceSetup[] = []
    const far: InstanceSetup[] = []
    for (const { building, facade } of models) (close.has(building) ? near : far).push(...facade.finials.map(finialSetup))
    return { near, far }
  }, [models, close])
  const shapes = useDisposable(
    useMemo(() => ({ near: finialGeometry('near'), far: finialGeometry(quality === 'high' ? 'far' : 'least') }), [quality]),
  )
  const paint = useDisposable(useMemo(() => ({ finial: surfaceMaterial() }), []))

  const facades = useMemo(() => facadeMaterials(HIGHLIGHT), [])
  useEffect(
    () => () => {
      facades.wall.dispose()
      facades.selected.dispose()
    },
    [facades],
  )

  // The shadows are drawn anew once the finer or coarser shapes are in place.
  useEffect(() => {
    shadeState.stale = true
    invalidate()
  }, [close, invalidate, models])
  useEffect(() => invalidate(), [invalidate, selectedId])

  const selected = buildings.find((building) => building.id === selectedId)
  return (
    <>
      <group name="buildings">
        {models.map(({ building, facade }) => (
          <mesh
            key={building.id}
            name={`building-${building.number ?? 'unnumbered'}-${building.id}`}
            geometry={(close.has(building) ? facadeFor(building, 'near') : facade).geometry}
            material={building.id === selectedId ? facades.selected : facades.wall}
            castShadow
            receiveShadow
            dispose={null}
            // Without an id the picker takes a tap on it as a tap on nothing.
            userData={building.number === null ? {} : { osmId: building.id, number: building.number }}
          />
        ))}
      </group>
      <group name="facade-details">
        <Instances name="finials" items={finials.far} geometry={shapes.far} material={paint.finial} castShadow />
        <Instances name="finials-near" items={finials.near} geometry={shapes.near} material={paint.finial} castShadow />
        {models.flatMap((model) => model.facade.signs).map((sign) => (
          <Sign key={sign.id} sign={sign} />
        ))}
      </group>
      {selected && <SelectionOutline building={selected} />}
    </>
  )
}
