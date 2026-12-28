import * as THREE from 'three'
import type { DriveStatus, VehicleKind, ViewMode, WalkStatus } from '../contracts'

/** What moves or waits on the campus, for QA. */
export interface LifeSnapshot {
  /** parked vehicles and any the player has brought or left */
  vehicles: { id: string; kind: VehicleKind; position: [number, number] }[]
  traffic: { id: string; kind: VehicleKind; position: [number, number] }[]
  people: [number, number][]
  /** how long they have been moving in all, in their own time */
  seconds: number
  /** draw calls and triangles of vehicles, traffic and people in the last frame; the walking student apart */
  drawn: { calls: number; triangles: number }
}

/** Shared, read-only diagnostics for QA; never used to drive scene behaviour. */
export const runtimeState = {
  target: new THREE.Vector3(0, 0, 0),
  /** false while one time of day glides into the next */
  lightSettled: true,
  /** false until the clouds of the chosen time of day are painted in full */
  skySettled: true,
  /** false while programs of the detail level are still being compiled, or those that paint its textures are around */
  shadersSettled: false,
  /** optical-centre shift in CSS pixels, so QA can wait for it to settle */
  offset: [0, 0] as [number, number],
  mode: 'orbit' as ViewMode,
  walk: null as WalkStatus | null,
  drive: null as DriveStatus | null,
  /** built on request, so nothing is allocated per frame */
  life: null as null | (() => LifeSnapshot),
  /** asks the moving layer to take traffic and people away, or bring them back */
  quiet: null as null | ((quiet: boolean) => void),
}
