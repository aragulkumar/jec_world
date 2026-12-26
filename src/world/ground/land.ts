/** Colour of the land in broad strokes, painted once on a canvas: fields, marsh and the open ground of the campus. */
import * as THREE from 'three'
import type { Vec2 } from '../../data/campus'
import { surroundings } from '../../data/surroundings'
import { clump, noise } from '../foliage'

/** Muted field colours: greens, dry grass and bare earth. The campus goes from its green to its bare end. */
export const FIELDS = ['#4b5635', '#5b5f3f', '#6c674c', '#7e745b', '#7a6a57', '#425034', '#59593c']
export const LAWNS = ['#59653e', '#616942', '#525f3a', '#6e6e4c', '#7e765b']

/** Reeds and floating weed, palest last, and the open water between them. */
const MARSH = ['#303f23', '#3a4828', '#43512d', '#4f5c34', '#5f6c3c']
const POOL = '#4b5552'

/** Wetland as the video shows it south of the University: reeds, weed and a little open water. */
function drawMarsh(context: CanvasRenderingContext2D) {
  const areas = surroundings.water.filter((area) => area.kind === 'wetland')
  const { minX, maxX, minZ, maxZ } = surroundings.meta.extent
  context.save()
  context.beginPath()
  for (const ring of areas.flatMap((area) => area.rings)) {
    ring.forEach(([x, z], index) => (index ? context.lineTo(x, z) : context.moveTo(x, z)))
    context.closePath()
  }
  context.clip('evenodd')
  context.fillStyle = MARSH[1]
  context.fillRect(minX, minZ, maxX - minX, maxZ - minZ)
  const step = 9
  for (let x = minX; x < maxX; x += step) {
    for (let z = minZ; z < maxZ; z += step) {
      const wet = clump(x, z, 120)
      const tone = clump(x + 700, z, 34) * 0.75 + noise(x, z, 13) * 0.25
      context.globalAlpha = 0.8
      context.fillStyle = wet > 0.66 ? POOL : MARSH[Math.min(MARSH.length - 1, Math.floor(tone * MARSH.length))]
      context.beginPath()
      context.arc(x + noise(x, z, 14) * 6, z + noise(x, z, 15) * 6, step * (0.6 + noise(x, z, 16) * 0.5), 0, Math.PI * 2)
      context.fill()
    }
  }
  context.restore()
}

/** Open ground of the campus in one point for every seven metres, for the canvas to draw out softly. */
function lawnPicture(extent: { minX: number; maxX: number; minZ: number; maxZ: number }): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil((extent.maxX - extent.minX) / LAWN_CELL_M)
  canvas.height = Math.ceil((extent.maxZ - extent.minZ) / LAWN_CELL_M)
  const context = canvas.getContext('2d') as CanvasRenderingContext2D
  for (let column = 0; column < canvas.width; column += 1) {
    for (let row = 0; row < canvas.height; row += 1) {
      const [x, z] = [extent.minX + (column + 0.5) * LAWN_CELL_M, extent.minZ + (row + 0.5) * LAWN_CELL_M]
      context.fillStyle = LAWNS[Math.min(LAWNS.length - 1, Math.floor(clump(x, z, 38) * 1.25 * LAWNS.length))]
      context.fillRect(column, row, 1, 1)
    }
  }
  return canvas
}
const LAWN_CELL_M = 7

let painted: THREE.CanvasTexture | undefined

/** The whole extract: fields outside the boundary, soft patches of green and bare ground inside. Painted once and shared. */
export function landTexture(boundary: Vec2[]): THREE.CanvasTexture {
  if (painted) return painted
  const width = window.matchMedia('(pointer: coarse)').matches ? 1024 : 2048
  const { minX, maxX, minZ, maxZ } = surroundings.meta.extent
  const scale = width / (maxX - minX)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = Math.round((maxZ - minZ) * scale)
  const context = canvas.getContext('2d') as CanvasRenderingContext2D
  context.setTransform(scale, 0, 0, scale, -minX * scale, -minZ * scale)
  context.fillStyle = FIELDS[0]
  context.fillRect(minX, minZ, maxX - minX, maxZ - minZ)

  // Field plots on a tilted, uneven grid.
  context.save()
  context.rotate(0.21)
  const [plotW, plotH] = [92, 68]
  for (let column = -14; column < 14; column += 1) {
    for (let row = -14; row < 14; row += 1) {
      const x = column * plotW + (noise(0, row, 7) - 0.5) * 50
      const z = row * plotH + (noise(column, 0, 8) - 0.5) * 30
      context.fillStyle = FIELDS[Math.floor(noise(column, row, 9) * FIELDS.length)]
      context.fillRect(x + 1.5, z + 1.5, plotW - 3, plotH - 3)
    }
  }
  context.restore()
  drawMarsh(context)

  context.save()
  context.beginPath()
  boundary.forEach(([x, z], index) => (index ? context.lineTo(x, z) : context.moveTo(x, z)))
  context.closePath()
  context.clip()
  context.imageSmoothingQuality = 'high'
  const lawn = lawnPicture(surroundings.meta.extent)
  context.drawImage(lawn, minX, minZ, lawn.width * LAWN_CELL_M, lawn.height * LAWN_CELL_M)
  context.restore()

  // Speckle so no plot reads as a flat fill.
  for (let index = 0; index < width * 14; index += 1) {
    context.globalAlpha = 0.13
    context.fillStyle = noise(index, 1) > 0.5 ? '#2c3420' : '#9c9478'
    const x = minX + noise(index, 2) * (maxX - minX)
    const z = minZ + noise(index, 3) * (maxZ - minZ)
    const size = 1.5 + noise(index, 4) * 4
    context.fillRect(x, z, size, size)
  }

  painted = new THREE.CanvasTexture(canvas)
  painted.name = 'land'
  painted.colorSpace = THREE.SRGBColorSpace
  painted.anisotropy = 4
  return painted
}

/** Maps a horizontal geometry onto the land texture by world position. */
export function landUv(geometry: THREE.BufferGeometry) {
  const { minX, maxX, minZ, maxZ } = surroundings.meta.extent
  const position = geometry.getAttribute('position')
  const uv = new Float32Array(position.count * 2)
  for (let index = 0; index < position.count; index += 1) {
    uv[index * 2] = (position.getX(index) - minX) / (maxX - minX)
    // Canvas textures are flipped vertically, so v runs from north (1) to south (0).
    uv[index * 2 + 1] = 1 - (position.getZ(index) - minZ) / (maxZ - minZ)
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
}
