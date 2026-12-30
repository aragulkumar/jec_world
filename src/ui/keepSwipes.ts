/**
 * Keeps swipes over an element from the browser. After a quick one Chrome takes the page to be gliding on, even where
 * `touch-action` is none, and spends the next tap on stopping it: the button under it never hears of that tap. On a
 * phone this lasts for some tenths of a second, on Windows until the tap comes.
 * Not for what is clicked: Safari may take the click from a finger that trembles. `wanted` tells swipes from taps there.
 */
export function keepSwipes(element: HTMLElement | null, wanted = () => true) {
  const keep = (event: TouchEvent) => {
    if (event.cancelable && wanted()) event.preventDefault()
  }
  element?.addEventListener('touchmove', keep, { passive: false })
  return () => element?.removeEventListener('touchmove', keep)
}
