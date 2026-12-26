import type * as THREE from 'three'
import { shadeState } from '../light/shade'

/**
 * What stands up out of the ground plan during the opening. Ground, roads and paving stay as they are. Whatever is
 * new on the campus belongs here too: anything else is in the first picture, which then waits for its shader.
 */
const RISING = [
  'buildings',
  'facade-details',
  'lamps',
  'compound-wall',
  'benches',
  'bins',
  'landmarks-solid',
  'landmarks-glow',
  'landmarks-water',
  'landmarks-flags',
  'landmarks-nets',
  'landmarks-boards',
  'gate-leaves',
  'highway',
  'vehicles',
  'life-sun-patches',
  'people',
]
/** Hides and shows itself, so only its height is touched. */
const SELF_MANAGED = new Set(['people'])

/** Scales the standing groups to a height between 0 (a flat plan) and 1, and redraws the shadows. */
export function applyRise(scene: THREE.Scene, rise: number) {
  for (const name of RISING) {
    const object = scene.getObjectByName(name)
    if (!object) continue
    object.scale.y = Math.max(rise, 0.001)
    // Squashed to nothing they would only flicker against the ground.
    if (!SELF_MANAGED.has(name)) object.visible = rise > 0
  }
  shadeState.stale = shadeState.campus = true
}
