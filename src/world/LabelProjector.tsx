import { useMemo, type RefObject } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { BuildingView } from '../data/campus'
import { LABEL_OFFSET_M } from './config'

interface LabelProjectorProps {
  buildings: BuildingView[]
  /** when set, only this building keeps its badge (walk mode); null shows every badge */
  only: string | null | undefined
  labelElements: RefObject<Map<string, HTMLButtonElement>>
}

interface ProjectedLabel {
  id: string
  element: HTMLButtonElement
  x: number
  y: number
  z: number
}

export function LabelProjector({ buildings, only, labelElements }: LabelProjectorProps) {
  const camera = useThree((state) => state.camera)
  const size = useThree((state) => state.size)
  const projected = useMemo(() => new THREE.Vector3(), [])
  const labels = useMemo(
    () =>
      buildings.map((building) => ({
        id: building.id,
        position: new THREE.Vector3(
          building.geometry.anchor[0],
          building.heightM + LABEL_OFFSET_M,
          building.geometry.anchor[1],
        ),
      })),
    [buildings],
  )

  useFrame(() => {
    const elements = labelElements.current
    if (!elements) return

    const compact = size.width <= 760
    const edge = compact ? 13 : 18
    const minDistance = compact ? 24.5 : 30.5
    const positioned: ProjectedLabel[] = []

    for (const label of labels) {
      const element = elements.get(label.id)
      if (!element) continue
      projected.copy(label.position).project(camera)
      const visible =
        (only === undefined || only === label.id) &&
        projected.z > -1 &&
        projected.z < 1 &&
        Math.abs(projected.x) < 1.08 &&
        Math.abs(projected.y) < 1.08

      if (!visible) {
        if (element.style.visibility !== 'hidden') element.style.visibility = 'hidden'
        continue
      }

      positioned.push({
        id: label.id,
        element,
        x: (projected.x * 0.5 + 0.5) * size.width,
        y: (-projected.y * 0.5 + 0.5) * size.height,
        z: projected.z,
      })
    }

    // Nudge crowded badges apart in screen space so every footprint stays readable.
    for (let pass = 0; pass < 16; pass += 1) {
      let moved = false
      for (let leftIndex = 0; leftIndex < positioned.length; leftIndex += 1) {
        for (let rightIndex = leftIndex + 1; rightIndex < positioned.length; rightIndex += 1) {
          const left = positioned[leftIndex]
          const right = positioned[rightIndex]
          let dx = right.x - left.x
          let dy = right.y - left.y
          let distance = Math.hypot(dx, dy)
          if (distance >= minDistance) continue
          if (distance < 0.001) {
            dx = 0
            dy = 1
            distance = 1
          }
          const push = (minDistance - distance) * 0.52
          const offsetX = (dx / distance) * push
          const offsetY = (dy / distance) * push
          left.x -= offsetX
          left.y -= offsetY
          right.x += offsetX
          right.y += offsetY
          moved = true
        }
      }
      for (const label of positioned) {
        label.x = THREE.MathUtils.clamp(label.x, edge, Math.max(edge, size.width - edge))
        label.y = THREE.MathUtils.clamp(label.y, edge, Math.max(edge, size.height - edge))
      }
      if (!moved) break
    }

    for (const label of positioned) {
      label.element.style.visibility = 'visible'
      label.element.style.zIndex = String(Math.round((1 - label.z) * 10_000))
      label.element.style.transform = `translate3d(${label.x.toFixed(1)}px, ${label.y.toFixed(1)}px, 0) translate(-50%, -50%)`
    }
  })

  return null
}
