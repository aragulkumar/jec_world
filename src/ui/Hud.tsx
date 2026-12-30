import { useEffect, useState, type ReactNode, type RefObject } from 'react'
import type { Lighting, Quality, VehicleKind, ViewMode } from '../contracts'
import type { BuildingView } from '../data/campus'
import { Dock } from './Dock'
import { VehiclePicker } from './drive/VehiclePicker'
import { InfoIcon, PreviousIcon, SearchIcon, SoundOffIcon, SoundOnIcon } from './icons'
import { ShareButton } from './ShareButton'
import { TourCaption } from './TourCaption'

interface HudProps {
  buildings: BuildingView[]
  selectedId: string | null
  onSelect: (id: string, trigger: HTMLElement) => void
  mode: ViewMode
  /** false without a working 3D view */
  canWalk: boolean
  onWalk: () => void
  onDrive: (kind: VehicleKind) => void
  /** the camera is flying over the campus */
  touring: boolean
  onTour: () => void
  onBack: () => void
  onWholeCampus: () => void
  lighting: Lighting
  onLighting: (lighting: Lighting) => void
  quality: Quality
  onToggleQuality: () => void
  soundOn: boolean
  onToggleSound: () => void
  directoryOpen: boolean
  directoryButton: RefObject<HTMLButtonElement | null>
  onToggleDirectory: () => void
  onShowCredits: () => void
  children?: ReactNode
}

/** The headline stays until the visitor first touches, scrolls or types. */
function useUntouched() {
  const [untouched, setUntouched] = useState(true)
  useEffect(() => {
    if (!untouched) return
    const done = () => setUntouched(false)
    const events = ['pointerdown', 'wheel', 'keydown'] as const
    events.forEach((name) => window.addEventListener(name, done, { capture: true, passive: true }))
    return () => events.forEach((name) => window.removeEventListener(name, done, { capture: true }))
  }, [untouched])
  return untouched
}

export function Hud(props: HudProps) {
  const { mode, quality, directoryOpen, directoryButton } = props
  const untouched = useUntouched()

  return (
    <div className="hud">
      <header className="hud__top">
        <div className="hud__lead">
          {mode === 'drive' && (
            <button type="button" className="button card button--square" onClick={props.onBack} aria-label="Back to campus view" data-testid="drive-back">
              <PreviousIcon />
            </button>
          )}
          <div className="brand card">
            <img className="brand__mark" src={`${import.meta.env.BASE_URL}brand/jec-logo.png`} alt="" width="40" height="40" />
            <div className="brand__copy">
              <h1 className="brand__title">JEC World</h1>
              <p className="brand__place">Chennai</p>
            </div>
          </div>
          <ShareButton />
          <a
            className="button card hud__star"
            href="https://github.com/aragulkumar/jec_world"
            target="_blank"
            rel="noreferrer"
            aria-label="Star on GitHub"
            data-testid="star-github"
          >
            <span aria-hidden="true">★</span>
            <span className="hud__star-label">Star on GitHub</span>
          </a>
          <p className="hud__status" data-testid="campus-status">
            <span className="hud__status-mark" aria-hidden="true" />
            Under development
          </p>
        </div>
        <nav className="hud__actions" aria-label="Campus tools">
          <button
            type="button"
            ref={directoryButton}
            className="button card button--square"
            onClick={props.onToggleDirectory}
            aria-expanded={directoryOpen}
            aria-controls="building-directory"
            aria-label="Search buildings"
            title="Search buildings (/)"
            data-testid="open-directory"
          >
            <SearchIcon />
          </button>
          <button
            type="button"
            className="button card button--square"
            onClick={props.onToggleQuality}
            aria-label={`Detail: ${quality === 'high' ? 'High' : 'Low'}`}
            title={`Detail: ${quality === 'high' ? 'High' : 'Low'}`}
            data-testid="toggle-quality"
            data-quality={quality}
          >
            {quality === 'high' ? 'HD' : 'SD'}
          </button>
          <button
            type="button"
            className="button card button--square"
            onClick={props.onToggleSound}
            aria-pressed={props.soundOn}
            aria-label="Sound"
            title={`Sound: ${props.soundOn ? 'on' : 'off'}`}
            data-testid="toggle-sound"
          >
            {props.soundOn ? <SoundOnIcon /> : <SoundOffIcon />}
          </button>
          <button
            type="button"
            className="button card button--square"
            onClick={props.onShowCredits}
            aria-label="About and credits"
            title="About and credits"
            data-testid="open-credits"
          >
            <InfoIcon />
          </button>
        </nav>
      </header>

      {mode === 'orbit' && untouched && props.canWalk && (
        <div className="intro" data-testid="intro">
          <p className="intro__title">Walk through JEC</p>
          <p className="intro__text">A student-made 3D campus. Drag to look around, or step in and explore.</p>
        </div>
      )}

      {mode === 'orbit' && props.canWalk && (
        <div className="go">
          <button type="button" className="walk-here" onClick={props.onTour} data-testid="fly-over" data-flight-control>
            {props.touring ? 'Stop flight' : 'Fly over'}
          </button>
          <div className="go__drive">
            <button type="button" className="walk-here" onClick={() => props.onDrive('car')} data-testid="mode-drive">
              Drive
            </button>
            <VehiclePicker label="▾" title="Choose a vehicle" className="walk-here go__more" testId="vehicle-menu" onPick={props.onDrive} />
          </div>
          <button type="button" className="walk-here" onClick={props.onWalk} data-testid="mode-walk">
            Walk here
          </button>
        </div>
      )}
      {mode === 'drive' && (
        <div className="go go--switch">
          <VehiclePicker label="Vehicle ▾" title="Change vehicle" className="walk-here" testId="vehicle-switch" onPick={props.onDrive} />
        </div>
      )}
      {mode === 'walk' && props.canWalk && (
        <div className="go go--switch">
          <VehiclePicker label="Drive ▾" title="Choose a vehicle to drive" className="walk-here" testId="walk-drive" onPick={props.onDrive} />
        </div>
      )}

      {mode === 'walk' && (
        <div className="hint card">
          <span className="hint__desktop">W A S D or arrows to walk · Shift to run · Drag to look · Esc to leave</span>
          <span className="hint__touch">Joystick to walk · Drag the view to look</span>
        </div>
      )}

      <TourCaption />

      {props.children}

      <Dock
        buildings={props.buildings}
        selectedId={props.selectedId}
        onSelect={props.onSelect}
        onWholeCampus={props.onWholeCampus}
        lighting={props.lighting}
        onLighting={props.onLighting}
      >
        <footer className="attribution">
          <span>© OpenStreetMap contributors</span>
          <span aria-hidden="true">·</span>
          <a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noreferrer">
            ODbL 1.0
          </a>
          <span aria-hidden="true">·</span>
          <button type="button" className="attribution__link" onClick={props.onShowCredits}>
            Credits
          </button>
          <span className="attribution__note">· Scenery is illustrative</span>
        </footer>
      </Dock>
    </div>
  )
}
