import { useEffect, useLayoutEffect, useRef } from 'react'
import * as THREE from 'three'

/** Dispose geometries, materials and textures when they are replaced or unmounted. */
export function useDisposable<T extends Record<string, { dispose: () => void }> | { dispose: () => void }[]>(resources: T): T {
  useEffect(
    () => () => {
      for (const resource of Object.values(resources) as { dispose: () => void }[]) resource.dispose()
    },
    [resources],
  )
  return resources
}

const dummy = new THREE.Object3D()
const color = new THREE.Color()

export interface InstanceSetup {
  position: [number, number, number]
  yaw?: number
  scale?: [number, number, number]
  color?: string
}

/** Ref for an InstancedMesh whose transforms come from a static list. */
export function useInstances(items: InstanceSetup[]) {
  const ref = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    items.forEach((item, index) => {
      dummy.position.set(...item.position)
      dummy.rotation.set(0, item.yaw ?? 0, 0)
      dummy.scale.set(...(item.scale ?? [1, 1, 1]))
      dummy.updateMatrix()
      mesh.setMatrixAt(index, dummy.matrix)
      if (item.color) mesh.setColorAt(index, color.set(item.color))
    })
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [items])
  return ref
}
