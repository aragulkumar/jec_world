import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import type * as THREE from 'three'

/**
 * Has a texture painted by the graphics card before the next picture that is drawn: at the start, when
 * `paint` is another function than before, and when the card has lost everything along with its context.
 * Not sooner, because the card is busy compiling at the start and the page would wait for it.
 */
export function usePainted(paint: (gl: THREE.WebGLRenderer) => void) {
  const gl = useThree((state) => state.gl)
  const invalidate = useThree((state) => state.invalidate)
  const due = useRef(true)
  useEffect(() => {
    const again = () => {
      due.current = true
      invalidate()
    }
    again()
    gl.domElement.addEventListener('webglcontextrestored', again)
    return () => gl.domElement.removeEventListener('webglcontextrestored', again)
  }, [gl, invalidate, paint])
  useFrame(() => {
    if (!due.current) return
    due.current = false
    paint(gl)
  })
}
