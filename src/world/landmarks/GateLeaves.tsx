/** The four iron leaves of the main gate, as the simulation of the moving campus turns them. */
import { useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { Quality, ViewMode } from '../../contracts'
import { gateLeaves, landmarks, leafWay } from '../../data/landmarks'
import { shadeState } from '../light/shade'
import type { LifeStore } from '../life/store'
import { filigreeMaterial } from '../materials/odds'
import { surfaceMaterial } from '../materials/surfaceShader'
import { wantsCalm } from '../motion/calm'
import { useDisposable } from '../resources'
import { leafDrawing, leafFrame, leafSheet } from './gateLeaf'

const gate = landmarks.structures.find((item) => item.kind === 'gate')
const leaves = gate ? gateLeaves(gate) : []
const place = new THREE.Matrix4()
const white = new THREE.Color('#ffffff')

export function GateLeaves({ store, quality, mode }: { store: LifeStore; quality: Quality; mode: ViewMode }) {
  const gl = useThree((state) => state.gl)
  const detail = quality === 'high'
  const parts = useDisposable(
    useMemo(() => {
      const length = leaves[0]?.lengthM ?? 1
      const drawing = leafDrawing(gl, length, detail)
      return { drawing, frame: leafFrame(length, detail), sheet: leafSheet(length, detail), iron: surfaceMaterial(), gilt: filigreeMaterial(drawing) }
    }, [gl, detail]),
  )
  const frame = useRef<THREE.InstancedMesh>(null)
  const sheet = useRef<THREE.InstancedMesh>(null)
  /** how the leaves were last drawn */
  const drawn = useRef<{ on: THREE.InstancedMesh | null; turns: number[]; moving: boolean }>({ on: null, turns: [], moving: false })

  useFrame(() => {
    const last = drawn.current
    const meshes = [frame.current, sheet.current]
    if (!meshes[0] || !meshes[1]) return
    // Nobody moves them for a visitor who wants less motion, so they stand open once somebody is about.
    const open = mode !== 'orbit' && wantsCalm()
    const turns = leaves.map((leaf, index) => (open ? leaf.open : store.gate.turns[index]))
    const fresh = last.on !== meshes[0]
    const moving = fresh || turns.some((turn, index) => turn !== last.turns[index])
    // On small screens their shadow is kept, and drawn anew when they have come to rest.
    if (!moving && last.moving) shadeState.stale = true
    last.moving = moving
    if (!moving) return
    last.on = meshes[0]
    last.turns = turns
    leaves.forEach((leaf, index) => {
      const [dx, dz] = leafWay(leaf, turns[index])
      place.makeRotationY(Math.atan2(-dz, dx)).setPosition(leaf.hinge[0], 0, leaf.hinge[1])
      for (const mesh of meshes) mesh?.setMatrixAt(index, place)
      if (fresh) meshes[0]?.setColorAt(index, white)
    })
    for (const mesh of meshes) if (mesh) mesh.instanceMatrix.needsUpdate = true
    if (fresh && gate) for (const mesh of meshes) if (mesh) mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(gate.x, 2.6, gate.z), gate.widthM / 2 + 4)
  })

  if (!leaves.length) return null
  return (
    <group name="gate-leaves">
      <instancedMesh
        ref={frame}
        name="gate-leaves-iron"
        args={[parts.frame, parts.iron, leaves.length]}
        castShadow
        receiveShadow
        userData={{ moves: detail }}
        dispose={null}
      />
      <instancedMesh ref={sheet} name="gate-leaves-gilding" args={[parts.sheet, parts.gilt, leaves.length]} dispose={null} />
    </group>
  )
}
