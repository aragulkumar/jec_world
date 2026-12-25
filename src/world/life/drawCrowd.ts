/**
 * Puts the students on foot on screen: the nearest in view as full figures, the rest as
 * silhouettes, those far off not at all.
 */
import type * as THREE from 'three'
import type { CrowdPerson } from '../../sim/crowd'
import { personLook, type People, type PersonLook, type PersonPose } from '../people'
import { surfaceY } from './surface'

/** Triangles of a full figure with its shadow, and of a silhouette. */
const FULL_COST = 305
const SILHOUETTE_COST = 44

export interface CrowdScene {
  /** where the camera is */
  viewer: THREE.Vector3
  inView: (x: number, z: number, radius: number) => boolean
  /** full figures within this of the camera */
  nearM: number
  /** silhouettes within this; nobody beyond */
  farM: number
  /** triangles the crowd may use */
  budget: number
  full: People
  silhouettes: People
  shadow: (x: number, y: number, z: number) => void
}

const looks: PersonLook[] = []

export function drawCrowd(people: readonly CrowdPerson[], { viewer, inView, nearM, farM, budget, full, silhouettes, shadow }: CrowdScene) {
  const seen: { person: CrowdPerson; index: number; distance: number }[] = []
  people.forEach((person, index) => {
    const distance = Math.hypot(person.x - viewer.x, viewer.y, person.z - viewer.z)
    if (distance <= farM && inView(person.x, person.z, 1)) seen.push({ person, index, distance })
  })
  seen.sort((a, b) => a.distance - b.distance)
  // As many full figures as still leave room to show everyone else.
  let spare = Math.floor((budget - seen.length * SILHOUETTE_COST) / (FULL_COST - SILHOUETTE_COST))
  for (const { person, index, distance } of seen) {
    looks[index] ??= personLook(index)
    const y = surfaceY(person.x, person.z)
    const pose: PersonPose = {
      x: person.x,
      y,
      z: person.z,
      heading: person.heading,
      phase: person.phase,
      amount: Math.min(1, person.speed),
      kind: person.pose === 'sit' ? 'sit' : 'walk',
    }
    if (distance <= nearM && spare > 0) {
      spare -= 1
      full.add(looks[index], pose)
      shadow(person.x, y, person.z)
    } else silhouettes.add(looks[index], pose)
  }
}
