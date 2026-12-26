/** Takes over drawing from the canvas and passes every picture through the stage. */
import { useEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import type * as THREE from 'three'
import type { Quality } from '../../contracts'
import { Stage } from './stage'
import { lightUniforms } from './state'

function Staged({ fine }: { fine: boolean }) {
  const gl = useThree((state) => state.gl)
  const invalidate = useThree((state) => state.invalidate)
  const stage = useMemo(() => new Stage(), [])
  useEffect(() => () => stage.dispose(), [stage])
  useEffect(() => {
    lightUniforms.softKept.value = 1
    gl.info.autoReset = false
    invalidate()
    return () => {
      lightUniforms.softKept.value = 0
      gl.info.autoReset = true
      gl.setRenderTarget(null)
    }
  }, [gl, invalidate])
  // After everything else of the frame; a positive order also tells the canvas not to draw by itself.
  useFrame(({ scene, camera }) => stage.render(gl, scene, camera as THREE.PerspectiveCamera, fine), 1)
  return null
}

/** Phones draw straight to the screen, unless the canvas was made for high detail and has no depth of its own. */
export function Picture({ quality }: { quality: Quality }) {
  const gl = useThree((state) => state.gl)
  const fine = quality === 'high'
  return fine || !gl.getContextAttributes()?.depth ? <Staged fine={fine} /> : null
}
