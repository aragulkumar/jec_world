/**
 * One iron leaf of the main gate, after the owner's street pictures: square bars between black posts,
 * gilded lattice up both sides and along the foot, a band of rings in the middle and another under the
 * curved top rail, a medallion and scrolls. Bars are solid; the filigree is drawn on a thin sheet, on
 * small screens the bars too. The hinge is at the origin, the free edge towards +x.
 */
import * as THREE from 'three'
import type { Finish } from '../materials/kinds'
import { patchMaterial, type MaterialPatch } from '../materials/patch'
import { drawingSheet } from '../textures'
import { Mesher, type Point } from './mesher'

const IRON: Finish = { color: '#222226', surface: 'paint', wear: 0.35 }

/** Heights of its parts, and how wide the lattice columns at both upright edges are. */
const FOOT = [0.1, 0.32]
const BAND = [1.72, 1.95]
const RINGS_M = 0.25
const [HINGE_M, FREE_M] = [0.33, 0.3]
/** Upright bars between the columns. */
const BARS = 20
const MEDAL_Y = 2.98
const SPEAR_M = 5.35
/** The drawn sheet reaches from the ground to this height. */
const SHEET_M = 5.2

/** The top rail rises in a slow curve towards the edge where two leaves meet. */
const topAt = (x: number, length: number) => {
  const t = Math.min(1, Math.max(0, x / length))
  return 4.2 + 0.4 * t * t * (3 - 2 * t)
}
const barAt = (index: number, length: number) => HINGE_M + ((length - HINGE_M - FREE_M) * (index + 1)) / (BARS + 1)

export function leafFrame(length: number, detail: boolean): THREE.BufferGeometry {
  const mesher = new Mesher()
  const upright = (x: number, low: number, high: number, thick: number) => mesher.bar([x, low, 0], [x, high, 0], thick, IRON)
  const level = (y: number, from: number, to: number, thick: number) => mesher.bar([from, y, 0], [to, y, 0], thick, IRON)
  const curve = (drop: number, from: number, to: number, thick: number, steps: number) => {
    const at = (step: number): Point => {
      const x = from + ((to - from) * step) / steps
      return [x, topAt(x, length) - drop, 0]
    }
    for (let step = 0; step < steps; step += 1) mesher.bar(at(step), at(step + 1), thick, IRON)
  }
  upright(0.05, 0.03, topAt(0, length) + 0.12, 0.09)
  upright(length - 0.045, 0.05, topAt(length, length) + 0.05, 0.08)
  level(FOOT[0], 0, length, 0.05)
  curve(0, 0, length, 0.06, detail ? 8 : 2)
  if (!detail) {
    level(BAND[1], 0, length, 0.06)
    return mesher.geometry()
  }
  mesher.bar([length - 0.045, topAt(length, length), 0], [length - 0.045, SPEAR_M, 0], 0.024, IRON)
  upright(HINGE_M, 0.06, topAt(HINGE_M, length), 0.065)
  upright(length - FREE_M, 0.06, topAt(length - FREE_M, length), 0.055)
  const [from, to] = [HINGE_M, length - FREE_M]
  for (const y of [FOOT[1], ...BAND]) level(y, from, to, 0.042)
  curve(RINGS_M, from, to, 0.042, 8)
  for (let bar = 0; bar < BARS; bar += 1) {
    const x = barAt(bar, length)
    upright(x, FOOT[1], BAND[0], 0.026)
    upright(x, BAND[1], topAt(x, length) - RINGS_M, 0.026)
  }
  return mesher.geometry()
}

/** What the drawing goes on: through the middle of the iron, or on both faces of it so that gilding covers the bars. */
export function leafSheet(length: number, detail: boolean): THREE.BufferGeometry {
  const planes = (detail ? [-0.022, 0.022] : [0]).map((z) => new THREE.PlaneGeometry(length, SHEET_M).translate(length / 2, SHEET_M / 2, z))
  if (planes.length === 1) return planes[0]
  const [first, second] = planes
  const joined = new THREE.BufferGeometry()
  for (const name of ['position', 'normal', 'uv']) {
    const [a, b] = [first.getAttribute(name), second.getAttribute(name)]
    joined.setAttribute(name, new THREE.BufferAttribute(new Float32Array([...a.array, ...b.array]), a.itemSize))
  }
  joined.setIndex([...(first.index as THREE.BufferAttribute).array, ...Array.from((second.index as THREE.BufferAttribute).array, (corner) => corner + first.getAttribute('position').count)])
  for (const plane of planes) plane.dispose()
  return joined
}

/** Paint of the drawing: green is where there is metal at all, red how much of it is gilded. */
const [BLACK, GOLD] = ['#00ff00', '#ffff00']

type Pen = CanvasRenderingContext2D

function stroke(pen: Pen, points: Iterable<readonly [number, number]>, width: number, paint: string) {
  pen.beginPath()
  for (const [x, y] of points) pen.lineTo(x, y)
  pen.lineWidth = width
  pen.strokeStyle = paint
  pen.stroke()
}
function ring(pen: Pen, x: number, y: number, rx: number, ry: number, width: number, paint: string) {
  pen.beginPath()
  pen.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
  pen.lineWidth = width
  pen.strokeStyle = paint
  pen.stroke()
}
function shape(pen: Pen, points: readonly (readonly [number, number])[], paint: string) {
  pen.beginPath()
  for (const [x, y] of points) pen.lineTo(x, y)
  pen.closePath()
  pen.fillStyle = paint
  pen.fill()
}
const diamond = (pen: Pen, x: number, y: number, rx: number, ry: number, paint: string) => shape(pen, [[x - rx, y], [x, y - ry], [x + rx, y], [x, y + ry]], paint)

/** Crossed bars that fill a rectangle. */
function lattice(pen: Pen, x0: number, x1: number, y0: number, y1: number, pitch: number, width: number) {
  pen.save()
  pen.beginPath()
  pen.rect(x0, y0, x1 - x0, y1 - y0)
  pen.clip()
  const wide = x1 - x0
  for (let y = y0 - wide; y < y1 + wide; y += pitch) {
    stroke(pen, [[x0, y], [x1, y + wide]], width, GOLD)
    stroke(pen, [[x0, y + wide], [x1, y]], width, GOLD)
  }
  pen.restore()
}

/** A curl that starts at the top of its circle round (x, y) and winds inwards to a small gilded leaf; `side` is the way it sets out. */
function curl(pen: Pen, x: number, y: number, radius: number, side: 1 | -1, from?: readonly [number, number]) {
  pen.beginPath()
  // A long stem climbs from the rail and reaches the curl from behind.
  if (from) {
    pen.moveTo(...from)
    pen.bezierCurveTo(from[0] + side * 0.03, from[1] + 0.26, x - side * 0.3, y + radius + 0.06, x, y + radius)
  } else pen.moveTo(x, y + radius)
  const steps = 28
  for (let step = 1; step <= steps; step += 1) {
    const angle = Math.PI / 2 - (step / steps) * Math.PI * 3.3
    const reach = radius * (1 - 0.72 * (step / steps))
    pen.lineTo(x + side * Math.cos(angle) * reach, y + Math.sin(angle) * reach)
  }
  pen.lineWidth = 0.019
  pen.strokeStyle = BLACK
  pen.stroke()
  diamond(pen, x, y, radius * 0.3, radius * 0.36, GOLD)
}

function draw(pen: Pen, length: number, detail: boolean) {
  const top = (x: number) => topAt(x, length)
  const [from, to] = [HINGE_M, length - FREE_M]
  const bars = Array.from({ length: BARS }, (_, index) => barAt(index, length))
  pen.lineJoin = 'round'

  if (!detail) {
    for (const x of [from, to]) stroke(pen, [[x, 0.06], [x, top(x)]], 0.06, BLACK)
    for (const y of [FOOT[1], ...BAND]) stroke(pen, [[from, y], [to, y]], 0.045, BLACK)
    for (const x of bars) stroke(pen, [[x, FOOT[1]], [x, top(x) - RINGS_M]], 0.032, BLACK)
    const rail = Array.from({ length: 13 }, (_, step): [number, number] => [from + ((to - from) * step) / 12, top(from + ((to - from) * step) / 12) - RINGS_M])
    stroke(pen, rail, 0.045, BLACK)
    stroke(pen, [[length - 0.045, top(length)], [length - 0.045, SHEET_M]], 0.026, BLACK)
  }

  // Lattice up both edges, with a rosette at the head of each.
  for (const [a, b] of [[0.095, from - 0.03], [to + 0.025, length - 0.085]]) {
    lattice(pen, a, b, 0.13, top(a) - 0.34, 0.076, 0.0135)
    const [x, y, r] = [(a + b) / 2, top((a + b) / 2) - 0.185, (b - a) / 2]
    for (let petal = 0; petal < 6; petal += 1) ring(pen, x + Math.cos((petal * Math.PI) / 3) * r * 0.5, y + Math.sin((petal * Math.PI) / 3) * r * 0.5, r * 0.34, r * 0.34, 0.013, GOLD)
    for (const line of [y - r * 1.1, y + r * 1.1]) stroke(pen, [[a, line], [b, line]], 0.02, BLACK)
  }

  // Along the foot a row of flowers, with buds above it as on the band in the middle.
  const [low, high] = [FOOT[0] + 0.03, FOOT[1] - 0.02]
  const petal = (high - low) * 0.27
  for (let x = from + 0.1; x < to - 0.05; x += 0.172) {
    for (let turn = 0; turn < 6; turn += 1) ring(pen, x + Math.cos((turn * Math.PI) / 3) * petal * 1.25, (low + high) / 2 + Math.sin((turn * Math.PI) / 3) * petal * 1.25, petal * 0.78, petal * 0.78, 0.011, GOLD)
    for (const y of [low, high]) diamond(pen, x + 0.086, y, 0.018, 0.018, GOLD)
  }
  for (let x = from + 0.13; x < to - 0.06; x += 0.115) ring(pen, x, (BAND[0] + BAND[1]) / 2, 0.092, 0.092, 0.0125, GOLD)
  const between = bars.slice(1).map((x, index) => (x + bars[index]) / 2)
  for (const x of [from + 0.1, ...between, to - 0.1]) {
    diamond(pen, x, BAND[1] + 0.1, 0.02, 0.05, GOLD)
    stroke(pen, [[x - 0.027, BAND[1] + 0.055], [x + 0.027, BAND[1] + 0.055]], 0.017, GOLD)
    stroke(pen, [[x, BAND[1]], [x, BAND[1] + 0.07]], 0.014, GOLD)
    diamond(pen, x, FOOT[1] + 0.05, 0.013, 0.032, GOLD)
  }

  // Rings under the top rail, and small tips that hang between them.
  for (let x = from + 0.115; x < to - 0.05; x += 0.183) {
    const y = top(x) - RINGS_M / 2
    ring(pen, x, y, 0.088, 0.088, 0.019, BLACK)
    ring(pen, x, y, 0.084, 0.084, 0.007, GOLD)
  }
  for (const x of between) {
    const y = top(x) - RINGS_M
    stroke(pen, [[x, y], [x, y - 0.09]], 0.012, BLACK)
    stroke(pen, [[x - 0.022, y - 0.05], [x + 0.022, y - 0.05]], 0.016, BLACK)
  }

  // Gilded collars on the lower bars; on every other bar above a bow at the height of the medallion.
  const middle = length / 2
  bars.forEach((x, index) => {
    stroke(pen, [[x - 0.028, 0.95], [x + 0.028, 0.95]], 0.05, GOLD)
    if (index % 2 !== (x < middle ? 1 : 0) || Math.abs(x - middle) < 0.42) return
    shape(pen, [[x - 0.05, 2.9], [x + 0.05, 2.9], [x + 0.013, 2.975], [x + 0.05, 3.05], [x - 0.05, 3.05], [x - 0.013, 2.975]], GOLD)
    diamond(pen, x, 3.075, 0.045, 0.055, GOLD)
    diamond(pen, x, 2.875, 0.045, 0.055, GOLD)
  })

  // The medallion: a scalloped oval filled with tendrils, and a small crown above it.
  const y = MEDAL_Y - 0.06
  for (let leaf = 0; leaf < 34; leaf += 1) {
    const [cos, sin] = [Math.cos((leaf / 34) * Math.PI * 2), Math.sin((leaf / 34) * Math.PI * 2)]
    shape(pen, [[middle + cos * 0.26 - sin * 0.022, y + sin * 0.225 + cos * 0.022], [middle + cos * 0.335, y + sin * 0.295], [middle + cos * 0.26 + sin * 0.022, y + sin * 0.225 - cos * 0.022]], GOLD)
  }
  ring(pen, middle, y, 0.25, 0.215, 0.022, GOLD)
  for (const [count, wide, tall, r] of [[11, 0.19, 0.16, 0.048], [6, 0.095, 0.08, 0.044]]) {
    for (let loop = 0; loop < count; loop += 1) {
      const angle = Math.PI / 2 + (loop / count) * Math.PI * 2
      ring(pen, middle + Math.cos(angle) * wide, y + Math.sin(angle) * tall, r, r, 0.012, GOLD)
    }
  }
  diamond(pen, middle, y, 0.035, 0.05, GOLD)
  ring(pen, middle, y + 0.345, 0.085, 0.075, 0.02, GOLD)
  for (const [x, up] of [[-0.05, 0.33], [0.05, 0.33], [0, 0.375]]) ring(pen, middle + x, y + up, 0.032, 0.032, 0.012, GOLD)
  diamond(pen, middle, y + 0.43, 0.03, 0.045, GOLD)

  // Wrought curls run along the top: a long stem over two small ones, a large one, and a small one after it.
  const pitch = (length - 0.42) / 4
  for (const x of [0.13, 0.36]) curl(pen, x, top(x) + 0.13, 0.095, 1)
  for (let unit = 0; unit < 4; unit += 1) {
    const at = 0.36 + pitch * unit
    const over = (x: number) => top(x) + 0.03
    curl(pen, at + 0.66, over(at + 0.66) + 0.12, 0.12, 1, [at + 0.08, over(at + 0.08)])
    curl(pen, at + 0.24, over(at + 0.24) + 0.05, 0.05, -1)
    curl(pen, at + 0.4, over(at + 0.4) + 0.075, 0.075, -1)
    if (unit < 3) curl(pen, at + 0.87, over(at + 0.87) + 0.065, 0.065, 1)
  }
}

/** Gilding has worn off here and there: the share that is left at a place on the leaf, 0 to 1. */
const kept = (x: number, y: number) => 0.62 + 0.2 * Math.sin(x * 2.3 + Math.sin(y * 1.9) * 1.4) + 0.18 * Math.sin(y * 3.1 + 0.7 + Math.sin(x * 3.7)) - 0.22 * Math.max(0, y - 3.4)

/** The drawing as two channels: x the share of gilding, y the share of the pixel that is metal. */
export function leafDrawing(length: number, detail: boolean): THREE.DataTexture {
  const size = detail ? 1024 : 512
  const pen = drawingSheet(size)
  pen.fillStyle = '#000000'
  pen.fillRect(0, 0, size, size)
  pen.setTransform(size / length, 0, 0, size / SHEET_M, 0, 0)
  draw(pen, length, detail)
  const { data } = pen.getImageData(0, 0, size, size)
  // Row 0 is the ground both on the canvas, as it was drawn, and in the texture.
  const channels = new Uint8Array(size * size * 2)
  for (let pixel = 0; pixel < size * size; pixel += 1) {
    if (!data[pixel * 4 + 1]) continue
    channels[pixel * 2] = data[pixel * 4] * Math.min(1, kept(((pixel % size) / size) * length, (Math.floor(pixel / size) / size) * SHEET_M))
    channels[pixel * 2 + 1] = data[pixel * 4 + 1]
  }
  const texture = new THREE.DataTexture(channels, size, size, THREE.RGFormat)
  texture.generateMipmaps = true
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.magFilter = THREE.LinearFilter
  texture.anisotropy = 8
  texture.unpackAlignment = 1
  texture.needsUpdate = true
  return texture
}

const vec = (color: string) => {
  const { r, g, b } = new THREE.Color(color)
  return `vec3(${[r, g, b].map((value) => value.toFixed(4)).join(', ')})`
}
const FILIGREE: MaterialPatch = {
  key: 'filigree',
  fragmentPars: 'float gilded;',
  color: /* glsl */ `
vec2 drawnAt = vAlphaMapUv * vec2(textureSize(alphaMap, 0));
/** pixels of the drawing in one of the picture */
float drawnFoot = max(length(dFdx(drawnAt)), length(dFdy(drawnAt)));
vec2 drawn = texture2D(alphaMap, vAlphaMapUv).rg;
gilded = clamp(drawn.r / max(drawn.g, 0.01), 0.0, 1.0);
diffuseColor.rgb = mix(${vec('#222226')}, ${vec('#c08a35')}, gilded);`,
  // Close by its edges stay sharp; far off fine lines fade to a veil.
  alpha: 'diffuseColor.a = clamp((drawn.g - 0.45) / clamp(drawnFoot, 0.15, 0.9) + 0.5, 0.0, 1.0);',
  rough: 'roughnessFactor = mix(0.42, 0.5, gilded);',
  metal: 'metalnessFactor = 0.45 * gilded;',
}

export const filigreeMaterial = (drawing: THREE.Texture) =>
  patchMaterial(new THREE.MeshStandardMaterial({ alphaMap: drawing, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }), FILIGREE)
