import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { MultiPolygon, Polygon, Ring, Vec2 } from '../data/campus'

function ringToVector2(ring: Ring): THREE.Vector2[] {
  return ring.map(([x, z]) => new THREE.Vector2(x, -z))
}

export function toShapes(polygons: MultiPolygon): THREE.Shape[] {
  return polygons.map((polygon: Polygon) => {
    const shape = new THREE.Shape(ringToVector2(polygon[0]))
    shape.closePath()
    for (const hole of polygon.slice(1)) {
      const path = new THREE.Path(ringToVector2(hole))
      path.closePath()
      shape.holes.push(path)
    }
    return shape
  })
}

function mergeOrThrow(geometries: THREE.BufferGeometry[], useGroups: boolean, label: string): THREE.BufferGeometry {
  if (geometries.length === 1) return geometries[0]
  const merged = mergeGeometries(geometries, useGroups)
  if (!merged) throw new Error(`Could not merge ${label} geometry`)
  for (const geometry of geometries) geometry.dispose()
  return merged
}

/** Flat XZ geometry at height y, with holes supported. */
export function flatGeometry(polygons: MultiPolygon, y: number): THREE.BufferGeometry {
  const geometries = toShapes(polygons).map((shape) => new THREE.ShapeGeometry(shape, 1))
  const geometry = mergeOrThrow(geometries, false, 'flat polygon')
  geometry.rotateX(-Math.PI / 2)
  geometry.translate(0, y, 0)
  geometry.computeBoundingSphere()
  return geometry
}

/** Extruded massing geometry sitting on y = 0 with upward-facing caps. */
export function extrudedGeometry(polygons: MultiPolygon, height: number): THREE.BufferGeometry {
  const geometries = toShapes(polygons).map(
    (shape) =>
      new THREE.ExtrudeGeometry(shape, {
        depth: height,
        bevelEnabled: false,
        curveSegments: 1,
        steps: 1,
      }),
  )
  const geometry = mergeOrThrow(geometries, true, 'building')
  geometry.rotateX(-Math.PI / 2)
  geometry.computeBoundingSphere()
  return geometry
}

interface OffsetVertex {
  left: [number, number]
  right: [number, number]
}

function removeDuplicatePoints(points: Vec2[]): { points: Vec2[]; closed: boolean } {
  const cleaned: Vec2[] = []
  for (const point of points) {
    const last = cleaned[cleaned.length - 1]
    if (!last || Math.hypot(point[0] - last[0], point[1] - last[1]) > 1e-5) cleaned.push([point[0], point[1]])
  }
  const first = cleaned[0]
  const last = cleaned[cleaned.length - 1]
  const closed = cleaned.length > 2 && Math.hypot(first[0] - last[0], first[1] - last[1]) < 1e-5
  if (closed) cleaned.pop()
  return { points: cleaned, closed }
}

function offsetPolyline(points: Vec2[], closed: boolean, halfWidth: number): OffsetVertex[] {
  const count = points.length
  const segmentCount = closed ? count : count - 1
  const normals: [number, number][] = []
  for (let index = 0; index < segmentCount; index += 1) {
    const a = points[index]
    const b = points[(index + 1) % count]
    const dx = b[0] - a[0]
    const dz = b[1] - a[1]
    const length = Math.hypot(dx, dz)
    normals.push(length > 1e-9 ? [-dz / length, dx / length] : [0, 0])
  }

  return points.map((point, index) => {
    const previous = closed ? normals[(index - 1 + segmentCount) % segmentCount] : normals[index - 1]
    const next = closed ? normals[index % segmentCount] : normals[index]
    let nx: number
    let nz: number
    let scale: number
    if (previous && next) {
      const sumX = previous[0] + next[0]
      const sumZ = previous[1] + next[1]
      const length = Math.hypot(sumX, sumZ)
      if (length < 1e-6) {
        nx = next[0]
        nz = next[1]
        scale = halfWidth
      } else {
        nx = sumX / length
        nz = sumZ / length
        const cosine = Math.max(0.3, nx * next[0] + nz * next[1])
        scale = Math.min(halfWidth / cosine, halfWidth * 2.1)
      }
    } else {
      const single = next ?? previous ?? [0, 0]
      nx = single[0]
      nz = single[1]
      scale = halfWidth
    }
    return {
      left: [point[0] + nx * scale, point[1] + nz * scale],
      right: [point[0] - nx * scale, point[1] - nz * scale],
    }
  })
}

/** Flat road/track ribbons in the XZ plane, merged into one non-indexed geometry. */
export function ribbonGeometry(polylines: Vec2[][], width: number, y: number): THREE.BufferGeometry {
  const positions: number[] = []
  const normals: number[] = []
  const halfWidth = width / 2

  for (const polyline of polylines) {
    const { points, closed } = removeDuplicatePoints(polyline)
    if (points.length < 2) continue
    const offsets = offsetPolyline(points, closed, halfWidth)
    const segmentCount = closed ? points.length : points.length - 1

    const pushVertex = (point: [number, number]) => {
      positions.push(point[0], y, point[1])
      normals.push(0, 1, 0)
    }

    for (let index = 0; index < segmentCount; index += 1) {
      const next = (index + 1) % points.length
      const left = offsets[index].left
      const right = offsets[index].right
      const leftNext = offsets[next].left
      const rightNext = offsets[next].right
      pushVertex(left)
      pushVertex(leftNext)
      pushVertex(right)
      pushVertex(right)
      pushVertex(leftNext)
      pushVertex(rightNext)
    }
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  geometry.computeBoundingSphere()
  return geometry
}

export function squareMetresLabel(areaM2: number): string {
  return `${Math.round(areaM2).toLocaleString('en-IN')} m²`
}
