import { useEffect } from 'react'
import { useThree } from '@react-three/fiber'
import type * as THREE from 'three'
import { useInstances, type InstanceSetup } from './resources'

interface InstancesProps {
  name: string
  items: InstanceSetup[]
  geometry: THREE.BufferGeometry
  material: THREE.Material
  castShadow?: boolean
  receiveShadow?: boolean
}

/** One draw call for any number of copies. Geometry and material are owned by the caller. */
export function Instances({ name, items, geometry, material, castShadow, receiveShadow }: InstancesProps) {
  if (items.length === 0) return null
  // The instance buffer has a fixed size, so remount when the count changes.
  return (
    <InstancedSet
      key={items.length}
      {...{ name, items, geometry, material, castShadow, receiveShadow }}
    />
  )
}

function InstancedSet({ name, items, geometry, material, castShadow, receiveShadow }: InstancesProps) {
  const ref = useInstances(items)
  const invalidate = useThree((state) => state.invalidate)
  useEffect(() => invalidate(), [items, material, invalidate])
  return (
    <instancedMesh
      ref={ref}
      name={name}
      args={[undefined, undefined, items.length]}
      geometry={geometry}
      material={material}
      castShadow={castShadow}
      receiveShadow={receiveShadow}
      dispose={null}
    />
  )
}
