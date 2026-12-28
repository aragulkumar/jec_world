// The made ground of the campus: one list of pieces for what is drawn, for the height under feet and
// wheels, and for the edges that need a side and a bank of soil.
import assert from 'node:assert/strict'
import test from 'node:test'
import './ts-resolve.mjs'

const { BANK_M, groundLevel, onRoad } = await import('../src/world/ground/level.ts')
const { groundOf, TOP } = await import('../src/world/ground/pads.ts')
const { openEdges } = await import('../src/world/ground/outline.ts')
const { inRing, ringDistance } = await import('../src/data/plane.ts')
const { roadPieces } = await import('../src/world/ground/roads.ts')
const { bed } = await import('../src/world/ground/shore.ts')
const { Mesher } = await import('../src/world/landmarks/mesher.ts')
const { drawer } = await import('../src/world/drawer.ts')
const { siteDetails } = await import('../src/data/siteDetails.ts')
const { AREA_LAYER_Y, ROAD_WIDTH_M } = await import('../src/world/config.ts')
const { buildBuildingViews, campus, unnumberedStructures } = await import('../src/data/campus.ts')
const { surroundings } = await import('../src/data/surroundings.ts')
const { life } = await import('../src/data/life.ts')
const { forecourt, PAVED, roadStretches } = await import('../src/world/landmarks/replaced.ts')

const ground = groundOf(campus, [...buildBuildingViews(), ...unnumberedStructures])
const buildings = [...buildBuildingViews(), ...unnumberedStructures].flatMap(({ geometry }) => geometry.polygons.map(([ring]) => ring))

/** Pieces no farther apart in height than this count as one surface. */
const LEVEL_M = 0.0211
const middle = (ring) => ring.reduce(([sx, sz], [px, pz]) => [sx + px / ring.length, sz + pz / ring.length], [0, 0])
const between = ([ax, az], [bx, bz], t) => [ax + (bx - ax) * t, az + (bz - az) * t]
const name = ([x, z]) => `${x.toFixed(1)}, ${z.toFixed(1)}`
const area = (ring) => Math.abs(ring.reduce((sum, [x, z], i) => sum + x * ring[(i + 1) % ring.length][1] - ring[(i + 1) % ring.length][0] * z, 0)) / 2

test('roads, avenue and paving lie at their own heights, open ground at 0', () => {
  assert.equal(groundLevel(-400, -300), 0, 'nothing is drawn there')
  for (const ring of PAVED) if (inRing(...middle(ring), ring)) assert.ok(groundLevel(...middle(ring)) >= TOP.avenue)
  const before = forecourt(campus)
  assert.ok(before.gravel.length > 1 && before.concrete.length)
  for (const ring of [...before.gravel, ...before.concrete]) assert.ok(groundLevel(...middle(ring)) >= TOP.forecourt)
  let roads = 0
  for (const { surface, points } of roadStretches(campus)) {
    if (surface !== 'concrete') continue
    for (let i = 1; i < points.length; i += 1) {
      roads += 1
      // Round the plaza the road is part of the paving, which lies a little lower.
      assert.ok(groundLevel(...between(points[i - 1], points[i], 0.5)) >= TOP.apron, `road at ${name(points[i])}`)
    }
  }
  assert.ok(roads > 20, `${roads}`)
})

test('wide paving hides the roads that run into it, and all of it is one step up', () => {
  const heights = [TOP.apron, TOP.road, TOP.mouth, TOP.forecourt, TOP.avenue, TOP.drain]
  assert.deepEqual(heights, [...heights].sort((a, b) => a - b), 'in this order')
  let highest = 0
  for (let x = -300; x <= 330; x += 7) for (let z = -300; z <= 300; z += 7) highest = Math.max(highest, groundLevel(x, z))
  assert.ok(highest > 0.05 && highest < 0.16, `${highest}`)
})

test('no place is lower than a piece drawn there', () => {
  let checked = 0
  for (const { ring, y } of ground.pads) {
    const at = middle(ring)
    if (!inRing(...at, ring)) continue
    checked += 1
    assert.ok(groundLevel(...at) >= y - 1e-9, `${name(at)}: ${groundLevel(...at)} under ${y}`)
  }
  assert.ok(checked > 300, `${checked}`)
  for (const { kind, polygons } of campus.areas) for (const [ring] of polygons) if (kind === 'track') assert.ok(groundLevel(...middle(ring)) >= AREA_LAYER_Y.track)
})

test('no land lies under a pond, and none is missing beside it', () => {
  const ponds = siteDetails.wetlands.flatMap(({ polygons }) => polygons.map(([ring]) => ring))
  assert.ok(ponds.length > 0)
  const land = new Mesher({ laid: true }).opened(campus.boundary, ponds.map(bed), 0, { color: '#ffffff', surface: 'open' }).geometry()
  const [places, corners] = [land.getAttribute('position'), land.index]
  const triangles = Array.from({ length: corners.count / 3 }, (_, i) => [0, 1, 2].map((k) => corners.getX(i * 3 + k)).map((at) => [places.getX(at), places.getZ(at)]))
  const whole = area(campus.boundary) - ponds.reduce((sum, ring) => sum + area(bed(ring)), 0)
  assert.ok(Math.abs(triangles.reduce((sum, triangle) => sum + area(triangle), 0) - whole) < 1, 'each place once')
  let [under, beside] = [0, 0]
  for (let x = -480; x <= 480; x += 5.3) {
    for (let z = -480; z <= 480; z += 5.3) {
      if (!inRing(x, z, campus.boundary) || ringDistance(x, z, campus.boundary) < 0.1) continue
      const pond = ponds.find((ring) => inRing(x, z, ring))
      const deep = pond ? ringDistance(x, z, pond) : 0
      if (deep > 1 && deep < 2.5) continue
      const covered = triangles.some((triangle) => inRing(x, z, triangle))
      assert.equal(covered, deep < 2, name([x, z]))
      if (covered) beside += 1
      else under += 1
    }
  }
  assert.ok(under > 500 && beside > 5000, `${under}, ${beside}`)
})

test('for the processor level ground is cut into small pieces that cover the same place and still meet', () => {
  const look = { color: '#ffffff', surface: 'open' }
  // The campus, a long road, two triangles with two equal long sides, and a big piece of land around.
  const square = (half) => [[-half, -half], [half, -half], [half, half], [-half, half]]
  const shapes = [campus.boundary, [[-300, 0], [300, 4], [300, 12], [-300, 8]], [[0, 0], [200, 0], [100, 173.2]], [[0, 0], [150, 0], [75, 400]], square(2000)]
  const made = (ring) => {
    const geometry = new Mesher({ laid: true }).opened(ring, [], 0, look).geometry()
    const at = geometry.getAttribute('position')
    const corners = Array.from(geometry.index.array)
    return { corners, laid: geometry.getAttribute('laid'), points: Array.from({ length: at.count }, (_, i) => [at.getX(i), at.getZ(i)]) }
  }
  const size = ({ corners, points }) => {
    let sum = 0
    for (let i = 0; i < corners.length; i += 3) sum += area([corners[i], corners[i + 1], corners[i + 2]].map((corner) => points[corner]))
    return sum
  }
  for (const ring of shapes) {
    const whole = made(ring)
    drawer.isProcessor = true
    const cut = made(ring)
    drawer.isProcessor = false
    assert.ok(Math.abs(size(cut) / size(whole) - 1) < 1e-5, `area ${size(cut)} instead of ${size(whole)}`)
    assert.ok(cut.corners.length > whole.corners.length)
    assert.equal(cut.laid.count, cut.points.length)
    // Every side is either the edge of the whole or shared by two pieces: no gap opens beside a corner in its middle.
    const sides = new Map()
    for (let i = 0; i < cut.corners.length; i += 3) {
      for (const [a, b] of [[0, 1], [1, 2], [2, 0]].map((side) => side.map((k) => cut.points[cut.corners[i + k]]))) {
        const long = Math.hypot(a[0] - b[0], a[1] - b[1])
        const out = Math.hypot((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
        assert.ok(long <= 60 + 0.5 * Math.max(0, out - 480) + 1e-3, `${long} m long, ${out} m out`)
        const key = [name(a), name(b)].sort().join(' to ')
        sides.set(key, { count: (sides.get(key)?.count ?? 0) + 1, x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2 })
      }
    }
    for (const [side, { count, x, z }] of sides) {
      assert.ok(count <= 2, side)
      if (count === 1) assert.ok(ringDistance(x, z, ring) < 0.1, `a gap along ${side}`)
    }
  }
})

test('beside an open edge the ground is lower, and soil slopes away from it', () => {
  let banks = 0
  for (const { a, b, out, top, foot } of ground.edges) {
    const from = between(a, b, 0.5)
    const away = (by) => groundLevel(from[0] + out[0] * by, from[1] + out[1] * by)
    assert.ok(away(0.04) < top, `${name(from)}: ${away(0.04)} beside ${top}`)
    if (foot !== null || away(BANK_M * 2) > 0) continue
    banks += 1
    // Another piece may stand closer than the bank reaches; without one, the way down has no step up.
    const down = [0.05, 0.3, 0.6, 0.9, 1.1].map(away)
    if (down.every((y) => y < top * 0.73)) down.slice(1).forEach((y, i) => assert.ok(y <= down[i] + 1e-9, `${name(from)}: ${down}`))
  }
  assert.ok(banks > 100, `${banks}`)
})

test('wherever a piece ends above something lower, its side is drawn', () => {
  const covered = ([x, z]) =>
    ground.edges.some(({ a, b }) => {
      const [dx, dz] = [b[0] - a[0], b[1] - a[1]]
      const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)))
      return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) < 0.09
    })
  let open = 0
  for (const { ring, y } of ground.pads) {
    const turn = Math.sign(ring.reduce((sum, [x, z], i) => sum + x * ring[(i + 1) % ring.length][1] - ring[(i + 1) % ring.length][0] * z, 0))
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length]
      const long = Math.hypot(b[0] - a[0], b[1] - a[1])
      if (long < 0.3) return
      const out = [((b[1] - a[1]) / long) * turn, (-(b[0] - a[0]) / long) * turn]
      for (const t of [0.25, 0.5, 0.75]) {
        const at = between(a, b, t)
        const beside = [at[0] + out[0] * 0.05, at[1] + out[1] * 0.05]
        const inside = [at[0] - out[0] * 0.05, at[1] - out[1] * 0.05]
        // Under a higher piece or a building nobody sees it.
        if (groundLevel(...inside) > y + 1e-9 || groundLevel(...beside) > y - LEVEL_M || buildings.some((wall) => inRing(...beside, wall))) continue
        open += 1
        assert.ok(covered(at), `the rim at ${name(at)}, ${y} above ${groundLevel(...beside)}`)
      }
    })
  }
  assert.ok(open > 500, `${open}`)
})

test('traffic knows roads and sandy tracks from paving and open ground', () => {
  for (const { surface, points } of roadStretches(campus)) {
    if (surface === 'concrete' || surface === 'sand') for (let i = 1; i < points.length; i += 1) assert.ok(onRoad(...between(points[i - 1], points[i], 0.5)), `${surface} at ${name(points[i])}`)
  }
  for (const ring of PAVED) if (inRing(...middle(ring), ring)) assert.ok(onRoad(...middle(ring)))
  assert.ok(!onRoad(-400, -300), 'open ground')
  assert.ok(!onRoad(7, 15), 'the plaza')
})

test('every road of the map becomes sound pieces that join up', () => {
  const width = ROAD_WIDTH_M.service
  const inside = roadStretches(campus).flatMap(({ surface, points }) => (surface === 'concrete' || surface === 'sand' ? [{ surface, points }] : []))
  const outside = surroundings.roads.map(({ points }) => ({ surface: 'concrete', points }))
  for (const [where, lines] of [['inside', inside], ['outside', outside]]) {
    const pieces = roadPieces(lines, width)
    for (const { ring, laid } of pieces) {
      assert.ok(ring.every(([x, z]) => Number.isFinite(x) && Number.isFinite(z)), `${where}: ${ring}`)
      if (laid) assert.ok(laid.length === ring.length && laid.every(([along, across]) => Number.isFinite(along) && across > -width * 2 && across < width * 3), `${where}: ${laid}`)
    }
    // Along the middle of each road there is no gap.
    for (const { points } of lines) {
      for (let i = 1; i < points.length; i += 1) {
        for (const t of [0.05, 0.35, 0.65, 0.95]) {
          const at = between(points[i - 1], points[i], t)
          assert.ok(pieces.some(({ ring }) => area(ring) > 0 && inRing(at[0] + 0.011, at[1] + 0.007, ring)), `${where}: gap at ${name(at)}`)
        }
      }
    }
  }
})

test('three roads that meet have their corners rounded, a bend has none', () => {
  const cross = roadPieces([{ surface: 'concrete', points: [[-20, 0], [20, 0]] }, { surface: 'concrete', points: [[0, 0], [0, 20]] }].map((line) => line), 4)
  // The crossing has to be a point of both lines, as it is in the map.
  const joined = roadPieces([{ surface: 'concrete', points: [[-20, 0], [0, 0], [20, 0]] }, { surface: 'concrete', points: [[0, 0], [0, 20]] }], 4)
  assert.equal(cross.filter(({ laid }) => !laid).length, 0)
  assert.ok(joined.filter(({ laid }) => !laid).length >= 8, 'two corners in several pieces')
  assert.ok(joined.some(({ ring }) => inRing(2.6, 2.6, ring)), 'the corner is filled')
  assert.ok(!joined.some(({ ring }) => inRing(6, 6, ring)), 'and ends')
  assert.equal(roadPieces([{ surface: 'concrete', points: [[0, 0], [10, 0], [10, 10]] }], 4).filter(({ laid }) => !laid).length, 0)
})

test('pieces that touch hide the edge between them', () => {
  const square = (x, y) => ({ ring: [[x, 0], [x + 2, 0], [x + 2, 2], [x, 2]], y })
  assert.equal(openEdges([square(0, 0.1)]).length, 4)
  assert.equal(openEdges([square(0, 0.1), square(2, 0.1)]).length, 6)
  const step = openEdges([square(0, 0.1), square(2, 0.05)])
  assert.equal(step.length, 7, 'the higher one keeps its side')
  assert.equal(step.filter(({ foot }) => foot === 0.05).length, 1)
})

test('where cars and buses are parked the ground is worn bare', () => {
  const parked = life.parking.filter(({ kind }) => kind === 'car' || kind === 'bus')
  assert.ok(parked.length > 0)
  for (const { id, x, z } of parked) assert.ok(ground.sandy.some((ring) => inRing(x, z, ring)), id)
})
