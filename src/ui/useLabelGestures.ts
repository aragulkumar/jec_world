import { useEffect, useRef, type RefObject, type WheelEvent as ReactWheelEvent } from 'react'
import { keepSwipes } from './keepSwipes'

/** Movement that turns a press on a badge into a camera drag. */
const DRAG_PX = 6

const canvasOf = (layer: HTMLElement | null) => layer?.parentElement?.querySelector<HTMLCanvasElement>('.stage canvas')

/**
 * Badges sit above the canvas, so hand drags, pinches and wheel turns that start on them to the camera controls.
 * A plain tap stays on the badge and selects it as usual.
 */
export function useLabelGestures(layer: RefObject<HTMLDivElement | null>) {
  /** set once a gesture has been handed over, so it does not also select */
  const handedOver = useRef(false)

  useEffect(() => {
    const down = new Set<number>()
    const pending = new Map<number, PointerEvent>()

    const handOver = (start: PointerEvent) => {
      pending.delete(start.pointerId)
      handedOver.current = true
      // The controls capture the pointer on pointerdown, so later moves reach the canvas by themselves.
      canvasOf(layer.current)?.dispatchEvent(new PointerEvent('pointerdown', start))
    }

    const onDown = (event: PointerEvent) => {
      if (!event.isTrusted) return
      const onBadge = event.target instanceof Node && layer.current?.contains(event.target)
      const secondFinger = down.size > 0
      down.add(event.pointerId)
      // A second finger makes it a pinch: hand over any badge press first, keeping the order.
      Array.from(pending.values()).forEach(handOver)
      if (!onBadge) return
      if (!secondFinger) handedOver.current = false
      if (secondFinger) handOver(event)
      else pending.set(event.pointerId, event)
    }

    const onMove = (event: PointerEvent) => {
      const start = pending.get(event.pointerId)
      if (start && Math.hypot(event.clientX - start.clientX, event.clientY - start.clientY) > DRAG_PX) handOver(start)
    }

    const onEnd = (event: PointerEvent) => {
      down.delete(event.pointerId)
      pending.delete(event.pointerId)
    }

    const letSwipesGo = keepSwipes(layer.current, () => handedOver.current)
    window.addEventListener('pointerdown', onDown, true)
    window.addEventListener('pointermove', onMove, true)
    window.addEventListener('pointerup', onEnd, true)
    window.addEventListener('pointercancel', onEnd, true)
    return () => {
      letSwipesGo()
      window.removeEventListener('pointerdown', onDown, true)
      window.removeEventListener('pointermove', onMove, true)
      window.removeEventListener('pointerup', onEnd, true)
      window.removeEventListener('pointercancel', onEnd, true)
    }
  }, [layer])

  return {
    /** true when this click ends a camera gesture rather than a tap; keyboard clicks (detail 0) always select */
    wasGesture: (detail: number) => detail > 0 && handedOver.current,
    onWheel: (event: ReactWheelEvent) => {
      canvasOf(layer.current)?.dispatchEvent(new WheelEvent('wheel', event.nativeEvent))
    },
  }
}
