import { useLayoutEffect, useRef } from 'react'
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

const EDGE_PX = 4
const GAP_PX = 2
/** Places to try for a name, nearest first. */
const OFFSETS = Array.from({ length: 25 * 41 }, (_, index): Vec2 => [((index % 25) - 12) * 12, (Math.floor(index / 25) - 20) * 7]).sort(
  (a, b) => Math.hypot(...a) - Math.hypot(...b),
)

/** Moves every name to the nearest place where it covers no other and stays on the map. Returns the moves. */
function separate(area: HTMLElement): Map<string, Vec2> {
  const bounds = area.getBoundingClientRect()
  const taken: { left: number; right: number; top: number; bottom: number }[] = []
  const moves = new Map<string, Vec2>()
  for (const name of area.querySelectorAll<HTMLElement>('.fullmap__name')) {
    name.style.translate = ''
    const base = name.getBoundingClientRect()
    const at = ([x, y]: Vec2) => ({ left: base.left + x, right: base.right + x, top: base.top + y, bottom: base.bottom + y })
    const move =
      OFFSETS.find((offset) => {
        const box = at(offset)
        return (
          box.left >= bounds.left + EDGE_PX &&
          box.right <= bounds.right - EDGE_PX &&
          box.top >= bounds.top + EDGE_PX &&
          box.bottom <= bounds.bottom - EDGE_PX &&
          taken.every(
            (other) =>
              box.right + GAP_PX <= other.left ||
              box.left >= other.right + GAP_PX ||
              box.bottom + GAP_PX <= other.top ||
              box.top >= other.bottom + GAP_PX,
          )
        )
      }) ?? OFFSETS[0]
    name.style.translate = `${move[0]}px ${move[1]}px`
    taken.push(at(move))
    moves.set(name.dataset.building ?? '', move)
  }
  return moves
}

export function FullMap({ buildings, store, selected, onSelect, onClose }: FullMapProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const area = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal()
  }, [])

  // Before the first paint, so the names never show on top of each other.
  useLayoutEffect(() => {
    const element = canvas.current
    const context = element?.getContext('2d')
    if (!element || !context || !area.current) return
    const names = area.current
    let moves = new Map<string, Vec2>()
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
      // A thin line leads from a name that had to move back to its building.
      for (const building of buildings) {
        const move = moves.get(building.id)
        if (!move || Math.hypot(...move) < 12) continue
        place(building.geometry.anchor, () => {
          context.strokeStyle = context.fillStyle = 'rgb(24 48 57 / 75%)'
          context.lineWidth = 1.5
          context.beginPath()
          context.moveTo(0, 0)
          context.lineTo(move[0], move[1])
          context.stroke()
          context.beginPath()
          context.arc(0, 0, 3, 0, Math.PI * 2)
          context.fill()
        })
      }
      if (selected) place(selected.geometry.anchor, () => drawMarker(context, 7))
      const status = store.get()
      if (status) place(status.position, () => drawArrow(context, status.heading, 10))
    }
    const layout = () => {
      moves = separate(names)
      draw()
    }
    layout()
    const unsubscribe = store.subscribe(draw)
    const resize = new ResizeObserver(layout)
    resize.observe(element)
    return () => {
      unsubscribe()
      resize.disconnect()
    }
  }, [buildings, store, selected])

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
                data-building={building.id}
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
