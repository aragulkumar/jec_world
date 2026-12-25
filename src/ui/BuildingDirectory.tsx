import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import type { BuildingView } from '../data/campus'
import { CloseIcon } from './icons'
import { searchBuildings } from '../data/search'
import { byName, displayName, mappedArea } from './names'

interface BuildingDirectoryProps {
  buildings: BuildingView[]
  selectedId: string | null
  /** true when opened with the search shortcut */
  focusSearch: boolean
  onSelect: (id: string, trigger: HTMLElement) => void
  onClose: () => void
}

export function BuildingDirectory({ buildings, selectedId, focusSearch, onSelect, onClose }: BuildingDirectoryProps) {
  const headingRef = useRef<HTMLHeadingElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const [query, setQuery] = useState('')
  // Search results keep their best-match order; the full list reads alphabetically.
  const results = query.trim() ? searchBuildings(buildings, query) : [...buildings].sort(byName)

  useEffect(() => {
    // Focusing the field on open would pop up a phone keyboard, so only do it when asked to search.
    const target = focusSearch ? inputRef.current : headingRef.current
    target?.focus({ preventScroll: true })
  }, [focusSearch])

  const items = () => Array.from(listRef.current?.querySelectorAll<HTMLButtonElement>('button') ?? [])

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      if (query) {
        setQuery('')
        inputRef.current?.focus()
      } else onClose()
      return
    }
    if (event.key === 'Enter' && event.target === inputRef.current) {
      event.preventDefault()
      items()[0]?.click()
      return
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    event.preventDefault()
    const list = items()
    const current = list.indexOf(document.activeElement as HTMLButtonElement)
    if (event.key === 'ArrowDown') list[Math.min(current + 1, list.length - 1)]?.focus()
    else if (current <= 0) inputRef.current?.focus()
    else list[current - 1].focus()
  }

  return (
    <section
      id="building-directory"
      className="panel panel--directory card"
      aria-labelledby="directory-title"
      data-testid="building-directory"
      onKeyDown={onKeyDown}
    >
      <header className="panel__header">
        <h2 id="directory-title" className="panel__title" ref={headingRef} tabIndex={-1}>
          Buildings
        </h2>
        <button type="button" className="icon-button" onClick={onClose} aria-label="Close building list" data-testid="close-directory">
          <CloseIcon />
        </button>
      </header>
      <div className="search">
        <input
          ref={inputRef}
          type="search"
          className="search__input"
          placeholder="Search by name"
          aria-label="Search buildings by name"
          aria-keyshortcuts="/"
          autoComplete="off"
          enterKeyHint="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          data-testid="search-input"
        />
        <p className="sr-only" role="status">
          {query ? `${results.length} ${results.length === 1 ? 'building' : 'buildings'} found` : ''}
        </p>
      </div>
      {results.length === 0 ? (
        <p className="panel__body panel__empty" data-testid="search-empty">
          No building matches “{query}”.
        </p>
      ) : (
        <ul className="panel__body directory" ref={listRef}>
          {results.map((building) => (
            <li key={building.id}>
              <button
                type="button"
                className="directory__item"
                aria-current={building.id === selectedId ? 'true' : undefined}
                onClick={(event) => onSelect(building.id, event.currentTarget)}
                data-testid="directory-item"
                data-building-number={building.number}
              >
                <span className={building.name ? 'directory__name' : 'directory__name directory__name--blank'}>
                  {displayName(building)}
                </span>
                {!building.name && <span className="directory__meta">{mappedArea(building)}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
