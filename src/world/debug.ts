import * as THREE from 'three'
import type { DriveStatus, ViewMode, WalkStatus } from '../contracts'

/** Shared, read-only diagnostics for QA; never used to drive scene behaviour. */
export const runtimeState = {
  target: new THREE.Vector3(0, 0, 0),
  /** optical-centre shift in CSS pixels, so QA can wait for it to settle */
  offset: [0, 0] as [number, number],
  mode: 'orbit' as ViewMode,
  walk: null as WalkStatus | null,
  drive: null as DriveStatus | null,
}
