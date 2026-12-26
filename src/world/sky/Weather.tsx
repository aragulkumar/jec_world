/**
 * Moves the clouds on with every picture that is drawn. While nothing else moves, computers draw a few pictures a second,
 * which is enough for clouds that far away; phones let them rest until something else is drawn.
 */
import { useCallback, useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import type * as THREE from 'three'
import type { Lighting, Quality } from '../../contracts'
import { runtimeState } from '../debug'
import { lightOf } from '../light/light'
import { usePainted } from '../usePainted'
import { Clouds } from './clouds'

export function Weather({ lighting, quality }: { lighting: Lighting; quality: Quality }) {
  const gl = useThree((state) => state.gl)
  const invalidate = useThree((state) => state.invalidate)
  const clouds = useMemo(() => new Clouds(quality), [quality])
  const last = useRef(0)
  const timer = useRef(0)

  usePainted(useCallback((renderer: THREE.WebGLRenderer) => clouds.renew(renderer), [clouds]))
  useEffect(() => {
    const wake = () => {
      if (!document.hidden) invalidate()
    }
    document.addEventListener('visibilitychange', wake)
    return () => {
      document.removeEventListener('visibilitychange', wake)
      window.clearTimeout(timer.current)
      clouds.dispose()
    }
  }, [clouds, invalidate])

  useFrame(() => {
    const now = performance.now()
    const passed = (now - last.current) / 1000
    last.current = now
    const windy = !document.hidden && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const wanted = clouds.step(gl, lightOf(lighting), passed, windy, !runtimeState.lightSettled)
    runtimeState.skySettled = wanted !== 0
    window.clearTimeout(timer.current)
    if (wanted === 0) invalidate()
    else if (wanted !== null) timer.current = window.setTimeout(() => invalidate(), wanted)
  })
  return null
}
