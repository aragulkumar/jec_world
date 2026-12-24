import { useEffect, useMemo } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { DoubleSide } from 'three'
import type { BuildingView } from '../data/campus'
import { buildingStyle, HIGHLIGHT } from './config'
import { extrudedGeometry, ribbonGeometry } from './geometry'

interface BuildingMassingProps {
  buildings: BuildingView[]
  selectedId: string | null
}

function MassingBuilding({ building, selected }: { building: BuildingView; selected: boolean }) {
  const invalidate = useThree((state) => state.invalidate)
  const geometry = useMemo(
    () => extrudedGeometry(building.geometry.polygons, building.heightM),
    [building.geometry.polygons, building.heightM],
  )
  const style = useMemo(() => buildingStyle(building.id), [building.id])
  const materials = useMemo(
    () => [
      new THREE.MeshStandardMaterial({ color: style.roof, roughness: 0.9, metalness: 0 }),
      new THREE.MeshStandardMaterial({ color: style.facade, roughness: 0.95, metalness: 0 }),
    ],
    [style],
  )

  useEffect(() => {
    for (const material of materials) {
      material.emissive.set(selected ? HIGHLIGHT : '#000000')
      material.emissiveIntensity = selected ? 0.38 : 0
    }
    invalidate()
  }, [materials, selected, invalidate])
  useEffect(
    () => () => {
      geometry.dispose()
      for (const material of materials) material.dispose()
    },
    [geometry, materials],
  )

  return (
    <mesh
      name={`building-${building.number}-${building.id}`}
      geometry={geometry}
      material={materials}
      castShadow
      receiveShadow
      userData={{ osmId: building.id, number: building.number }}
    />
  )
}

function SelectionOutline({ building }: { building: BuildingView }) {
  const geometry = useMemo(() => {
    const rings = building.geometry.polygons.map((polygon) => [...polygon[0], polygon[0][0]])
    return ribbonGeometry(rings, 5, 0.4)
  }, [building.geometry.polygons])
  useEffect(() => () => geometry.dispose(), [geometry])
  return (
    <mesh name="selection-outline" geometry={geometry}>
      <meshBasicMaterial color={HIGHLIGHT} side={DoubleSide} />
    </mesh>
  )
}

export function BuildingMassing({ buildings, selectedId }: BuildingMassingProps) {
  const selected = buildings.find((building) => building.id === selectedId)
  return (
    <>
      <group name="buildings">
        {buildings.map((building) => (
          <MassingBuilding key={building.id} building={building} selected={building.id === selectedId} />
        ))}
      </group>
      {selected && <SelectionOutline building={selected} />}
    </>
  )
}
