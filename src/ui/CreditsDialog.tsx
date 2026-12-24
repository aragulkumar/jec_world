import { useEffect, useRef } from 'react'

interface CreditsDialogProps {
  open: boolean
  onClose: () => void
}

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
          <button type="button" className="credits-dialog__close" onClick={onClose} aria-label="Close credits">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <path d="m6 6 12 12M18 6 6 18" strokeLinecap="round" />
            </svg>
          </button>
        </header>

        <div className="credits-dialog__body">
          <section>
            <h3>Map data</h3>
            <p>
              <strong>© OpenStreetMap contributors</strong>
            </p>
            <p>
              Campus geometry is derived from the owner-supplied OpenStreetMap extract (boundary{' '}
              <code>way/1067904862</code>) and is licensed under the{' '}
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
              intentionally unused, and three owner-excluded footprints are not shown. Available names and floor counts come
              from the owner-supplied file; blank names and null floors stay unknown. No photographs have been added yet.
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
