import { useEffect, useLayoutEffect, useRef } from 'react'
import type { BuildingView, Vec2 } from '../../data/campus'
import { CloseIcon } from '../icons'
import { buildingAt, drawArrow, drawMarker, MAP_BOUNDS, mapLayer } from './mapLayer'
import type { Position } from './Minimap'

interface FullMapProps {
  buildings: BuildingView[]
  store: Position
  selected: BuildingView | null
  onSelect: (id: string) => void
  onClose: () => void
}

/** The part of the drawn layer shown: the campus with a little of its surroundings. */
const INSET_M = 120
const VIEW = {
  x: MAP_BOUNDS.x + INSET_M,
  z: MAP_BOUNDS.z + INSET_M,
  width: MAP_BOUNDS.width - INSET_M * 2,
  depth: MAP_BOUNDS.depth - INSET_M * 2,
}

/** Names are lifted or dropped until none covers another. */
function separate(names: HTMLElement[]) {
  const taken: DOMRect[] = []
  for (const name of names) {
    name.style.translate = ''
    const base = name.getBoundingClientRect()
    let box = base
    for (let step = 0; step < 12; step += 1) {
      const offset = (step % 2 ? 1 : -1) * Math.ceil(step / 2) * (base.height + 2)
      box = new DOMRect(base.x, base.y + offset, base.width, base.height)
      if (taken.every((other) => box.right <= other.left || box.left >= other.right || box.bottom <= other.top || box.top >= other.bottom)) {
        name.style.translate = `0 ${offset}px`
        break
      }
    }
    taken.push(box)
  }
}

export function FullMap({ buildings, store, selected, onSelect, onClose }: FullMapProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const area = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal()
  }, [])

  useEffect(() => {
    const element = canvas.current
    const context = element?.getContext('2d')
    if (!element || !context) return
    const draw = () => {
      const width = element.clientWidth
      const ratio = Math.min(window.devicePixelRatio, 2)
      const scale = width / VIEW.width
      element.width = Math.round(width * ratio)
      element.height = Math.round(element.clientHeight * ratio)
      context.setTransform(ratio * scale, 0, 0, ratio * scale, -VIEW.x * ratio * scale, -VIEW.z * ratio * scale)
      context.drawImage(mapLayer(), MAP_BOUNDS.x, MAP_BOUNDS.z, MAP_BOUNDS.width, MAP_BOUNDS.depth)
      const place = ([x, z]: Vec2, paint: () => void) => {
        context.save()
        context.translate(x, z)
        context.scale(1 / scale, 1 / scale)
        paint()
        context.restore()
      }
      if (selected) place(selected.geometry.anchor, () => drawMarker(context, 7))
      const status = store.get()
      if (status) place(status.position, () => drawArrow(context, status.heading, 10))
    }
    const unsubscribe = store.subscribe(draw)
    const resize = new ResizeObserver(() => {
      draw()
      separate(Array.from(area.current?.querySelectorAll<HTMLElement>('.fullmap__name') ?? []))
    })
    resize.observe(element)
    return () => {
      unsubscribe()
      resize.disconnect()
    }
  }, [store, selected])

  const pick = (id: string) => {
    onSelect(id)
    onClose()
  }

  return (
    <dialog
      ref={dialog}
      className="sheet-dialog fullmap"
      aria-labelledby="map-title"
      data-testid="full-map"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="sheet-dialog__card">
        <header className="panel__header">
          <h2 id="map-title" className="panel__title">
            Campus map
          </h2>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close map" data-testid="close-map">
            <CloseIcon />
          </button>
        </header>
        <div className="fullmap__area" ref={area} style={{ aspectRatio: `${VIEW.width} / ${VIEW.depth}`, ['--aspect' as string]: VIEW.width / VIEW.depth }}>
          <canvas
            ref={canvas}
            aria-label="Map of the campus, north at the top"
            role="img"
            onClick={(event) => {
              const rect = event.currentTarget.getBoundingClientRect()
              const hit = buildingAt(buildings, [
                VIEW.x + ((event.clientX - rect.left) / rect.width) * VIEW.width,
                VIEW.z + ((event.clientY - rect.top) / rect.height) * VIEW.depth,
              ])
              if (hit) pick(hit.id)
            }}
          />
          {buildings
            .filter((building) => building.name)
            .map((building) => (
              <button
                key={building.id}
                type="button"
                className="fullmap__name"
                aria-pressed={building.id === selected?.id}
                style={{
                  left: `${((building.geometry.anchor[0] - VIEW.x) / VIEW.width) * 100}%`,
                  top: `${((building.geometry.anchor[1] - VIEW.z) / VIEW.depth) * 100}%`,
                }}
                onClick={() => pick(building.id)}
                data-testid="map-name"
              >
                {building.name}
              </button>
            ))}
        </div>
      </div>
    </dialog>
  )
}
