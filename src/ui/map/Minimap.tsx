import { useEffect, useRef } from 'react'
import type { WalkStatus } from '../../contracts'
import { campus, type BuildingView } from '../../data/campus'
import type { Store } from '../walkStore'
import { drawArrow, drawMarker, MAP_BOUNDS, mapLayer } from './mapLayer'

/** Metres shown across the small map. */
const SPAN_M = 230

export type Position = Pick<Store<Pick<WalkStatus, 'position' | 'heading'>>, 'get' | 'subscribe'>

interface MinimapProps {
  store: Position
  selected: BuildingView | null
  onOpen: () => void
}

export function Minimap({ store, selected, onOpen }: MinimapProps) {
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const element = canvas.current
    const context = element?.getContext('2d')
    if (!element || !context) return
    let frame = 0

    const draw = () => {
      frame = 0
      const width = element.clientWidth
      const height = element.clientHeight
      const ratio = Math.min(window.devicePixelRatio, 2)
      if (element.width !== Math.round(width * ratio)) {
        element.width = Math.round(width * ratio)
        element.height = Math.round(height * ratio)
      }
      const status = store.get()
      const [x, z] = status?.position ?? [campus.meta.extent.minX + campus.meta.extent.widthM / 2, campus.meta.extent.minZ + campus.meta.extent.depthM / 2]
      const scale = width / SPAN_M
      context.setTransform(ratio, 0, 0, ratio, 0, 0)
      context.fillStyle = '#cfd6c4'
      context.fillRect(0, 0, width, height)
      context.translate(width / 2, height / 2)
      context.save()
      context.scale(scale, scale)
      context.drawImage(mapLayer(), MAP_BOUNDS.x - x, MAP_BOUNDS.z - z, MAP_BOUNDS.width, MAP_BOUNDS.depth)
      context.restore()
      if (selected) {
        // Off the map, the marker waits at the edge in the right direction.
        const [bx, bz] = selected.geometry.anchor
        const dx = (bx - x) * scale
        const dz = (bz - z) * scale
        const fit = Math.min(1, (width / 2 - 8) / Math.abs(dx || 1), (height / 2 - 8) / Math.abs(dz || 1))
        context.save()
        context.translate(dx * fit, dz * fit)
        drawMarker(context, 5)
        context.restore()
      }
      if (status) drawArrow(context, status.heading, 8)
    }

    const schedule = () => {
      frame ||= requestAnimationFrame(draw)
    }
    const unsubscribe = store.subscribe(schedule)
    const resize = new ResizeObserver(schedule)
    resize.observe(element)
    draw()
    return () => {
      unsubscribe()
      resize.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [store, selected])

  return (
    <button type="button" className="minimap" onClick={onOpen} aria-label="Open the map" aria-keyshortcuts="m" data-testid="minimap">
      <canvas ref={canvas} />
      <span className="minimap__key">
        <kbd>M</kbd>Map
      </span>
    </button>
  )
}
