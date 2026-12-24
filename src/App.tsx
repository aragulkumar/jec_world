import { useMemo, useRef, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { buildBuildingViews, campus, summarizeBuildings } from './data/campus'
import { BuildingLabels } from './ui/BuildingLabels'
import { CreditsDialog } from './ui/CreditsDialog'
import { Hud } from './ui/Hud'
import { CampusScene } from './world/CampusScene'
import type { WalkInput } from './contracts'

export function App() {
  const buildings = useMemo(() => buildBuildingViews(), [])
  const summary = useMemo(() => summarizeBuildings(buildings), [buildings])
  const [resetToken, setResetToken] = useState(0)
  const [creditsOpen, setCreditsOpen] = useState(false)
  const labelElements = useRef<Map<string, HTMLButtonElement>>(new Map())
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const walkInput = useRef<WalkInput>({ moveX: 0, moveY: 0, run: false, lookDX: 0, lookDY: 0 })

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
            selectedId={selectedId}
            onSelect={setSelectedId}
            mode="orbit"
            focus={null}
            lighting="day"
            quality="high"
            walkInput={walkInput}
            onWalkStatus={() => {}}
          />
        </Canvas>
        <BuildingLabels buildings={buildings} selectedId={selectedId} labelElements={labelElements} onSelect={setSelectedId} />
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
