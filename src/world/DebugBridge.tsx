import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import type * as THREE from 'three'
import type { DriveStatus, ViewMode, WalkStatus } from '../contracts'
import { runtimeState, type LifeSnapshot } from './debug'

export interface WorldSnapshot {
  mode: ViewMode
  /** null outside walk mode */
  walk: WalkStatus | null
  /** null outside drive mode */
  drive: DriveStatus | null
  life: LifeSnapshot | null
  camera: { position: [number, number, number]; target: [number, number, number]; near: number; far: number; fov: number; offset: [number, number] }
  render: { calls: number; triangles: number; points: number; lines: number }
  memory: { geometries: number; textures: number }
  /** shader programs, those that wait for their first use included */
  programs: number
  dpr: number
  /** false while one time of day glides into the next */
  lightSettled: boolean
  skySettled: boolean
  /** true once every program of the detail level is there */
  shadersSettled: boolean
  shadow: { enabled: boolean; type: number }
  lights: Array<{
    type: string
    intensity: number
    castShadow: boolean
    shadowMap: number | null
    shadowCamera?: { left: number; right: number; top: number; bottom: number; near: number; far: number }
  }>
}

export interface HeldView {
  position: [number, number, number]
  target: [number, number, number]
  /** vertical, degrees */
  fov?: number
  /** near plane in metres; 0.5 as on foot if left out */
  near?: number
}

declare global {
  interface Window {
    __JEC_WORLD__?: {
      snapshot: () => WorldSnapshot
      /** holds the camera at a fixed pose, for comparing the scene with a photograph; null lets go */
      view: (pose: HeldView | null) => void
      /** takes traffic and people away so that a test can drive a fixed course; false brings them back */
      quiet: (on: boolean) => void
    }
  }
}

export function DebugBridge() {
  const get = useThree((state) => state.get)
  const held = useRef<HeldView | null>(null)
  /** What the camera gets back, and what it was given meanwhile. */
  const before = useRef<{ position: THREE.Vector3; fov: number; near: number } | null>(null)
  const given = useRef<{ fov: number; near: number } | null>(null)

  // Some of what the camera sees is chosen before this runs, so a new pose takes one more frame.
  const settled = useRef(true)
  const install = useRef<(() => void) | null>(null)

  // Runs right after the camera's owners.
  useFrame(({ camera: active, invalidate }) => {
    // Offered once there is a picture.
    if (install.current) window.setTimeout(install.current)
    install.current = null
    if (!settled.current) {
      settled.current = true
      invalidate()
    }
    const pose = held.current
    if (!pose) return
    const camera = active as THREE.PerspectiveCamera
    // Walking or driving may have begun since, and has set the camera up for itself.
    for (const what of ['fov', 'near'] as const) {
      if (before.current && given.current && camera[what] !== given.current[what]) before.current[what] = camera[what]
    }
    given.current = { fov: pose.fov ?? 50, near: pose.near ?? 0.5 }
    camera.position.fromArray(pose.position)
    camera.lookAt(...pose.target)
    Object.assign(camera, given.current)
    camera.clearViewOffset()
    camera.updateMatrixWorld()
    runtimeState.target.fromArray(pose.target)
  })

  useEffect(() => {
    if (!new URLSearchParams(window.location.search).has('debug')) return

    const world: NonNullable<Window['__JEC_WORLD__']> = {
      snapshot: () => {
        const state = get()
        const camera = state.camera as THREE.PerspectiveCamera
        const lights = state.scene.children
          .filter((child): child is THREE.Light => (child as THREE.Light).isLight === true)
          .map((light) => {
            const shadow = (light as THREE.DirectionalLight).shadow
            return {
              type: light.type,
              intensity: light.intensity,
              castShadow: light.castShadow,
              shadowMap: shadow?.map ? shadow.mapSize.x : null,
              ...(shadow?.camera
                ? {
                    shadowCamera: {
                      left: shadow.camera.left,
                      right: shadow.camera.right,
                      top: shadow.camera.top,
                      bottom: shadow.camera.bottom,
                      near: shadow.camera.near,
                      far: shadow.camera.far,
                    },
                  }
                : {}),
            }
          })
        return {
          mode: runtimeState.mode,
          walk: runtimeState.walk,
          drive: runtimeState.drive,
          life: runtimeState.life?.() ?? null,
          camera: {
            position: camera.position.toArray() as [number, number, number],
            target: runtimeState.target.toArray() as [number, number, number],
            near: camera.near,
            far: camera.far,
            fov: camera.fov,
            offset: runtimeState.offset,
          },
          render: {
            calls: state.gl.info.render.calls,
            triangles: state.gl.info.render.triangles,
            points: state.gl.info.render.points,
            lines: state.gl.info.render.lines,
          },
          memory: { ...state.gl.info.memory },
          programs: state.gl.info.programs?.length ?? 0,
          dpr: state.gl.getPixelRatio(),
          lightSettled: runtimeState.lightSettled,
          skySettled: runtimeState.skySettled,
          shadersSettled: runtimeState.shadersSettled,
          shadow: {
            enabled: state.gl.shadowMap.enabled,
            type: state.gl.shadowMap.type,
          },
          lights,
        }
      },
      quiet: (on) => runtimeState.quiet?.(on),
      view: (pose) => {
        const camera = get().camera as THREE.PerspectiveCamera
        if (pose && !held.current) before.current = { position: camera.position.clone(), fov: camera.fov, near: camera.near }
        if (!pose && before.current) {
          camera.position.copy(before.current.position)
          camera.fov = before.current.fov
          camera.near = before.current.near
          camera.updateProjectionMatrix()
          before.current = given.current = null
        }
        held.current = pose
        settled.current = false
        get().invalidate()
      },
    }

    install.current = () => {
      window.__JEC_WORLD__ = world
    }
    return () => {
      install.current = null
      delete window.__JEC_WORLD__
    }
  }, [get])

  return null
}
