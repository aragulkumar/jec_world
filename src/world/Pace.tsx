/**
 * Watches how long pictures take while they follow each other and asks for fewer pixels where the device
 * cannot keep up; src/sim/resolution.ts decides. Stands last in the scene, so that it sees who asks for another picture.
 */
import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import type { Resolution } from '../sim/resolution'

interface PaceProps {
  resolution: Resolution
  /** the best pixel ratio for this screen */
  full: number
  onChange: () => void
}

export function Pace({ resolution, full, onChange }: PaceProps) {
  const last = useRef(0)
  const following = useRef(false)
  useFrame(({ internal }) => {
    const now = performance.now()
    if (following.current && resolution.picture(now - last.current, full)) onChange()
    last.current = now
    // Asked for during this picture, the next one comes as soon as the device can.
    following.current = internal.frames > 1
  })
  return null
}
