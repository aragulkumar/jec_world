import type { RefObject } from 'react'
import type { BuildingView } from '../data/campus'

interface BuildingLabelsProps {
  buildings: BuildingView[]
  labelElements: RefObject<Map<string, HTMLDivElement>>
}

export function BuildingLabels({ buildings, labelElements }: BuildingLabelsProps) {
  return (
    <div className="label-layer" aria-hidden="true">
      {buildings.map((building) => (
        <div
          key={building.id}
          ref={(element) => {
            if (element) labelElements.current?.set(building.id, element)
            return () => {
              labelElements.current?.delete(building.id)
            }
          }}
          className="map-label"
          data-testid="building-label"
          data-osm-id={building.id}
          data-building-number={String(building.number)}
          title={`Building ${building.number}`}
        >
          <span className="map-label__number">{building.number}</span>
        </div>
      ))}
    </div>
  )
}
