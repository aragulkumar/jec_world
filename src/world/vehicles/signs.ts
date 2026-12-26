/**
 * Lettering the app paints itself at run time, after what the campus video shows on the buses.
 * Nothing here is taken from a photograph or a video frame.
 */
import * as THREE from 'three'

const WORD = 'JEPPIAAR'

/** Two rows on a clear ground: white for dark glass above, dark for yellow paint below. */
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
