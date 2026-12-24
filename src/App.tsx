import { useMemo, useRef, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { buildBuildingViews, campus, summarizeBuildings } from './data/campus'
import { BuildingLabels } from './ui/BuildingLabels'
import { CreditsDialog } from './ui/CreditsDialog'
import { Hud } from './ui/Hud'
import { CampusScene } from './world/CampusScene'

export function App() {
  const buildings = useMemo(() => buildBuildingViews(), [])
  const summary = useMemo(() => summarizeBuildings(buildings), [buildings])
  const [resetToken, setResetToken] = useState(0)
  const [creditsOpen, setCreditsOpen] = useState(false)
  const labelElements = useRef<Map<string, HTMLDivElement>>(new Map())

  return (
    <main className="app">
      <div className="stage">
        <Canvas
          frameloop="demand"
          shadows="percentage"
          dpr={[1, 1.75]}
          camera={{ fov: 38, near: 5, far: 15000, position: [530, 731, 730] }}
          gl={{ antialias: true, alpha: true, powerPreference: 'high-performance', stencil: false }}
          fallback={
            <div className="stage__fallback" role="alert">
              <strong>3D view unavailable</strong>
              <span>JEC World needs a browser with WebGL enabled.</span>
            </div>
          }
        >
          <CampusScene
            campus={campus}
            buildings={buildings}
            labelElements={labelElements}
            resetToken={resetToken}
          />
        </Canvas>
        <BuildingLabels buildings={buildings} labelElements={labelElements} />
      </div>

      <Hud
        buildings={buildings}
        summary={summary}
        onReset={() => setResetToken((token) => token + 1)}
        onShowCredits={() => setCreditsOpen(true)}
      />
      <CreditsDialog open={creditsOpen} onClose={() => setCreditsOpen(false)} />
    </main>
  )
}
