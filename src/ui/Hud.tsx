import type { ReactNode, RefObject } from 'react'
import type { Quality } from '../contracts'
import type { CampusSummary } from '../data/campus'
import { DetailIcon, InfoIcon, ListIcon, ResetIcon } from './icons'

interface HudProps {
  summary: CampusSummary
  walking: boolean
  quality: Quality
  onToggleQuality: () => void
  directoryOpen: boolean
  directoryButton: RefObject<HTMLButtonElement | null>
  onToggleDirectory: () => void
  onReset: () => void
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

const LEGEND = [
  ['numbered', 'Numbered building'],
  ['service', 'Service road'],
  ['footway', 'Footway'],
  ['track', 'Running track'],
  ['park', 'Park'],
  ['grass', 'Grass'],
  ['ground', 'Campus ground'],
] as const

function Legend() {
  return (
    <aside className="legend card" aria-label="Map legend">
      <p className="card__eyebrow legend__heading">Map key</p>
      <ul className="legend__grid">
        {LEGEND.map(([swatch, label]) => (
          <li key={swatch}>
            <span className={`swatch swatch--${swatch}`} />
            {label}
          </li>
        ))}
      </ul>
    </aside>
  )
}

export function Hud({ summary, walking, quality, onToggleQuality, directoryOpen, directoryButton, onToggleDirectory, onReset, onShowCredits, children }: HudProps) {
  return (
    <div className="hud">
      <header className="hud__top">
        <div className="brand card">
          <BrandMark />
          <div className="brand__copy">
            <p className="brand__eyebrow">Jeppiaar Engineering College · Chennai</p>
            <h1 className="brand__title">JEC World</h1>
          </div>
        </div>
        <nav className="hud__actions" aria-label="Campus tools">
          <button
            type="button"
            ref={directoryButton}
            className="button card"
            onClick={onToggleDirectory}
            aria-expanded={directoryOpen}
            aria-controls="building-directory"
            data-testid="open-directory"
          >
            <ListIcon />
            <span>Buildings</span>
          </button>
          {!walking && (
            <button type="button" className="button card" onClick={onReset} data-testid="reset-view">
              <ResetIcon />
              <span>Reset view</span>
            </button>
          )}
          <button type="button" className="button card" onClick={onToggleQuality} data-testid="toggle-quality" data-quality={quality}>
            <DetailIcon />
            <span>Detail: {quality === 'high' ? 'High' : 'Low'}</span>
          </button>
          <button type="button" className="button card" onClick={onShowCredits} data-testid="open-credits">
            <InfoIcon />
            <span>Credits</span>
          </button>
        </nav>
      </header>

      <p className="hud__status card" data-testid="campus-status">
        <span className="status__strong">{summary.buildings} buildings</span>
        <span className="status__dot" aria-hidden="true" />
        <span className="status__warn">Unofficial student model</span>
      </p>

      <Legend />

      <aside className="data-note card" aria-label="About this model">
        <p className="card__eyebrow data-note__heading">About this model</p>
        {summary.estimatedFloors > 0 && (
          <p className="data-note__lead">
            {summary.estimatedFloors} of {summary.buildings} buildings are drawn with {summary.assumedFloors} floors
            because their real floor count is not known yet.
          </p>
        )}
        <p className="data-note__text">
          Outlines, roads and grounds come from OpenStreetMap. Heights, road widths and colours are approximate.
        </p>
      </aside>

      <div className="hint card">
        <span className="hint__desktop">
          {walking
            ? 'W A S D or arrows to walk · Shift to run · Drag to look · Esc to leave'
            : 'Drag to orbit · Scroll to zoom · Right-drag to pan · Click a building · / to search'}
        </span>
        <span className="hint__touch">
          {walking ? 'Joystick to walk · Drag the view to look' : 'Drag to orbit · Pinch to zoom · Tap a building'}
        </span>
      </div>

      {children}

      <footer className="attribution card">
        <span>© OpenStreetMap contributors</span>
        <span className="attribution__sep" aria-hidden="true">
          ·
        </span>
        <a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noreferrer">
          ODbL 1.0
        </a>
        <span className="attribution__sep" aria-hidden="true">
          ·
        </span>
        <button type="button" className="attribution__link" onClick={onShowCredits}>
          Credits
        </button>
      </footer>
    </div>
  )
}
