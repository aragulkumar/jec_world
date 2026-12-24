import * as THREE from 'three'
import type { ViewMode, WalkStatus } from '../contracts'

/** Shared, read-only diagnostics for QA; never used to drive scene behaviour. */
export const runtimeState = {
  target: new THREE.Vector3(0, 0, 0),
  mode: 'orbit' as ViewMode,
  walk: null as WalkStatus | null,
}
