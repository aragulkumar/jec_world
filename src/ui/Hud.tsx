import { useEffect, useState, type ReactNode, type RefObject } from 'react'
import type { Lighting, Quality } from '../contracts'
import type { BuildingView } from '../data/campus'
import { Dock } from './Dock'
import { InfoIcon, SearchIcon } from './icons'
import { ShareButton } from './ShareButton'

interface HudProps {
  buildings: BuildingView[]
  selectedId: string | null
  onSelect: (id: string, trigger: HTMLElement) => void
  walking: boolean
  onWalk: () => void
  onWholeCampus: () => void
  lighting: Lighting
  onLighting: (lighting: Lighting) => void
  quality: Quality
  onToggleQuality: () => void
  directoryOpen: boolean
  directoryButton: RefObject<HTMLButtonElement | null>
  onToggleDirectory: () => void
  onShowCredits: () => void
  children?: ReactNode
}

function BrandMark() {
  return (
    <svg className="brand__mark" viewBox="0 0 48 48" aria-hidden="true">
      <rect width="48" height="48" rx="13" fill="#183039" />
      <path d="M8 35.5 18.5 16l6.6 12 4.7-8.2L39 35.5Z" fill="#8fb9a3" />
      <path d="M13.5 35.5 20.8 23l5 9H13.5Z" fill="#ecd7b1" />
      <circle cx="34.5" cy="14.5" r="3.6" fill="#dfa35e" />
    </svg>
  )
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
  const { walking, quality, directoryOpen, directoryButton } = props
  const untouched = useUntouched()

  return (
    <div className="hud">
      <header className="hud__top">
        <div className="hud__lead">
          <div className="brand card">
            <BrandMark />
            <div className="brand__copy">
              <h1 className="brand__title">JEC World</h1>
              <p className="brand__place">Chennai</p>
            </div>
          </div>
          <ShareButton />
          <p className="hud__status" data-testid="campus-status">
            Unofficial student model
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
            onClick={props.onShowCredits}
            aria-label="About and credits"
            title="About and credits"
            data-testid="open-credits"
          >
            <InfoIcon />
          </button>
        </nav>
      </header>

      {!walking && untouched && (
        <div className="intro" data-testid="intro">
          <p className="intro__title">Walk through JEC</p>
          <p className="intro__text">A student-made 3D campus. Drag to look around, or step in and explore.</p>
        </div>
      )}

      {!walking && (
        <button type="button" className="walk-here" onClick={props.onWalk} data-testid="mode-walk">
          Walk here
        </button>
      )}

      {walking && (
        <div className="hint card">
          <span className="hint__desktop">W A S D or arrows to walk · Shift to run · Drag to look · Esc to leave</span>
          <span className="hint__touch">Joystick to walk · Drag the view to look</span>
        </div>
      )}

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
