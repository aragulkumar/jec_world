import { useEffect, useRef } from 'react'
import { buildingsFile } from '../data/campus'
import { CloseIcon } from './icons'

interface CreditsDialogProps {
  open: boolean
  onClose: () => void
}

const photoCount = buildingsFile.buildings.reduce((total, record) => total + (record.photos?.length ?? 0), 0)

export function CreditsDialog({ open, onClose }: CreditsDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  return (
    <dialog
      ref={dialogRef}
      className="credits-dialog"
      aria-labelledby="credits-title"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="credits-dialog__card">
        <header className="credits-dialog__header">
          <div>
            <p className="card__eyebrow">Attribution &amp; licences</p>
            <h2 id="credits-title">Credits</h2>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close credits">
            <CloseIcon />
          </button>
        </header>

        <div className="credits-dialog__body">
          <section>
            <h3>About</h3>
            <p>
              <strong>Unofficial student model</strong> of Jeppiaar Engineering College, Chennai. It is not an official
              college publication and should not be used as a survey or an official campus map.
            </p>
          </section>

          <section>
            <h3>Map data</h3>
            <p>
              <strong>© OpenStreetMap contributors</strong>
            </p>
            <p>
              Building outlines, roads and grounds come from an OpenStreetMap extract of the campus and are licensed under
              the{' '}
              <a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noreferrer">
                Open Database License 1.0
              </a>
              . See also{' '}
              <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
                OpenStreetMap copyright and licence
              </a>
              .
            </p>
          </section>

          <section>
            <h3>Building data</h3>
            <p>
              The model contains 18 buildings numbered 1–9 and 12–16, 18–21. Building numbers 10, 11 and 17 are
              intentionally unused. Names and floor counts are shown only where supplied; unknown floor counts are marked
              estimated.
            </p>
            <p>
              Each building is marked as based on a photo or estimated. Trees, lamps, small details and lighting are
              illustrative.
            </p>
            <p data-testid="credits-photos">
              {photoCount === 0
                ? 'No building photographs are displayed in this version.'
                : `${photoCount} building ${photoCount === 1 ? 'photograph is' : 'photographs are'} displayed; licence and permission records are kept in the project repository.`}
            </p>
          </section>

          <section>
            <h3>Architecture inspiration</h3>
            <p>
              <a href="https://github.com/Itz-mehanth/SSN_3D" target="_blank" rel="noreferrer">
                SSN World
              </a>{' '}
              (MIT) inspired the project architecture: offline geographic normalisation, generated world modules, provenance
              notes and visual QA. No SSN code, data, models, textures, photos or names are used.
            </p>
          </section>

          <section>
            <h3>Software</h3>
            <p>
              React and React DOM, Three.js, React Three Fiber, Vite, proj4, polygon-clipping and fast-xml-parser (MIT);
              TypeScript and Playwright (Apache-2.0); Instrument Sans (SIL Open Font License 1.1). Full details and pinned
              versions are in{' '}
              <a href="https://github.com/aragulkumar/jec_world/blob/main/CREDITS.md" target="_blank" rel="noreferrer">
                CREDITS.md
              </a>
              .
            </p>
          </section>
        </div>
      </div>
    </dialog>
  )
}
