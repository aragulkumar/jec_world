/**
 * Moves the clouds on with every picture that is drawn. While nothing else moves, computers draw a few pictures a second,
 * which is enough for clouds that far away; phones let them rest until something else is drawn.
 */
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import type { Lighting, Quality } from '../../contracts'
import { runtimeState } from '../debug'
import { lightOf } from '../light/light'
import { Clouds } from './clouds'

export function Weather({ lighting, quality }: { lighting: Lighting; quality: Quality }) {
  const gl = useThree((state) => state.gl)
  const invalidate = useThree((state) => state.invalidate)
  const clouds = useMemo(() => new Clouds(quality), [quality])
  const last = useRef(0)
  /** nothing painted yet, or lost with the graphics context */
  const blank = useRef(true)
  const timer = useRef(0)

  useEffect(() => {
    const repaint = () => {
      blank.current = true
      invalidate()
    }
    repaint()
    const wake = () => {
      if (!document.hidden) invalidate()
    }
    gl.domElement.addEventListener('webglcontextrestored', repaint)
    document.addEventListener('visibilitychange', wake)
    return () => {
      gl.domElement.removeEventListener('webglcontextrestored', repaint)
      document.removeEventListener('visibilitychange', wake)
      window.clearTimeout(timer.current)
      clouds.dispose()
    }
  }, [clouds, gl, invalidate])

  useFrame(() => {
    const now = performance.now()
    const passed = (now - last.current) / 1000
    last.current = now
    if (blank.current) clouds.renew(gl)
    blank.current = false
    const windy = !document.hidden && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const wanted = clouds.step(gl, lightOf(lighting), passed, windy, !runtimeState.lightSettled)
    runtimeState.skySettled = wanted !== 0
    window.clearTimeout(timer.current)
    if (wanted === 0) invalidate()
    else if (wanted !== null) timer.current = window.setTimeout(() => invalidate(), wanted)
  })
  return null
}
