import { useEffect, useRef, type ReactNode } from 'react'
import type { EvidenceLevel } from '../contracts'
import { appearance } from '../data/appearance'
import { photoUrl, type BuildingView } from '../data/campus'
import { CloseIcon } from './icons'
import { displayName, mappedArea } from './names'

interface BuildingDetailsProps {
  building: BuildingView
  onClose: () => void
  onOpenPhoto: (index: number, trigger: HTMLElement) => void
  /** small screens only: the main Walk here button is hidden under this sheet */
  onWalk?: () => void
  /** extra lines under the title, such as the walking distance */
  children?: ReactNode
}

const EVIDENCE_LABEL: Record<EvidenceLevel, string> = { photo: 'Based on photo', video: 'Based on video', estimated: 'Estimated' }

export function BuildingDetails({ building, onClose, onOpenPhoto, onWalk, children }: BuildingDetailsProps) {
  const headingRef = useRef<HTMLHeadingElement>(null)
  const photos = building.record.photos ?? []
  const evidence = appearance.buildings[building.id]?.evidence ?? 'estimated'

  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true })
  }, [building.id])

  return (
    <section className="panel panel--details card" aria-labelledby="details-title" data-testid="building-details">
      <header className="panel__header">
        <div>
          <p className="card__eyebrow">Building</p>
          <h2 id="details-title" className="panel__title" ref={headingRef} tabIndex={-1} data-testid="details-name">
            {displayName(building)}
          </h2>
        </div>
        <button type="button" className="icon-button" onClick={onClose} aria-label="Close building details" data-testid="close-details">
          <CloseIcon />
        </button>
      </header>
      <div className="panel__body">
        {onWalk && (
          <button type="button" className="panel__walk" onClick={onWalk} data-testid="details-walk">
            Walk here
          </button>
        )}
        {children}
        <dl className="facts">
          <div>
            <dt>Floors</dt>
            <dd data-testid="details-floors">
              {building.floors}
              <span className={building.floorsEstimated ? 'tag tag--estimated' : 'tag'}>
                {building.floorsEstimated ? 'Estimated' : 'Confirmed'}
              </span>
            </dd>
          </div>
          <div>
            <dt>Mapped area</dt>
            <dd data-testid="details-area">{mappedArea(building)}</dd>
          </div>
          <div>
            <dt>Appearance</dt>
            <dd data-testid="details-appearance">
              <span className={evidence === 'estimated' ? 'tag tag--estimated' : 'tag'}>{EVIDENCE_LABEL[evidence]}</span>
            </dd>
          </div>
        </dl>

        <h3 className="panel__subtitle">Photos</h3>
        {photos.length > 0 ? (
          <ul className="gallery">
            {photos.map((photo, index) => (
              <li key={photo.src}>
                <button
                  type="button"
                  className="gallery__item"
                  onClick={(event) => onOpenPhoto(index, event.currentTarget)}
                  aria-label={`Open photo ${index + 1} of ${photos.length}: ${photo.alt}`}
                  data-testid="photo-thumb"
                >
                  <img src={photoUrl(photo.src)} alt="" loading="lazy" decoding="async" />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="panel__empty" data-testid="photo-empty">
            No photos of this building yet.
          </p>
        )}

        <p className="panel__reference" data-testid="details-osm">
          OpenStreetMap {building.id}
        </p>
      </div>
    </section>
  )
}
