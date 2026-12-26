/**
 * Sprays of leaves, blossom, palm fronds and grass, drawn once on a canvas. The picture holds data
 * rather than colours, so one drawing serves plants of every green: red is the tone (half leaves the
 * colour alone), green how far it turns to yellow and brown, blue how much light shines through.
 */
import * as THREE from 'three'

/** Pictures by name: column, row and size in cells of the atlas. */
export const PICTURE = {
  broad: [[0, 0], [1, 0], [2, 0]],
  small: [[3, 0], [0, 1], [1, 1]],
  feather: [[2, 1], [3, 1]],
  dense: [[0, 2], [1, 2]],
  bracts: [[2, 2]],
  flame: [[3, 2]],
  /** lies across two cells: the stalk runs from left to right through its middle */
  frond: [[0, 3]],
  grass: [[2, 3], [3, 3]],
} as const satisfies Record<string, readonly (readonly [number, number])[]>

export type PictureName = keyof typeof PICTURE
export const CELLS = 4

/** Repeatable random numbers from 0 to 1. */
export function dice(seed: number): () => number {
  let state = (seed * 2654435761) >>> 0 || 1
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

interface Ink {
  tone: number
  warm: number
  thin: number
}

const ink = ({ tone, warm, thin }: Ink) => {
  const byte = (value: number) => Math.round(Math.min(1, Math.max(0, value)) * 255)
  return `rgb(${byte(tone)},${byte(warm)},${byte(thin)})`
}

/** One leaf from its stalk at x, y: two halves that catch the light differently, and the rib between them. */
function blade(c: CanvasRenderingContext2D, x: number, y: number, turn: number, length: number, width: number, look: Ink, belly = 0.4) {
  c.save()
  c.translate(x, y)
  c.rotate(turn)
  // The half that faces up in the picture is the lighter one, whichever way the leaf points.
  const lit = Math.cos(turn) >= 0 ? -1 : 1
  for (const side of [-1, 1]) {
    c.beginPath()
    c.moveTo(0, 0)
    c.bezierCurveTo(length * belly * 0.5, side * width * 0.66, length * (belly + 0.32), side * width * 0.52, length, 0)
    c.closePath()
    c.fillStyle = ink({ ...look, tone: look.tone * (side === lit ? 1.1 : 0.84) })
    c.fill()
  }
  c.strokeStyle = ink({ tone: look.tone * 1.28, warm: look.warm + 0.06, thin: look.thin * 0.5 })
  c.lineWidth = Math.max(0.5, width * 0.07)
  c.beginPath()
  c.moveTo(0, 0)
  c.lineTo(length * 0.88, 0)
  c.stroke()
  c.restore()
}

function twig(c: CanvasRenderingContext2D, points: [number, number][], width: number, look: Ink) {
  c.strokeStyle = ink(look)
  c.lineWidth = width
  c.lineCap = 'round'
  c.beginPath()
  points.forEach(([x, y], index) => (index ? c.lineTo(x, y) : c.moveTo(x, y)))
  c.stroke()
}

interface Spray {
  length: number
  width: number
  belly?: number
  twigs: number
  /** room between two leaves along a twig, as a share of a leaf's length */
  every: number
  /** share of old, yellowing leaves */
  old: number
  /** how closely it fills the cell, 1 to the edge */
  reach: number
}

/** Forking twigs with leaves on alternate sides, as they grow: a dark layer behind and a sunlit one in front. */
function spray(c: CanvasRenderingContext2D, random: () => number, { length, width, belly, twigs, every, old, reach }: Spray) {
  interface Stem { x: number; y: number; turn: number; bend: number; far: number }
  const along = ({ x, y, turn, bend, far }: Stem, t: number): [number, number] => {
    const a = turn + bend * t
    return [x + Math.cos(a) * far * t, y + Math.sin(a) * far * t]
  }
  for (const front of [0, 1]) {
    const stems: Stem[] = []
    for (let index = 0; index < twigs; index += 1) {
      const main = {
        x: 128,
        y: 128,
        turn: ((index + front * 0.5 + random() * 0.6) / twigs) * Math.PI * 2,
        bend: (random() - 0.5) * 1.1,
        far: 101 * reach * (0.66 + random() * 0.34) * (front ? 0.94 : 1),
      }
      stems.push(main)
      for (const side of [-1, 1]) {
        const [x, y] = along(main, 0.24 + random() * 0.36)
        stems.push({ x, y, turn: main.turn + side * (0.55 + random() * 0.5), bend: -side * random() * 0.6, far: main.far * (0.4 + random() * 0.24) })
      }
    }
    for (const stem of stems) twig(c, [0, 0.5, 0.96].map((t) => along(stem, t)), 1.6, { tone: 0.3 + front * 0.1, warm: 0.62, thin: 0.05 })
    for (const stem of stems) {
      const steps = Math.max(3, Math.round(stem.far / (length * every)))
      let side = random() < 0.5 ? -1 : 1
      for (let step = 1; step <= steps; step += 1) {
        side = -side
        const last = step === steps
        if (!last && random() < 0.07) continue
        const t = Math.min(1, (step - 0.25 + random() * 0.35) / steps)
        const [x, y] = along(stem, t)
        const turn = stem.turn + stem.bend * t + (last ? 0 : side * (1.05 - 0.4 * t)) + (random() - 0.5) * 0.55
        const size = (0.74 + random() * 0.36) * (1.04 - 0.24 * t)
        const aged = random() < old
        blade(c, x, y, turn, length * size, width * size, {
          tone: (front ? 0.42 : 0.25) + random() * (front ? 0.24 : 0.12),
          warm: aged ? 0.68 + random() * 0.2 : 0.4 + random() * 0.18,
          thin: aged ? 0.75 : 0.5 + random() * 0.3,
        }, belly)
      }
    }
  }
}

/** Compound leaves: a thin stalk with a row of small leaflets on either side. */
function feathers(c: CanvasRenderingContext2D, random: () => number, count: number, length: number, leaflet: number) {
  for (let index = 0; index < count; index += 1) {
    const front = index / count
    const turn = index * 2.39996 + random() * 0.5
    const from = random() * 34
    let [x, y] = [128 + Math.cos(turn * 1.7) * from, 128 + Math.sin(turn * 1.7) * from]
    let a = turn + (random() - 0.5) * 0.5
    const bend = (random() - 0.5) * 0.09
    const far = length * (0.75 + random() * 0.3)
    const steps = Math.round(far / (leaflet * 0.46))
    const tone = 0.27 + 0.26 * front
    const warm = 0.44 + random() * 0.14
    for (let step = 0; step < steps; step += 1) {
      const t = step / steps
      const [nx, ny] = [x + Math.cos(a) * (far / steps), y + Math.sin(a) * (far / steps)]
      twig(c, [[x, y], [nx, ny]], 1.1, { tone: tone * 1.1, warm: 0.6, thin: 0.2 })
      const size = leaflet * Math.sin(Math.PI * (0.16 + 0.78 * t)) * (0.9 + random() * 0.2)
      for (const side of [-1, 1]) {
        blade(c, nx, ny, a + side * (1.15 - 0.35 * t), size, size * 0.36, { tone: tone + random() * 0.09, warm, thin: 0.62 + random() * 0.15 }, 0.35)
      }
      ;[x, y] = [nx, ny]
      a += bend
    }
  }
}

/** Loose bunches of flowers over some leaves. Petals are told from leaves by the light they let through. */
function blossom(c: CanvasRenderingContext2D, random: () => number, bunches: number, each: number, petal: number, petals: number) {
  spray(c, random, { length: 22, width: 10, twigs: 4, every: 0.5, old: 0.02, reach: 0.98 })
  for (let bunch = 0; bunch < bunches; bunch += 1) {
    const turn = bunch * 2.39996 + random() * 0.6
    const far = 30 + 66 * Math.sqrt((bunch + 0.5) / bunches)
    const [mx, my] = [128 + Math.cos(turn) * far, 128 + Math.sin(turn) * far]
    for (let index = 0; index < each; index += 1) {
      const [a, r] = [random() * 6.3, Math.sqrt(random()) * 22]
      const [x, y] = [mx + Math.cos(a) * r, my + Math.sin(a) * r * 0.8]
      const spin = random() * 6.3
      const size = petal * (0.75 + random() * 0.45)
      const tone = 0.34 + 0.2 * (index / each)
      for (let k = 0; k < petals; k += 1) {
        blade(c, x, y, spin + (k / petals) * Math.PI * 2 + (random() - 0.5) * 0.3, size, size * 0.86, { tone: tone + random() * 0.1, warm: 0.4 + random() * 0.2, thin: 1 }, 0.5)
      }
    }
  }
}

/** A whole palm frond, two cells long: narrow leaflets that reach forward from the stalk, with gaps between them. */
function frond(c: CanvasRenderingContext2D, random: () => number) {
  const pairs = 62
  for (let index = 0; index < pairs; index += 1) {
    const t = index / (pairs - 1)
    const reach = 121 * Math.min(1, 0.45 + t * 2.4) * Math.sqrt(1 - Math.max(0, t - 0.35) ** 2 / 0.5)
    for (const side of [-1, 1]) {
      if (random() < 0.05) continue
      const x = 26 + (t + (random() - 0.5) * 0.008) * 452
      const forward = 0.62 - 0.36 * t + (random() - 0.5) * 0.16
      const aged = random() < 0.06
      blade(c, x, 128 + side * 2, side * (Math.PI / 2 - forward), Math.max(14, reach * (0.86 + random() * 0.2)), 6.4 + random() * 1.8, {
        tone: 0.4 + random() * 0.2,
        warm: aged ? 0.75 : 0.44 + random() * 0.12,
        thin: 0.45 + random() * 0.2,
      }, 0.26)
    }
  }
  twig(c, [[0, 128], [330, 128]], 5.5, { tone: 0.62, warm: 0.66, thin: 0.1 })
  twig(c, [[330, 128], [486, 128]], 3, { tone: 0.6, warm: 0.6, thin: 0.1 })
}

/** Grass from a common foot at the lower edge, long blades that bend over. */
function grass(c: CanvasRenderingContext2D, random: () => number, blades: number, dry: number) {
  for (let index = 0; index < blades; index += 1) {
    const foot = 128 + (random() - 0.5) * 120
    const lean = (foot - 128) / 90 + (random() - 0.5) * 0.7
    const tall = 120 + random() * 125
    const width = 4 + random() * 4.5
    const tip: [number, number] = [foot + lean * tall * 0.62, 254 - tall]
    const knee: [number, number] = [foot + lean * tall * 0.12, 254 - tall * 0.62]
    c.beginPath()
    c.moveTo(foot - width / 2, 256)
    c.quadraticCurveTo(knee[0] - width / 2, knee[1], tip[0], tip[1])
    c.quadraticCurveTo(knee[0] + width / 2, knee[1], foot + width / 2, 256)
    c.closePath()
    const shade = c.createLinearGradient(0, 256, 0, 256 - tall)
    const warm = random() < dry ? 0.82 : 0.42 + random() * 0.16
    const tone = 0.42 + random() * 0.18
    shade.addColorStop(0, ink({ tone: tone * 0.55, warm, thin: 0.3 }))
    shade.addColorStop(1, ink({ tone: tone * 1.12, warm: warm + 0.05, thin: 0.75 }))
    c.fillStyle = shade
    c.fill()
  }
}

const DRAW: Record<PictureName, (c: CanvasRenderingContext2D, random: () => number, index: number) => void> = {
  broad: (c, random, index) => spray(c, random, { length: 27, width: 10, twigs: 5 + (index % 2), every: 0.34, old: 0.025, reach: 1 }),
  small: (c, random, index) => spray(c, random, { length: 19.5, width: 8, belly: 0.45, twigs: 5 + (index % 2), every: 0.36, old: 0.05, reach: 1.06 }),
  feather: (c, random, index) => feathers(c, random, 30 + index * 6, 92, 17),
  dense: (c, random, index) => spray(c, random, { length: 23 - index * 4, width: 10.5 - index * 1.5, belly: 0.45, twigs: 6, every: 0.3, old: 0.03, reach: 1.04 }),
  bracts: (c, random) => blossom(c, random, 9, 13, 14, 3),
  flame: (c, random) => blossom(c, random, 6, 9, 15, 5),
  frond: (c, random) => frond(c, random),
  grass: (c, random, index) => grass(c, random, 46, index ? 0.55 : 0.12),
}

/** Draws every picture on one canvas of `size` texels a side. */
export function drawLeaves(size: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  // Thousands of small shapes: far quicker on the processor than handed to the graphics card one by one.
  const c = canvas.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D
  const scale = size / (CELLS * 256)
  let seed = 7
  for (const name of Object.keys(PICTURE) as PictureName[]) {
    PICTURE[name].forEach(([column, row], index) => {
      c.save()
      c.scale(scale, scale)
      c.translate(column * 256, row * 256)
      // Nothing runs over into the picture next to it.
      c.beginPath()
      c.rect(1.5, 1.5, (name === 'frond' ? 512 : 256) - 3, 253)
      c.clip()
      DRAW[name](c, dice((seed += 13)), index)
      c.restore()
    })
  }
  return canvas
}

export function leafTexture(size: number, anisotropy: number): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(drawLeaves(size))
  texture.name = 'leaves'
  texture.colorSpace = THREE.NoColorSpace
  // Values are kept weighted by the cover, so that nothing from outside a leaf mixes in along its edge.
  texture.premultiplyAlpha = true
  texture.flipY = false
  texture.anisotropy = anisotropy
  return texture
}
