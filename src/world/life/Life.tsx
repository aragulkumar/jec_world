/** Draws every vehicle that stands or drives on the campus. */
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import type { Lighting, Quality } from '../../contracts'
import { canopyView } from '../canopy'
import { runtimeState } from '../debug'
import { FRAME_ORDER } from './frameOrder'
import type { LifeStore } from './store'
import { VehicleRenderer } from './VehicleRenderer'

const DETAIL_M: Record<Quality, number> = { high: 200, low: 80 }

export function Life({ store, lighting, quality }: { store: LifeStore; lighting: Lighting; quality: Quality }) {
  const invalidate = useThree((state) => state.invalidate)
  const vehicles = useMemo(() => new VehicleRenderer(64), [])
  useEffect(() => () => vehicles.dispose(), [vehicles])
  const last = useRef(0)
  useEffect(() => invalidate(), [invalidate, lighting, quality])

  useFrame(() => {
    const now = performance.now()
    const dt = last.current ? Math.min(1, (now - last.current) / 1000) : 0
    last.current = now
    const close = canopyView.active.value > 0.5
    const x = close ? canopyView.head.value.x : runtimeState.target.x
    const z = close ? canopyView.head.value.z : runtimeState.target.z
    vehicles.update(store.fleet, x, z, DETAIL_M[quality], lighting !== 'day', dt)
  }, FRAME_ORDER.life)

  return <primitive object={vehicles.group} dispose={null} />
}
