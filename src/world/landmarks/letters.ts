/** Extruded block capitals for the two name signs. Only the letters of JEPPIAAR are drawn. */
import * as THREE from 'three'
import type { Flat, Look, Mesher } from './mesher'

interface Glyph {
  width: number
  outline: Flat[]
  hole?: Flat[]
}

/** Cap height 1; x runs right, y up. */
const GLYPHS: Record<string, Glyph> = {
  J: {
    width: 0.66,
    outline: [
      [0.06, 0.77], [0.06, 1], [0.66, 1], [0.66, 0.3], [0.62, 0.13], [0.5, 0.02], [0.34, 0], [0.18, 0.02], [0.06, 0.11],
      [0, 0.27], [0.23, 0.33], [0.27, 0.23], [0.34, 0.21], [0.41, 0.25], [0.42, 0.34], [0.42, 0.77],
    ],
  },
  E: {
    width: 0.56,
    outline: [
      [0, 0], [0.56, 0], [0.56, 0.21], [0.24, 0.21], [0.24, 0.4], [0.5, 0.4], [0.5, 0.6], [0.24, 0.6], [0.24, 0.79],
      [0.56, 0.79], [0.56, 1], [0, 1],
    ],
  },
  P: {
    width: 0.64,
    outline: [
      [0, 0], [0.24, 0], [0.24, 0.39], [0.4, 0.39], [0.55, 0.45], [0.64, 0.6], [0.64, 0.8], [0.55, 0.94], [0.4, 1], [0, 1],
    ],
    hole: [[0.24, 0.6], [0.37, 0.6], [0.41, 0.65], [0.41, 0.74], [0.37, 0.79], [0.24, 0.79]],
  },
  I: { width: 0.25, outline: [[0, 0], [0.25, 0], [0.25, 1], [0, 1]] },
  A: {
    width: 0.76,
    outline: [[0, 0], [0.23, 0], [0.28, 0.2], [0.48, 0.2], [0.53, 0], [0.76, 0], [0.51, 1], [0.25, 1]],
    hole: [[0.325, 0.38], [0.435, 0.38], [0.38, 0.6]],
  },
  R: {
    width: 0.67,
    outline: [
      [0, 0], [0.24, 0], [0.24, 0.39], [0.33, 0.39], [0.42, 0], [0.67, 0], [0.54, 0.45], [0.63, 0.57], [0.65, 0.72],
      [0.62, 0.87], [0.53, 0.96], [0.4, 1], [0, 1],
    ],
    hole: [[0.24, 0.6], [0.37, 0.6], [0.41, 0.65], [0.41, 0.74], [0.37, 0.79], [0.24, 0.79]],
  },
}

const points = (ring: Flat[], width: number, height: number) => ring.map(([x, y]) => new THREE.Vector2(x * width, y * height))

/**
 * Spreads `text` over `widthM`, centred on local x = 0, with the back of the letters at z = `back`
 * and their feet at y = `foot`. The front faces +Z, so the word reads left to right from the front.
 */
export function addLettering(
  mesher: Mesher,
  text: string,
  { widthM, heightM, depthM, foot, back, look, bevel }: { widthM: number; heightM: number; depthM: number; foot: number; back: number; look: Look; bevel: boolean },
) {
  const glyphs = [...text].flatMap((character) => (GLYPHS[character] ? [GLYPHS[character]] : []))
  if (!glyphs.length) return
  const ink = glyphs.reduce((sum, glyph) => sum + glyph.width, 0) * heightM
  const gap = glyphs.length > 1 ? Math.max(0.08 * heightM, (widthM - ink) / (glyphs.length - 1)) : 0
  let left = -(ink + gap * (glyphs.length - 1)) / 2
  // A narrow chamfer round the front catches the light, as on folded sheet metal.
  const edge = bevel ? Math.min(0.03, heightM * 0.02) : 0
  for (const glyph of glyphs) {
    const shape = new THREE.Shape(points(glyph.outline, heightM, heightM))
    if (glyph.hole) shape.holes.push(new THREE.Path(points(glyph.hole, heightM, heightM)))
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth: depthM - edge * 2,
      bevelEnabled: bevel,
      bevelThickness: edge,
      bevelSize: edge,
      bevelOffset: -edge,
      bevelSegments: 1,
      steps: 1,
      curveSegments: 1,
    })
    mesher.add(geometry, left, foot, back + edge, look)
    geometry.dispose()
    left += glyph.width * heightM + gap
  }
}
