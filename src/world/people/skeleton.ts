/**
 * The joints of a person and how arms and legs bend to reach a place. Measures are those of a person
 * of size 1: 1.73 m tall, facing +Z, with the left side towards +X and the feet at y = 0.
 */
import * as THREE from 'three'

/** Bones, each named after the joint it starts from. */
export const BONE = {
  hips: 0, chest: 1, head: 2,
  armL: 3, foreL: 4, handL: 5, armR: 6, foreR: 7, handR: 8,
  thighL: 9, shinL: 10, footL: 11, toesL: 12, thighR: 13, shinR: 14, footR: 15, toesR: 16,
  /** plaits and tied hair */
  tail: 17,
  fingersL: 18, fingersR: 19,
} as const
export const BONE_COUNT = 20

export type Build = 'broad' | 'slight'

export const LENGTH = { thigh: 0.43, shin: 0.4, arm: 0.29, fore: 0.25 }
const HIPS_Y = 0.93
/** From the wrist to where the fingers bend: outwards, up, forwards. */
export const KNUCKLES = [-0.004, -0.088, 0.002] as const
export const HIP_DROP = 0.025

type Point = [x: number, y: number, z: number]

/** Joints of someone standing upright with hanging arms, in the order of BONE. */
function joints(shoulderX: number, hipX: number): Point[] {
  const hipY = HIPS_Y - HIP_DROP
  const shoulderY = 1.38
  const back = -0.012
  const arm = (side: number): Point[] => [
    [side * shoulderX, shoulderY, back],
    [side * shoulderX, shoulderY - LENGTH.arm, back],
    [side * shoulderX, shoulderY - LENGTH.arm - LENGTH.fore, back],
  ]
  const leg = (side: number): Point[] => [
    [side * hipX, hipY, 0],
    [side * hipX, hipY - LENGTH.thigh, 0],
    [side * hipX, hipY - LENGTH.thigh - LENGTH.shin, 0],
    [side * hipX, 0.022, 0.125],
  ]
  const knuckles = (side: number): Point => [side * (shoulderX + KNUCKLES[0]), shoulderY - LENGTH.arm - LENGTH.fore + KNUCKLES[1], back + KNUCKLES[2]]
  return [[0, HIPS_Y, 0], [0, 1.05, -0.005], [0, 1.475, back], ...arm(1), ...arm(-1), ...leg(1), ...leg(-1), [0, 1.585, -0.095], knuckles(1), knuckles(-1)]
}

export const JOINTS: Record<Build, Point[]> = { broad: joints(0.175, 0.088), slight: joints(0.153, 0.09) }

const [along, side, up, front, hinge] = Array.from({ length: 5 }, () => new THREE.Vector3())
const matrix = new THREE.Matrix4()

/** Turns a bone so that it hangs along `to - from` and bends about `hinge`. */
function hang(from: THREE.Vector3, to: THREE.Vector3, about: THREE.Vector3, turn: THREE.Quaternion) {
  up.copy(from).sub(to).normalize()
  front.crossVectors(about, up).normalize()
  side.crossVectors(up, front)
  turn.setFromRotationMatrix(matrix.makeBasis(side, up, front))
}

/**
 * Bends an arm or a leg from its root to where it should end. `bend` is where knee or elbow points;
 * knees bend forwards (`fold` 1), elbows backwards (-1). An end out of reach is brought into it.
 */
export function reach(
  root: THREE.Vector3, end: THREE.Vector3, upper: number, lower: number, bend: THREE.Vector3, fold: 1 | -1,
  middle: THREE.Vector3, upperTurn: THREE.Quaternion, lowerTurn: THREE.Quaternion,
) {
  along.copy(end).sub(root)
  const wanted = along.length() || 1e-6
  const length = Math.min((upper + lower) * 0.9992, Math.max(Math.abs(upper - lower) + 0.02, wanted))
  along.multiplyScalar(1 / wanted)
  if (length !== wanted) end.copy(root).addScaledVector(along, length)
  side.copy(bend).addScaledVector(along, -bend.dot(along))
  if (side.lengthSq() < 1e-8) side.set(0, 0, fold).addScaledVector(along, -fold * along.z)
  side.normalize()
  const cos = Math.min(1, Math.max(-1, (upper * upper + length * length - lower * lower) / (2 * upper * length)))
  middle.copy(root).addScaledVector(along, upper * cos).addScaledVector(side, upper * Math.sqrt(1 - cos * cos))
  // The same hinge for both halves, square to the plane they lie in.
  hinge.crossVectors(side, along).multiplyScalar(fold).normalize()
  hang(root, middle, hinge, upperTurn)
  hang(middle, end, hinge, lowerTurn)
}
