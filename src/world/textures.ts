/** Small procedural textures, drawn on canvases at run time. No image files are used. */
import * as THREE from 'three'

/** A canvas kept in main memory: one on the graphics card would have to wait at the start, while that is busy compiling. */
export function drawingSheet(width: number, height = width): CanvasRenderingContext2D {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D
}

/** Soft round shade to set things on the ground where there is no shadow map. */
export function contactShade(): THREE.CanvasTexture {
  const context = drawingSheet(64)
  const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32)
  gradient.addColorStop(0, 'rgba(0,0,0,0.55)')
  gradient.addColorStop(0.55, 'rgba(0,0,0,0.3)')
  gradient.addColorStop(1, 'rgba(0,0,0,0)')
  context.fillStyle = gradient
  context.fillRect(0, 0, 64, 64)
  return new THREE.CanvasTexture(context.canvas)
}
