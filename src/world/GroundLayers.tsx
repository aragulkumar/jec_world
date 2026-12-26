/** The ground of the campus in one mesh: open land, roads, paving, sports grounds and the soil at their edges. */
import { useLayoutEffect, useMemo } from 'react'
import { useThree } from '@react-three/fiber'
import type { Quality } from '../contracts'
import type { CampusData, Structure } from '../data/campus'
import { siteDetails } from '../data/siteDetails'
import { buildEdges } from './ground/edges'
import { groundMap } from './ground/groundMap'
import { groundMaterial } from './ground/groundShader'
import { groundOf } from './ground/pads'
import { buildShore } from './ground/shore'
import { Mesher } from './landmarks/mesher'
import type { Finish } from './materials/kinds'
import { useDisposable } from './resources'

/** Drawn after everything that stands on it, so that hidden ground costs nothing. */
export const GROUND_ORDER = 800
const LAND: Finish = { color: '#ffffff', surface: 'open' }
const POND_Y = 0.03

function groundGeometry(campus: CampusData, buildings: Structure[]) {
  const mesh = new Mesher({ laid: true })
  mesh.flat(campus.boundary, 0, LAND)
  const { pads, edges } = groundOf(campus, buildings)
  for (const { ring, y, look, slabs, laid, elsewhere } of pads) if (!elsewhere) mesh.lay(slabs, () => mesh.flat(ring, y, look, false, laid))
  buildEdges(mesh, edges)
  for (const { polygons } of siteDetails.wetlands) for (const [ring] of polygons) buildShore(mesh, ring, POND_Y, 'water')
  return mesh.geometry()
}

export function GroundLayers({ campus, buildings, quality }: { campus: CampusData; buildings: Structure[]; quality: Quality }) {
  const gl = useThree((state) => state.gl)
  const invalidate = useThree((state) => state.invalidate)
  const [geometry, material] = useDisposable(useMemo(() => [groundGeometry(campus, buildings), groundMaterial()] as const, [campus, buildings]) as [ReturnType<typeof groundGeometry>, ReturnType<typeof groundMaterial>])

  useLayoutEffect(() => {
    const map = groundMap(campus, buildings, quality)
    const paint = () => {
      map.paint(gl)
      invalidate()
    }
    paint()
    // three sets itself up again on the same event, before this listener.
    gl.domElement.addEventListener('webglcontextrestored', paint)
    return () => {
      gl.domElement.removeEventListener('webglcontextrestored', paint)
      map.dispose()
    }
  }, [buildings, campus, gl, invalidate, quality])

  return <mesh name="campus-ground" geometry={geometry} material={material} receiveShadow renderOrder={GROUND_ORDER} dispose={null} />
}
