import { useCallback, useEffect, useState } from 'react'
import type { Quality } from '../contracts'

const LOW_POWER_QUERY = '(pointer: coarse), (max-width: 760px), (max-height: 500px)'

/** Follows the device until a detail level is picked: by the visitor, or low by the last function returned. `weak` is a device that should begin with low detail. */
export function useQuality(weak: boolean): [Quality, () => void, () => void] {
  const [small, setSmall] = useState(() => window.matchMedia(LOW_POWER_QUERY).matches)
  const [choice, setChoice] = useState<Quality | null>(null)

  useEffect(() => {
    const query = window.matchMedia(LOW_POWER_QUERY)
    const update = () => setSmall(query.matches)
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])

  const quality = choice ?? (small || weak ? 'low' : 'high')
  const lighten = useCallback(() => setChoice('low'), [])
  return [quality, () => setChoice(quality === 'high' ? 'low' : 'high'), lighten]
}
