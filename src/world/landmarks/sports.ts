/**
 * The sports grounds north and east of the University block: striped football turf, clay courts,
 * practice nets, shelters and bare ground, with their fences. Outlines, fences and shelters come
 * from data/landmarks.json.
 */
import type { LandmarkStructure, LandmarkSurface } from '../../contracts'
import type { Vec2 } from '../../data/campus'
import { landmarks } from '../../data/landmarks'
import * as THREE from 'three'
import { COLORS } from '../config'
import { clump } from '../noise'
import { blendedGround, plot, type Plot } from './ground-frame'
import type { Finish } from '../materials/kinds'
import type { Laying, Mesher, Point } from './mesher'
import { SURFACE_Y as PLAZA_Y } from './plaza'

/** Width of a thread of netting, as a share of one square. */
export const THREAD = 3 / 32

const LINE = '#f1f2ec'
const TAPE: Finish = { color: LINE, surface: 'paint' }
const STEEL: Finish = { color: '#55595e', surface: 'paint', wear: 0.4 }
const WHITE_STEEL: Finish = { color: '#eef0ee', surface: 'paint', wear: 0.2 }
const ROOF: Finish = { color: '#cdd2d4', surface: 'metal', wear: 0.6 }
const ROOF_EDGE: Finish = { color: '#a9aeb1', surface: 'metal', wear: 0.4 }
const PANEL: Finish = { color: '#e9eae4', surface: 'metal', wear: 0.6 }
const NET_FRAME: Finish = { color: '#2f7fd6', surface: 'paint', wear: 0.3 }
/** The floors under the practice nets: a pinkish mat in the western cage, blue-green in the eastern. */
const NET_FLOORS: Record<string, string> = { 'net-floor-1': '#957369', 'net-floor-2': '#30615d' }
const RUST = new THREE.Color('#7f5a3c')
const WORN_GREEN = new THREE.Color('#5b5f34')

/** The practice ground: rust brown with a little green. */
function practiceGround(ground: Mesher) {
  const area = plot('cricket-practice-turf')
  if (!area) return
  blendedGround(ground, area, 10, SURFACE.cricket.y, (east, north) => {
    const grass = Math.max(0, Math.min(1, (clump(east + 5, north + 11, 11) - 0.35) * 2.2))
    return `#${RUST.clone().lerp(WORN_GREEN, grass).getHexString()}`
  })
}

/**
 * Height and make of each kind of surface; small steps keep overlapping patches from flickering.
 * Yards of bare earth are not among them: they are part of the open ground (ground/pads.ts).
 */
const SURFACE: Record<string, { y: number; look: Finish }> = {
  concrete: { y: 0.07, look: { color: COLORS.concrete, surface: 'concrete', wear: 0.5 } },
  gravel: { y: 0.045, look: { color: COLORS.gravel, surface: 'gravel' } },
  clay: { y: 0.05, look: { color: COLORS.clay, surface: 'clay' } },
  cricket: { y: 0.02, look: { color: COLORS.cricket, surface: 'land' } },
  turf: { y: 0.06, look: { color: COLORS.netTurf, surface: 'concrete' } },
  'sports-turf': { y: 0.06, look: { color: COLORS.footballTurf, surface: 'turf' } },
}
const MARK_Y = 0.072

/** Height at which one of the surfaces in data/landmarks.json is drawn. */
export const surfaceLevel = ({ id, kind }: LandmarkSurface) =>
  id.startsWith('plaza-') ? PLAZA_Y + (kind === 'turf' ? 0 : 0.008) : (SURFACE[kind]?.y ?? 0)

/** A line painted on turf or clay from a to b. */
export function paint(ground: Mesher, a: Vec2, b: Vec2, surface: 'turf' | 'clay', width = 0.14) {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
  const [nx, nz] = [(-(b[1] - a[1]) / length) * (width / 2), ((b[0] - a[0]) / length) * (width / 2)]
  ground.face([a[0] + nx, MARK_Y, a[1] + nz], [b[0] + nx, MARK_Y, b[1] + nz], [b[0] - nx, MARK_Y, b[1] - nz], [a[0] - nx, MARK_Y, a[1] - nz], [0, 1, 0], { color: LINE, surface })
}

export function outline(ground: Mesher, area: Plot, surface: 'turf' | 'clay', halfWide: number, halfTall: number, east = 0, north = 0) {
  const corners = [
    area.at(east - halfWide, north - halfTall),
    area.at(east + halfWide, north - halfTall),
    area.at(east + halfWide, north + halfTall),
    area.at(east - halfWide, north + halfTall),
  ]
  corners.forEach((corner, i) => paint(ground, corner, corners[(i + 1) % 4], surface))
}

function football(ground: Mesher) {
  const pitch = plot('football-turf')
  if (!pitch) return
  const half = pitch.wide / 2
  const side = pitch.tall / 2
  // Mown bands across the pitch.
  const bands = 24
  for (let band = 0; band < bands; band += 2) {
    const [a, b] = [-half + (band * pitch.wide) / bands, -half + ((band + 1) * pitch.wide) / bands]
    const corners = [pitch.at(a, -side), pitch.at(b, -side), pitch.at(b, side), pitch.at(a, side)].map(([x, z]): Point => [x, 0.066, z])
    ground.face(corners[0], corners[1], corners[2], corners[3], [0, 1, 0], { color: COLORS.footballBand, surface: 'turf' })
  }
  const inset = 1
  outline(ground, pitch, 'turf', half - inset, side - inset)
  paint(ground, pitch.at(0, -side + inset), pitch.at(0, side - inset), 'turf')
  const circle = (step: number) => pitch.at(Math.cos((step / 24) * Math.PI * 2) * 5.8, Math.sin((step / 24) * Math.PI * 2) * 5.8)
  for (let step = 0; step < 24; step += 1) paint(ground, circle(step), circle(step + 1), 'turf')
  paint(ground, pitch.at(-0.2, 0), pitch.at(0.2, 0), 'turf', 0.4)
  for (const end of [-1, 1]) {
    outline(ground, pitch, 'turf', 5, 10.3, end * (half - inset - 5))
    const spot = end * (half - inset - 7)
    paint(ground, pitch.at(spot - 0.2, 0), pitch.at(spot + 0.2, 0), 'turf', 0.4)
  }
}

/** White lines on the clay, and the volleyball net on the southern court. */
function courts(solid: Mesher, ground: Mesher, net: Mesher) {
  const plots = landmarks.surfaces.filter((surface) => surface.kind === 'clay').flatMap((surface) => plot(surface.id) ?? [])
  for (const court of plots) outline(ground, court, 'clay', court.wide / 2 - 1.4, court.tall / 2 - 1.4)
  const south = plots.sort((a, b) => b.centre[1] - a.centre[1])[0]
  if (!south) return
  outline(ground, south, 'clay', 4.5, 9)
  const [from, to] = [south.at(-4.9, 0), south.at(4.9, 0)]
  for (const [x, z] of [from, to]) solid.cylinder(x, z, 0, 2.55, 0.07, 0.06, 8, STEEL)
  netting(net, from, to, 1.45, 2.4, 0.16, '#e8e8e2')
  solid.bar([from[0], 2.43, from[1]], [to[0], 2.43, to[1]], 0.07, TAPE)
}

/** One upright net panel from a to b, of squares about `cell` metres wide. It ends in a thread on all four sides. */
export function netting(net: Mesher, a: Vec2, b: Vec2, low: number, high: number, cell: number, color: string) {
  const squares = (metres: number) => Math.max(1, Math.round(metres / cell))
  const u = squares(Math.hypot(b[0] - a[0], b[1] - a[1])) + THREAD
  const v = squares(high - low)
  net.quad([a[0], low, a[1]], [b[0], low, b[1]], [b[0], high, b[1]], [a[0], high, a[1]], color, [
    [0, -THREAD],
    [u, -THREAD],
    [u, v],
    [0, v],
  ])
}

/** A walled and roofed cage of netting, open towards the front. */
function cage(item: LandmarkStructure, solid: Mesher, net: Mesher, color: string) {
  const half = item.widthM / 2
  const end = item.depthM / 2
  const high = item.heightM
  solid.at(item.x, item.z, item.heading, () => {
    for (const x of [-half, 0, half]) {
      for (const z of [-end, 0, end]) {
        if (x === 0 && z === 0) continue
        solid.bar([x, 0, z], [x, high, z], 0.16, NET_FRAME)
      }
    }
    for (const x of [-half, 0, half]) solid.bar([x, high, -end], [x, high, end], 0.14, NET_FRAME)
    for (const z of [-end, end]) solid.bar([-half, high, z], [half, high, z], 0.14, NET_FRAME)
  })
  net.at(item.x, item.z, item.heading, () => {
    const cell = 0.3
    netting(net, [-half, -end], [half, -end], 0, high, cell, color)
    for (const x of [-half, 0, half]) netting(net, [x, -end], [x, end], 0, high, cell, color)
    const [u, v] = [item.widthM / cell, item.depthM / cell]
    net.quad([-half, high, end], [half, high, end], [half, high, -end], [-half, high, -end], color, [
      [0, 0],
      [u, 0],
      [u, v],
      [0, v],
    ])
  })
}

/** A metal roof on posts, a little higher at the front. */
function shelter(item: LandmarkStructure, solid: Mesher) {
  const half = item.widthM / 2
  const end = item.depthM / 2
  const high = item.heightM
  solid.at(item.x, item.z, item.heading, () => {
    const posts = Math.max(1, Math.round(item.widthM / 4.5))
    for (let post = 0; post <= posts; post += 1) {
      const x = -half + 0.15 + (post * (item.widthM - 0.3)) / posts
      solid.bar([x, 0, end - 0.15], [x, high, end - 0.15], 0.12, STEEL)
      solid.bar([x, 0, -end + 0.15], [x, high - 0.35, -end + 0.15], 0.12, STEEL)
    }
    const roof: Point[] = [
      [-half - 0.2, high + 0.04, end + 0.3],
      [half + 0.2, high + 0.04, end + 0.3],
      [half + 0.2, high - 0.34, -end - 0.2],
      [-half - 0.2, high - 0.34, -end - 0.2],
    ]
    solid.face(roof[0], roof[1], roof[2], roof[3], [0, 1, 0], ROOF, [1, 1, 1, 1])
    const under = roof.map(([x, y, z]): Point => [x, y - 0.1, z])
    solid.face(under[0], under[1], under[2], under[3], [0, -1, 0], ROOF_EDGE)
    roof.forEach((corner, i) => {
      const next = roof[(i + 1) % 4]
      const out: Point = [corner[0] + next[0], 0, corner[2] + next[2]]
      solid.face(under[i], under[(i + 1) % 4], next, corner, out, ROOF_EDGE)
    })
  })
}

/** A goal whose mouth faces the middle of the pitch. */
function goal(item: LandmarkStructure, solid: Mesher, net: Mesher) {
  const centre = plot('football-turf')?.centre
  const toward = centre ? (centre[0] - item.x) * Math.sin(item.heading) - (centre[1] - item.z) * Math.cos(item.heading) : 1
  const heading = toward < 0 ? item.heading + Math.PI : item.heading
  const half = item.widthM / 2
  const end = item.depthM / 2
  const high = item.heightM
  solid.at(item.x, item.z, heading, () => {
    for (const x of [-half, half]) {
      solid.bar([x, 0, end], [x, high, end], 0.12, WHITE_STEEL)
      solid.bar([x, high, end], [x, high * 0.85, -end], 0.07, WHITE_STEEL)
      solid.bar([x, high * 0.85, -end], [x, 0, -end], 0.07, WHITE_STEEL)
    }
    solid.bar([-half - 0.06, high, end], [half + 0.06, high, end], 0.12, WHITE_STEEL)
  })
  net.at(item.x, item.z, heading, () => {
    const cell = 0.18
    netting(net, [-half, -end], [half, -end], 0, high * 0.85, cell, '#f4f4ee')
    for (const x of [-half, half]) netting(net, [x, -end], [x, end], 0, high * 0.85, cell, '#f4f4ee')
    const u = item.widthM / cell
    net.quad([-half, high, end], [half, high, end], [half, high * 0.85, -end], [-half, high * 0.85, -end], '#f4f4ee', [
      [0, 0],
      [u, 0],
      [u, item.depthM / cell],
      [0, item.depthM / cell],
    ])
  })
}

/** Net fences, mesh fences and the white screen wall, along the surveyed lines. */
function fences(solid: Mesher, net: Mesher, detail: boolean) {
  for (const line of landmarks.lines) {
    if (line.kind !== 'net-fence' && line.kind !== 'mesh-fence' && line.kind !== 'white-wall') continue
    const tall = line.heightM
    const spacing = line.kind === 'white-wall' ? 3.5 : detail ? 3.5 : 6
    line.points.slice(1).forEach((b, i) => {
      const a = line.points[i]
      const length = Math.hypot(b[0] - a[0], b[1] - a[1])
      const posts = Math.max(1, Math.round(length / spacing))
      for (let post = i ? 1 : 0; post <= posts; post += 1) {
        const [x, z] = [a[0] + ((b[0] - a[0]) * post) / posts, a[1] + ((b[1] - a[1]) * post) / posts]
        solid.bar([x, 0, z], [x, tall + 0.1, z], line.kind === 'net-fence' ? 0.16 : 0.09, STEEL)
      }
      if (line.kind === 'white-wall') {
        const [nx, nz] = [(-(b[1] - a[1]) / length) * 0.12, ((b[0] - a[0]) / length) * 0.12]
        solid.prism([[a[0] + nx, a[1] + nz], [b[0] + nx, b[1] + nz], [b[0] - nx, b[1] - nz], [a[0] - nx, a[1] - nz]], 0, tall, PANEL)
        return
      }
      solid.bar([a[0], tall, a[1]], [b[0], tall, b[1]], 0.07, STEEL)
      netting(net, a, b, 0.05, tall, line.kind === 'net-fence' ? 0.55 : 0.32, line.kind === 'net-fence' ? '#2d3330' : '#4a5054')
    })
  }
}

export function buildSports(solid: Mesher, ground: Mesher, net: Mesher, detail: boolean) {
  const surfaces: LandmarkSurface[] = landmarks.surfaces.filter((surface) => !surface.id.startsWith('plaza-') && surface.id !== 'courtyard-cricket')
  for (const surface of surfaces) {
    const paintOf = SURFACE[surface.kind]
    if (surface.id === 'cricket-practice-turf') practiceGround(ground)
    else if (paintOf) {
      const [[ax, az], [bx, bz]] = surface.polygon
      const long = Math.hypot(bx - ax, bz - az) || 1
      const slabs: Laying | undefined = surface.kind === 'concrete' ? { along: [(bx - ax) / long, (bz - az) / long], from: [ax, az], bay: [4.5, 4.5] } : undefined
      ground.lay(slabs, () => ground.flat(surface.polygon, paintOf.y, { ...paintOf.look, ...(NET_FLOORS[surface.id] && { color: NET_FLOORS[surface.id] }) }))
    }
  }
  football(ground)
  courts(solid, ground, net)
  fences(solid, net, detail)
  let cages = 0
  for (const item of landmarks.structures) {
    if (item.kind === 'net') cage(item, solid, net, cages++ % 2 ? '#2b9a92' : '#2f72bd')
    else if (item.kind === 'shed') shelter(item, solid)
    else if (item.kind === 'goal') goal(item, solid, net)
  }
}
