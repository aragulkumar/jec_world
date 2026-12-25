/** Draws every vehicle that stands or drives on the campus, and whoever sits in one. */
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import type { Lighting, Quality } from '../../contracts'
import { createPeople, STUDENT_LOOK } from '../people'
import { FRAME_ORDER } from './frameOrder'
import type { LifeStore } from './store'
import { VehicleRenderer } from './VehicleRenderer'

const DETAIL_M: Record<Quality, number> = { high: 220, low: 90 }

export function Life({ store, lighting, quality }: { store: LifeStore; lighting: Lighting; quality: Quality }) {
  const invalidate = useThree((state) => state.invalidate)
  const vehicles = useMemo(() => new VehicleRenderer(64), [])
  useEffect(() => () => vehicles.dispose(), [vehicles])
  const people = useMemo(() => createPeople(64, 'coarse'), [])
  useEffect(() => () => people.dispose(), [people])
  const last = useRef(0)
  useEffect(() => invalidate(), [invalidate, lighting, quality])

  useFrame(({ camera }) => {
    const now = performance.now()
    const dt = last.current ? Math.min(1, (now - last.current) / 1000) : 0
    last.current = now
    people.reset()
    vehicles.update(store.fleet, {
      viewer: camera.position,
      detailM: DETAIL_M[quality],
      dark: lighting !== 'day',
      dt,
      riderOf: (vehicle) => (vehicle === store.driving ? STUDENT_LOOK : null),
      riders: people,
    })
    people.commit()
  }, FRAME_ORDER.life)

  return (
    <>
      <primitive object={vehicles.group} dispose={null} />
      <primitive object={people.mesh} dispose={null} />
    </>
  )
}
