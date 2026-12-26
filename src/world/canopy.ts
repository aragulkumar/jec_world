/**
 * In walk mode, tree crowns that would come between the follow camera and the student make way, so the
 * view never ends up inside foliage.
 */
import * as THREE from 'three'

/** Written by the walk and drive controllers; `active` is 0 in orbit mode, where every tree stays. */
export const canopyView = {
  active: { value: 0 },
  head: { value: new THREE.Vector3() },
}
