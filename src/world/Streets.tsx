/** Road markings, kerbs, compound wall, benches and bins. Widths and placement are estimated. */
import { useMemo } from 'react'
import * as THREE from 'three'
import type { Quality } from '../contracts'
import type { BuildingView, CampusData } from '../data/campus'
import { roadFurniture, type Placement } from './furniture'
import { Instances } from './Instances'
import { drawnRoads } from './landmarks/replaced'
import { useDisposable, type InstanceSetup } from './resources'
import { benchGeometry, binGeometry, dashGeometry, kerbGeometry, kerbMaterial, wallGeometry } from './streetGeometry'

const setup = ({ x, z, yaw }: Placement): InstanceSetup => ({ position: [x, 0, z], yaw })

export function Streets({ campus, buildings, quality }: { campus: CampusData; buildings: BuildingView[]; quality: Quality }) {
  const resources = useDisposable(
    useMemo(
      () => ({
        kerbs: kerbGeometry(drawnRoads(campus)),
        kerbPaint: kerbMaterial(),
        dashes: dashGeometry(drawnRoads(campus)),
        white: new THREE.MeshStandardMaterial({ color: '#e9e6da', roughness: 0.8 }),
        wall: wallGeometry(campus, quality === 'high' ? 5 : 9),
        bench: benchGeometry(),
        bin: binGeometry(),
        painted: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }),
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
      <mesh name="kerbs" geometry={resources.kerbs} material={resources.kerbPaint} receiveShadow dispose={null} />
      <mesh name="road-markings" geometry={resources.dashes} material={resources.white} receiveShadow dispose={null} />
      <mesh name="compound-wall" geometry={resources.wall} material={resources.painted} castShadow={high} receiveShadow dispose={null} />
      <Instances name="benches" items={items.benches} geometry={resources.bench} material={resources.painted} castShadow={high} />
      <Instances name="bins" items={items.bins} geometry={resources.bin} material={resources.painted} castShadow={high} />
    </group>
  )
}
