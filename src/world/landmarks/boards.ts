/**
 * The two printed boards beside the gate. They carry the words that can be read in the owner's street
 * pictures; telephone numbers and emblems are left out.
 */
import * as THREE from 'three'
import type { LandmarkStructure } from '../../contracts'
import { landmarks } from '../../data/landmarks'
import { drawingSheet, drawnTexture } from '../textures'
import { BOARDS } from './entrance'
import { toWorld } from './layout'

type Pen = CanvasRenderingContext2D

/** Where each print lies on the sheet, in shares of it: left, top, width, height. */
const PLACE: Record<string, readonly [number, number, number, number]> = {
  'entrance-admissions': [0, 0, 0.69, 0.79],
  'entrance-cadets': [0.7, 0, 0.3, 0.32],
}

type Look = { size: number; color: string; heavy?: number; serif?: boolean; align?: CanvasTextAlign; widest?: number }

function words(pen: Pen, text: string, x: number, y: number, { size, color, heavy = 0, serif = false, align = 'left', widest }: Look) {
  pen.font = `bold ${size}px ${serif ? 'Georgia, "Times New Roman", serif' : 'Arial, sans-serif'}`
  pen.textAlign = align
  pen.textBaseline = 'middle'
  pen.fillStyle = color
  pen.fillText(text, x, y, widest)
  if (!heavy) return
  // Heavier than any typeface that every device has.
  pen.strokeStyle = color
  pen.lineJoin = 'round'
  pen.lineWidth = heavy
  pen.strokeText(text, x, y, widest)
}

const INK = '#10191d'
/** The courses as they stand on the board: headings, the lines below each, and the height at which it begins. */
const COURSES: readonly (readonly [column: number, y: number, heading: string, lines: readonly string[]])[] = [
  [0.044, 37.6, 'B.E & B.TECH COURSES', ['AEROSPACE', 'CSE (AI/ML)', 'CSE', 'CSE (AI & DS)', 'CSE (CYBER SECURITY)', 'ECE', 'EEE', 'MECH', 'BIO TECH', 'IT']],
  [0.044, 73.9, 'BBA', ['AIRLINE & AIRPORT', '  MANAGEMENT', 'SHIPPING & LOGISTICS', '  MANAGEMENT', 'GENERAL']],
  [0.405, 38.1, 'B.SC', ['CSE', 'FORENSIC SCIENCE', 'BIO TECH', 'COMPUTER SCIENCE (AI)', 'AVIATION', 'SPORTS SCIENCES', 'PHYSICAL EDUCATION', 'MEDICAL LABORATORY', '  & TECHNOLOGY']],
  [0.405, 73, 'BCA', []],
  [0.405, 77.4, 'B.COM GENERAL', []],
  [0.73, 39, 'M.SC', ['CSE', 'FORENSIC SCIENCE']],
  [0.73, 49, 'MCA', []],
  [0.73, 52.4, 'M.COM GENERAL', []],
  [0.73, 55.8, 'MBA', ['GENERAL', 'AIRLINE & AIRPORT', '  MANAGEMENT', 'SHIPPING AND', '  LOGISTICS']],
  [0.73, 77.6, 'M.E & M.TECH COURSES', ['CSE', 'SOFTWARE ENGINEERING', 'VLSI DESIGN', 'BIO TECH']],
]

/** In units of one hundredth of the board's height. */
function admissions(pen: Pen, wide: number) {
  const sky = pen.createLinearGradient(0, 0, wide, 60)
  for (const [at, color] of [[0, '#4f9cbf'], [0.3, '#9cc9dc'], [0.62, '#b3cfe0'], [1, '#4ea3c1']] as const) sky.addColorStop(at, color)
  pen.fillStyle = sky
  pen.fillRect(0, 0, wide, 100)
  pen.fillStyle = 'rgba(226, 232, 244, 0.45)'
  pen.beginPath()
  for (const [x, y] of [[0, 34], [wide * 0.2, 18], [wide, 58], [wide, 100], [0, 100]]) pen.lineTo(x, y)
  pen.fill()
  pen.fillStyle = '#121c1b'
  pen.fillRect(0, 0, wide, 18)
  pen.fillRect(0, 94.5, wide, 5.5)

  const name: Look = { size: 8.6, color: '#f1f0ea', serif: true, align: 'center', heavy: 0.25 }
  words(pen, 'JEPPIAAR', wide * 0.336, 7.4, name)
  words(pen, 'ENGINEERING COLLEGE', wide * 0.336, 12.9, { ...name, size: 3.6 })
  words(pen, 'JEPPIAAR', wide * 0.68, 7.4, name)
  words(pen, 'UNIVERSITY', wide * 0.68, 12.9, { ...name, size: 3.6 })
  // Where the emblems are: a plain disc, and plain shields.
  pen.fillStyle = '#dd7d2c'
  pen.beginPath()
  pen.arc(wide * 0.176, 9.2, 4.9, 0, Math.PI * 2)
  pen.fill()
  for (const [x, color] of [[0.51, '#7d8583'], [0.832, '#e9e6d6']] as const) {
    pen.strokeStyle = color
    pen.lineWidth = 0.7
    pen.beginPath()
    for (const [px, py] of [[-5, -5.6], [5, -5.6], [5, 2.6], [0, 6.2], [-5, 2.6]]) pen.lineTo(wide * x + px, 9.2 + py)
    pen.closePath()
    pen.stroke()
  }

  const title: Look = { size: 8.9, color: INK, align: 'center', heavy: 0.75, widest: wide * 0.45 }
  words(pen, 'ADMISSION OPEN', wide * 0.52, 24.4, title)
  words(pen, '2026 - 2027', wide * 0.52, 32, title)
  for (const [column, y, heading, lines] of COURSES) {
    words(pen, heading, wide * column, y, { size: 3.7, color: INK, heavy: 0.22 })
    lines.forEach((line, index) => {
      const at = y + 3.7 + index * 3.06
      const goesOn = line.startsWith(' ')
      if (!goesOn) pen.fillRect(wide * column + 1.1, at - 0.35, 0.8, 0.8)
      words(pen, line.trim(), wide * column + (goesOn ? 4 : 2.9), at, { size: 2.6, color: '#1c2a33', serif: true })
    })
  }
  pen.fillStyle = '#e6d154'
  pen.fillRect(wide * 0.425, 82, wide * 0.21, 12.5)
  words(pen, 'TNEA COUNSELLING CODE', wide * 0.53, 84.8, { size: 2.7, color: '#4b4a30', align: 'center' })
  words(pen, '1306', wide * 0.53, 90, { size: 7.4, color: '#2a2b22', align: 'center', heavy: 0.3 })
}

function cadets(pen: Pen, wide: number) {
  pen.fillStyle = '#c93b30'
  pen.fillRect(0, 0, wide, 100)
  for (const [x, align] of [[3, 'left'], [wide - 3, 'right']] as const) words(pen, 'JEPPIAAR', x, 7, { size: 7, color: '#f6e9d8', serif: true, align })
  // The title runs in an arc, each letter as wide as it is.
  const title = 'NATIONAL CADET CORPS'
  const [radius, spacing] = [96, 0.8]
  const look: Look = { size: 13, color: '#ffffff', align: 'center', heavy: 0.5 }
  words(pen, '', 0, 0, look)
  const widths = [...title].map((letter) => pen.measureText(letter).width + spacing)
  let along = -widths.reduce((sum, width) => sum + width, 0) / 2
  pen.save()
  pen.translate(wide / 2, 22 + radius)
  ;[...title].forEach((letter, index) => {
    pen.save()
    pen.rotate((along + widths[index] / 2) / radius)
    along += widths[index]
    words(pen, letter, 0, -radius, look)
    pen.restore()
  })
  pen.restore()
  // A plain shield in three colours, without its emblem.
  const shield = (scale: number) => {
    const [x, y] = [wide / 2, 62]
    pen.beginPath()
    for (const [px, py] of [[-20, -20], [0, -25], [20, -20], [20, 8], [0, 23], [-20, 8]]) pen.lineTo(x + px * scale, y + py * scale)
    pen.closePath()
  }
  pen.fillStyle = '#e8d9c4'
  shield(1)
  pen.fill()
  pen.save()
  shield(0.9)
  pen.clip()
  for (const [index, color] of ['#c9382e', '#22336f', '#5fa7d8'].entries()) {
    pen.fillStyle = color
    pen.fillRect(wide / 2 - 20 + (index * 40) / 3, 30, 40 / 3 + 0.5, 60)
  }
  pen.restore()
  words(pen, 'JEPPIAAR UNIVERSITY', wide / 2, 92, { size: 6.5, color: '#ffffff', align: 'center' })
}

function drawBoards(width: number, height: number): HTMLCanvasElement {
  const pen = drawingSheet(width, height)
  for (const [id, draw] of [['entrance-admissions', admissions], ['entrance-cadets', cadets]] as const) {
    const [left, top, wide, tall] = PLACE[id]
    const unit = (tall * height) / 100
    pen.save()
    pen.setTransform(unit, 0, 0, unit, left * width, top * height)
    pen.beginPath()
    pen.rect(0, 0, (wide * width) / unit, 100)
    pen.clip()
    draw(pen, (wide * width) / unit)
    pen.restore()
  }
  return pen.canvas
}

export function boardPrint(gl: THREE.WebGLRenderer, detail: boolean): THREE.Texture {
  const [width, height] = detail ? [1024, 512] : [512, 256]
  const texture = drawnTexture(gl, () => drawBoards(width, height), width, height)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

/** The printed faces of all boards as one shape. */
export function boardFaces(): THREE.BufferGeometry {
  const [positions, normals, uvs, order]: number[][] = [[], [], [], []]
  for (const item of landmarks.structures.filter((each): each is LandmarkStructure => each.kind === 'board')) {
    const [left, top, wide, tall] = PLACE[item.id]
    const half = item.widthM / 2 - 0.02
    const [low, high] = [BOARDS[item.id].footM + 0.02, item.heightM - 0.02]
    const first = positions.length / 3
    for (const [side, up] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) {
      const [x, z] = toWorld(item, side * half, 0.012)
      positions.push(x, up ? high : low, z)
      normals.push(Math.sin(item.heading), 0, -Math.cos(item.heading))
      uvs.push(left + (wide * (side + 1)) / 2, 1 - top - tall * (1 - up))
    }
    order.push(first, first + 1, first + 2, first, first + 2, first + 3)
  }
  return new THREE.BufferGeometry()
    .setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    .setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
    .setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
    .setIndex(order)
}
