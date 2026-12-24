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
import { WalkControls } from './ui/WalkControls'
import { WalkReadout } from './ui/WalkReadout'
import { createWalkStore } from './ui/walkStore'
import { CampusScene } from './world/CampusScene'
import type { FocusRequest, Lighting, ViewMode, WalkInput } from './contracts'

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
  const [mode, setMode] = useState<ViewMode>('orbit')
  // While walking the details stay folded into the distance readout until asked for.
  const [walkDetails, setWalkDetails] = useState(false)
  const [focusSearch, setFocusSearch] = useState(false)
  const walkStore = useMemo(createWalkStore, [])
  const [photoIndex, setPhotoIndex] = useState<number | null>(null)
  const labelElements = useRef<Map<string, HTMLButtonElement>>(new Map())
  const walkInput = useRef<WalkInput>({ moveX: 0, moveY: 0, run: false, lookDX: 0, lookDY: 0 })
  const directoryButton = useRef<HTMLButtonElement>(null)
  const selectionTrigger = useRef<HTMLElement | null>(null)
  const photoTrigger = useRef<HTMLElement | null>(null)
  const focusToken = useRef(0)
  const selected = buildings.find((building) => building.id === selectedId) ?? null
  const walking = mode === 'walk'
  const detailsShown = selected !== null && (!walking || walkDetails)

  const select = useCallback((id: string | null, trigger?: HTMLElement | null) => {
    setSelectedId(id)
    setPhotoIndex(null)
    setWalkDetails(false)
    if (id === null) return
    selectionTrigger.current = trigger ?? null
    focusToken.current += 1
    setFocus({ id, token: focusToken.current })
    // Small screens fit one sheet, and walking needs a clear view.
    if (walking || window.matchMedia(PHONE_QUERY).matches) setDirectoryOpen(false)
  }, [walking])

  const changeMode = useCallback(
    (next: ViewMode) => {
      if (next === mode) return
      walkStore.set(null)
      setWalkDetails(false)
      setDirectoryOpen(false)
      setMode(next)
    },
    [mode, walkStore],
  )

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

  const closeWalkDetails = useCallback(() => {
    setWalkDetails(false)
    directoryButton.current?.focus()
  }, [])

  const openDirectory = useCallback(
    (search: boolean) => {
      if (window.matchMedia(PHONE_QUERY).matches) {
        if (walking) setWalkDetails(false)
        else select(null)
      }
      setFocusSearch(search)
      setDirectoryOpen(true)
    },
    [walking, select],
  )

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // Native modal dialogs handle their own keys.
      if (event.defaultPrevented || document.querySelector('dialog[open]')) return
      if (event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey) {
        if (event.target instanceof HTMLInputElement) return
        event.preventDefault()
        openDirectory(true)
        document.querySelector<HTMLInputElement>('[data-testid="search-input"]')?.focus()
        return
      }
      if (event.key !== 'Escape') return
      if (walking) {
        if (directoryOpen) closeDirectory()
        else if (selected && walkDetails) closeWalkDetails()
        else changeMode('orbit')
      } else if (selected) closeDetails()
      else if (directoryOpen) closeDirectory()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [walking, walkDetails, selected, directoryOpen, openDirectory, changeMode, closeDetails, closeDirectory, closeWalkDetails])

  return (
    <main className="app" data-lighting={lighting} data-mode={mode} data-details={detailsShown ? 'open' : undefined} data-directory={directoryOpen ? 'open' : undefined}>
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
            mode={mode}
            focus={focus}
            lighting={lighting}
            quality="high"
            walkInput={walkInput}
            onWalkStatus={walkStore.set}
          />
        </Canvas>
        <BuildingLabels buildings={buildings} selectedId={selectedId} labelElements={labelElements} onSelect={select} />
      </div>

      <Hud
        summary={summary}
        walking={walking}
        directoryOpen={directoryOpen}
        directoryButton={directoryButton}
        onToggleDirectory={() => (directoryOpen ? setDirectoryOpen(false) : openDirectory(false))}
        onReset={() => setResetToken((token) => token + 1)}
        onShowCredits={() => setCreditsOpen(true)}
      >
        <ViewBar mode={mode} onMode={changeMode} lighting={lighting} onLighting={setLighting} />
        {directoryOpen && (
          <BuildingDirectory
            buildings={buildings}
            selectedId={selectedId}
            focusSearch={focusSearch}
            onSelect={select}
            onClose={closeDirectory}
          />
        )}
        {walking && <WalkControls input={walkInput} onExit={() => changeMode('orbit')} />}
        {walking && selected && !walkDetails && (
          <WalkReadout building={selected} store={walkStore} onDetails={() => setWalkDetails(true)} onClear={() => select(null)} />
        )}
        {detailsShown && selected && (
          <BuildingDetails
            building={selected}
            onClose={walking ? closeWalkDetails : closeDetails}
            onOpenPhoto={(index, trigger) => {
              photoTrigger.current = trigger
              setPhotoIndex(index)
            }}
          />
        )}
      </Hud>

      {detailsShown && selected && photoIndex !== null && (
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
