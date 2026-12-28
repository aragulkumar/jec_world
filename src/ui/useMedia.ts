import { useEffect, useState } from 'react'

export function useMedia(query: string): boolean {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const list = window.matchMedia(query)
    const update = () => setMatches(list.matches)
    update()
    list.addEventListener('change', update)
    return () => list.removeEventListener('change', update)
  }, [query])
  return matches
}

/** Whether fingers are used: said by the device, or shown by the first touch where it takes itself for a computer, as tablets with a keyboard and laptops with a touch screen do. */
export function useTouch(): boolean {
  const coarse = useMedia('(pointer: coarse)')
  const [touched, setTouched] = useState(false)
  useEffect(() => {
    if (touched) return
    const note = (event: PointerEvent) => {
      if (event.pointerType === 'touch') setTouched(true)
    }
    window.addEventListener('pointerdown', note, { capture: true, passive: true })
    return () => window.removeEventListener('pointerdown', note, { capture: true })
  }, [touched])
  return coarse || touched
}
