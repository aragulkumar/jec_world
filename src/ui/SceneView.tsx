import { Canvas } from '@react-three/fiber'
import { CustomToneMapping } from 'three'
import type { CampusSceneProps, Quality } from '../contracts'
import { CampusScene } from '../world/CampusScene'

/** The 3D half of the app, split into its own chunk so the interface appears first. */
export default function SceneView({
  onReady,
  onContextLost,
  ...scene
}: CampusSceneProps & { onReady: () => void; onContextLost: (lost: boolean) => void }) {
  return (
    <Canvas
      frameloop="demand"
      shadows="percentage"
      dpr={DPR[scene.quality]}
      camera={{ fov: 38, near: 5, far: 15000, position: [530, 731, 730] }}
      // The film curve is our own, see src/world/light/lightShader.ts. On high detail the picture stage
      // smooths the edges, so the canvas need not keep four samples of its own.
      gl={{ antialias: scene.quality === 'low', alpha: true, powerPreference: 'high-performance', stencil: false, toneMapping: CustomToneMapping }}
      aria-label="3D model of the campus. Use the search button for a list of all buildings."
      onCreated={({ gl }) => {
        gl.domElement.addEventListener('webglcontextlost', () => onContextLost(true))
        gl.domElement.addEventListener('webglcontextrestored', () => onContextLost(false))
        onReady()
      }}
    >
      <CampusScene {...scene} />
    </Canvas>
  )
}

const DPR: Record<Quality, [number, number]> = { high: [1, 1.75], low: [1, 1.25] }
