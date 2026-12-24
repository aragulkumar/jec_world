import { useMemo } from 'react'
import * as THREE from 'three'
import type { BuildingView } from '../data/campus'
import { buildingStyle } from './config'
import { extrudedGeometry } from './geometry'

interface BuildingMassingProps {
  buildings: BuildingView[]
}

function MassingBuilding({ building }: { building: BuildingView }) {
  const geometry = useMemo(
    () => extrudedGeometry(building.geometry.polygons, building.heightM),
    [building.geometry.polygons, building.heightM],
  )
  const style = useMemo(() => buildingStyle(building.id, building.unnumbered), [building.id, building.unnumbered])
  const materials = useMemo(
    () => [
      new THREE.MeshStandardMaterial({ color: style.roof, roughness: 0.9, metalness: 0 }),
      new THREE.MeshStandardMaterial({ color: style.facade, roughness: 0.95, metalness: 0 }),
    ],
    [style],
  )

  return (
    <mesh
      name={`building-${building.number ?? 'unnumbered'}-${building.id}`}
      geometry={geometry}
      material={materials}
      castShadow
      receiveShadow
      userData={{ osmId: building.id, number: building.number, unnumbered: building.unnumbered }}
    />
  )
}

export function BuildingMassing({ buildings }: BuildingMassingProps) {
  return (
    <group name="buildings">
      {buildings.map((building) => (
        <MassingBuilding key={building.id} building={building} />
      ))}
    </group>
  )
}
