// The light of the five times of day, worked out without a browser: sun, sky, haze and lamps.
import assert from 'node:assert/strict'
import test from 'node:test'
import './ts-resolve.mjs'

const { lightOf, lightBetween, luma, skyLightOn, SKY_SIZE } = await import('../src/world/light/light.ts')
const { MOMENTS, TIMES } = await import('../src/world/light/moments.ts')
const { sunDirection } = await import('../src/world/light/solar.ts')

const degrees = (value) => (value * 180) / Math.PI
const elevation = ([, y]) => degrees(Math.asin(y))
/** The sky in a direction: degrees round from the sun, degrees above the horizon. */
const skyAt = (light, turn, up) => {
  const column = Math.round(Math.sin((turn * Math.PI) / 360) * (SKY_SIZE.width - 1))
  const row = Math.round(Math.sqrt(Math.sin((up * Math.PI) / 180)) * (SKY_SIZE.height - 1))
  const at = (row * SKY_SIZE.width + column) * 3
  return [...light.sky.subarray(at, at + 3)]
}

test('the sun rises in the east, stands high in the south and sets in the west', () => {
  for (const hour of [7, 9, 12, 15, 17]) {
    const way = sunDirection(hour)
    assert.ok(Math.abs(Math.hypot(...way) - 1) < 1e-6, `${hour} h is a direction`)
    assert.ok(way[2] > 0, `the winter sun of Chennai stays in the south at ${hour} h`)
  }
  assert.ok(sunDirection(7)[0] > 0.7)
  assert.ok(sunDirection(17)[0] < -0.7)
  assert.ok(Math.abs(sunDirection(12)[0]) < 0.02)
  assert.ok(Math.abs(elevation(sunDirection(12)) - (90 - 12.87 - 14.5)) < 0.1, 'noon early in February at 12.87 degrees north')
  assert.ok(sunDirection(18.4)[1] < 0, 'it has set by half past six')
})

test('the five times of day differ as they should', () => {
  assert.deepEqual(TIMES, ['day', 'noon', 'golden', 'dusk', 'night'])
  const height = Object.fromEntries(TIMES.map((name) => [name, elevation(lightOf(name).way)]))
  assert.ok(height.noon > height.day && height.day > height.golden && height.golden > height.dusk && height.dusk > 0)
  const bright = Object.fromEntries(TIMES.map((name) => [name, luma(lightOf(name).ground)]))
  assert.ok(bright.noon > bright.day && bright.day > bright.golden && bright.golden > bright.dusk && bright.dusk > bright.night * 3)
  // Sunlight turns from white to red as the sun sinks.
  const red = (name) => lightOf(name).sun[0] / lightOf(name).sun[2]
  assert.ok(red('noon') < red('day') && red('day') < red('golden') && red('golden') < red('dusk'))
  // Lamps and lit rooms belong to the evening.
  for (const name of ['day', 'noon', 'golden']) assert.equal(lightOf(name).lamps, 0, name)
  for (const name of ['dusk', 'night']) assert.ok(lightOf(name).lamps > 0 && lightOf(name).rooms[0] > 0, name)
  assert.equal(MOMENTS.night.hour, null, 'at night the moon gives the light')
})

test('the sky is blue overhead, pale at the horizon and brightest beside the sun', () => {
  for (const name of ['day', 'noon']) {
    const light = lightOf(name)
    const [r, , b] = skyAt(light, 120, 80)
    assert.ok(b > r * 1.6, `${name} overhead`)
    const low = skyAt(light, 120, 2)
    assert.ok(low[2] < low[0] * 1.25, `${name} horizon`)
    assert.ok(luma(low) > luma(skyAt(light, 120, 60)), `${name} is palest low down`)
  }
  const evening = lightOf('dusk')
  assert.ok(luma(skyAt(evening, 0, 4)) > 3 * luma(skyAt(evening, 170, 4)), 'glow where the sun goes down')
  for (const name of TIMES) for (const value of lightOf(name).sky) assert.ok(Number.isFinite(value) && value >= 0, name)
})

test('ground light is the sun and the sky together', () => {
  for (const name of ['day', 'noon', 'golden', 'dusk']) {
    const { sun, ground, way, ambient } = lightOf(name)
    const sky = skyLightOn(ambient, [0, 1, 0])
    for (let c = 0; c < 3; c += 1) assert.ok(Math.abs(sun[c] * way[1] + sky[c] - ground[c]) < 0.02 * ground[c] + 1e-4, `${name} ${c}`)
  }
  // Midday shade is clearly darker than the sun, dusk hardly has any.
  const shade = (name) => 1 - (luma(lightOf(name).sun) * lightOf(name).way[1]) / luma(lightOf(name).ground)
  assert.ok(shade('noon') < 0.4 && shade('dusk') > 0.8)
})

test('walls send light back on the side that the sun reaches', () => {
  const wall = (name, index) => luma(lightOf(name).walls.subarray(index * 3, index * 3 + 3))
  const [east, , west] = [0, 1, 2]
  // A wall that stands to the west shows its east face, which has the morning sun.
  assert.ok(wall('day', west) > 1.5 * wall('day', east))
  assert.ok(wall('golden', east) > 1.5 * wall('golden', west))
})

test('one time of day glides into the next without a jump', () => {
  for (const [from, to] of [['day', 'noon'], ['noon', 'dusk'], ['dusk', 'night'], ['night', 'day']]) {
    const [a, b] = [lightOf(from), lightOf(to)]
    assert.equal(lightBetween(a, b, 0), a)
    assert.equal(lightBetween(a, b, 1), b)
    let last = a
    for (let step = 1; step <= 40; step += 1) {
      const now = lightBetween(a, b, step / 40)
      assert.ok(now.way[1] > 0, `${from} to ${to}: the light always comes from above`)
      assert.ok([...now.sun, ...now.ground, ...now.walls].every((value) => Number.isFinite(value) && value >= 0))
      const largest = Math.max(luma(a.ground), luma(b.ground))
      assert.ok(Math.abs(luma(now.ground) - luma(last.ground)) < largest * 0.06, `${from} to ${to} at ${step}`)
      // Where the light changes from sun to moon it is out, so that shadows never swing round.
      const swing = Math.hypot(...now.way.map((value, axis) => value - last.way[axis]))
      if (swing > 0.3) assert.ok(luma(now.sun) < 0.02 * largest, `${from} to ${to}: shadows jump at ${step}`)
      last = now
    }
  }
})
