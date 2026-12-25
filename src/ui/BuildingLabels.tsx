import { useRef, type RefObject } from 'react'
import type { BuildingView } from '../data/campus'
import { useLabelGestures } from './useLabelGestures'
import { useLabelLayout } from './useLabelLayout'

interface BuildingLabelsProps {
  buildings: BuildingView[]
  /** faded away and out of reach, during the tour */
  hidden?: boolean
  selectedId: string | null
  labelElements: RefObject<Map<string, HTMLButtonElement>>
  onSelect: (id: string, trigger?: HTMLElement | null) => void
}

export function BuildingLabels({ buildings, hidden, selectedId, labelElements, onSelect }: BuildingLabelsProps) {
  const layer = useRef<HTMLDivElement>(null)
  const gestures = useLabelGestures(layer)
  useLabelLayout(layer, selectedId)

  return (
    <div className="label-layer" inert={hidden} ref={layer} onWheel={gestures.onWheel}>
      {/* Unnamed buildings get no label; they are selected on the model itself or from the list. */}
      {buildings.filter((building) => building.name).map((building) => {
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
            aria-pressed={selected}
            onClick={(event) => {
              if (!gestures.wasGesture(event.detail)) onSelect(building.id, event.currentTarget)
            }}
          >
            <span className="map-label__name">{building.name}</span>
          </button>
        )
      })}
    </div>
  )
}
