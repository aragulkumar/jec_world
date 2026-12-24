import * as THREE from 'three'

/** Shared, read-only diagnostics for QA; never used to drive scene behaviour. */
export const runtimeState = {
  target: new THREE.Vector3(0, 0, 0),
}
