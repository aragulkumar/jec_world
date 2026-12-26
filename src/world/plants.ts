/** Every tree, palm and bush with its place, size and colour. All placement is estimated. */
import * as THREE from 'three'
import type { CampusData, Structure, Vec2 } from '../data/campus'
import { siteDetails } from '../data/siteDetails'
import { campusTrees, noise, outsideTrees } from './foliage'
import { roadFurniture, segmentDistance } from './furniture'

/** Leaves send back little light: about a tenth of the green, less of the rest. */
const GREENS = ['#3c5724', '#455f29', '#4f672e', '#354f27', '#596c34', '#405b27', '#5f6a32', '#304827']
const BLOOMS = ['#e0307a', '#c92a9b', '#ef5da0', '#f2f0ea', '#f08a24', '#d6224a']
const pick = <T,>(list: T[], value: number) => list[Math.floor(value * list.length) % list.length]

export interface Plant {
  x: number
  z: number
  /** crown centre height and radii */
  y: number
  rx: number
  ry: number
  yaw: number
  girth: number
  color: THREE.Color
  bloom: THREE.Color | null
}

export interface Plants {
  broad: Plant[]
  palms: Plant[]
  woods: Plant[]
  bushes: Plant[]
}

/** Outside trees this near the wall are drawn like campus trees, with trunks and round crowns. */
const BESIDE_M = 60

const WOODS_M = 180

function within(boundary: Vec2[], x: number, z: number, reach: number): boolean {
  return boundary.some((a, i) => segmentDistance(x, z, a, boundary[(i + 1) % boundary.length]) < reach)
}

function plantList(campus: CampusData, buildings: Structure[], thin: boolean): Plants {
  const color = (hex: string) => new THREE.Color(hex)
  const site = siteDetails.trees
  const broad: Plant[] = [
    ...site
      .filter((tree) => tree.kind === 'broadleaf')
      .map((tree, index): Plant => ({
        x: tree.x,
        z: tree.z,
        y: 4.1 * tree.scale,
        rx: 2.5 * tree.scale,
        ry: 2.1 * tree.scale,
        yaw: index * 2.4,
        girth: tree.scale,
        color: color(pick(GREENS, (index * 0.618) % 1)),
        bloom: index % 11 === 3 ? color(pick(['#e8632a', '#f2b21f', '#d9447c'], (index * 0.37) % 1)) : null,
      })),
    ...campusTrees(campus, buildings).map((tree): Plant => {
      // Three habits: round, tall and spreading.
      const habit = Math.floor(noise(tree.x, tree.z, 61) * 3)
      const [wide, tall] = [[1, 1], [0.82, 1.3], [1.15, 0.85]][habit]
      return {
        x: tree.x,
        z: tree.z,
        y: 3.6 * tree.scale * (habit === 1 ? 1.12 : 1),
        rx: 3.3 * tree.scale * wide,
        ry: 2.4 * tree.scale * tall,
        yaw: tree.tint * 40,
        girth: tree.scale,
        color: color(pick(GREENS, tree.tint)),
        bloom: noise(tree.x, tree.z, 62) < 0.06 ? color(pick(['#e8632a', '#f2b21f', '#d9447c'], tree.tint)) : null,
      }
    }),
  ]
  const palms = site
    .filter((tree) => tree.kind === 'palm')
    .map((tree, index): Plant => ({
      x: tree.x,
      z: tree.z,
      y: 6.5 * tree.scale,
      rx: tree.scale,
      ry: tree.scale,
      yaw: index * 1.7,
      girth: tree.scale * 0.7,
      color: color(pick(['#465f2b', '#516a2f', '#3b5528'], (index * 0.618) % 1)),
      bloom: null,
    }))
  const outside = outsideTrees(campus.boundary)
  const near = new Set(outside.filter((tree) => within(campus.boundary, tree.x, tree.z, BESIDE_M)))
  // Phones draw every second one, and leave out the woods far from the wall.
  const edge = [...near].filter((_, index) => !thin || index % 2 === 0)
  broad.push(
    ...edge.map((tree): Plant => ({
      x: tree.x,
      z: tree.z,
      y: 3.4 * tree.scale,
      rx: 2.9 * tree.scale,
      ry: 2.3 * tree.scale,
      yaw: tree.tint * 40,
      girth: tree.scale,
      color: color(pick(GREENS, tree.tint)),
      bloom: null,
    })),
  )
  const woods = outside.filter((tree) => !near.has(tree) && (!thin || within(campus.boundary, tree.x, tree.z, WOODS_M))).map((tree): Plant => ({
    x: tree.x,
    z: tree.z,
    y: 3.3 * tree.scale,
    rx: 3.3 * tree.scale,
    ry: 2.5 * tree.scale,
    yaw: tree.tint * 40,
    girth: tree.scale,
    color: color(pick(GREENS, tree.tint)),
    bloom: null,
  }))
  const bush = (x: number, z: number, scale: number, tint: number, flower: number | null): Plant => ({
    x,
    z,
    y: 0.42 * scale,
    rx: 0.95 * scale,
    ry: 0.75 * scale,
    yaw: tint * 30 + x,
    girth: 0,
    color: color(pick(GREENS, tint)),
    bloom: flower === null ? null : color(pick(BLOOMS, flower)),
  })
  const bushes = [
    ...siteDetails.shrubs.map((shrub, index) =>
      bush(shrub.x, shrub.z, shrub.scale, (index * 0.382) % 1, index % 3 === 0 ? (index * 0.21) % 1 : null),
    ),
    ...roadFurniture(campus, buildings).bushes.map((item) =>
      bush(item.x, item.z, item.scale, noise(item.x, item.z, 63), item.tint),
    ),
  ]
  return { broad, palms, woods, bushes }
}

const known = new Map<boolean, Plants>()

/** The planting of the campus; `thin` leaves some of the trees outside the wall out, for phones. */
export function plantsOf(campus: CampusData, buildings: Structure[], thin: boolean): Plants {
  let plants = known.get(thin)
  if (!plants) known.set(thin, (plants = plantList(campus, buildings, thin)))
  return plants
}
