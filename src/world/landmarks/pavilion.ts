/**
 * The white dome on columns, with square pergola frames either side, on a stepped platform whose
 * broad steps face the front. A plain plinth stands under the dome; nobody is portrayed.
 */
import type { LandmarkStructure } from '../../contracts'
import type { Finish } from '../materials/kinds'
import type { Mesher } from './mesher'

const STONE: Finish = { color: '#e3e0d7', surface: 'stone', wear: 0.35 }
const WHITE: Finish = { color: '#efede6', wear: 0.25 }
const BASE: Finish = { color: '#b9b5ab', surface: 'stone', wear: 0.3 }
const DOME: Finish = { color: '#f3f1ec', wear: 0.15 }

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
  const sides = detail ? 40 : 18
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
      mesher.cylinder(x, z, deck + 0.22, columnTop, 0.24, 0.2, detail ? 14 : 6, WHITE, false)
      // A plain round moulding under the beam.
      if (detail) mesher.lathe(x, z, [[0.2, columnTop - 0.24], [0.27, columnTop - 0.18], [0.27, columnTop - 0.1], [0.33, columnTop - 0.06], [0.33, columnTop]], 14, WHITE)
    }
    mesher.cylinder(0, centre, columnTop, domeFoot - 0.15, radius + 0.1, radius + 0.1, sides, WHITE, false)
    mesher.disc(0, columnTop, centre, radius + 0.1, sides, WHITE, false)
    mesher.cylinder(0, centre, domeFoot - 0.15, domeFoot, radius + 0.3, radius + 0.3, sides, STONE)
    mesher.disc(0, domeFoot - 0.15, centre, radius + 0.3, sides, STONE, false)
    const rise = item.heightM - 0.3 - domeFoot
    const rings = detail ? 10 : 6
    const curve = Array.from({ length: rings + 1 }, (_, ring) => (ring / rings) * (Math.PI / 2))
    mesher.lathe(
      0,
      centre,
      curve.map((angle) => [radius * 0.98 * Math.cos(angle), domeFoot + rise * Math.sin(angle)] as const),
      detail ? 40 : 18,
      DOME,
      true,
    )
    mesher.lathe(0, centre, [[0.3, item.heightM - 0.32], [0.14, item.heightM - 0.18], [0.04, item.heightM]], detail ? 12 : 6, BASE)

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
