/** Small procedural textures, drawn on canvases at run time. No image files are used. */
import * as THREE from 'three'
import { noise } from './foliage'

function draw(width: number, height: number, paint: (context: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  paint(canvas.getContext('2d') as CanvasRenderingContext2D)
  return canvas
}

function texture(canvas: HTMLCanvasElement, repeat = true): THREE.CanvasTexture {
  const map = new THREE.CanvasTexture(canvas)
  if (repeat) map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.anisotropy = 4
  return map
}

/** Strokes a mark and repeats it across the edges so the tile has no seams. */
function wrapped(size: number, x: number, y: number, mark: (x: number, y: number) => void) {
  for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) mark(x + dx, y + dy)
}

/**
 * Multiplier textures: mid grey (128) leaves the surface colour unchanged, so they are sampled as
 * data and doubled in the shader.
 */
export function grassDetail(): THREE.CanvasTexture {
  const size = 256
  return texture(
    draw(size, size, (context) => {
      context.fillStyle = 'rgb(122,124,118)'
      context.fillRect(0, 0, size, size)
      const blades = ['#59603f', '#a7b06c', '#8d965c', '#c2bf7e', '#6c7348', '#97a860']
      context.lineCap = 'round'
      for (let index = 0; index < 1700; index += 1) {
        const x = noise(index, 1, 31) * size
        const y = noise(index, 2, 31) * size
        const lean = (noise(index, 3, 31) - 0.5) * 8
        const length = 4 + noise(index, 4, 31) * 8
        context.strokeStyle = blades[Math.floor(noise(index, 5, 31) * blades.length)]
        context.lineWidth = 1.2 + noise(index, 6, 31) * 1.6
        wrapped(size, x, y, (px, py) => {
          context.beginPath()
          context.moveTo(px, py)
          context.lineTo(px + lean, py - length)
          context.stroke()
        })
      }
    }),
  )
}

export function asphaltDetail(): THREE.CanvasTexture {
  const size = 256
  return texture(
    draw(size, size, (context) => {
      context.fillStyle = 'rgb(128,128,128)'
      context.fillRect(0, 0, size, size)
      for (let index = 0; index < 5200; index += 1) {
        const value = Math.floor(70 + noise(index, 1, 33) * 130)
        context.fillStyle = `rgb(${value},${value},${value})`
        const radius = 0.6 + noise(index, 2, 33) * 1.5
        wrapped(size, noise(index, 3, 33) * size, noise(index, 4, 33) * size, (x, y) => context.fillRect(x, y, radius, radius))
      }
    }),
  )
}

/** A clump of leaves on a clear background, in pale greys so the instance colour tints it. */
export function leafClump(): THREE.CanvasTexture {
  const size = 128
  const map = texture(
    draw(size, size, (context) => {
      for (let index = 0; index < 190; index += 1) {
        const angle = noise(index, 1, 35) * Math.PI * 2
        const reach = Math.sqrt(noise(index, 2, 35)) * size * 0.43
        const value = Math.floor(185 + noise(index, 3, 35) * 70)
        context.fillStyle = `rgb(${value},${value},${Math.floor(value * 0.9)})`
        context.beginPath()
        context.ellipse(
          size / 2 + Math.cos(angle) * reach,
          size / 2 + Math.sin(angle) * reach,
          7.5,
          3.6,
          noise(index, 4, 35) * Math.PI,
          0,
          Math.PI * 2,
        )
        context.fill()
      }
      // Solid centre: the crown's inner core samples from here.
      context.fillStyle = 'rgb(205,205,180)'
      context.beginPath()
      context.arc(size / 2, size / 2, size * 0.16, 0, Math.PI * 2)
      context.fill()
    }),
    false,
  )
  map.colorSpace = THREE.SRGBColorSpace
  return map
}

export function barkTexture(): THREE.CanvasTexture {
  const map = texture(
    draw(64, 128, (context) => {
      context.fillStyle = '#8a7258'
      context.fillRect(0, 0, 64, 128)
      for (let index = 0; index < 130; index += 1) {
        context.fillStyle = noise(index, 1, 37) > 0.45 ? '#59452f' : '#a89478'
        const x = noise(index, 2, 37) * 64
        const y = noise(index, 3, 37) * 128
        context.fillRect(x, y, 1.5 + noise(index, 4, 37) * 3, 8 + noise(index, 5, 37) * 26)
      }
    }),
  )
  map.colorSpace = THREE.SRGBColorSpace
  return map
}

/** Soft round shade to set things on the ground where there is no shadow map. */
export function contactShade(): THREE.CanvasTexture {
  return texture(
    draw(64, 64, (context) => {
      const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32)
      gradient.addColorStop(0, 'rgba(0,0,0,0.55)')
      gradient.addColorStop(0.55, 'rgba(0,0,0,0.3)')
      gradient.addColorStop(1, 'rgba(0,0,0,0)')
      context.fillStyle = gradient
      context.fillRect(0, 0, 64, 64)
    }),
    false,
  )
}
