/** Blades of grass round the viewer, wherever the ground below is grown over. Seen from higher up the ground's own pattern does. */
import { useCallback, useEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { Quality } from '../../contracts'
import type { Structure } from '../../data/campus'
import { siteDetails } from '../../data/siteDetails'
import { flatGeometry } from '../geometry'
import { groundMaterial } from '../ground/groundShader'
import { GROUND_LAYER, LID_M, Overhead } from '../ground/overhead'
import { kindCode } from '../materials/kinds'
import { usePainted } from '../usePainted'
import { bladeGeometry, grassMaterial, PIECE_M } from './grassShader'

interface Sward {
  /** blades in a piece of lawn, and whether they bend */
  blades: number
  fine: boolean
  /** metres from the viewer at which they end */
  reach: number
}

/** Close by a dense layer of bent blades, beyond it a thinner one of plain ones. */
const SWARDS: Record<Quality, Sward[]> = {
  high: [{ blades: 430, fine: true, reach: 9 }, { blades: 150, fine: false, reach: 26 }],
  low: [{ blades: 110, fine: false, reach: 12 }],
}
/** How far the viewer walks on one picture of the ground. */
const SLACK_M = 5

const frustum = new THREE.Frustum()
const matrix = new THREE.Matrix4()
const ball = new THREE.Sphere(new THREE.Vector3(), PIECE_M)

/** One layer of pieces, laid out anew whenever the view changes: only what is in the picture is drawn. */
class Layer {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry>
  private readonly pieces: THREE.InstancedBufferAttribute

  constructor(
    { blades, fine, reach }: Sward,
    material: THREE.Material,
    private readonly reach_ = reach,
  ) {
    const geometry = bladeGeometry(blades, fine, blades)
    const most = Math.ceil((Math.PI * (reach + PIECE_M) ** 2) / PIECE_M ** 2)
    this.pieces = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(THREE.DynamicDrawUsage)
    geometry.setAttribute('piece', this.pieces)
    geometry.instanceCount = 0
    this.mesh = new THREE.Mesh(geometry, material)
    this.mesh.name = `grass-${fine ? 'close' : 'wide'}`
    this.mesh.frustumCulled = false
  }

  lay({ x, y, z }: THREE.Vector3) {
    const reach = Math.sqrt(Math.max(0, this.reach_ ** 2 - y * y))
    const pieces = this.pieces.array
    let count = 0
    const half = PIECE_M / 2
    for (let column = Math.floor((x - reach) / PIECE_M); column * PIECE_M < x + reach; column += 1) {
      for (let row = Math.floor((z - reach) / PIECE_M); row * PIECE_M < z + reach; row += 1) {
        const cx = column * PIECE_M
        const cz = row * PIECE_M
        if ((cx + half - x) ** 2 + (cz + half - z) ** 2 > (reach + half) ** 2) continue
        ball.center.set(cx + half, 0.1, cz + half)
        if (!frustum.intersectsSphere(ball)) continue
        pieces[count * 4] = cx
        pieces[count * 4 + 1] = cz
        pieces[count * 4 + 2] = ((column * 3 + row * 7) % 4 + 4) % 4
        pieces[count * 4 + 3] = this.reach_
        count += 1
      }
    }
    this.pieces.clearUpdateRanges()
    this.pieces.addUpdateRange(0, count * 4)
    this.pieces.needsUpdate = true
    this.mesh.geometry.instanceCount = count
    this.mesh.visible = count > 0
  }
}

function plant(buildings: Structure[], quality: Quality) {
  const swards = SWARDS[quality]
  const reach = Math.max(...swards.map((sward) => sward.reach))
  const material = grassMaterial(quality === 'low')
  const layers = swards.map((sward) => new Layer(sward, material))
  const width = 2 * (reach + SLACK_M)
  const overhead = new Overhead(quality === 'high' ? 512 : 256, width, SLACK_M)
  // Nothing grows under roofs and in water; seen only from above.
  const covers = flatGeometry([...buildings.flatMap((building) => building.geometry.polygons), ...siteDetails.wetlands.flatMap((wetland) => wetland.polygons)], LID_M)
  // At their rims their colour runs into that of the lawn, so it is one of soil.
  const concrete = Array.from({ length: covers.getAttribute('position').count }, () => [0.12, 0.11, 0.06, kindCode('concrete')]).flat()
  covers.setAttribute('color', new THREE.Float32BufferAttribute(concrete, 4))
  const bare = new THREE.Mesh(covers, groundMaterial())
  bare.name = 'grass-keeps-out'
  bare.layers.set(GROUND_LAYER)
  return {
    reach,
    layers,
    overhead,
    bare,
    dispose() {
      for (const part of [material, overhead, bare.geometry, bare.material, ...layers.map((layer) => layer.mesh.geometry)]) part.dispose()
    },
  }
}

export function Grass({ buildings, quality }: { buildings: Structure[]; quality: Quality }) {
  const gl = useThree((state) => state.gl)
  const lawn = useMemo(() => plant(buildings, quality), [buildings, quality])
  useEffect(() => () => lawn.dispose(), [lawn])
  usePainted(useCallback(() => lawn.overhead.forget(), [lawn]))

  useFrame(({ camera, scene }) => {
    const near = camera.position.y < lawn.reach
    for (const { mesh } of lawn.layers) mesh.visible = near
    if (!near) return
    lawn.overhead.follow(gl, scene, camera.position.x, camera.position.z)
    camera.updateMatrixWorld()
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    for (const layer of lawn.layers) layer.lay(camera.position)
  })

  return (
    <group name="grass">
      <primitive object={lawn.bare} dispose={null} />
      {lawn.layers.map((layer) => (
        <primitive key={layer.mesh.uuid} object={layer.mesh} dispose={null} />
      ))}
    </group>
  )
}
