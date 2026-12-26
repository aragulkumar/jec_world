// The made-up land beyond the edge of the map: towns, ponds and the roads that run on.
import assert from 'node:assert/strict'
import test from 'node:test'
import './ts-resolve.mjs'

const { COUNTRY_GLSL, countryHouses, ledOn, pastMap, pondAt, townAt } = await import('../src/world/ground/country.ts')
const { surroundings } = await import('../src/data/surroundings.ts')

const isWide = ({ kind }) => ['primary', 'primary_link', 'tertiary'].includes(kind)
const roads = surroundings.roads.map((road) => ({ ...road, led: ledOn(road.points, isWide(road)) }))
const rails = surroundings.railways.map((rail) => ({ ...rail, led: ledOn(rail.points, true) }))
const lines = [...roads, ...rails].map(({ led }) => ({ points: led }))
const { houses, blocks } = countryHouses(lines)

function toLine([x, z], points) {
  let least = Infinity
  for (let i = 1; i < points.length; i += 1) {
    const [[ax, az], [bx, bz]] = [points[i - 1], points[i]]
    const [dx, dz] = [bx - ax, bz - az]
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)))
    least = Math.min(least, Math.hypot(x - ax - dx * t, z - az - dz * t))
  }
  return least
}

const heading = ([ax, az], [bx, bz]) => Math.atan2(bz - az, bx - ax)

test('nothing is made up on the map itself, in a pond or on a road that runs on', () => {
  assert.ok(houses.length > 1500 && houses.length < 4000, `${houses.length} houses`)
  assert.ok(blocks.length > 100 && blocks.length < 400, `${blocks.length} blocks`)
  for (const { x, z } of [...houses, ...blocks]) {
    assert.ok(pastMap(x, z) > 10, `${x}, ${z}`)
    assert.equal(pondAt(x, z), 0, `in a pond at ${x}, ${z}`)
  }
  const added = [...roads, ...rails].filter(({ led, points }) => led.length > points.length)
  for (const { x, z } of houses) for (const { led } of added) assert.ok(toLine([x, z], led) > 7, `on a road at ${x}, ${z}`)
})

test('houses keep to their own lots and to the towns', () => {
  const near = new Map()
  for (const { x, z, yaw, wide, deep, high } of houses) {
    assert.ok([x, z, yaw].every(Number.isFinite) && wide > 6 && wide < 14 && deep > 8 && deep < 16 && high > 3 && high < 14)
    assert.ok(townAt(x, z) > 0)
    const cell = `${Math.floor(x / 20)},${Math.floor(z / 20)}`
    near.set(cell, [...(near.get(cell) ?? []), [x, z]])
  }
  for (const group of near.values()) group.forEach((a, i) => group.slice(i + 1).forEach((b) => assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) > 12, `${a} and ${b}`)))
})

test('a road of the map stays as it is and runs on straight from its end', () => {
  let longer = 0
  for (const { points, led, ...road } of [...roads, ...rails]) {
    const start = led.findIndex((point) => point === points[0])
    assert.deepEqual(led.slice(start, start + points.length), points)
    for (const [end, onward] of [[points, led.slice(start + points.length)], [[...points].reverse(), led.slice(0, start).reverse()]]) {
      if (!onward.length) continue
      longer += 1
      const last = end[end.length - 1]
      assert.ok(pastMap(...last) > -3, `${road.kind} ends within the map`)
      const from = [...end].reverse().find(([x, z]) => Math.hypot(last[0] - x, last[1] - z) > 20) ?? end[0]
      assert.ok(Math.cos(heading(from, last) - heading(last, onward[0])) > 0.99, `${road.kind} at ${last}`)
      for (const point of onward) assert.ok(pastMap(...point) > 0)
    }
  }
  assert.ok(longer > 20, `${longer}`)
})

test('main roads and railways that leave side by side bend alike', () => {
  const turns = [...roads.filter(isWide), ...rails].flatMap(({ points, led }) => {
    const onward = led.slice(led.indexOf(points[points.length - 1]))
    if (onward.length < 4 || onward[onward.length - 1][1] < 1500) return []
    return [onward.slice(2).map((point, i) => heading(onward[i + 1], point) - heading(onward[i], onward[i + 1]))]
  })
  assert.ok(turns.length >= 2, `${turns.length}`)
  for (const own of turns) own.forEach((turn, i) => assert.ok(Math.abs(turn - turns[0][i]) < 1e-9, `${own} and ${turns[0]}`))
})

test('the shader gets plain numbers', () => {
  assert.doesNotMatch(COUNTRY_GLSL, /NaN|undefined|\d\.\d+\.|\[object/)
  assert.doesNotMatch(COUNTRY_GLSL, /[^\w.]\d+(?=[,)])(?!\.)/, 'whole numbers need a point')
})
