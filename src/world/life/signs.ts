/**
 * Lettering the app paints itself at run time, after what the campus video shows on the buses.
 * Nothing here is taken from a photograph or a video frame.
 */
import * as THREE from 'three'

const WORD = 'JEPPIAAR'

/** Two rows on a clear ground: white for dark glass, dark for yellow paint. */
export function letteringTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 128
  const context = canvas.getContext('2d') as CanvasRenderingContext2D
  context.font = 'bold 60px Georgia, "Times New Roman", serif'
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  const width = context.measureText(WORD).width
  for (const [row, ink] of ['#ffffff', '#241a12'].entries()) {
    context.setTransform(500 / width, 0, 0, 1, 256, row * 64 + 35)
    context.fillStyle = ink
    context.fillText(WORD, 0, 0)
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

/** A panel facing +Z that shows one row of the texture: 0 white, 1 dark. */
export function letteringPanel(width: number, height: number, row: 0 | 1): THREE.PlaneGeometry {
  const panel = new THREE.PlaneGeometry(width, height)
  const uv = panel.getAttribute('uv')
  for (let index = 0; index < uv.count; index += 1) uv.setY(index, (1 - row + uv.getY(index)) / 2)
  return panel
}
