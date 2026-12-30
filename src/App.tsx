import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSound } from './audio/useSound'
import { buildBuildingViews, campus } from './data/campus'
import { openingWanted } from './sim/flight'
import { BuildingDetails } from './ui/BuildingDetails'
import { BuildingDirectory } from './ui/BuildingDirectory'
import { BuildingLabels } from './ui/BuildingLabels'
import { DriveControls } from './ui/drive/DriveControls'
import { ControlsDialog, EXIT_SPEED_KMH, GetInPill, GetOutPill, KeyHints, RescuePill, SpeedReadout, StartTip } from './ui/drive/DriveDisplay'
import { ErrorBoundary } from './ui/ErrorBoundary'
import { Hud } from './ui/Hud'
import { Minimap } from './ui/map/Minimap'
import { SceneMessage } from './ui/SceneMessage'
import { displayName } from './ui/names'
import { useQuality } from './ui/useQuality'
import { crashedLately, useRecovery } from './ui/useRecovery'
import { WalkControls } from './ui/WalkControls'
import { WalkReadout } from './ui/WalkReadout'
import { useMedia, useTouch } from './ui/useMedia'
import { findDrawer } from './ui/webgl'
import { createStore } from './ui/walkStore'
import { wantsCalm } from './world/motion/calm'
import type {
  DriveBridge,
  DriveInput,
  DriveStatus,
  FlightRequest,
  FocusRequest,
  Lighting,
  NearVehicle,
  VehicleKind,
  ViewMode,
  WalkInput,
  WalkStatus,
} from './contracts'

// Asked for before React draws anything, so that both go on side by side.
const scene = import('./ui/SceneView')
const SceneView = lazy(() => scene)
const CreditsDialog = lazy(() => import('./ui/CreditsDialog').then((module) => ({ default: module.CreditsDialog })))
const FullMap = lazy(() => import('./ui/map/FullMap').then((module) => ({ default: module.FullMap })))
const PhotoLightbox = lazy(() => import('./ui/PhotoLightbox').then((module) => ({ default: module.PhotoLightbox })))

const PHONE_QUERY = '(max-width: 760px), (max-height: 500px)'

/** The letter of a key, also where the keyboard writes another alphabet. */
const letterOf = ({ key, code }: KeyboardEvent) => (/^[a-z]$/i.test(key) || !code.startsWith('Key') ? key : code.slice(3)).toLowerCase()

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
  // The app opens with the campus rising from its plan; "Fly over" asks for the tour.
  const [flight, setFlight] = useState<FlightRequest | null>(() =>
    openingWanted(window.location.search, wantsCalm()) ? { kind: 'opening', token: 0 } : null,
  )
  const flightToken = useRef(0)
  const endFlight = useCallback(() => setFlight(null), [])
  const [focusSearch, setFocusSearch] = useState(false)
  const walkStore = useMemo(() => createStore<WalkStatus>(), [])
  const driveStore = useMemo(() => createStore<DriveStatus>(), [])
  const driveInput = useRef<DriveInput>({ steer: 0, throttle: 0, tapped: 0, handbrake: false, horn: false, lookDX: 0, lookDY: 0 })
  const [driveRequest, setDriveRequest] = useState<DriveBridge['request']>({ vehicleId: null, kind: 'car' })
  const [near, setNear] = useState<NearVehicle | null>(null)
  const [controlsOpen, setControlsOpen] = useState(false)
  const [mapOpen, setMapOpen] = useState(false)
  const drive = useMemo<DriveBridge>(
    () => ({ input: driveInput, request: driveRequest, onStatus: driveStore.set, onNear: setNear }),
    [driveRequest, driveStore],
  )
  const [soundOn, toggleSound] = useSound({ mode, lighting, walk: walkStore, drive: driveStore, driveInput })
  const smallScreen = useMedia(PHONE_QUERY)
  const touch = useTouch()
  /** Fingers, or too little room for the keyboard's hints: driving is shown with pedals to press. */
  const pads = touch || smallScreen
  const [drawer] = useState(findDrawer)
  const [careful] = useState(crashedLately)
  const [quality, toggleQuality, lighten] = useQuality(drawer === 'processor' || careful)
  const { state, onPicture, onLost, onBack } = useRecovery(quality, lighten)
  const [sceneFailed, setSceneFailed] = useState(false)
  /** There is no 3D view and none is coming. */
  const without3D = drawer === null || sceneFailed || state === 'stop'
  const pictures = !without3D && state === 'shown'
  // Walking needs a working 3D view.
  const canWalk = pictures || (!without3D && state === 'loading')
  const [photoIndex, setPhotoIndex] = useState<number | null>(null)
  const labelElements = useRef<Map<string, HTMLButtonElement>>(new Map())
  const walkInput = useRef<WalkInput>({ moveX: 0, moveY: 0, run: false, lookDX: 0, lookDY: 0 })
  const directoryButton = useRef<HTMLButtonElement>(null)
  const selectionTrigger = useRef<HTMLElement | null>(null)
  const photoTrigger = useRef<HTMLElement | null>(null)
  const focusToken = useRef(0)
  const selected = buildings.find((building) => building.id === selectedId) ?? null
  const walking = mode === 'walk'
  const driving = mode === 'drive'
  // Walking or driving: the view follows the visitor and details stay folded.
  const moving = mode !== 'orbit'
  // During the tour the interface steps back, leaving the logo, the stop button and the attribution.
  const touring = flight?.kind === 'tour'
  const detailsShown = selected !== null && (!moving || walkDetails)

  const select = useCallback((id: string | null, trigger?: HTMLElement | null) => {
    setSelectedId(id)
    setPhotoIndex(null)
    setWalkDetails(false)
    if (id === null) return
    selectionTrigger.current = trigger ?? null
    focusToken.current += 1
    setFocus({ id, token: focusToken.current })
    // Small screens fit one sheet, and walking needs a clear view.
    if (moving || window.matchMedia(PHONE_QUERY).matches) setDirectoryOpen(false)
  }, [moving])

  const changeMode = useCallback(
    (next: ViewMode) => {
      if (next === mode) return
      walkStore.set(null)
      driveStore.set(null)
      setControlsOpen(false)
      setMapOpen(false)
      setWalkDetails(false)
      setDirectoryOpen(false)
      setFlight(null)
      setMode(next)
    },
    [mode, walkStore, driveStore],
  )

  const startDrive = useCallback(
    (request: DriveBridge['request']) => {
      // A focused button would react to Space, which is the handbrake.
      ;(document.activeElement as HTMLElement | null)?.blur()
      setDriveRequest(request)
      changeMode('drive')
    },
    [changeMode],
  )
  const bringVehicle = useCallback((kind: VehicleKind) => startDrive({ vehicleId: null, kind }), [startDrive])
  const getIn = useCallback(() => near && startDrive({ vehicleId: near.id, kind: near.kind }), [near, startDrive])
  const getOut = useCallback(() => {
    if (Math.abs(driveStore.get()?.speedKmh ?? 0) <= EXIT_SPEED_KMH) changeMode('walk')
  }, [changeMode, driveStore])
  const backToRoad = useCallback(() => setDriveRequest(({ vehicleId, kind }) => ({ vehicleId, kind, back: true })), [])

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
        if (moving) setWalkDetails(false)
        else select(null)
      }
      setFocusSearch(search)
      setDirectoryOpen(true)
    },
    [moving, select],
  )

  const toggleTour = () => {
    if (flight?.kind === 'tour') return setFlight(null)
    // The tour wants the whole canvas.
    select(null)
    setDirectoryOpen(false)
    flightToken.current += 1
    setFlight({ kind: 'tour', token: flightToken.current })
  }

  useEffect(() => {
    if (canWalk) return
    setFlight(null)
    changeMode('orbit')
  }, [canWalk, changeMode])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const key = letterOf(event)
      // The same key closes what it opened.
      if (!event.repeat && ((mapOpen && key === 'm') || (controlsOpen && key === 'h'))) {
        setMapOpen(false)
        setControlsOpen(false)
        return
      }
      // Native modal dialogs handle their own keys.
      if (event.defaultPrevented || document.querySelector('dialog[open]')) return
      if (event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey) {
        if (event.target instanceof HTMLInputElement) return
        event.preventDefault()
        openDirectory(true)
        document.querySelector<HTMLInputElement>('[data-testid="search-input"]')?.focus()
        return
      }
      const plain = !event.ctrlKey && !event.metaKey && !event.altKey && !event.repeat
      if (plain && canWalk && !(event.target instanceof HTMLInputElement)) {
        if (key === 'e' && driving) getOut()
        else if (key === 'e' && walking) getIn()
        else if (key === 'r' && driving) backToRoad()
        else if (key === 'h' && driving) setControlsOpen(true)
        else if (key === 'm' && moving) setMapOpen(true)
      }
      if (event.key !== 'Escape') return
      if (moving) {
        if (directoryOpen) closeDirectory()
        else if (selected && walkDetails) closeWalkDetails()
        else changeMode('orbit')
      } else if (selected) closeDetails()
      else if (directoryOpen) closeDirectory()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [mapOpen, controlsOpen, moving, walking, driving, canWalk, getIn, getOut, backToRoad, walkDetails, selected, directoryOpen, openDirectory, changeMode, closeDetails, closeDirectory, closeWalkDetails])

  // After a mouse or touch click while driving, hand the keyboard back to the vehicle.
  useEffect(() => {
    if (!driving) return
    const release = (event: MouseEvent) => {
      const button = event.detail > 0 && event.target instanceof Element ? event.target.closest('button') : null
      if (button && !button.closest('dialog, .panel, .picker')) button.blur()
    }
    window.addEventListener('click', release)
    return () => window.removeEventListener('click', release)
  }, [driving])

  // No button to reload the page: after a crash Chrome and Edge give 3D back only if the visitor does it.
  const flatMap = (
    <button type="button" className="button card" onClick={() => setMapOpen(true)} data-testid="scene-map">
      Open the map
    </button>
  )
  const no3D = (
    <SceneMessage
      error
      title="3D view unavailable"
      text="This browser could not start its 3D graphics (WebGL). Reload the page. If that does not help, close all its windows or restart the computer, and check that graphics acceleration is on in its settings."
    >
      {flatMap}
    </SceneMessage>
  )

  return (
    <main className="app" data-lighting={lighting} data-mode={mode} data-flight={flight?.kind} data-details={detailsShown ? 'open' : undefined} data-directory={directoryOpen ? 'open' : undefined} data-touch={touch || undefined} data-pads={pads || undefined}>
      <div className={pictures ? 'stage' : 'stage stage--empty'} data-lost={state === 'again' || state === 'lighter' || undefined}>
        {drawer === null ? (
          no3D
        ) : state === 'stop' ? (
          <SceneMessage
            error
            title="The 3D view stopped"
            text="The graphics of this browser crashed. Reload the page to start them once more. The map and the list of buildings work without them."
          >
            {flatMap}
          </SceneMessage>
        ) : (
          <ErrorBoundary fallback={no3D} onFail={() => setSceneFailed(true)}>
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
                byProcessor={drawer === 'processor'}
                walkInput={walkInput}
                onWalkStatus={walkStore.set}
                drive={drive}
                flight={flight}
                onFlightEnd={endFlight}
                onPicture={onPicture}
                onLost={onLost}
                onBack={onBack}
              />
            </Suspense>
            {state === 'loading' && <SceneMessage title="Loading the campus…" text="Preparing the 3D model." />}
            {(state === 'again' || state === 'lighter') && (
              <SceneMessage title="One moment…" text={`The graphics stopped. The 3D view is starting again${state === 'lighter' ? ', with less detail' : ''}.`} />
            )}
          </ErrorBoundary>
        )}
      </div>

      <Hud
        buildings={buildings}
        selectedId={selectedId}
        onSelect={select}
        mode={mode}
        canWalk={canWalk}
        onWalk={() => changeMode('walk')}
        onDrive={bringVehicle}
        touring={touring}
        onTour={toggleTour}
        onBack={() => changeMode('orbit')}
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
        soundOn={soundOn}
        onToggleSound={toggleSound}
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
        {moving && !directoryOpen && !(smallScreen && detailsShown) && (
          <Minimap store={driving ? driveStore : walkStore} selected={selected} onOpen={() => setMapOpen(true)} />
        )}
        {walking && <WalkControls input={walkInput} onExit={() => changeMode('orbit')} />}
        {moving && selected && !walkDetails && (
          <WalkReadout
            building={selected}
            store={driving ? driveStore : walkStore}
            onDetails={() => setWalkDetails(true)}
            onClear={() => select(null)}
          />
        )}
        {walking && near && canWalk && <GetInPill near={near} onGetIn={getIn} />}
        {driving && (
          <>
            {/* Small screens have no room for the controls under a sheet; leaving them out also releases them. */}
            {pads && !(smallScreen && (directoryOpen || detailsShown)) && <DriveControls input={driveInput} store={driveStore} />}
            <GetOutPill store={driveStore} onGetOut={getOut} />
            <RescuePill store={driveStore} onRescue={backToRoad} />
            <StartTip store={driveStore} touch={pads} />
            <SpeedReadout store={driveStore} />
            {!pads && <KeyHints onShowAll={() => setControlsOpen(true)} />}
            {controlsOpen && <ControlsDialog onClose={() => setControlsOpen(false)} />}
          </>
        )}
        {detailsShown && selected && (
          <BuildingDetails
            building={selected}
            onClose={moving ? closeWalkDetails : closeDetails}
            onWalk={!moving && canWalk ? () => changeMode('walk') : undefined}
            onOpenPhoto={(index, trigger) => {
              photoTrigger.current = trigger
              setPhotoIndex(index)
            }}
          />
        )}
      </Hud>

      {/* After the HUD in the DOM so keyboard users reach the tools before the map labels. */}
      <BuildingLabels hidden={touring || !pictures} buildings={buildings} selectedId={selectedId} labelElements={labelElements} onSelect={select} />

      <Suspense fallback={null}>
        {(moving || without3D) && mapOpen && (
          <FullMap
            buildings={buildings}
            store={driving ? driveStore : walkStore}
            selected={selected}
            onSelect={select}
            onClose={() => setMapOpen(false)}
          />
        )}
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
