/**
 * The little lantern on the parapets, shaped after the college's own photo of a teaching block: a
 * flared neck with a ledge, four corner posts round a dark opening, a broad eave, a bulging cap, and
 * a knob with a short spire. Its sides run along the wall. Sizes are estimates.
 */
import type * as THREE from 'three'
import { Mesher, type Flat } from '../landmarks/mesher'
import type { Finish } from '../materials/kinds'

/** White, because each finial brings the colour of its building. */
const PAINT: Finish = { color: '#ffffff', wear: 0.4 }
const INSIDE: Finish = { color: '#5f5a52', wear: 0.6 }

const NECK: Flat[] = [[0.25, 0], [0.27, 0.05], [0.42, 0.2], [0.42, 0.27], [0.2, 0.28]]
const ROOF: Flat[] = [[0.2, 0.7], [0.34, 0.72], [0.54, 0.77], [0.54, 0.83], [0.47, 0.87], [0.42, 0.95], [0.32, 1.05], [0.18, 1.13], [0.09, 1.16], [0.11, 1.2], [0.1, 1.25], [0.04, 1.29], [0, 1.44]]

/** `near` for buildings one stands close to, `far` for the others, `least` for those on phones. */
export type FinialDetail = 'near' | 'far' | 'least'

export function finialGeometry(detail: FinialDetail): THREE.BufferGeometry {
  const mesh = new Mesher()
  if (detail === 'near') {
    mesh.block(0, 0, NECK, PAINT)
    mesh.block(0, 0, [[0.17, 0.28], [0.17, 0.7]], INSIDE)
    for (const x of [-0.24, 0.24]) for (const z of [-0.24, 0.24]) mesh.block(x, z, [[0.06, 0.28], [0.06, 0.72]], PAINT)
    mesh.block(0, 0, ROOF, PAINT)
  } else if (detail === 'far') {
    mesh.block(0, 0, [[0.25, 0], [0.42, 0.2], [0.3, 0.28], [0.28, 0.72], [0.54, 0.77], [0.52, 0.85], [0.18, 1.13], [0, 1.42]], PAINT)
  } else mesh.block(0, 0, [[0.25, 0], [0.3, 0.7], [0.54, 0.79], [0.17, 1.13], [0, 1.42]], PAINT)
  return mesh.geometry()
}
