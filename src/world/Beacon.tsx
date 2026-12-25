/** Tall marker over the selected building so it can be found from the ground. */
import { useMemo } from 'react'
import * as THREE from 'three'
import type { BuildingView } from '../data/campus'
import { HIGHLIGHT, LABEL_OFFSET_M } from './config'
import { useDisposable } from './resources'

export function Beacon({ building }: { building: BuildingView }) {
  const parts = useDisposable(
    useMemo(
      () => ({
        beam: new THREE.CylinderGeometry(0.9, 0.9, 60, 8, 1, true).translate(0, 30, 0),
        arrow: new THREE.ConeGeometry(2.2, 4, 4).rotateX(Math.PI),
        glow: new THREE.MeshBasicMaterial({ color: HIGHLIGHT, transparent: true, opacity: 0.35, depthWrite: false, toneMapped: false }),
        solid: new THREE.MeshBasicMaterial({ color: HIGHLIGHT, toneMapped: false }),
      }),
      [],
    ),
  )
  const [x, z] = building.geometry.anchor
  const base = building.heightM + LABEL_OFFSET_M
  return (
    <group name="beacon" position={[x, base, z]} dispose={null}>
      <mesh geometry={parts.beam} material={parts.glow} position={[0, 8, 0]} />
      <mesh geometry={parts.arrow} material={parts.solid} position={[0, 6, 0]} />
    </group>
  )
}
