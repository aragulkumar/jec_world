/**
 * Colours of the sky and the sun, worked out from how sunlight scatters in air, haze and ozone, with
 * light that scattered more than once added as in Hillaire's sky model (2020). Everything that has to
 * agree in the picture comes from here: the sky itself, the light it sheds, the colour of the sun and
 * the haze in front of far things.
 *
 * Distances in kilometres; colours are red, green and blue taken at 680, 550 and 440 nm.
 */
import type { Direction } from './solar'

type RGB = [number, number, number]

const EARTH = 6360
const TOP = 100
/** Scattering of clean air per km at sea level, and the height over which it thins out. */
const AIR: RGB = [5.802e-3, 13.558e-3, 33.1e-3]
const AIR_H = 8
/** Light swallowed by ozone, per km in the middle of its layer. */
const OZONE: RGB = [0.65e-3, 1.881e-3, 0.085e-3]
/** Haze lies low. It holds back blue a little more than red and swallows very little of what it catches. */
const HAZE_H = 1.2
const HAZE: RGB = [0.84, 1, 1.19]
const HAZE_WHITE = 0.95
/** Most of the light haze catches goes on forward, the rest to all sides. The narrow glare round the sun is drawn apart. */
const FORWARD = 0.7
const SIDEWAYS = 0.3
const GROUND: RGB = [0.2, 0.19, 0.16]

const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value))

/** Amount of air, haze and ozone above a height, along a line that rises with sine \`mu\`. */
const HEIGHTS = 32
const SLOPES = 96
let columns: Float32Array | null = null
const heightAt = (index: number) => TOP * (index / (HEIGHTS - 1)) ** 2
const slopeAt = (index: number) => {
  const t = (index / (SLOPES - 1)) * 2 - 1
  return Math.sign(t) * t * t
}

function buildColumns(): Float32Array {
  const table = new Float32Array(HEIGHTS * SLOPES * 3)
  const steps = 40
  for (let i = 0; i < HEIGHTS; i += 1) {
    const from = EARTH + heightAt(i)
    for (let j = 0; j < SLOPES; j += 1) {
      const mu = slopeAt(j)
      const at = (i * SLOPES + j) * 3
      const half = from * mu
      const toTop = -half + Math.sqrt(Math.max(0, half * half - from * from + (EARTH + TOP) ** 2))
      const under = half * half - from * from + EARTH * EARTH
      if (mu < 0 && under > 0) {
        // The earth is in the way.
        table.fill(1e4, at, at + 3)
        continue
      }
      let last = 0
      for (let step = 0; step < steps; step += 1) {
        // Short steps first: most of the air is near the ground.
        const next = toTop * ((step + 1) / steps) ** 2
        const t = (last + next) / 2
        const h = Math.max(0, Math.sqrt(from * from + t * t + 2 * from * t * mu) - EARTH)
        const length = next - last
        table[at] += Math.exp(-h / AIR_H) * length
        table[at + 1] += Math.exp(-h / HAZE_H) * length
        table[at + 2] += Math.max(0, 1 - Math.abs(h - 25) / 15) * length
        last = next
      }
    }
  }
  return table
}

/** Share of light that comes through all the air above, for every height and slope of the line. */
function throughAir(haze: number): Float32Array {
  columns ??= buildColumns()
  const table = new Float32Array(columns.length)
  for (let at = 0; at < table.length; at += 3) {
    for (let c = 0; c < 3; c += 1) {
      table[at + c] = Math.exp(-(AIR[c] * columns[at] + ((HAZE[c] * haze) / HAZE_H) * columns[at + 1] + OZONE[c] * columns[at + 2]))
    }
  }
  return table
}

/** What the last call of readAir found. One place for all calls keeps the loops free of garbage. */
const passed: RGB = [0, 0, 0]

function readAir(table: Float32Array, height: number, mu: number) {
  const x = Math.sqrt(clamp(height, 0, TOP) / TOP) * (HEIGHTS - 1)
  const y = ((Math.sign(mu) * Math.sqrt(Math.abs(mu)) + 1) / 2) * (SLOPES - 1)
  const i = Math.min(HEIGHTS - 2, Math.floor(x))
  const j = Math.min(SLOPES - 2, Math.floor(y))
  const [u, v] = [x - i, y - j]
  const a = (i * SLOPES + j) * 3
  const b = a + SLOPES * 3
  const [aa, ab, ba, bb] = [(1 - u) * (1 - v), (1 - u) * v, u * (1 - v), u * v]
  for (let c = 0; c < 3; c += 1) passed[c] = table[a + c] * aa + table[a + 3 + c] * ab + table[b + c] * ba + table[b + 3 + c] * bb
}

/** Light that a small volume at \`height\` gets from light that scattered before, per unit of sunlight. */
function manifold(height: number, sun: number, haze: number, air: Float32Array): RGB {
  const from = EARTH + height
  const [rings, spokes, steps] = [6, 6, 14]
  const second = [0, 0, 0]
  const again = [0, 0, 0]
  for (let ring = 0; ring < rings; ring += 1) {
    const mu = ((ring + 0.5) / rings) * 2 - 1
    const flat = Math.sqrt(1 - mu * mu)
    for (let spoke = 0; spoke < spokes; spoke += 1) {
      const turn = (Math.cos(((spoke + 0.5) / spokes) * Math.PI) * flat * Math.sqrt(Math.max(0, 1 - sun * sun)))
      const half = from * mu
      const under = half * half - from * from + EARTH * EARTH
      const hits = mu < 0 && under > 0
      const reach = hits ? -half - Math.sqrt(under) : -half + Math.sqrt(half * half - from * from + (EARTH + TOP) ** 2)
      const clear = [1, 1, 1]
      let last = 0
      for (let step = 0; step < steps; step += 1) {
        const next = reach * ((step + 1) / steps) ** 2
        const t = (last + next) / 2
        const length = next - last
        last = next
        const r = Math.sqrt(from * from + t * t + 2 * from * t * mu)
        const h = Math.max(0, r - EARTH)
        const sunHere = clamp((from * sun + t * (mu * sun + turn)) / r, -1, 1)
        readAir(air, h, sunHere)
        const thin = Math.exp(-h / AIR_H)
        const dust = (Math.exp(-h / HAZE_H) * haze) / HAZE_H
        const ozone = Math.max(0, 1 - Math.abs(h - 25) / 15)
        for (let c = 0; c < 3; c += 1) {
          const scatter = AIR[c] * thin + HAZE[c] * dust * HAZE_WHITE
          const lost = AIR[c] * thin + HAZE[c] * dust + OZONE[c] * ozone
          const kept = Math.exp(-lost * length)
          const share = lost > 0 ? (1 - kept) / lost : length
          second[c] += clear[c] * scatter * share * passed[c]
          again[c] += clear[c] * scatter * share
          clear[c] *= kept
        }
      }
      if (hits) {
        readAir(air, 0, sun)
        for (let c = 0; c < 3; c += 1) second[c] += clear[c] * passed[c] * Math.max(0, sun) * GROUND[c] * 4
      }
    }
  }
  const share = 1 / (rings * spokes)
  return [0, 1, 2].map((c) => (second[c] * share) / (4 * Math.PI) / Math.max(0.05, 1 - again[c] * share)) as RGB
}

export interface SkyTable {
  /** columns: half the angle round from the sun, 0 to 180 degrees; rows: root of the sine of the elevation */
  width: number
  height: number
  /** red, green, blue per texel, for sunlight of strength 1 above the air */
  colors: Float32Array
  /** sunlight that reaches the ground, facing the sun */
  sun: RGB
  /** the same among the clouds, above most of the haze */
  sunAloft: RGB
}

/** Kilometres above the ground at which clouds catch the light. */
const CLOUD_H = 1.7

/** Column and row of a table for a direction, given as the sine of half the angle from the sun and its sine of elevation. */
export const tableSpot = (halfTurn: number, up: number, { width, height }: { width: number; height: number }) =>
  [clamp(halfTurn) * (width - 1), Math.sqrt(clamp(up)) * (height - 1)] as const

/** The clear sky as seen from the ground, with the sun at the given sine of elevation. */
export function skyTable(sun: number, haze: number, width = 48, height = 32): SkyTable {
  const air = throughAir(haze)
  const levels = 10
  const many: RGB[] = []
  const levelHeight = (level: number) => 40 * (level / (levels - 1)) ** 2
  for (let level = 0; level < levels; level += 1) many.push(manifold(levelHeight(level), sun, haze, air))
  const colors = new Float32Array(width * height * 3)
  const flatSun = Math.sqrt(Math.max(0, 1 - sun * sun))
  const steps = 24
  for (let row = 0; row < height; row += 1) {
    const mu = (row / (height - 1)) ** 2
    const flat = Math.sqrt(Math.max(0, 1 - mu * mu))
    const half = EARTH * mu
    // From far along the horizon nothing new is seen through the haze.
    const reach = Math.min(400, -half + Math.sqrt(half * half - EARTH * EARTH + (EARTH + TOP) ** 2))
    // What a step holds back does not depend on the way round, so it is worked out once per row.
    const parts: { h: number; r: number; t: number; thin: number; dust: number; weight: number[]; many: RGB }[] = []
    const clear = [1, 1, 1]
    let last = 0
    for (let step = 0; step < steps; step += 1) {
      const next = reach * ((step + 1) / steps) ** 2
      const t = (last + next) / 2
      const length = next - last
      last = next
      const r = Math.sqrt(EARTH * EARTH + t * t + 2 * EARTH * t * mu)
      const h = r - EARTH
      const thin = Math.exp(-h / AIR_H)
      const dust = (Math.exp(-h / HAZE_H) * haze) / HAZE_H
      const ozone = Math.max(0, 1 - Math.abs(h - 25) / 15)
      const weight = [0, 1, 2].map((c) => {
        const lost = AIR[c] * thin + HAZE[c] * dust + OZONE[c] * ozone
        const kept = Math.exp(-lost * length)
        const seen = (clear[c] * (1 - kept)) / Math.max(1e-9, lost)
        clear[c] *= kept
        return seen
      })
      const level = clamp(Math.sqrt(Math.max(0, h) / 40)) * (levels - 1)
      const low = Math.min(levels - 2, Math.floor(level))
      parts.push({ h, r, t, thin, dust, weight, many: [0, 1, 2].map((c) => lerp(many[low][c], many[low + 1][c], level - low)) as RGB })
    }
    for (let column = 0; column < width; column += 1) {
      const halfTurn = column / (width - 1)
      const away = mu * sun + flat * flatSun * (1 - 2 * halfTurn * halfTurn)
      const airPhase = (3 / (16 * Math.PI)) * (1 + away * away)
      const g2 = FORWARD * FORWARD
      const hazePhase = ((1 - SIDEWAYS) * (1 - g2) * (1 + g2 - 2 * FORWARD * away) ** -1.5 + SIDEWAYS) / (4 * Math.PI)
      const at = (row * width + column) * 3
      for (const part of parts) {
        readAir(air, part.h, clamp((EARTH * sun + part.t * away) / part.r, -1, 1))
        for (let c = 0; c < 3; c += 1) {
          const clean = AIR[c] * part.thin
          const dust = HAZE[c] * part.dust * HAZE_WHITE
          colors[at + c] += part.weight[c] * (passed[c] * (clean * airPhase + dust * hazePhase) + part.many[c] * (clean + dust))
        }
      }
    }
  }
  readAir(air, CLOUD_H, sun)
  const sunAloft: RGB = [...passed]
  readAir(air, 0, sun)
  return { width, height, colors, sun: [...passed], sunAloft }
}

/** The nine numbers per colour that give the light any surface gets from the sky above (Ramamoorthi, 2001). */
export function skyHarmonics({ width, height, colors }: SkyTable, sun: Direction): Float32Array {
  const result = new Float32Array(27)
  const flat = Math.hypot(sun[0], sun[2]) || 1
  const [sx, sz] = [sun[0] / flat, sun[2] / flat]
  for (let row = 0; row < height - 1; row += 1) {
    const [low, high] = [(row / (height - 1)) ** 2, ((row + 1) / (height - 1)) ** 2]
    const y = (low + high) / 2
    const ring = Math.sqrt(1 - y * y)
    for (let column = 0; column < width - 1; column += 1) {
      const [from, to] = [2 * Math.asin(column / (width - 1)), 2 * Math.asin((column + 1) / (width - 1))]
      const turn = (from + to) / 2
      const solid = (high - low) * (to - from)
      const corner = (r: number, k: number) => (r * width + k) * 3
      for (const side of [1, -1]) {
        const [cos, sin] = [Math.cos(turn), Math.sin(turn) * side]
        const [x, z] = [ring * (sx * cos - sz * sin), ring * (sz * cos + sx * sin)]
        const basis = [
          0.282095,
          0.488603 * y,
          0.488603 * z,
          0.488603 * x,
          1.092548 * x * y,
          1.092548 * y * z,
          0.315392 * (3 * z * z - 1),
          1.092548 * x * z,
          0.546274 * (x * x - y * y),
        ]
        for (let c = 0; c < 3; c += 1) {
          const value =
            ((colors[corner(row, column) + c] + colors[corner(row, column + 1) + c] + colors[corner(row + 1, column) + c] + colors[corner(row + 1, column + 1) + c]) / 4) * solid
          for (let k = 0; k < 9; k += 1) result[k * 3 + c] += value * basis[k]
        }
      }
    }
  }
  return result
}

/** Light on a level surface under the open sky, without the sun. */
export function skyOnGround(harmonics: Float32Array): RGB {
  // Straight up: x and z are 0, y is 1.
  return [0, 1, 2].map((c) => 0.886227 * harmonics[c] + 1.023328 * harmonics[3 + c] - 0.247708 * harmonics[18 + c] - 0.429043 * harmonics[24 + c]) as RGB
}
