/** Buildings with their signs and finials. Those close to the viewer change to a more detailed model. */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { Lighting, Quality } from '../contracts'
import type { Structure } from '../data/campus'
import { facadeMaterials } from './buildings/facadeMaterial'
import { finialGeometry } from './buildings/finial'
import { HIGHLIGHT } from './config'
import { facadeFor, type FinialPlacement, type SignPlacement } from './facade'
import { ribbonGeometry } from './geometry'
import { Instances } from './Instances'
import { surfaceMaterial } from './materials/surfaceShader'
import { useDisposable, type InstanceSetup } from './resources'

interface BuildingMassingProps {
  buildings: Structure[]
  selectedId: string | null
  lighting: Lighting
  quality: Quality
}

/** Distance at which a building changes to its near model, and how much farther out it changes back. */
const NEAR_M: Record<Quality, number> = { high: 95, low: 45 }
const HYSTERESIS_M = 15

function signTexture(sign: SignPlacement): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = sign.ground === null ? 2048 : 1024
  canvas.height = Math.max(64, Math.round((canvas.width * sign.height) / sign.width))
  const context = canvas.getContext('2d') as CanvasRenderingContext2D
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
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

function Sign({ sign, lighting }: { sign: SignPlacement; lighting: Lighting }) {
  const texture = useMemo(() => signTexture(sign), [sign])
  useEffect(() => () => texture.dispose(), [texture])
  return (
    <mesh name={`sign-${sign.id}`} position={[sign.x, sign.y, sign.z]} rotation={[0, sign.yaw, 0]}>
      <planeGeometry args={[sign.width, sign.height]} />
      <meshBasicMaterial
        map={texture}
        color={lighting === 'night' ? '#c9c4b4' : '#e8e6e0'}
        alphaTest={sign.ground === null ? 0.4 : 0}
        side={sign.ground === null ? THREE.DoubleSide : THREE.FrontSide}
      />
    </mesh>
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
      <meshBasicMaterial color={HIGHLIGHT} side={THREE.DoubleSide} />
    </mesh>
  )
}

const finialSetup = ({ x, y, z, yaw, color }: FinialPlacement): InstanceSetup => ({ position: [x, y, z], yaw, color })

export function BuildingMassing({ buildings, selectedId, lighting, quality }: BuildingMassingProps) {
  const invalidate = useThree((state) => state.invalidate)
  const base = quality === 'high' ? 'fine' : 'coarse'
  const models = useMemo(() => buildings.map((building) => ({ building, facade: facadeFor(building, base) })), [buildings, base])
  useEffect(
    () => () => {
      for (const { facade } of models) facade.geometry.dispose()
    },
    [models],
  )

  /** Buildings now shown with their near model. */
  const [close, setClose] = useState<ReadonlySet<Structure>>(new Set())
  const shown = useRef(close)
  useEffect(
    () => () => {
      for (const building of shown.current) facadeFor(building, 'near').geometry.dispose()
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
    for (const building of before) if (!shown.current.has(building)) facadeFor(building, 'near').geometry.dispose()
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
  const paint = useDisposable(useMemo(() => ({ finial: surfaceMaterial({ vertexColors: true }, { panel: true }) }), []))

  const facades = useMemo(() => facadeMaterials(HIGHLIGHT), [])
  useEffect(
    () => () => {
      facades.wall.dispose()
      facades.selected.dispose()
    },
    [facades],
  )
  facades.setLighting(lighting)

  useEffect(() => invalidate(), [invalidate, selectedId, lighting, quality])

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
        <Instances name="finials" items={finials.far} geometry={shapes.far} material={paint.finial} />
        <Instances name="finials-near" items={finials.near} geometry={shapes.near} material={paint.finial} castShadow={quality === 'high'} />
        {models.flatMap((model) => model.facade.signs).map((sign) => (
          <Sign key={sign.id} sign={sign} lighting={lighting} />
        ))}
      </group>
      {selected && <SelectionOutline building={selected} />}
    </>
  )
}
