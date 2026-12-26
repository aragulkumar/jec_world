/** The clear sky as a small picture that every material can look up, with softer copies for rough surfaces. */
import * as THREE from 'three'
import { SKY_SIZE } from './light'

interface Level {
  width: number
  height: number
  values: Float32Array
  data: Uint16Array
}

export class SkyMap {
  readonly texture: THREE.DataTexture
  private readonly levels: Level[] = []

  constructor() {
    for (let { width, height } = SKY_SIZE; ; width = Math.max(1, width >> 1), height = Math.max(1, height >> 1)) {
      this.levels.push({ width, height, values: new Float32Array(width * height * 3), data: new Uint16Array(width * height * 4).fill(THREE.DataUtils.toHalfFloat(1)) })
      if (width === 1 && height === 1) break
    }
    const [{ width, height, data }] = this.levels
    this.texture = new THREE.DataTexture(data as unknown as Uint16Array<ArrayBuffer>, width, height, THREE.RGBAFormat, THREE.HalfFloatType)
    // Made here and not by the graphics driver, so that the edges stay clean.
    this.texture.mipmaps = this.levels as unknown as THREE.DataTexture['mipmaps']
    this.texture.generateMipmaps = false
    this.texture.minFilter = THREE.LinearMipmapLinearFilter
    this.texture.magFilter = THREE.LinearFilter
  }

  /** Takes red, green and blue for every texel of the sharpest level. */
  write(colors: Float32Array) {
    this.levels[0].values.set(colors)
    this.levels.forEach((level, index) => {
      if (index) soften(this.levels[index - 1], level)
      for (let at = 0, to = 0; at < level.values.length; at += 3, to += 4) {
        for (let c = 0; c < 3; c += 1) level.data[to + c] = THREE.DataUtils.toHalfFloat(level.values[at + c])
      }
    })
    this.texture.needsUpdate = true
  }

  dispose() {
    this.texture.dispose()
  }
}

function soften(from: Level, to: Level) {
  for (let y = 0; y < to.height; y += 1) {
    for (let x = 0; x < to.width; x += 1) {
      for (let c = 0; c < 3; c += 1) {
        let sum = 0
        for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
          const [fx, fy] = [Math.min(from.width - 1, x * 2 + dx), Math.min(from.height - 1, y * 2 + dy)]
          sum += from.values[(fy * from.width + fx) * 3 + c]
        }
        to.values[(y * to.width + x) * 3 + c] = sum / 4
      }
    }
  }
}
