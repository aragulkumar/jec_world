import { useEffect, useRef, type ReactNode } from 'react'
import type { Lighting } from '../contracts'
import type { BuildingView } from '../data/campus'
import { GoldenIcon, MorningIcon, NextIcon, NightIcon, NoonIcon, PreviousIcon, SunsetIcon } from './icons'
import { byName } from './names'
import { Segmented } from './Segmented'

interface DockProps {
  buildings: BuildingView[]
  selectedId: string | null
  onSelect: (id: string, trigger: HTMLElement) => void
  onWholeCampus: () => void
  lighting: Lighting
  onLighting: (lighting: Lighting) => void
  /** the attribution line */
  children: ReactNode
}

const LIGHTING = [
  ['day', 'Morning', <MorningIcon />],
  ['noon', 'Afternoon', <NoonIcon />],
  ['golden', 'Golden hour', <GoldenIcon />],
  ['dusk', 'Sunset', <SunsetIcon />],
  ['night', 'Night', <NightIcon />],
] as const

export function Dock({ buildings, selectedId, onSelect, onWholeCampus, lighting, onLighting, children }: DockProps) {
  const list = useRef<HTMLUListElement>(null)
  const places = buildings.filter((building) => building.name).sort(byName)
  const scroll = (direction: number) =>
    list.current?.scrollBy({ left: direction * list.current.clientWidth * 0.7, behavior: 'smooth' })

  useEffect(() => {
    list.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [selectedId])

  return (
    <div className="dock">
      <div className="dock__bar">
        <nav className="places" aria-label="Places">
          <button type="button" className="dock__button places__arrow" onClick={() => scroll(-1)} aria-label="Scroll places back">
            <PreviousIcon />
          </button>
          <ul className="places__list" ref={list}>
            {places.map((building) => (
              <li key={building.id}>
                <button
                  type="button"
                  className="dock__button"
                  aria-pressed={building.id === selectedId}
                  onClick={(event) => onSelect(building.id, event.currentTarget)}
                  data-testid="place"
                >
                  {building.name}
                </button>
              </li>
            ))}
          </ul>
          <button type="button" className="dock__button places__arrow" onClick={() => scroll(1)} aria-label="Scroll places forward">
            <NextIcon />
          </button>
        </nav>
        <div className="dock__controls">
          <button type="button" className="dock__button dock__whole" onClick={onWholeCampus} data-testid="reset-view">
            Whole campus
          </button>
          <Segmented label="Time of day" value={lighting} options={LIGHTING} onChange={onLighting} testId="lighting" />
        </div>
      </div>
      {children}
    </div>
  )
}
