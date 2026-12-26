/**
 * Works out all light of a moment: sun, sky, haze and lamps, scaled as the finished picture needs
 * them. Plain numbers, so that it can be tested without a browser.
 */
import type { Lighting } from '../../contracts'
import { MOMENTS } from './moments'
import { skyHarmonics, skyOnGround, skyTable } from './scattering'
import { sunDirection, type Direction } from './solar'

type RGB = [number, number, number]

/** Texels of the sky picture: half the angle round from the sun, and the root of the sine of the elevation. */
export const SKY_SIZE = { width: 64, height: 32 }

export interface Light {
  /** local solar time; null when the moon gives the light */
  hour: number | null
  /** towards the sun, or the moon */
  way: Direction
  /** its light on a surface that faces it */
  sun: RGB
  /** the clear sky, SKY_SIZE texels of red, green and blue */
  sky: Float32Array
  /** nine harmonics of the light the sky sheds, folded with the cosine: ready to be summed by the shader */
  ambient: Float32Array
  /** light on open ground, from sun and sky together */
  ground: RGB
  /** light sent back by walls that stand to the east, south, west and north: twelve numbers */
  walls: Float32Array
  /** share of light lost to the haze in one metre */
  loss: RGB
  /** lift of the deepest shades, see moments.ts */
  opened: number
  /** share of the sky under cloud */
  clouds: number
  /** light that reaches the clouds from the sun, the sky and the ground: nine numbers */
  cloudLight: Float32Array
  stars: number
  lamps: number
  rooms: [share: number, light: number]
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const luma = (c: ArrayLike<number>) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
const rgb = (make: (c: number) => number): RGB => [make(0), make(1), make(2)]

/** Weights that turn harmonics of brightness into light on a surface. */
const COSINE = [0.886227, 1.023328, 1.023328, 1.023328, 0.858086, 0.858086, 0.247708, 0.858086, 0.429043]
/** Light on a surface that faces a direction, from the open sky. */
export function skyLightOn(ambient: ArrayLike<number>, [x, y, z]: Direction): RGB {
  const shape = [1, y, z, x, x * y, y * z, 3 * z * z - 1, x * z, x * x - y * y]
  return rgb((c) => Math.max(0, shape.reduce((sum, value, index) => sum + value * ambient[index * 3 + c], 0)))
}

/** Painted plaster with its windows and doors, as a share of the light that falls on it. */
const WALL_COLOR: RGB = [0.56, 0.53, 0.46]
/** Light of a lit room as it leaves a wall that is about a quarter openings. */
const WINDOWS = 0.75
const ROOM_COLOR: RGB = [1, 0.9, 0.74]
/** A wall that stands to the east shows its west face, and so on round. */
const WALL_FACES: Direction[] = [[-1, 0, 0], [0, 0, -1], [1, 0, 0], [0, 0, 1]]

/** What walls in the four directions send back: the sun where it reaches them, part of the sky, some light off the ground. */
function wallLight(way: Direction, sun: RGB, ambient: ArrayLike<number>, ground: RGB, rooms: [number, number]): Float32Array {
  // After dark lit rooms shine out through their windows and arches.
  const shining = rooms[0] * rooms[1] * WINDOWS
  return Float32Array.from(
    WALL_FACES.flatMap((face) => {
      const sky = skyLightOn(ambient, face)
      const facing = Math.max(0, way[0] * face[0] + way[1] * face[1] + way[2] * face[2])
      return rgb((c) => WALL_COLOR[c] * (sun[c] * facing * 0.65 + sky[c] * 0.7 + ground[c] * 0.12) + ROOM_COLOR[c] * shining)
    }),
  )
}

/**
 * Haze per metre along the ground, for one unit of optical depth overhead; blue goes first. Half of
 * what the sky has, as after rain: buildings stay crisp and only the far country fades.
 */
const HAZE_PER_M = [0.42 / 1200, 0.5 / 1200, 0.6 / 1200]
/** Clean air alone. */
const AIR_PER_M = [5.8e-6, 13.6e-6, 33.1e-6]
/** Sunlight on the clouds that is still shown in full. */
const CLOUD_BRIGHT = 6.5
/** The glow of the city: mostly yellowish street light, low in the haze. */
const CITY: RGB = [1, 0.8, 0.62]

function workOut(name: Lighting): Light {
  const moment = MOMENTS[name]
  const table = skyTable(moment.way[1], moment.haze, SKY_SIZE.width, SKY_SIZE.height)
  const level = luma(table.colors.subarray((SKY_SIZE.width * (SKY_SIZE.height >> 1)) * 3)) * moment.city
  if (level > 0) {
    for (let at = 0; at < table.colors.length; at += 3) {
      const up = (Math.floor(at / 3 / SKY_SIZE.width) / (SKY_SIZE.height - 1)) ** 2
      const low = 0.18 + 1.9 * Math.exp(-up * 5.5)
      for (let c = 0; c < 3; c += 1) table.colors[at + c] += CITY[c] * low * level
    }
  }
  const harmonics = skyHarmonics(table, moment.way)
  const fromSky = skyOnGround(harmonics)
  const onGround = rgb((c) => table.sun[c] * Math.max(0, moment.way[1]) + fromSky[c])
  const grey = luma(onGround)
  const { tint = [1, 1, 1], veil = 1 } = moment
  const scale = rgb((c) => ((moment.bright * Math.PI) / grey) * mix(1, grey / onGround[c], moment.adapted) * tint[c])
  const sun = rgb((c) => table.sun[c] * scale[c])
  const ambient = harmonics.map((value, index) => value * scale[index % 3] * COSINE[Math.floor(index / 3)])
  const ground = rgb((c) => onGround[c] * scale[c])
  // With a low sun the clouds get far more light than the ground; the eye does not see all of the difference.
  const bright = luma(rgb((c) => table.sunAloft[c] * scale[c]))
  const held = Math.min(1, (CLOUD_BRIGHT / bright) ** 0.75)
  const aloft = [
    ...rgb((c) => table.sunAloft[c] * scale[c] * held),
    // The first harmonic is the mean of the whole sky.
    ...rgb((c) => (ambient[c] / 1.5708) * 0.9 * Math.min(1, veil)),
    ...rgb((c) => (ground[c] * 0.12) / Math.PI + CITY[c] * level * 1.6 * scale[c]),
  ]
  return {
    hour: moment.hour,
    way: moment.way,
    sun,
    sky: table.colors.map((value, index) => value * scale[index % 3] * veil),
    ambient,
    ground,
    walls: wallLight(moment.way, sun, ambient, ground, moment.rooms),
    loss: rgb((c) => HAZE_PER_M[c] * moment.haze + AIR_PER_M[c]),
    opened: moment.opened ?? 0,
    clouds: moment.clouds,
    cloudLight: Float32Array.from(aloft),
    stars: moment.stars,
    lamps: moment.lamps,
    rooms: moment.rooms,
  }
}

const known = new Map<Lighting, Light>()

/** The light of a time of day. Worked out once, then kept. */
export function lightOf(name: Lighting): Light {
  let light = known.get(name)
  if (!light) known.set(name, (light = workOut(name)))
  return light
}

/** Hour at which the sun is well below the horizon; the moon takes over from there. */
const DARK_H = 18.4

/** The light `t` of the way from one time to another; the sun travels along its path between them. */
export function lightBetween(a: Light, b: Light, t: number): Light {
  if (t <= 0) return a
  if (t >= 1) return b
  // Between day and night the one light sets before the other rises, so shadows never jump.
  const crossing = (a.hour === null) !== (b.hour === null)
  const first = t < 0.5
  const near = first ? a : b
  const hour = crossing
    ? near.hour === null
      ? null
      : first
        ? mix(near.hour, DARK_H, t * 2)
        : mix(DARK_H, near.hour, t * 2 - 1)
    : a.hour === null || b.hour === null
      ? null
      : mix(a.hour, b.hour, t)
  const way: Direction = hour === null ? near.way : sunDirection(hour)
  const dim = crossing ? (1 - 2 * t) ** 2 : 1
  const blend = (x: ArrayLike<number>, y: ArrayLike<number>) => Float32Array.from(x as ArrayLike<number>, (value, index) => mix(value, y[index], t))
  const towards: Direction = [way[0], Math.max(way[1], 0.02), way[2]]
  const sun = rgb((c) => (crossing ? near.sun[c] : mix(a.sun[c], b.sun[c], t)) * dim)
  const ambient = blend(a.ambient, b.ambient)
  const ground = rgb((c) => mix(a.ground[c], b.ground[c], t))
  const rooms: [number, number] = [mix(a.rooms[0], b.rooms[0], t), mix(a.rooms[1], b.rooms[1], t)]
  return {
    hour,
    way: towards,
    sun,
    sky: blend(a.sky, b.sky),
    ambient,
    ground,
    walls: wallLight(towards, sun, ambient, ground, rooms),
    loss: rgb((c) => mix(a.loss[c], b.loss[c], t)),
    opened: mix(a.opened, b.opened, t),
    clouds: mix(a.clouds, b.clouds, t),
    // While the sun sets and the moon rises, clouds go dark and light up again as everything else does.
    cloudLight: Float32Array.from(a.cloudLight, (value, index) =>
      index < 3 && crossing ? near.cloudLight[index] * dim : mix(value, b.cloudLight[index], t)),
    stars: mix(a.stars, b.stars, t),
    lamps: mix(a.lamps, b.lamps, t),
    rooms,
  }
}
