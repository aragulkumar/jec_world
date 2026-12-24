import { useEffect, useRef, type ReactNode } from 'react'
import { appearance } from '../data/appearance'
import { photoUrl, type BuildingView } from '../data/campus'
import { CloseIcon } from './icons'

interface BuildingDetailsProps {
  building: BuildingView
  onClose: () => void
  onOpenPhoto: (index: number, trigger: HTMLElement) => void
  /** extra lines under the title, such as the walking distance */
  children?: ReactNode
}

const areaFormat = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 })

export function BuildingDetails({ building, onClose, onOpenPhoto, children }: BuildingDetailsProps) {
  const headingRef = useRef<HTMLHeadingElement>(null)
  const photos = building.record.photos ?? []
  const basedOnPhoto = appearance.buildings[building.id]?.evidence === 'photo'

  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true })
  }, [building.id])

  return (
    <section className="panel panel--details card" aria-labelledby="details-title" data-testid="building-details">
      <header className="panel__header">
        <div>
          <p className="card__eyebrow">Building {building.number}</p>
          <h2 id="details-title" className="panel__title" ref={headingRef} tabIndex={-1} data-testid="details-name">
            {building.name || 'Name not supplied'}
          </h2>
        </div>
        <button type="button" className="icon-button" onClick={onClose} aria-label="Close building details" data-testid="close-details">
          <CloseIcon />
        </button>
      </header>
      <div className="panel__body">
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
            <dd data-testid="details-area">{areaFormat.format(building.geometry.areaM2)} m²</dd>
          </div>
          <div>
            <dt>Appearance</dt>
            <dd data-testid="details-appearance">
              <span className={basedOnPhoto ? 'tag' : 'tag tag--estimated'}>{basedOnPhoto ? 'Based on photo' : 'Estimated'}</span>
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
