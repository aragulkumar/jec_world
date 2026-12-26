import { useLayoutEffect } from 'react'
import { useThree } from '@react-three/fiber'
import type { Quality } from '../../contracts'
import { shared } from './patch'
import { paintSurfaces, surfaceTarget } from './surfaceMaps'

/** Paints the surface maps before the first picture, and again after a lost graphics context. */
export function SurfaceMaps({ quality }: { quality: Quality }) {
  const gl = useThree((state) => state.gl)
  const invalidate = useThree((state) => state.invalidate)
  const high = quality === 'high'
  useLayoutEffect(() => {
    const target = surfaceTarget(high ? 512 : 256, Math.min(high ? 8 : 2, gl.capabilities.getMaxAnisotropy()))
    const paint = () => {
      paintSurfaces(gl, target)
      invalidate()
    }
    paint()
    shared.surfaceMaps.value = target.texture
    shared.surfaceFine.value = high ? 1 : 0
    // three sets itself up again on the same event, before this listener.
    gl.domElement.addEventListener('webglcontextrestored', paint)
    return () => {
      gl.domElement.removeEventListener('webglcontextrestored', paint)
      if (shared.surfaceMaps.value === target.texture) shared.surfaceMaps.value = null
      target.dispose()
    }
  }, [gl, high, invalidate])
  return null
}
