import type * as THREE from 'three'

/** What stands up out of the ground plan during the opening. Ground, roads and paving stay as they are. */
const RISING = [
  'buildings',
  'facade-details',
  'vegetation',
  'lamps',
  'compound-wall',
  'benches',
  'bins',
  'landmarks-solid',
  'landmarks-glow',
  'landmarks-water',
  'landmarks-flags',
  'landmarks-nets',
  'landmarks-kerbs',
  'vehicles',
  'people-coarse',
  'people-far',
]
/** These hide and show themselves, so only their height is touched. */
const SELF_MANAGED = new Set(['people-coarse', 'people-far'])

/** Scales the standing groups to a height between 0 (a flat plan) and 1, and redraws the shadows. */
export function applyRise(scene: THREE.Scene, rise: number) {
  for (const name of RISING) {
    const object = scene.getObjectByName(name)
    if (!object) continue
    object.scale.y = Math.max(rise, 0.001)
    // Squashed to nothing they would only flicker against the ground.
    if (!SELF_MANAGED.has(name)) object.visible = rise > 0
  }
  for (const child of scene.children) {
    const light = child as THREE.DirectionalLight
    if (light.isDirectionalLight && light.castShadow) light.shadow.needsUpdate = true
  }
}
