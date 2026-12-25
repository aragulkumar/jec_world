import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { buildBuildingViews, campus } from './data/campus'
import { BuildingDetails } from './ui/BuildingDetails'
import { BuildingDirectory } from './ui/BuildingDirectory'
import { BuildingLabels } from './ui/BuildingLabels'
import { ErrorBoundary } from './ui/ErrorBoundary'
import { Hud } from './ui/Hud'
import { SceneMessage } from './ui/SceneMessage'
import { displayName } from './ui/names'
import { useQuality } from './ui/useQuality'
import { WalkControls } from './ui/WalkControls'
import { WalkReadout } from './ui/WalkReadout'
import { createWalkStore } from './ui/walkStore'
import type { FocusRequest, Lighting, ViewMode, WalkInput } from './contracts'

const SceneView = lazy(() => import('./ui/SceneView'))
const CreditsDialog = lazy(() => import('./ui/CreditsDialog').then((module) => ({ default: module.CreditsDialog })))
const PhotoLightbox = lazy(() => import('./ui/PhotoLightbox').then((module) => ({ default: module.PhotoLightbox })))

function hasWebGL(): boolean {
  try {
    const context = document.createElement('canvas').getContext('webgl2')
    context?.getExtension('WEBGL_lose_context')?.loseContext()
    return context !== null
  } catch {
    return false
  }
}

const NO_3D = (
  <SceneMessage
    error
    title="3D view unavailable"
    text="This browser could not start WebGL. You can still browse every building from the search button."
  />
)

const PHONE_QUERY = '(max-width: 760px), (max-height: 500px)'

export function App() {
  const buildings = useMemo(() => buildBuildingViews(), [])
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
  const [quality, toggleQuality] = useQuality()
  const [webgl] = useState(hasWebGL)
  const [sceneReady, setSceneReady] = useState(false)
  const [contextLost, setContextLost] = useState(false)
  const [sceneFailed, setSceneFailed] = useState(false)
  // Walking needs a working 3D view.
  const canWalk = webgl && !contextLost && !sceneFailed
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
    if (!canWalk) changeMode('orbit')
  }, [canWalk, changeMode])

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
        {webgl ? (
          <ErrorBoundary fallback={NO_3D} onFail={() => setSceneFailed(true)}>
            <Suspense fallback={null}>
              <SceneView
                campus={campus}
                buildings={buildings}
                labelElements={labelElements}
                resetToken={resetToken}
                selectedId={selectedId}
                onSelect={select}
                mode={mode}
                focus={focus}
                lighting={lighting}
                quality={quality}
                walkInput={walkInput}
                onWalkStatus={walkStore.set}
                onReady={() => setSceneReady(true)}
                onContextLost={setContextLost}
              />
            </Suspense>
            {!sceneReady && <SceneMessage title="Loading the campus…" text="Preparing the 3D model." />}
            {contextLost && <SceneMessage error title="The 3D view stopped" text="The graphics context was lost." />}
          </ErrorBoundary>
        ) : (
          NO_3D
        )}
      </div>

      <Hud
        buildings={buildings}
        selectedId={selectedId}
        onSelect={select}
        walking={walking}
        canWalk={canWalk}
        onWalk={() => changeMode('walk')}
        onWholeCampus={() => {
          changeMode('orbit')
          select(null)
          setDirectoryOpen(false)
          setResetToken((token) => token + 1)
        }}
        lighting={lighting}
        onLighting={setLighting}
        quality={quality}
        onToggleQuality={toggleQuality}
        directoryOpen={directoryOpen}
        directoryButton={directoryButton}
        onToggleDirectory={() => (directoryOpen ? setDirectoryOpen(false) : openDirectory(false))}
        onShowCredits={() => setCreditsOpen(true)}
      >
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
            onWalk={!walking && canWalk ? () => changeMode('walk') : undefined}
            onOpenPhoto={(index, trigger) => {
              photoTrigger.current = trigger
              setPhotoIndex(index)
            }}
          />
        )}
      </Hud>

      {/* After the HUD in the DOM so keyboard users reach the tools before the map labels. */}
      <BuildingLabels buildings={buildings} selectedId={selectedId} labelElements={labelElements} onSelect={select} />

      <Suspense fallback={null}>
        {detailsShown && selected && photoIndex !== null && (
          <PhotoLightbox
            photos={selected.record.photos}
            startIndex={photoIndex}
            title={displayName(selected)}
            onClose={() => {
              setPhotoIndex(null)
              photoTrigger.current?.focus()
            }}
          />
        )}
        {creditsOpen && <CreditsDialog open onClose={() => setCreditsOpen(false)} />}
      </Suspense>
    </main>
  )
}
