/** Compound wall, benches and bins. Placement is estimated. The roads are plain, unmarked concrete. */
import { useMemo } from 'react'
import type { Quality } from '../contracts'
import type { Structure, CampusData } from '../data/campus'
import { roadFurniture, type Placement } from './furniture'
import { Instances } from './Instances'
import { lend } from './lend'
import { surfaceMaterial } from './materials/surfaceShader'
import { useDisposable, type InstanceSetup } from './resources'
import { benchGeometry, binGeometry, wallGeometry } from './streetGeometry'

const setup = ({ x, z, yaw }: Placement): InstanceSetup => ({ position: [x, 0, z], yaw })

export function Streets({ campus, buildings, quality }: { campus: CampusData; buildings: Structure[]; quality: Quality }) {
  const resources = useDisposable(
    useMemo(() => {
      const fine = quality === 'high'
      const shapes = lend(() => ({ wall: wallGeometry(campus, fine), bench: benchGeometry(fine), bin: binGeometry(fine) }))
      return { ...shapes, painted: surfaceMaterial() }
    }, [campus, quality]),
  )
  const items = useMemo(() => {
    const { benches, bins } = roadFurniture(campus, buildings)
    return { benches: benches.map(setup), bins: bins.map(setup) }
  }, [campus, buildings])

  return (
    <group name="streets">
      <Instances name="compound-wall" geometry={resources.wall} material={resources.painted} castShadow receiveShadow />
      <Instances name="benches" items={items.benches} geometry={resources.bench} material={resources.painted} castShadow />
      <Instances name="bins" items={items.bins} geometry={resources.bin} material={resources.painted} castShadow />
    </group>
  )
}
