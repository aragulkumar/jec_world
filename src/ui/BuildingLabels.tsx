import { useRef, type RefObject } from 'react'
import type { BuildingView } from '../data/campus'
import { useLabelGestures } from './useLabelGestures'

interface BuildingLabelsProps {
  buildings: BuildingView[]
  selectedId: string | null
  labelElements: RefObject<Map<string, HTMLButtonElement>>
  onSelect: (id: string, trigger?: HTMLElement | null) => void
}

export function BuildingLabels({ buildings, selectedId, labelElements, onSelect }: BuildingLabelsProps) {
  const layer = useRef<HTMLDivElement>(null)
  const gestures = useLabelGestures(layer)

  return (
    <div className="label-layer" ref={layer} onWheel={gestures.onWheel}>
      {buildings.map((building) => {
        const selected = building.id === selectedId
        return (
          <button
            key={building.id}
            type="button"
            ref={(element) => {
              if (element) labelElements.current?.set(building.id, element)
              return () => {
                labelElements.current?.delete(building.id)
              }
            }}
            className={`map-label${selected ? ' map-label--selected' : ''}`}
            data-testid="building-label"
            data-osm-id={building.id}
            data-building-number={String(building.number)}
            aria-label={`Building ${building.number}${building.name ? `, ${building.name}` : ''}`}
            aria-pressed={selected}
            title={`Building ${building.number}${building.name ? ` · ${building.name}` : ''}`}
            onClick={(event) => {
              if (!gestures.wasGesture(event.detail)) onSelect(building.id, event.currentTarget)
            }}
          >
            <span className="map-label__number">{building.number}</span>
          </button>
        )
      })}
    </div>
  )
}
