import { useEffect } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'

const TAP_SLOP_PX = 7

/** A building as far as a ray needs it. The rest of its numbers has gone to the graphics card, and three would ask for them. */
function bare({ geometry, material, matrixWorld, userData }: THREE.Mesh) {
  const shape = new THREE.BufferGeometry().setAttribute('position', geometry.getAttribute('position')).setIndex(geometry.index)
  shape.boundingSphere = geometry.boundingSphere
  return Object.assign(new THREE.Mesh(shape, material), { matrixWorld, userData })
}

/**
 * Selects the building under a click or tap; a tap on anything else clears the selection.
 * Drags (orbit, pan, look) and multi-finger gestures are ignored.
 */
export function Picker({ onSelect }: { onSelect: (id: string | null) => void }) {
  const gl = useThree((state) => state.gl)
  const get = useThree((state) => state.get)

  useEffect(() => {
    const element = gl.domElement
    const raycaster = new THREE.Raycaster()
    const pointer = new THREE.Vector2()
    const active = new Set<number>()
    let start: { id: number; x: number; y: number } | null = null

    const down = (event: PointerEvent) => {
      active.add(event.pointerId)
      start =
        active.size === 1 && event.button === 0 ? { id: event.pointerId, x: event.clientX, y: event.clientY } : null
    }
    const move = (event: PointerEvent) => {
      if (start?.id === event.pointerId && Math.hypot(event.clientX - start.x, event.clientY - start.y) > TAP_SLOP_PX)
        start = null
    }
    const up = (event: PointerEvent) => {
      active.delete(event.pointerId)
      if (start?.id !== event.pointerId) return
      start = null
      const rect = element.getBoundingClientRect()
      pointer.set(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1,
      )
      const { camera, scene } = get()
      const buildings = scene.getObjectByName('buildings')
      if (!buildings) return
      raycaster.setFromCamera(pointer, camera)
      const hit = raycaster.intersectObjects((buildings.children as THREE.Mesh[]).map(bare), false)[0]
      onSelect((hit?.object.userData.osmId as string | undefined) ?? null)
    }
    const cancel = (event: PointerEvent) => {
      active.delete(event.pointerId)
      start = null
    }

    element.addEventListener('pointerdown', down)
    element.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', cancel)
    return () => {
      element.removeEventListener('pointerdown', down)
      element.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', cancel)
    }
  }, [gl, get, onSelect])

  return null
}
