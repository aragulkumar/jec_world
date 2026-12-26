import { useCallback, useLayoutEffect, useMemo } from 'react'
import { useThree } from '@react-three/fiber'
import type * as THREE from 'three'
import type { Quality } from '../../contracts'
import { usePainted } from '../usePainted'
import { shared } from './patch'
import { paintSurfaces, surfaceTarget } from './surfaceMaps'

/** The surface maps of all materials. */
export function SurfaceMaps({ quality }: { quality: Quality }) {
  const gl = useThree((state) => state.gl)
  const high = quality === 'high'
  const target = useMemo(() => surfaceTarget(high ? 512 : 256, Math.min(high ? 8 : 2, gl.capabilities.getMaxAnisotropy())), [gl, high])
  usePainted(useCallback((renderer: THREE.WebGLRenderer) => paintSurfaces(renderer, target), [target]))
  useLayoutEffect(() => {
    shared.surfaceMaps.value = target.texture
    shared.surfaceFine.value = high ? 1 : 0
    return () => {
      if (shared.surfaceMaps.value === target.texture) shared.surfaceMaps.value = null
      target.dispose()
    }
  }, [high, target])
  return null
}
