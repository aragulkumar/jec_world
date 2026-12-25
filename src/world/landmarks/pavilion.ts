/**
 * The white dome on columns, with square pergola frames either side, on a stepped platform whose
 * broad steps face the front. A plain plinth stands under the dome; nobody is portrayed.
 */
import type { LandmarkStructure } from '../../contracts'
import type { Mesher, Point } from './mesher'

const STONE = '#e3e0d7'
const WHITE = '#efede6'
const BASE = '#b9b5ab'

/** A flat ring-less disc, facing up or down. */
function disc(mesher: Mesher, z: number, y: number, radius: number, sides: number, up: boolean, color: string) {
  for (let side = 0; side < sides; side += 1) {
    const at = (step: number): Point => {
      const angle = (step / sides) * Math.PI * 2
      return [Math.cos(angle) * radius, y, z + Math.sin(angle) * radius]
    }
    mesher.faceTri([0, y, z], at(side), at(side + 1), [0, up ? 1 : -1, 0], color)
  }
}

export function buildPavilion(item: LandmarkStructure, mesher: Mesher, detail: boolean) {
  const deck = item.deckM ?? 1.5
  const radius = (item.domeM ?? item.widthM / 2) / 2
  const half = item.widthM / 2
  const end = item.depthM / 2
  const steps = 8
  const run = 4.2
  const landing = end - run
  // The dome sits a little behind the middle of the whole platform.
  const centre = -1.5
  const sides = detail ? 20 : 12
  const columnTop = deck + 3.2
  const domeFoot = columnTop + 0.85

  mesher.at(item.x, item.z, item.heading, () => {
    mesher.box(-half, half, 0, deck - 0.12, -end, landing, STONE)
    mesher.box(-half - 0.08, half + 0.08, deck - 0.12, deck, -end - 0.08, landing, WHITE)
    for (let step = 1; step <= steps; step += 1) {
      mesher.box(-half, half, ((step - 1) * deck) / steps, (step * deck) / steps, landing, end - ((step - 1) * run) / steps, step % 2 ? STONE : WHITE)
    }

    // Columns, the ring beam they carry, and the dome.
    for (let column = 0; column < 8; column += 1) {
      const angle = ((column + 0.5) / 8) * Math.PI * 2
      const [x, z] = [Math.cos(angle) * (radius - 0.45), centre + Math.sin(angle) * (radius - 0.45)]
      mesher.box(x - 0.33, x + 0.33, deck, deck + 0.22, z - 0.33, z + 0.33, BASE)
      mesher.cylinder(x, z, deck + 0.22, columnTop, 0.24, 0.2, 6, WHITE, false)
    }
    mesher.cylinder(0, centre, columnTop, domeFoot - 0.15, radius + 0.1, radius + 0.1, sides, WHITE, false)
    disc(mesher, centre, columnTop, radius + 0.1, sides, false, BASE)
    mesher.cylinder(0, centre, domeFoot - 0.15, domeFoot, radius + 0.3, radius + 0.3, sides, STONE, false)
    disc(mesher, centre, domeFoot - 0.15, radius + 0.3, sides, false, STONE)
    disc(mesher, centre, domeFoot, radius + 0.3, sides, true, STONE)
    const rise = item.heightM - 0.3 - domeFoot
    // Many segments and smooth normals, so that it reads as a round dome and not a faceted one.
    const rings = detail ? 10 : 6
    const curve = Array.from({ length: rings + 1 }, (_, ring) => (ring / rings) * (Math.PI / 2))
    mesher.dome([0, domeFoot, centre], radius * 0.98, rise, () =>
      mesher.lathe(
        0,
        centre,
        curve.map((angle) => [radius * 0.98 * Math.cos(angle), domeFoot + rise * Math.sin(angle)]),
        detail ? 32 : 18,
        '#f3f1ec',
      ),
    )
    mesher.lathe(0, centre, [[0.3, item.heightM - 0.32], [0.14, item.heightM - 0.18], [0.04, item.heightM]], 6, BASE)

    // A plain plinth.
    mesher.box(-0.65, 0.65, deck, deck + 1.1, centre - 0.65, centre + 0.65, BASE)
    mesher.box(-0.8, 0.8, deck + 1.1, deck + 1.25, centre - 0.8, centre + 0.8, STONE, true)

    // Square pergola frames either side of the dome.
    const posts = [centre - 5, centre, centre + 5]
    const inner = radius + 0.75
    const outer = half - 0.4
    for (const side of [-1, 1]) {
      for (const x of [side * inner, side * outer]) {
        for (const z of posts) mesher.box(x - 0.14, x + 0.14, deck, deck + 3, z - 0.14, z + 0.14, WHITE)
        mesher.box(x - 0.17, x + 0.17, deck + 3, deck + 3.32, posts[0] - 0.3, posts[2] + 0.3, WHITE, true)
      }
      for (const z of posts) {
        mesher.box(Math.min(side * inner, side * outer), Math.max(side * inner, side * outer), deck + 3.04, deck + 3.28, z - 0.14, z + 0.14, WHITE, true)
      }
    }
  })
}
