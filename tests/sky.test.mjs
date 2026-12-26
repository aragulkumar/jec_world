// Clouds, wind and water, worked out without a browser. Weather is made up; what is tested is that it hangs together.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import './ts-resolve.mjs'

const { WIND } = await import('../src/world/wind.ts')
const { carried, DRIFT, LAYER, PANORAMA_M, SHADE_SPAN_M } = await import('../src/world/sky/weather.ts')
const { GRAVITY, GUSTS, SLOPES, trains } = await import('../src/world/ground/waves.ts')
const { lightOf, luma } = await import('../src/world/light/light.ts')
const { TIMES } = await import('../src/world/light/moments.ts')

const wind = [Math.sin(WIND), -Math.cos(WIND)]
const along = ([x, z]) => (x * wind[0] + z * wind[1]) / Math.hypot(x, z)
const degrees = (value) => (value * 180) / Math.PI

test('clouds drift evenly with the wind, a little to the right of it', () => {
  const start = [100, -200]
  assert.deepEqual(carried(0, start), [100, -200, 0])
  const [a, b, c] = [10, 20, 30].map((seconds) => carried(seconds, start))
  for (const axis of [0, 1, 2]) assert.ok(Math.abs(b[axis] - a[axis] - (c[axis] - b[axis])) < 1e-9)
  assert.ok(Math.hypot(...DRIFT) > 5 && Math.hypot(...DRIFT) < 20, 'a breeze at that height, no storm')
  const turned = degrees(Math.acos(along(DRIFT)))
  assert.ok(turned > 5 && turned < 45, `turned by ${turned.toFixed(0)} degrees`)
  assert.ok(wind[0] * DRIFT[1] - wind[1] * DRIFT[0] > 0, 'to the right, as north of the equator')
})

test('clouds hang above everything that stands, and their shade covers the whole campus', () => {
  assert.ok(LAYER.base > 500 && LAYER.base < PANORAMA_M && PANORAMA_M < LAYER.top)
  const { boundary } = JSON.parse(readFileSync(new URL('../data/generated/campus.json', import.meta.url), 'utf8'))
  const far = Math.max(...boundary.flat().map(Math.abs))
  // The picture of the shade fades out from 0.36 of its size on (light/lightShader.ts).
  assert.ok(far < SHADE_SPAN_M * 0.36)
})

test('clouds are lit by the sun of the hour', () => {
  const sun = (name) => lightOf(name).cloudLight.subarray(0, 3)
  const red = (name) => sun(name)[0] / sun(name)[2]
  assert.ok(red('noon') < red('golden') && red('golden') < red('dusk'), 'they turn golden, then red')
  for (const name of ['day', 'noon', 'golden', 'dusk']) assert.ok(luma(sun(name)) > luma(sun('night')) * 10, name)
  for (const name of TIMES) {
    const { cloudLight } = lightOf(name)
    assert.equal(cloudLight.length, 9)
    for (const value of cloudLight) assert.ok(Number.isFinite(value) && value >= 0, name)
    assert.ok(luma(sun(name)) > luma(cloudLight.subarray(3, 6)), `${name}: the sunny side is the bright one`)
  }
})

test('ripples run with the wind, each at the speed that belongs to its length', () => {
  for (const count of [7, 10]) {
    const all = trains(count)
    assert.equal(all.length, count)
    const speed = ({ k, pace }) => pace / Math.hypot(...k)
    for (const [index, train] of all.entries()) {
      assert.ok(along(train.k) > 0.5, 'none runs against the wind')
      assert.ok(Math.abs(train.pace ** 2 - GRAVITY * Math.hypot(...train.k)) < 1e-9)
      if (index) assert.ok(speed(train) < speed(all[index - 1]), 'short waves are slower')
      assert.ok(train.steep < 0.15, 'no breaking waves on a pond')
    }
    const slopes = all.reduce((sum, { steep }) => sum + steep ** 2 / 2, 0) * 1.32
    assert.ok(Math.abs(slopes - SLOPES) < 1e-9, 'the water is as rough on phones as on computers')
  }
  assert.ok(along(GUSTS.way) > 0.999 && Math.hypot(...GUSTS.way) < 5)
})
