import { useEffect, useMemo } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { Lighting, Quality } from '../contracts'
import type { Structure } from '../data/campus'
import { facadeMaterials } from './buildings/facadeMaterial'
import { HIGHLIGHT } from './config'
import { facadeFor, type SignPlacement, type WindowPlacement } from './facade'
import { ribbonGeometry } from './geometry'
import { addGrain } from './ground'
import { Instances } from './Instances'
import { useDisposable, type InstanceSetup } from './resources'

interface BuildingMassingProps {
  buildings: Structure[]
  selectedId: string | null
  lighting: Lighting
  quality: Quality
}

/** Flat window opening with its sill at y = 0, one unit wide and tall. */
function openingGeometry(arched: boolean, segments: number): THREE.BufferGeometry {
  const shape = new THREE.Shape()
  shape.moveTo(-0.5, 0)
  shape.lineTo(0.5, 0)
  if (arched) {
    // The arch rise is a quarter of the height, about half the width of a typical opening.
    for (let step = 0; step <= segments; step += 1) {
      const angle = (step / segments) * Math.PI
      shape.lineTo(Math.cos(angle) * 0.5, 0.72 + Math.sin(angle) * 0.28)
    }
  } else {
    shape.lineTo(0.5, 0.86)
    shape.lineTo(-0.5, 0.86)
  }
  return new THREE.ShapeGeometry(shape, 1)
}

/** Little lantern on the parapets: square body, wide eave and a stepped cap with a knob, sides along the wall. */
function finialGeometry(fine: boolean): THREE.BufferGeometry {
  // Half widths of the square sections from the bottom up.
  const full = [
    [0.29, 0],
    [0.29, 0.12],
    [0.34, 0.12],
    [0.34, 0.54],
    [0.52, 0.6],
    [0.52, 0.76],
    [0.4, 0.88],
    [0.2, 1.14],
    [0.07, 1.24],
    [0.06, 1.32],
    [0, 1.4],
  ]
  // Phones keep the silhouette with a third of the triangles.
  const profile = (fine ? full : [full[2], full[3], full[5], full[7], full[10]]).map(([x, y]) => new THREE.Vector2(x * Math.SQRT2, y))
  return new THREE.LatheGeometry(profile, 4).rotateY(Math.PI / 4)
}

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

const paneSetup = (pane: WindowPlacement, inflate: number, lift: number, color: string): InstanceSetup => ({
  position: [
    pane.x + Math.sin(pane.yaw) * lift,
    pane.y - inflate,
    pane.z + Math.cos(pane.yaw) * lift,
  ],
  yaw: pane.yaw,
  scale: [pane.width + inflate * 2, pane.height + inflate * 2, 1],
  color,
})

export function BuildingMassing({ buildings, selectedId, lighting, quality }: BuildingMassingProps) {
  const invalidate = useThree((state) => state.invalidate)
  const fine = quality === 'high'
  const models = useMemo(
    () => buildings.map((building) => ({ building, facade: facadeFor(building, fine) })),
    [buildings, fine],
  )
  useEffect(
    () => () => {
      for (const model of models) model.facade.geometry.dispose()
    },
    [models],
  )

  const materials = useDisposable(
    useMemo(() => {
      const solid = () => addGrain(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 }), 0.3)
      const selected = solid()
      selected.emissive.set(HIGHLIGHT)
      selected.emissiveIntensity = 0.3
      return {
        wall: solid(),
        selected,
        frame: new THREE.MeshStandardMaterial({ roughness: 0.9 }),
        glass: new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.1 }),
        lamplit: new THREE.MeshBasicMaterial({ color: '#ffc875', toneMapped: false }),
        dusklit: new THREE.MeshBasicMaterial({ color: '#d99a58' }),
        finial: new THREE.MeshStandardMaterial({ roughness: 0.85, flatShading: true }),
        unit: new THREE.MeshStandardMaterial({ color: '#b9b6ac', roughness: 0.9 }),
        tank: new THREE.MeshStandardMaterial({ color: '#4d5a5c', roughness: 0.8 }),
      }
    }, []),
  )

  const facades = useMemo(() => facadeMaterials(HIGHLIGHT), [])
  useEffect(
    () => () => {
      facades.wall.dispose()
      facades.selected.dispose()
    },
    [facades],
  )
  facades.setLighting(lighting)

  const segments = quality === 'high' ? 6 : 2
  const shapes = useDisposable(
    useMemo(
      () => ({
        arched: openingGeometry(true, segments),
        square: openingGeometry(false, segments),
        finial: finialGeometry(quality === 'high'),
        unit: new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
        tank: new THREE.CylinderGeometry(0.8, 0.8, 1, 8).translate(0, 0.5, 0),
      }),
      [quality, segments],
    ),
  )

  const instances = useMemo(() => {
    const windows = models.flatMap((model) => model.facade.windows)
    const panes = (arched: boolean, lit: boolean) =>
      windows
        .filter((pane) => pane.arched === arched && pane.lit === lit)
        .map((pane) => paneSetup(pane, 0, 0.1, pane.glass))
    const rooftop = (kind: 'unit' | 'tank') =>
      models.flatMap((model) =>
        model.facade.rooftop
          .filter((item) => item.kind === kind)
          .map((item): InstanceSetup => ({ position: [item.x, item.y, item.z], yaw: item.yaw, scale: item.scale })),
      )
    return {
      archedDark: panes(true, false),
      archedLit: panes(true, true),
      squareDark: panes(false, false),
      squareLit: panes(false, true),
      archedFrames: windows.filter((pane) => pane.arched).map((pane) => paneSetup(pane, 0.16, 0.05, pane.frame)),
      squareFrames: windows.filter((pane) => !pane.arched).map((pane) => paneSetup(pane, 0.16, 0.05, pane.frame)),
      units: rooftop('unit'),
      tanks: rooftop('tank'),
      finials: models.flatMap((model) =>
        model.facade.finials.map(
          (finial): InstanceSetup => ({
            position: [finial.x, finial.y, finial.z],
            yaw: finial.yaw,
            color: finial.color,
          }),
        ),
      ),
    }
  }, [models])
  // Lit panes glow with their own material after dark, so they drop the per-instance glass tint.
  const litPanes = useMemo(() => {
    const strip = (items: InstanceSetup[]) =>
      lighting === 'day' ? items : items.map(({ color: _glass, ...item }) => item)
    return { arched: strip(instances.archedLit), square: strip(instances.squareLit) }
  }, [instances, lighting])
  const litMaterial = lighting === 'night' ? materials.lamplit : lighting === 'dusk' ? materials.dusklit : materials.glass

  useEffect(() => invalidate(), [invalidate, selectedId, lighting, quality])

  const selected = buildings.find((building) => building.id === selectedId)
  return (
    <>
      <group name="buildings">
        {models.map(({ building, facade }) => (
          <mesh
            key={building.id}
            name={`building-${building.number ?? 'unnumbered'}-${building.id}`}
            geometry={facade.geometry}
            material={(facade.shaded ? facades : materials)[building.id === selectedId ? 'selected' : 'wall']}
            castShadow
            receiveShadow
            dispose={null}
            // Without an id the picker takes a tap on it as a tap on nothing.
            userData={building.number === null ? {} : { osmId: building.id, number: building.number }}
          />
        ))}
      </group>
      <group name="facade-details">
        {quality === 'high' && (
          <>
            <Instances name="frames-arched" items={instances.archedFrames} geometry={shapes.arched} material={materials.frame} />
            <Instances name="frames-square" items={instances.squareFrames} geometry={shapes.square} material={materials.frame} />
          </>
        )}
        <Instances name="glass-arched" items={instances.archedDark} geometry={shapes.arched} material={materials.glass} />
        <Instances name="glass-square" items={instances.squareDark} geometry={shapes.square} material={materials.glass} />
        {/* Keyed by lighting so instance tints are rebuilt when the glow material changes. */}
        <Instances key={`a-${lighting}`} name="glass-arched-lit" items={litPanes.arched} geometry={shapes.arched} material={litMaterial} />
        <Instances key={`s-${lighting}`} name="glass-square-lit" items={litPanes.square} geometry={shapes.square} material={litMaterial} />
        <Instances name="roof-units" items={instances.units} geometry={shapes.unit} material={materials.unit} />
        <Instances name="roof-tanks" items={instances.tanks} geometry={shapes.tank} material={materials.tank} />
        <Instances name="finials" items={instances.finials} geometry={shapes.finial} material={materials.finial} />
        {models.flatMap((model) => model.facade.signs).map((sign) => (
          <Sign key={sign.id} sign={sign} lighting={lighting} />
        ))}
      </group>
      {selected && <SelectionOutline building={selected} />}
    </>
  )
}
