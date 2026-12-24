import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { buildBuildingViews, campus, summarizeBuildings } from './data/campus'
import { BuildingDetails } from './ui/BuildingDetails'
import { BuildingDirectory } from './ui/BuildingDirectory'
import { BuildingLabels } from './ui/BuildingLabels'
import { CreditsDialog } from './ui/CreditsDialog'
import { Hud } from './ui/Hud'
import { PhotoLightbox } from './ui/PhotoLightbox'
import { ViewBar } from './ui/ViewBar'
import { CampusScene } from './world/CampusScene'
import type { FocusRequest, Lighting, WalkInput } from './contracts'

const PHONE_QUERY = '(max-width: 760px), (max-height: 500px)'

export function App() {
  const buildings = useMemo(() => buildBuildingViews(), [])
  const summary = useMemo(() => summarizeBuildings(buildings), [buildings])
  const [resetToken, setResetToken] = useState(0)
  const [creditsOpen, setCreditsOpen] = useState(false)
  const [directoryOpen, setDirectoryOpen] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [focus, setFocus] = useState<FocusRequest | null>(null)
  const [lighting, setLighting] = useState<Lighting>('day')
  const [photoIndex, setPhotoIndex] = useState<number | null>(null)
  const labelElements = useRef<Map<string, HTMLButtonElement>>(new Map())
  const walkInput = useRef<WalkInput>({ moveX: 0, moveY: 0, run: false, lookDX: 0, lookDY: 0 })
  const directoryButton = useRef<HTMLButtonElement>(null)
  const selectionTrigger = useRef<HTMLElement | null>(null)
  const photoTrigger = useRef<HTMLElement | null>(null)
  const focusToken = useRef(0)
  const selected = buildings.find((building) => building.id === selectedId) ?? null

  const select = useCallback((id: string | null, trigger?: HTMLElement | null) => {
    setSelectedId(id)
    setPhotoIndex(null)
    if (id === null) return
    selectionTrigger.current = trigger ?? null
    focusToken.current += 1
    setFocus({ id, token: focusToken.current })
    // On small screens only one sheet fits.
    if (window.matchMedia(PHONE_QUERY).matches) setDirectoryOpen(false)
  }, [])

  const closeDetails = useCallback(() => {
    select(null)
    const trigger = selectionTrigger.current
    const usable = trigger?.isConnected && trigger.checkVisibility({ visibilityProperty: true })
    ;(usable ? trigger : directoryButton.current)?.focus()
  }, [select])

  const closeDirectory = useCallback(() => {
    setDirectoryOpen(false)
    directoryButton.current?.focus()
  }, [])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // Native modal dialogs handle their own Escape.
      if (event.key !== 'Escape' || event.defaultPrevented || document.querySelector('dialog[open]')) return
      if (selectedId) closeDetails()
      else if (directoryOpen) closeDirectory()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [selectedId, directoryOpen, closeDetails, closeDirectory])

  return (
    <main className="app" data-lighting={lighting} data-details={selected ? 'open' : undefined} data-directory={directoryOpen ? 'open' : undefined}>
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
            onSelect={select}
            mode="orbit"
            focus={focus}
            lighting={lighting}
            quality="high"
            walkInput={walkInput}
            onWalkStatus={() => {}}
          />
        </Canvas>
        <BuildingLabels buildings={buildings} selectedId={selectedId} labelElements={labelElements} onSelect={select} />
      </div>

      <Hud
        summary={summary}
        directoryOpen={directoryOpen}
        directoryButton={directoryButton}
        onToggleDirectory={() => {
          if (!directoryOpen && window.matchMedia(PHONE_QUERY).matches) select(null)
          setDirectoryOpen(!directoryOpen)
        }}
        onReset={() => setResetToken((token) => token + 1)}
        onShowCredits={() => setCreditsOpen(true)}
      >
        <ViewBar lighting={lighting} onLighting={setLighting} />
        {directoryOpen && (
          <BuildingDirectory buildings={buildings} selectedId={selectedId} onSelect={select} onClose={closeDirectory} />
        )}
        {selected && (
          <BuildingDetails
            building={selected}
            onClose={closeDetails}
            onOpenPhoto={(index, trigger) => {
              photoTrigger.current = trigger
              setPhotoIndex(index)
            }}
          />
        )}
      </Hud>

      {selected && photoIndex !== null && (
        <PhotoLightbox
          photos={selected.record.photos}
          startIndex={photoIndex}
          title={selected.name || `Building ${selected.number}`}
          onClose={() => {
            setPhotoIndex(null)
            photoTrigger.current?.focus()
          }}
        />
      )}
      <CreditsDialog open={creditsOpen} onClose={() => setCreditsOpen(false)} />
    </main>
  )
}
