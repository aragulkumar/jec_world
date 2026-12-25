/** Compound wall, benches and bins. Placement is estimated. The roads are plain, unmarked concrete. */
import { useMemo } from 'react'
import type { Quality } from '../contracts'
import type { Structure, CampusData } from '../data/campus'
import { roadFurniture, type Placement } from './furniture'
import { Instances } from './Instances'
import { surfaceMaterial } from './materials/surfaceShader'
import { useDisposable, type InstanceSetup } from './resources'
import { benchGeometry, binGeometry, wallGeometry } from './streetGeometry'

const setup = ({ x, z, yaw }: Placement): InstanceSetup => ({ position: [x, 0, z], yaw })

export function Streets({ campus, buildings, quality }: { campus: CampusData; buildings: Structure[]; quality: Quality }) {
  const resources = useDisposable(
    useMemo(
      () => ({
        wall: wallGeometry(campus, quality === 'high'),
        bench: benchGeometry(quality === 'high'),
        bin: binGeometry(quality === 'high'),
        painted: surfaceMaterial({ vertexColors: true }, { panel: true }),
      }),
      [campus, quality],
    ),
  )
  const items = useMemo(() => {
    const { benches, bins } = roadFurniture(campus, buildings)
    return { benches: benches.map(setup), bins: bins.map(setup) }
  }, [campus, buildings])
  const high = quality === 'high'

  return (
    <group name="streets">
      <mesh name="compound-wall" geometry={resources.wall} material={resources.painted} castShadow={high} receiveShadow dispose={null} />
      <Instances name="benches" items={items.benches} geometry={resources.bench} material={resources.painted} castShadow={high} />
      <Instances name="bins" items={items.bins} geometry={resources.bin} material={resources.painted} castShadow={high} />
    </group>
  )
}
