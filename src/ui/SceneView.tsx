import { useCallback, useMemo, useReducer, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { CustomToneMapping } from 'three'
import type { CampusSceneProps, Quality } from '../contracts'
import { adaptWanted, Resolution } from '../sim/resolution'
import { CampusScene } from '../world/CampusScene'
import { drawer } from '../world/drawer'
import { Pace } from '../world/Pace'
import { ShaderStart } from '../world/ShaderStart'
import { keepSwipes } from './keepSwipes'

interface SceneViewProps extends CampusSceneProps {
  byProcessor: boolean
  /** the first picture is there, also the first after the context was lost */
  onPicture: () => void
  /** the graphics context is gone */
  onLost: () => void
  /** it is there again, empty */
  onBack: () => void
}

/** The 3D half of the app, split into its own chunk so the interface appears first. */
export default function SceneView({ byProcessor, onPicture, onLost, onBack, ...scene }: SceneViewProps) {
  drawer.isProcessor = byProcessor
  /** The detail level whose shaders are ready; null while nothing can be drawn. */
  const [shown, setShown] = useState<Quality | null>(null)
  const quality = shown ?? scene.quality
  /** The opening shows the plan of the campus first; it goes on once the shaders of all that rises from it are ready. */
  const [standing, setStanding] = useState(scene.flight?.kind !== 'opening')
  const stand = useCallback(() => setStanding(true), [])
  /** How often the graphics context has come back. Counted here, so that it starts again with the detail level `onBack` may have chosen. */
  const [returns, setReturns] = useState(0)
  const lost = useCallback(() => {
    setShown(null)
    onLost()
  }, [onLost])
  const back = useCallback(() => {
    setReturns((count) => count + 1)
    onBack()
  }, [onBack])
  /** Each detail level finds out for itself how many pixels the device can take. */
  const resolution = useMemo(() => new Resolution(), [quality])
  const [, adapt] = useReducer((count: number) => count + 1, 0)
  const adapting = adaptWanted(window.location.search)
  const full = byProcessor && adapting ? processorRatio() : Math.min(Math.max(window.devicePixelRatio, 1), MOST[quality])
  return (
    <Canvas
      ref={keepSwipes}
      frameloop={shown ? 'demand' : 'never'}
      shadows="percentage"
      dpr={resolution.ratio(full)}
      camera={{ fov: 38, near: 5, far: 15000, position: [530, 731, 730] }}
      // The film curve is our own, see src/world/light/lightShader.ts. On high detail the scene is drawn into the
      // picture stage, so the canvas needs neither four samples nor a depth of its own.
      gl={{ antialias: scene.quality === 'low' && !byProcessor, depth: scene.quality === 'low', alpha: true, powerPreference: 'high-performance', stencil: false, toneMapping: CustomToneMapping }}
      aria-label="3D model of the campus. Use the search button for a list of all buildings."
    >
      <ShaderStart quality={scene.quality} shown={shown} onShow={setShown} onPicture={onPicture} onLost={lost} onBack={back} returns={returns} standing={standing} onStanding={stand} calm={!scene.flight} />
      <CampusScene {...scene} quality={quality} held={!standing} />
      {adapting && <Pace resolution={resolution} full={full} onChange={adapt} />}
    </Canvas>
  )
}

/** The most pixels to a CSS pixel that are worth drawing. */
const MOST: Record<Quality, number> = { high: 1.75, low: 1.25 }

/** Without a graphics card every pixel is worked out by the processor: however large the window, no more than these. */
const processorRatio = () => Math.min(1, Math.sqrt((720 * 450) / (window.innerWidth * window.innerHeight)))
