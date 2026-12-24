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
          className={`map-label${building.unnumbered ? ' map-label--unnumbered' : ''}`}
          data-testid="building-label"
          data-osm-id={building.id}
          data-building-number={building.number === null ? 'none' : String(building.number)}
          title={building.unnumbered ? `Unnumbered footprint · ${building.id}` : `Building ${building.number}`}
        >
          <span className="map-label__number">{building.unnumbered ? '?' : building.number}</span>
        </div>
      ))}
    </div>
  )
}
