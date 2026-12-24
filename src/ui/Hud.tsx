import type { BuildingView, CampusSummary } from '../data/campus'

interface HudProps {
  buildings: BuildingView[]
  summary: CampusSummary
  onReset: () => void
  onShowCredits: () => void
}

function OrbitIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
      <path d="M4 12a8 8 0 0 1 13.7-5.6" strokeLinecap="round" />
      <path d="M18 3.5v3.2h-3.2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M20 12a8 8 0 0 1-13.7 5.6" strokeLinecap="round" />
      <path d="M6 20.5v-3.2h3.2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="12" cy="12" r="2.2" />
    </svg>
  )
}

function InfoIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
      <circle cx="12" cy="12" r="8.2" />
      <path d="M12 10.6v5.2" strokeLinecap="round" />
      <circle cx="12" cy="7.7" r="0.9" fill="currentColor" stroke="none" />
    </svg>
  )
}

function NotesIcon() {
  return (
    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
      <path d="M6 4.5h9.2L19 8.3v11.2H6Z" strokeLinejoin="round" />
      <path d="M15 4.8V8.5h3.6M9 12.2h7M9 15.4h5.2" strokeLinecap="round" />
    </svg>
  )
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

function Legend() {
  return (
    <aside className="legend card" aria-label="Map legend">
      <div className="legend__heading">
        <span className="card__eyebrow">Map layers</span>
        <span className="legend__phase">Phase 1 · Massing</span>
      </div>
      <ul className="legend__grid">
        <li>
          <span className="swatch swatch--numbered" />
          Numbered building
        </li>
        <li>
          <span className="swatch swatch--unnumbered" />
          Unnumbered
        </li>
        <li>
          <span className="swatch swatch--service" />
          Service road
        </li>
        <li>
          <span className="swatch swatch--footway" />
          Footway
        </li>
        <li>
          <span className="swatch swatch--track" />
          Running track
        </li>
        <li>
          <span className="swatch swatch--park" />
          Park
        </li>
        <li>
          <span className="swatch swatch--grass" />
          Grass
        </li>
        <li>
          <span className="swatch swatch--ground" />
          Campus ground
        </li>
      </ul>
    </aside>
  )
}

export function Hud({ buildings, summary, onReset, onShowCredits }: HudProps) {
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
        <div className="hud__actions">
          <button type="button" className="button card" onClick={onReset} data-testid="reset-view">
            <OrbitIcon />
            <span>Reset view</span>
          </button>
          <button type="button" className="button card" onClick={onShowCredits} data-testid="open-credits">
            <InfoIcon />
            <span>Credits</span>
          </button>
        </div>
      </header>

      <div className="hud__status card" role="status" aria-label="Campus dataset summary">
        <span className="status__strong">{summary.footprints} footprints</span>
        <span className="status__dot" aria-hidden="true" />
        <span>{summary.numbered} numbered</span>
        <span className="status__dot" aria-hidden="true" />
        <span className="status__warn">{summary.unnumbered} unnumbered</span>
      </div>

      <Legend />

      <aside className="data-note card" aria-label="Data notes">
        <p className="card__eyebrow data-note__heading">
          <NotesIcon />
          Data notes
        </p>
        <p className="data-note__lead">
          {summary.estimatedFloors} of {summary.footprints} footprints use the {summary.assumedFloors}-floor display default and
          are marked estimated.
        </p>
        <p className="data-note__text">
          Footprints, roads, grounds and track come from OpenStreetMap inside boundary <code>way/1067904862</code>. Floor
          heights, road widths and colours are display assumptions.
        </p>
      </aside>

      <div className="hint card" aria-label="Controls">
        <span className="hint__desktop">Drag to orbit · Scroll to zoom · Right-drag to pan</span>
        <span className="hint__touch">One finger orbits · Pinch to zoom · Two fingers pan</span>
      </div>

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

      <section className="sr-only" aria-label="Building label directory">
        <h2>Campus building labels</h2>
        <ul>
          {buildings.map((building) => (
            <li key={building.id}>{building.unnumbered ? 'Unnumbered footprint' : `Building ${building.number}`}</li>
          ))}
        </ul>
      </section>
    </div>
  )
}
