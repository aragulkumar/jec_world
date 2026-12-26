/** Small procedural textures, drawn on canvases at run time. No image files are used. */
import * as THREE from 'three'

/** A canvas kept in main memory: one on the graphics card would have to wait at the start, while that is busy compiling. */
export function drawingSheet(width: number, height = width): CanvasRenderingContext2D {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D
}

/**
 * A texture from a drawing that does not stay in memory: it is let go once the card has it, and drawn again if the
 * card ever loses it. `draw` gives a canvas, or two channels a pixel as plain numbers.
 */
export function drawnTexture(gl: THREE.WebGLRenderer, draw: () => HTMLCanvasElement | Uint8Array<ArrayBuffer>, width: number, height = width): THREE.Texture {
  // Drawn at once, while the card is still busy with the shaders.
  let ready: ReturnType<typeof draw> | null = draw()
  const texture = new THREE.Texture({ width, height } as HTMLCanvasElement)
  if (ready instanceof Uint8Array) texture.format = THREE.RGFormat
  // three makes room for it and tells that it has; the picture itself is ours to send.
  texture.source.dataReady = false
  texture.needsUpdate = true
  texture.onUpdate = () => {
    const picture = ready ?? draw()
    ready = null
    const context = gl.getContext() as WebGL2RenderingContext
    const { TEXTURE_2D, RG, RGBA, UNSIGNED_BYTE } = context
    if (picture instanceof Uint8Array) context.texSubImage2D(TEXTURE_2D, 0, 0, 0, width, height, RG, UNSIGNED_BYTE, picture)
    else context.texSubImage2D(TEXTURE_2D, 0, 0, 0, RGBA, UNSIGNED_BYTE, picture)
    if (texture.generateMipmaps) context.generateMipmap(TEXTURE_2D)
  }
  return texture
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
