/** Plain seats, as they stand at the gate. */
import type { Finish } from '../materials/kinds'
import type { Mesher, Point } from './mesher'

/** A square wooden stool on four spread legs. */
export function stool(mesher: Mesher, x: number, z: number, floor: number, height: number, width: number, look: Finish) {
  const half = width / 2
  mesher.box(x - half, x + half, floor + height - 0.035, floor + height, z - half, z + half, look, true)
  const leg = (sx: number, sz: number, y: number): Point => {
    const reach = half * (0.8 + 0.28 * (1 - y / height))
    return [x + sx * reach, floor + y, z + sz * reach]
  }
  const corners = [[1, 1], [1, -1], [-1, -1], [-1, 1]]
  corners.forEach(([sx, sz], index) => {
    mesher.bar(leg(sx, sz, 0), leg(sx, sz, height - 0.03), 0.045, look)
    const [nx, nz] = corners[(index + 1) % 4]
    mesher.bar(leg(sx, sz, height * 0.28), leg(nx, nz, height * 0.28), 0.028, look)
  })
}

/** A stacking armchair of plastic, `way` radians from facing +z towards +x. */
export function chair(mesher: Mesher, x: number, z: number, floor: number, way: number, color: string) {
  const look: Finish = { color, surface: 'metal', wear: 0.3 }
  const at = (side: number, up: number, ahead: number): Point => [
    x + side * Math.cos(way) + ahead * Math.sin(way),
    floor + up,
    z - side * Math.sin(way) + ahead * Math.cos(way),
  ]
  const slab = (a: Point, b: Point, c: Point, d: Point, thick: number, out: Point) => {
    mesher.face(a, b, c, d, out, look, [1, 1, 1, 1])
    const under = [a, b, c, d].map(([px, py, pz]): Point => [px - out[0] * thick, py - out[1] * thick, pz - out[2] * thick])
    mesher.face(under[0], under[1], under[2], under[3], [-out[0], -out[1], -out[2]], look)
  }
  slab(at(-0.23, 0.4, 0.24), at(0.23, 0.4, 0.24), at(0.21, 0.39, -0.2), at(-0.21, 0.39, -0.2), 0.03, [0, 1, 0])
  // The back leans, in five slats under a rounded rail.
  const facing: Point = [Math.sin(way), 0, Math.cos(way)]
  for (let slat = 0; slat < 5; slat += 1) {
    const side = -0.2 + slat * 0.1
    slab(at(side - 0.034, 0.4, -0.2), at(side + 0.034, 0.4, -0.2), at(side * 1.08 + 0.034, 0.78, -0.31), at(side * 1.08 - 0.034, 0.78, -0.31), 0.014, facing)
  }
  mesher.bar(at(-0.25, 0.76, -0.31), at(-0.13, 0.83, -0.33), 0.05, look)
  mesher.bar(at(-0.13, 0.83, -0.33), at(0.13, 0.83, -0.33), 0.05, look)
  mesher.bar(at(0.13, 0.83, -0.33), at(0.25, 0.76, -0.31), 0.05, look)
  for (const side of [-1, 1]) {
    mesher.bar(at(side * 0.27, 0, 0.28), at(side * 0.25, 0.62, 0.2), 0.045, look)
    mesher.bar(at(side * 0.25, 0, -0.32), at(side * 0.25, 0.76, -0.31), 0.045, look)
    mesher.bar(at(side * 0.25, 0.62, 0.22), at(side * 0.255, 0.64, -0.3), 0.05, look)
  }
}
