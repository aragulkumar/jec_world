/**
 * Every plant of the campus and around it, with its place, kind, size and colour. The planters, the
 * palms of the avenue and the green south of it are placed as the owner's video shows them; every
 * other place, and all kinds, sizes and colours, are estimates.
 */
import * as THREE from 'three'
import type { CampusData, Structure, Vec2 } from '../../data/campus'
import { landmarks, medianPalms, planters } from '../../data/landmarks'
import { siteDetails } from '../../data/siteDetails'
import { OUTSIDE_LEVEL_M } from '../config'
import { campusTrees, outsideTrees } from '../foliage'
import { clump, noise } from '../noise'
import { roadFurniture } from '../furniture'
import { vergeBushes } from '../landmarks/avenue'
import { channelBushes } from '../landmarks/channel'
import { gateBushes } from '../landmarks/gate'
import { Stack } from '../stack'
import { crownOf, shapeOf, SHAPES, SPECIES, type SpeciesName } from './species'
import { reeds, wildGrass } from './wild'

/** What is kept of each plant: x, base, z, yaw, shape, sx, sy, red, green, blue, bloom. */
const WIDE = 11
const table = new Stack(Float64Array, WIDE * 8192)

/** One of thousands, so it is no more than its row in the table; what follows from its kind is worked out when asked for. */
export class Plant {
  private readonly row: number

  constructor(row: number) {
    this.row = row
  }
  get x() {
    return table.data[this.row]
  }
  /** height of the ground it stands on */
  get base() {
    return table.data[this.row + 1]
  }
  get z() {
    return table.data[this.row + 2]
  }
  get yaw() {
    return table.data[this.row + 3]
  }
  /** which of the grown shapes, and its sideways and upright size against that */
  get shape() {
    return table.data[this.row + 4]
  }
  get sx() {
    return table.data[this.row + 5]
  }
  get sy() {
    return table.data[this.row + 6]
  }
  /** a new one each time */
  get color() {
    return new THREE.Color().fromArray(table.data, this.row + 7)
  }
  /** number of its blossom's colour, or how many there are when it is not in flower */
  get bloom() {
    return table.data[this.row + 10]
  }
  private get kind() {
    return SPECIES[SHAPES[this.shape].name]
  }
  /** middle of its crown above the ground, and the crown's radii */
  get y() {
    return this.base + crownOf(this.kind).y * this.sy
  }
  get rx() {
    return crownOf(this.kind).rx * this.sx
  }
  get ry() {
    return crownOf(this.kind).ry * this.sy
  }
  /** share of the sky its crown hides from someone below it; bushes hide nothing */
  get cover() {
    const { form } = this.kind
    return form === 'tree' ? 0.9 : form === 'palm' ? 0.4 : 0
  }
  /** too small to be seen from afar, so there is no picture of it */
  get small() {
    return SHAPES[this.shape].name === 'tuft'
  }
}

const color = new THREE.Color()
const grey = new THREE.Color()

function plant(name: SpeciesName, x: number, z: number, scale: number, base = 0): Plant {
  const kind = SPECIES[name]
  const pick = (salt: number) => noise(x, z, salt)
  // Plants of one kind differ in habit as well as in size.
  const slim = 0.9 + pick(81) * 0.2
  color.set(kind.greens[Math.floor(pick(82) * kind.greens.length)])
  const light = 0.84 + pick(83) * 0.34
  grey.setScalar((color.r + color.g + color.b) / 3)
  color.lerp(grey, pick(84) * 0.16).multiplyScalar(light)
  // Of the trees that flower, one in four does so now, most of them yellow as those near the gate.
  const bloom = name === 'bougainvillea' ? Math.floor(pick(87) * 6) : pick(87) < 0.06 ? 6 : pick(87) < 0.25 ? 7 : 8
  const row = table.add(WIDE)
  table.data.set([x, base, z, pick(85) * Math.PI * 2, shapeOf(name, pick(86)), scale * slim, scale / Math.sqrt(slim), color.r, color.g, color.b, bloom], row)
  return new Plant(row)
}

/** Kinds in the shares given, picked by a number from 0 to 1. */
const mixed = (shares: [SpeciesName, number][], value: number): SpeciesName => {
  let left = value * shares.reduce((sum, [, share]) => sum + share, 0)
  return (shares.find(([, share]) => (left -= share) < 0) ?? shares[0])[0]
}
const GROWN: [SpeciesName, number][] = [['shade', 5], ['olive', 2.4], ['umbrella', 1.6], ['upright', 1.2]]
const COUNTRY: [SpeciesName, number][] = [['shade', 5], ['umbrella', 1.7], ['upright', 1.2], ['olive', 1.4], ['coconut', 1]]

function plantAll(campus: CampusData, buildings: Structure[]): Plant[] {
  const inPlanter = new Set(planters.map(([x, z]) => `${x},${z}`))
  /** Neighbours tend to be of one kind, as where they were planted together. */
  const kindAt = (shares: [SpeciesName, number][], x: number, z: number, size: number) =>
    mixed(shares, (noise(x, z, 91) * 0.45 + clump(x + 500, z - 300, size) * 0.9) % 1)
  const plants: Plant[] = []
  for (const { x, z, kind, scale } of siteDetails.trees) {
    if (kind === 'palm') {
      const name = clump(x - 200, z + 700, 90) > 0.58 ? 'royal' : 'coconut'
      plants.push(plant(name, x, z, scale * (name === 'royal' ? 1.5 : 0.95)))
    } else if (inPlanter.has(`${x},${z}`)) plants.push(plant('olive', x, z, scale * 1.28, 0.2))
    else plants.push(plant(kindAt(GROWN, x, z, 24), x, z, scale * 0.95))
  }
  for (const line of landmarks.lines) {
    if (line.kind === 'palm-median') medianPalms(line).forEach(([x, z]: Vec2, index) => plants.push(plant('royal', x, z, 0.92 + ((index * 7) % 5) * 0.045)))
  }
  for (const { x, z, scale } of campusTrees(campus, buildings)) plants.push(plant(kindAt(GROWN, x, z, 40), x, z, scale * 0.84))
  for (const { x, z, scale } of wildGrass(campus, buildings, plants.filter(({ base }) => base === 0))) plants.push(plant('tuft', x, z, scale))
  for (const { x, z, scale, base } of reeds(campus)) plants.push(plant('reed', x, z, scale, base))
  for (const { x, z, scale } of outsideTrees(campus.boundary)) plants.push(plant(kindAt(COUNTRY, x, z, 60), x, z, scale * 0.86, OUTSIDE_LEVEL_M))

  const bush = (x: number, z: number, scale: number, flowers: boolean, base = 0) => plants.push(plant(flowers ? 'bougainvillea' : 'shrub', x, z, scale, base))
  siteDetails.shrubs.forEach(({ x, z, scale }, index) => bush(x, z, scale, index % 3 === 0))
  for (const { x, z, scale, tint } of roadFurniture(campus, buildings).bushes) bush(x, z, scale, tint < 0.6)
  for (const { x, z, scale } of vergeBushes()) bush(x, z, scale, noise(x, z, 88) < 0.08)
  for (const { x, z, scale, base } of [...landmarks.structures.flatMap(channelBushes), ...landmarks.structures.flatMap(gateBushes)]) bush(x, z, scale, false, base)
  return plants
}

let known: Plant[] | undefined

/** The planting of the campus and its surroundings. */
export function plantsOf(campus: CampusData, buildings: Structure[]): Plant[] {
  if (!known) {
    known = plantAll(campus, buildings)
    table.data = table.cut()
  }
  return known
}
