import { useEffect, type RefObject } from 'react'

/** Stem lengths to try, shortest first. */
const STEMS_PX = [12, 40, 68, 96]
/** Sideways positions to try, as a share of the pill width. */
const SHIFTS = [0, -0.4, 0.4]
const GAP_PX = 3
const EDGE_PX = 6
/** Interface drawn over the labels; a pill underneath would be unreadable. */
const COVERS = '.brand, .share button, .hud__status, .hud__actions, .go, .minimap, .readout, .hold, .pill, .intro, .panel, .dock__bar'

interface Box {
  left: number
  top: number
  right: number
  bottom: number
}

/**
 * The 3D side places each label's button on its building. Names are far wider than the spacing it
 * allows, so this lifts, shifts or (as a last resort) folds pills to a dot so they never cover each other.
 */
export function useLabelLayout(layer: RefObject<HTMLDivElement | null>, selectedId: string | null) {
  useEffect(() => {
    const root = layer.current
    if (!root) return
    const seen = new WeakMap<HTMLElement, string>()
    const signature = (label: HTMLElement) => `${label.style.transform}|${label.style.visibility}`
    const labels = () => Array.from(root.querySelectorAll<HTMLButtonElement>('button.map-label'))

    const layout = () => {
      const all = labels()
      all.forEach((label) => {
        seen.set(label, signature(label))
        label.classList.remove('map-label--dot')
      })
      const width = root.clientWidth
      const visible = all
        .filter((label) => label.style.visibility === 'visible')
        .flatMap((label) => {
          const anchor = /translate3d\(([-\d.]+)px, ([-\d.]+)px/.exec(label.style.transform)
          return anchor
            ? [{ label, x: Number(anchor[1]), y: Number(anchor[2]), w: label.offsetWidth, h: label.offsetHeight }]
            : []
        })
        // The selected building keeps its name first, then whatever is nearest the camera.
        .sort(
          (a, b) =>
            Number(b.label.ariaPressed === 'true') - Number(a.label.ariaPressed === 'true') ||
            Number(b.label.style.zIndex) - Number(a.label.style.zIndex),
        )

      const origin = root.getBoundingClientRect()
      const taken: Box[] = Array.from(document.querySelectorAll(COVERS), (element) => {
        const rect = element.getBoundingClientRect()
        return { left: rect.left - origin.left, top: rect.top - origin.top, right: rect.right - origin.left, bottom: rect.bottom - origin.top }
      })
      for (const { label, x, y, w, h } of visible) {
        let spot: { centre: number; stem: number } | undefined
        for (const stem of STEMS_PX) {
          for (const shift of SHIFTS) {
            const centre = Math.min(Math.max(x + shift * w, w / 2 + EDGE_PX), width - w / 2 - EDGE_PX)
            const box = { left: centre - w / 2, top: y - stem - h, right: centre + w / 2, bottom: y - stem }
            const clear = taken.every(
              (other) =>
                box.right + GAP_PX <= other.left ||
                box.left >= other.right + GAP_PX ||
                box.bottom + GAP_PX <= other.top ||
                box.top >= other.bottom + GAP_PX,
            )
            if (clear && box.top >= EDGE_PX) {
              spot = { centre, stem }
              taken.push(box)
              break
            }
          }
          if (spot) break
        }
        if (!spot) {
          label.classList.add('map-label--dot')
          label.style.translate = '0 0'
          continue
        }
        const reach = Math.max(0, w / 2 - 8)
        label.style.translate = `${spot.centre - x}px ${-h / 2 - spot.stem}px`
        label.style.setProperty('--stem', `${spot.stem}px`)
        label.style.setProperty('--nudge', `${Math.min(Math.max(x - spot.centre, -reach), reach)}px`)
      }
    }

    // Our own writes also change the style attribute, so only react when the anchor or visibility moved.
    const observer = new MutationObserver(() => {
      if (labels().some((label) => seen.get(label) !== signature(label))) layout()
    })
    observer.observe(root, { subtree: true, attributes: true, attributeFilter: ['style'] })
    layout()
    void document.fonts.ready.then(layout)
    return () => observer.disconnect()
  }, [layer, selectedId])
}
