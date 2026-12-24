/** Keeps a focused building clear of the interface panels drawn over the canvas. */

export interface Framing {
  /** how far the optical centre moves from the canvas centre, in CSS pixels (+ is left / up) */
  shiftX: number
  shiftY: number
  /** size of the uncovered area in CSS pixels */
  width: number
  height: number
}

const MIN_FREE = 0.25

export function measureFraming(canvas: HTMLElement): Framing {
  const view = canvas.getBoundingClientRect()
  let left = 0
  let right = view.width
  let top = 0
  let bottom = view.height

  for (const panel of document.querySelectorAll<HTMLElement>('.panel')) {
    // Layout offsets ignore entrance transforms, so a sheet still sliding in measures where it lands.
    const parent = panel.offsetParent?.getBoundingClientRect()
    if (!parent || panel.offsetWidth === 0) continue
    const x = parent.left + panel.offsetLeft - view.left
    const y = parent.top + panel.offsetTop - view.top
    if (panel.offsetWidth >= view.width * 0.8) {
      // Bottom sheet: the header and view controls also cover the top of a phone screen.
      bottom = Math.min(bottom, y)
      const header = document.querySelector('.hud__status')?.getBoundingClientRect()
      if (header) top = Math.max(top, header.bottom - view.top)
    } else if (x + panel.offsetWidth / 2 > view.width / 2) right = Math.min(right, x)
    else left = Math.max(left, x + panel.offsetWidth)
  }

  const width = Math.max(right - left, view.width * MIN_FREE)
  const height = Math.max(bottom - top, view.height * MIN_FREE)
  return {
    shiftX: view.width / 2 - (left + width / 2),
    shiftY: view.height / 2 - (top + height / 2),
    width,
    height,
  }
}
