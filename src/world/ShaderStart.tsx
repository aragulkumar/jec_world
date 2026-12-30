/**
 * Holds back the first picture until the graphics card has compiled what it needs, and a change of the
 * detail level likewise, so that the page never stands still for it. Stands before everything else in
 * the scene: the card compiles while the rest is being built.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import type { Quality } from '../contracts'
import { runtimeState } from './debug'
import { Shaders } from './shaders'

/** How often to ask whether the card is done, and the rest after a flight before anything more is compiled. */
const ASK_MS = 12
const REST_MS = 400

interface ShaderStartProps {
  quality: Quality
  /** the detail level being drawn; null while nothing can be */
  shown: Quality | null
  onShow: (quality: Quality) => void
  /** the first picture is there, also the first after the context was lost */
  onPicture: () => void
  /** the graphics context is gone */
  onLost: () => void
  /** it is there again, empty */
  onBack: () => void
  /** how often it has come back */
  returns: number
  /** false while only the plan can be drawn, without what stands on it */
  standing: boolean
  onStanding: () => void
  /** nothing moves that a short stop would disturb */
  calm: boolean
}

export function ShaderStart({ quality, shown, onShow, onPicture, onLost, onBack, returns, standing, onStanding, calm }: ShaderStartProps) {
  const gl = useThree((state) => state.gl)
  const scene = useThree((state) => state.scene)
  const frameloop = useThree((state) => state.frameloop)
  const invalidate = useThree((state) => state.invalidate)
  const shaders = useMemo(() => new Shaders(gl, scene), [gl, scene])
  useMemo(() => shaders.start(quality, !standing), [shaders, quality])
  /** The first picture is on the screen. The card does one thing after the other, so whatever it is given to compile before that holds the picture up. */
  const [seen, setSeen] = useState(false)
  const pictures = useRef(0)

  useEffect(() => {
    if (shown === quality) return
    runtimeState.shadersSettled = false
    shaders.start(quality, !standing)
    // On a change the viewer may stand anywhere, so everything has to be there.
    if (shown) while (shaders.next());
    let timer = 0
    const ask = () => {
      if (shaders.settle()) onShow(quality)
      else timer = window.setTimeout(ask, ASK_MS)
    }
    ask()
    return () => window.clearTimeout(timer)
  }, [onShow, quality, returns, shaders, shown, standing])

  // The campus first, then one piece after another of what is only seen from close by.
  useEffect(() => {
    if (!seen || shown !== quality || (standing && !calm)) return
    let timer = 0
    let begun = false
    const from = pictures.current
    const go = () => {
      if (shaders.settle()) {
        if (begun && !standing) return onStanding()
        begun = true
        if (!shaders.next()) {
          if (pictures.current > from) {
            shaders.putAway()
            runtimeState.shadersSettled = true
            return
          }
          // A detail level that was just chosen has its textures painted with the next picture.
          invalidate()
        }
      }
      timer = window.setTimeout(go, ASK_MS)
    }
    timer = window.setTimeout(go, standing ? REST_MS : 0)
    return () => window.clearTimeout(timer)
  }, [calm, invalidate, onStanding, quality, seen, shaders, shown, standing])

  const told = useRef(false)
  // A graphics context that is lost takes all programs with it.
  useEffect(() => {
    const canvas = gl.domElement
    const gone = () => {
      shaders.forget()
      onLost()
    }
    const back = () => {
      // Not before: a frame that was already on its way when the context went is no picture.
      told.current = false
      onBack()
    }
    canvas.addEventListener('webglcontextlost', gone)
    canvas.addEventListener('webglcontextrestored', back)
    return () => {
      canvas.removeEventListener('webglcontextlost', gone)
      canvas.removeEventListener('webglcontextrestored', back)
    }
  }, [gl, onBack, onLost, shaders])

  useEffect(() => {
    if (frameloop !== 'never') invalidate()
  }, [frameloop, invalidate])

  useFrame(() => {
    pictures.current += 1
    if (told.current) return
    told.current = true
    onPicture()
    requestAnimationFrame(() => requestAnimationFrame(() => setSeen(true)))
  })
  return null
}
