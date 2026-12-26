// The made-up traffic on the mapped main road outside the campus.
import assert from 'node:assert/strict'
import test from 'node:test'
import './ts-resolve.mjs'

const { boxesAndLamps, carriageways, highway, HIGHWAY_Y, LAMP_EVERY_M, lengthOf, STOPS } = await import('../src/world/ground/highway.ts')
const { surroundings } = await import('../src/data/surroundings.ts')
const { pastMap } = await import('../src/world/ground/country.ts')

const lines = carriageways()
const primary = surroundings.roads.filter(({ kind }) => kind === 'primary')

function away([x, z], points) {
  let least = Infinity
  for (let i = 1; i < points.length; i += 1) {
    const [[ax, az], [bx, bz]] = [points[i - 1], points[i]]
    const [dx, dz] = [bx - ax, bz - az]
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)))
    least = Math.min(least, Math.hypot(x - ax - dx * t, z - az - dz * t))
  }
  return least
}

test('both carriageways follow the map, each one way', () => {
  assert.equal(lines.length, 2)
  for (const line of lines) {
    assert.equal(line.length, STOPS)
    const mapped = line.filter(([x, z]) => pastMap(x, z) < 0)
    assert.ok(mapped.length > 10)
    for (const point of mapped) assert.ok(Math.min(...primary.map(({ points }) => away(point, points))) < 1.2, `${point} is beside the road`)
  }
  // People keep left: whoever drives south has the oncoming traffic to the west.
  const middle = (line) => line.find(([, z]) => Math.abs(z) < 40) ?? line[STOPS / 2]
  const south = lines.find((line) => line[0][1] < line[STOPS - 1][1])
  const north = lines.find((line) => line[0][1] > line[STOPS - 1][1])
  assert.ok(south && north && middle(south)[0] > middle(north)[0])
})

for (const [name, apart, every] of [['computers', 118, LAMP_EVERY_M], ['phones', 340, LAMP_EVERY_M * 2]]) {
  test(`only cars, lorries and buses drive there, and none into another, on ${name}`, () => {
    const items = highway(lines, apart, every)
    assert.deepEqual([...new Set(items.map(({ kind }) => kind))].sort(), ['bus', 'car', 'lamp', 'lorry'])
    const lanes = new Map()
    for (const item of items) {
      if (item.kind === 'lamp') continue
      assert.ok(item.speed > 8 && item.speed < 23)
      const lane = `${item.course} ${item.aside}`
      lanes.set(lane, [...(lanes.get(lane) ?? []), item])
    }
    assert.equal(lanes.size, 4)
    for (const [lane, list] of lanes) {
      const whole = lengthOf(lines[list[0].course])
      assert.equal(new Set(list.map(({ speed }) => speed)).size, 1, `lane ${lane} drives at one speed`)
      const order = [...list].sort((a, b) => a.start - b.start)
      order.forEach((item, i) => {
        const next = order[(i + 1) % order.length]
        const gap = ((next.start - item.start + whole) % whole) - Math.max(item.lower[1], item.upper[1])
        assert.ok(gap > 8, `${gap} m between two on lane ${lane}`)
      })
    }
  })
}

test('lamps stand in rows between the carriageways, on neither of them', () => {
  const lamps = highway(lines, 118).filter(({ kind }) => kind === 'lamp')
  assert.ok(lamps.length > 30)
  for (const { course, start, aside } of lamps) {
    const line = lines[course]
    const each = lengthOf(line) / (STOPS - 1)
    const stop = Math.min(STOPS - 2, Math.floor(start / each))
    const [[ax, az], [bx, bz]] = [line[stop], line[stop + 1]]
    const long = Math.hypot(bx - ax, bz - az)
    const t = start / each - stop
    const [x, z] = [ax + (bx - ax) * t - ((bz - az) / long) * aside, az + (bz - az) * t + ((bx - ax) / long) * aside]
    assert.ok(Math.abs(z / LAMP_EVERY_M - Math.round(z / LAMP_EVERY_M)) < 0.02, `the ground is lit below z ${z}`)
    for (const other of lines) assert.ok(away([x, z], other) > 5, `a lamp on the road at ${x}, ${z}`)
  }
  assert.ok(HIGHWAY_Y < 0)
})

test('every side of a vehicle faces outwards, so that none is left out when it is drawn', () => {
  const { position, normal, part, index } = boxesAndLamps()
  const at = (list, i) => list.slice(i * 3, i * 3 + 3)
  // To the right, up and ahead, as they lie in the world for something that drives south.
  const placed = ([right, up, ahead]) => [-right, up, ahead]
  let faces = 0
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i], index[i + 1], index[i + 2]]
    if (part[a] === 2 || part[a] === 3) continue
    faces += 1
    const [p, q, r] = [a, b, c].map((corner) => placed(at(position, corner)))
    const [u, v] = [q.map((value, k) => value - p[k]), r.map((value, k) => value - p[k])]
    const out = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
    const told = placed(at(normal, a))
    assert.ok(out.reduce((sum, value, k) => sum + value * told[k], 0) > 0.9, `face ${i / 3}`)
  }
  assert.equal(faces, 22)
})
