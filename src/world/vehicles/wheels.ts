/** Wheels, each around its own axle: X runs along it, +X is the outer side of a wheel on the left. */
import { MADE, Shell, stuff } from './shell'

const RUBBER = stuff(MADE.tyre, '#1a1b1d', 0.92)
const BRAKE = stuff(MADE.metal, '#8d9194', 0.45, 0.6)
const INNER = stuff(MADE.inside, '#1b1c1d', 0.9, 0.4)

/** Rounded tyre from its left bead over the tread to its right bead. */
const tyre = (radius: number, rim: number, half: number, fine: boolean): [number, number][] =>
  fine
    ? [[rim, half * 0.72], [rim + (radius - rim) * 0.35, half], [radius - 0.02, half * 0.95], [radius - 0.003, half * 0.72], [radius, half * 0.3], [radius, -half * 0.3], [radius - 0.003, -half * 0.72], [radius - 0.02, -half * 0.95], [rim, -half * 0.8]]
    : [[rim, half * 0.8], [radius - 0.02, half], [radius, half * 0.5], [radius, -half * 0.5], [radius - 0.02, -half], [rim, -half * 0.8]]

/** Tyre of a car, bus or auto-rickshaw with a pressed or cast disc on its outer side; `dish` sets how deep that lies. The inner side is plain. */
export function disc(radius: number, rim: number, wide: number, made: number, color: string, dish: number, fine: boolean): Shell {
  const shell = new Shell()
  const segments = fine ? 26 : 12
  const half = wide / 2
  shell.smooth().turned(tyre(radius, rim, half, fine), RUBBER, segments)
  const deep = half * 0.72 - dish
  const profile: [number, number][] = fine
    ? [[0, half * 0.6 - dish * 0.2], [rim * 0.3, half * 0.62 - dish * 0.2], [rim * 0.55, deep], [rim * 0.9, deep], [rim, half * 0.76]]
    : [[0, deep], [rim * 0.9, deep], [rim, half * 0.8]]
  shell.smooth().turned(profile, stuff(made, color, 0.34, 1, [rim, 0]), segments)
  shell.flat().turned([[rim, -half * 0.8], [0, -half * 0.5]], INNER, fine ? 13 : 6)
  return shell
}

/** Thin wheel of a two-wheeler: tyre, rim and cast spokes one can see between. */
export function spoked(radius: number, rim: number, wide: number, color: string, fine: boolean): Shell {
  const shell = new Shell()
  const segments = fine ? 24 : 12
  const half = wide / 2
  const metal = stuff(MADE.solid, color, 0.42)
  shell.smooth().turned(tyre(radius, rim, half, fine), RUBBER, segments)
  // The rim, closed towards the hub.
  shell.smooth().turned([[rim, half * 0.72], [rim - 0.022, half * 0.55], [rim - 0.022, -half * 0.55], [rim, -half * 0.72]].reverse() as [number, number][], metal, segments)
  shell.smooth().turned([[0, half * 1.05], [0.045, half * 1.05], [0.05, half * 0.6], [0.05, -half * 0.6], [0.045, -half * 1.05], [0, -half * 1.05]], metal, fine ? 12 : 6)
  if (fine) shell.smooth().turned([[0.055, half * 1.02], [0.115, half * 1.02], [0.115, half * 0.9], [0.055, half * 0.9]], BRAKE, 16)
  const blades = fine ? 10 : 5
  for (let i = 0; i < blades; i += 1) {
    const angle = fine ? ((Math.floor(i / 2) + (i % 2 ? 0.17 : -0.17)) / 5) * Math.PI * 2 : (i / 5) * Math.PI * 2
    const [s, c] = [Math.sin(angle), Math.cos(angle)]
    const thick = fine ? 0.009 : 0.016
    const from = 0.04
    const to = rim - 0.015
    const corner = (r: number, off: number, x: number) => [x, r * s + off * c, r * c - off * s] as const
    const w = half * 0.34
    shell.flat()
    shell.face([corner(from, thick, w), corner(to, thick, w), corner(to, -thick, w), corner(from, -thick, w)], metal)
    shell.face([corner(from, -thick, -w), corner(to, -thick, -w), corner(to, thick, -w), corner(from, thick, -w)], metal)
    shell.face([corner(from, thick, w), corner(from, thick, -w), corner(to, thick, -w), corner(to, thick, w)], metal)
    shell.face([corner(to, -thick, w), corner(to, -thick, -w), corner(from, -thick, -w), corner(from, -thick, w)], metal)
  }
  return shell
}

/** Bicycle wheel: a thin tyre on a steel rim with wire spokes. */
export function wired(radius: number, fine: boolean): Shell {
  const shell = new Shell()
  const steel = stuff(MADE.metal, '#c3c8cb', 0.3)
  const segments = fine ? 28 : 14
  const ring = (r: number, thick: number, sides: number): [number, number][] =>
    Array.from({ length: sides + 1 }, (_, i) => {
      const angle = Math.PI / 2 - (i / sides) * Math.PI * 2
      return [r + thick * Math.cos(angle), thick * Math.sin(angle)]
    })
  shell.smooth().turned(ring(radius - 0.019, 0.019, fine ? 7 : 4), RUBBER, segments)
  if (fine) shell.smooth().turned(ring(radius - 0.043, 0.012, 4), steel, segments)
  shell.pipe([[0.045, 0, 0], [-0.045, 0, 0]], 0.02, steel, { sides: 6 })
  const wires = fine ? 24 : 9
  for (let i = 0; i < wires; i += 1) {
    const angle = (i / wires) * Math.PI * 2
    const side = i % 2 ? 0.03 : -0.03
    const lean = angle + (i % 4 < 2 ? 0.22 : -0.22)
    shell.pipe([[side, 0.018 * Math.sin(angle), 0.018 * Math.cos(angle)], [0, (radius - 0.045) * Math.sin(lean), (radius - 0.045) * Math.cos(lean)]], fine ? 0.0016 : 0.0022, steel, { sides: 3, caps: false })
  }
  return shell
}
