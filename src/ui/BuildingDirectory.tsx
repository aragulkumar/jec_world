import { useEffect, useRef } from 'react'
import type { BuildingView } from '../data/campus'
import { CloseIcon } from './icons'

interface BuildingDirectoryProps {
  buildings: BuildingView[]
  selectedId: string | null
  onSelect: (id: string, trigger: HTMLElement) => void
  onClose: () => void
}

export function BuildingDirectory({ buildings, selectedId, onSelect, onClose }: BuildingDirectoryProps) {
  const headingRef = useRef<HTMLHeadingElement>(null)
  const ordered = [...buildings].sort((left, right) => left.number - right.number)

  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true })
  }, [])

  return (
    <section id="building-directory" className="panel panel--directory card" aria-labelledby="directory-title" data-testid="building-directory">
      <header className="panel__header">
        <h2 id="directory-title" className="panel__title" ref={headingRef} tabIndex={-1}>
          Buildings
        </h2>
        <button type="button" className="icon-button" onClick={onClose} aria-label="Close building list" data-testid="close-directory">
          <CloseIcon />
        </button>
      </header>
      <ul className="panel__body directory">
        {ordered.map((building) => (
          <li key={building.id}>
            <button
              type="button"
              className="directory__item"
              aria-current={building.id === selectedId ? 'true' : undefined}
              onClick={(event) => onSelect(building.id, event.currentTarget)}
              data-testid="directory-item"
              data-building-number={building.number}
            >
              <span className="directory__number" aria-hidden="true">
                {building.number}
              </span>
              <span className="sr-only">Building {building.number}: </span>
              <span className={building.name ? 'directory__name' : 'directory__name directory__name--blank'}>
                {building.name || 'Name not supplied'}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
