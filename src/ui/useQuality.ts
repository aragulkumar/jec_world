import { useEffect, useState } from 'react'
import type { Quality } from '../contracts'

const LOW_POWER_QUERY = '(pointer: coarse), (max-width: 760px), (max-height: 500px)'

/** Follows the device until the visitor picks a detail level. `slow` is one without a graphics card. */
export function useQuality(slow: boolean): [Quality, () => void] {
  const [small, setSmall] = useState(() => window.matchMedia(LOW_POWER_QUERY).matches)
  const [choice, setChoice] = useState<Quality | null>(null)

  useEffect(() => {
    const query = window.matchMedia(LOW_POWER_QUERY)
    const update = () => setSmall(query.matches)
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])

  const quality = choice ?? (small || slow ? 'low' : 'high')
  return [quality, () => setChoice(quality === 'high' ? 'low' : 'high')]
}
