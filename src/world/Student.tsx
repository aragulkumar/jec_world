/** An original low-poly student, built from primitives. Faces local +Z with feet at y = 0. */
import { useMemo, type RefObject } from 'react'
import * as THREE from 'three'
import { useDisposable } from './resources'

export interface StudentRig {
  body: THREE.Group
  leftLeg: THREE.Group
  rightLeg: THREE.Group
  leftArm: THREE.Group
  rightArm: THREE.Group
}

export type StudentRefs = RefObject<Partial<StudentRig>>

export function poseStudent(rig: Partial<StudentRig>, phase: number, amount: number) {
  const swing = Math.sin(phase) * 0.65 * amount
  if (rig.leftLeg) rig.leftLeg.rotation.x = swing
  if (rig.rightLeg) rig.rightLeg.rotation.x = -swing
  if (rig.leftArm) rig.leftArm.rotation.x = -swing * 0.8
  if (rig.rightArm) rig.rightArm.rotation.x = swing * 0.8
  if (rig.body) rig.body.position.y = Math.abs(Math.cos(phase)) * 0.06 * amount
}

export function Student({ rig }: { rig: StudentRefs }) {
  const parts = useDisposable(
    useMemo(() => {
      const paint = (color: string) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, flatShading: true })
      return {
        leg: new THREE.BoxGeometry(0.2, 0.82, 0.22).translate(0, -0.41, 0),
        torso: new THREE.BoxGeometry(0.52, 0.66, 0.3),
        arm: new THREE.BoxGeometry(0.13, 0.62, 0.15).translate(0, -0.29, 0),
        head: new THREE.IcosahedronGeometry(0.21, 1),
        hair: new THREE.SphereGeometry(0.235, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2),
        pack: new THREE.BoxGeometry(0.42, 0.48, 0.2),
        shadow: new THREE.CircleGeometry(0.45, 16).rotateX(-Math.PI / 2),
        shirt: paint('#2f7fb8'),
        trousers: paint('#27333f'),
        skin: paint('#c58c64'),
        black: paint('#201a18'),
        bag: paint('#e8912d'),
        blob: new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.25, depthWrite: false }),
      }
    }, []),
  )
  const bind = (name: keyof StudentRig) => (group: THREE.Group | null) => {
    if (group) rig.current[name] = group
  }

  return (
    <>
      <mesh geometry={parts.shadow} material={parts.blob} position={[0, 0.36, 0]} dispose={null} />
      <group ref={bind('body')} dispose={null}>
        {([['leftLeg', -0.13], ['rightLeg', 0.13]] as const).map(([name, x]) => (
          <group key={name} ref={bind(name)} position={[x, 0.82, 0]}>
            <mesh geometry={parts.leg} material={parts.trousers} />
          </group>
        ))}
        <mesh geometry={parts.torso} material={parts.shirt} position={[0, 1.15, 0]} />
        {([['leftArm', -0.34], ['rightArm', 0.34]] as const).map(([name, x]) => (
          <group key={name} ref={bind(name)} position={[x, 1.44, 0]}>
            <mesh geometry={parts.arm} material={parts.skin} />
          </group>
        ))}
        <mesh geometry={parts.head} material={parts.skin} position={[0, 1.71, 0]} />
        <mesh geometry={parts.hair} material={parts.black} position={[0, 1.73, -0.02]} rotation={[-0.3, 0, 0]} />
        <mesh geometry={parts.pack} material={parts.bag} position={[0, 1.17, -0.25]} />
      </group>
    </>
  )
}
