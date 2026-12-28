import { useEffect, useMemo } from 'react'
import { useThree } from '@react-three/fiber'
import type * as THREE from 'three'
import { useInstances, type InstanceSetup } from './resources'

interface InstancesProps {
  name: string
  /** one, where its geometry says, if left out */
  items?: InstanceSetup[]
  geometry: THREE.BufferGeometry
  material: THREE.Material
  castShadow?: boolean
  receiveShadow?: boolean
}

const ONCE: InstanceSetup[] = [{ position: [0, 0, 0] }]
/** `args` of an instanced mesh that stands where its group says. */
export const ONE: [undefined, undefined, number] = [undefined, undefined, 1]

/**
 * One draw call for any number of copies. Geometry and material are owned by the caller. Single
 * pieces of the built world go through here too: a plain mesh would need a shader program of its own.
 */
export function Instances({ name, items = ONCE, geometry, material, castShadow, receiveShadow }: InstancesProps) {
  if (items.length === 0) return null
  // The instance buffer has a fixed size, so remount when the count changes.
  return (
    <InstancedSet
      key={items.length}
      {...{ name, items, geometry, material, castShadow, receiveShadow }}
    />
  )
}

function InstancedSet({ name, items, geometry, material, castShadow, receiveShadow }: Required<Pick<InstancesProps, 'items'>> & InstancesProps) {
  const ref = useInstances(items)
  const invalidate = useThree((state) => state.invalidate)
  // A shape may begin with the part that throws a shadow and end with what is too low for one that shows.
  const shadows = useMemo(() => {
    const casting = (geometry.userData.casting as number | undefined) ?? Infinity
    return { onBeforeShadow: () => geometry.setDrawRange(0, casting), onAfterShadow: () => geometry.setDrawRange(0, Infinity) }
  }, [geometry])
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
      {...shadows}
    />
  )
}
