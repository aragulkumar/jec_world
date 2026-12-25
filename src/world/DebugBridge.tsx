import { useEffect } from 'react'
import { useThree } from '@react-three/fiber'
import type * as THREE from 'three'
import type { DriveStatus, ViewMode, WalkStatus } from '../contracts'
import { runtimeState } from './debug'

export interface WorldSnapshot {
  mode: ViewMode
  /** null outside walk mode */
  walk: WalkStatus | null
  /** null outside drive mode */
  drive: DriveStatus | null
  camera: { position: [number, number, number]; target: [number, number, number]; near: number; far: number; fov: number; offset: [number, number] }
  render: { calls: number; triangles: number; points: number; lines: number }
  memory: { geometries: number; textures: number }
  dpr: number
  shadow: { enabled: boolean; type: number }
  lights: Array<{
    type: string
    intensity: number
    castShadow: boolean
    shadowMap: number | null
    shadowCamera?: { left: number; right: number; top: number; bottom: number; near: number; far: number }
  }>
}

declare global {
  interface Window {
    __JEC_WORLD__?: {
      snapshot: () => WorldSnapshot
    }
  }
}

export function DebugBridge() {
  const get = useThree((state) => state.get)

  useEffect(() => {
    if (!new URLSearchParams(window.location.search).has('debug')) return

    window.__JEC_WORLD__ = {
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
          dpr: state.gl.getPixelRatio(),
          shadow: {
            enabled: state.gl.shadowMap.enabled,
            type: state.gl.shadowMap.type,
          },
          lights,
        }
      },
    }

    return () => {
      delete window.__JEC_WORLD__
    }
  }, [get])

  return null
}
