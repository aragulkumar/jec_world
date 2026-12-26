/** The ground of the campus in one mesh: open land, roads, paving, sports grounds and the soil at their edges. */
import { useLayoutEffect, useMemo } from 'react'
import type { Quality } from '../contracts'
import type { CampusData, Structure } from '../data/campus'
import { siteDetails } from '../data/siteDetails'
import { buildEdges } from './ground/edges'
import { groundMap } from './ground/groundMap'
import { groundMaterial } from './ground/groundShader'
import { groundOf } from './ground/pads'
import { bed, buildShore } from './ground/shore'
import { Mesher } from './landmarks/mesher'
import type { Finish } from './materials/kinds'
import { useDisposable } from './resources'
import { usePainted } from './usePainted'

/** Drawn after everything that stands on it, so that hidden ground costs nothing. */
export const GROUND_ORDER = 800
const LAND: Finish = { color: '#ffffff', surface: 'open' }
const POND_Y = 0.02

function groundGeometry(campus: CampusData, buildings: Structure[]) {
  const mesh = new Mesher({ laid: true })
  const ponds = siteDetails.wetlands.flatMap(({ polygons }) => polygons.map(([ring]) => ring))
  mesh.opened(campus.boundary, ponds.map(bed), 0, LAND)
  const { pads, edges } = groundOf(campus, buildings)
  for (const { ring, y, look, slabs, laid, elsewhere } of pads) if (!elsewhere) mesh.lay(slabs, () => mesh.flat(ring, y, look, false, laid))
  buildEdges(mesh, edges)
  for (const ring of ponds) buildShore(mesh, ring, POND_Y, 0, 'water')
  return mesh.geometry()
}

export function GroundLayers({ campus, buildings, quality }: { campus: CampusData; buildings: Structure[]; quality: Quality }) {
  const [geometry, material] = useDisposable(useMemo(() => [groundGeometry(campus, buildings), groundMaterial()] as const, [campus, buildings]) as [ReturnType<typeof groundGeometry>, ReturnType<typeof groundMaterial>])

  const map = useMemo(() => groundMap(campus, buildings, quality), [buildings, campus, quality])
  useLayoutEffect(() => {
    map.use()
    return map.dispose
  }, [map])
  usePainted(map.paint)

  return <mesh name="campus-ground" geometry={geometry} material={material} receiveShadow renderOrder={GROUND_ORDER} dispose={null} />
}
