import assert from 'node:assert/strict'
import { test } from 'node:test'
import { adaptWanted, Resolution } from '../src/sim/resolution.ts'

/** Plays `seconds` of movement on a device that needs `cost(ratio)` ms for a picture; returns the ratios it went through. */
function play(resolution, full, seconds, cost) {
  const seen = [resolution.ratio(full)]
  for (let time = 0; time < seconds * 1000; ) {
    const ms = cost(resolution.ratio(full), time)
    time += ms
    if (resolution.picture(ms, full)) seen.push(resolution.ratio(full))
  }
  return seen
}
/** A card that needs `perPixel` ms for a picture of ratio 1, on a screen of 60 Hz. */
const card = (perPixel) => (ratio) => Math.max(1000 / 60, perPixel * ratio * ratio)

test('a device that keeps up is left alone', () => {
  assert.deepEqual(play(new Resolution(), 1.75, 60, card(5)), [1.75])
})

test('a slow graphics card gets fewer pixels until it keeps up', () => {
  // 55 ms at full resolution, 35 at the first step, 23 at the second.
  const seen = play(new Resolution(), 1.75, 20, card(18))
  assert.deepEqual(seen, [1.75, 1.4, 1.14])
})

test('nothing is drawn with less than the smallest ratio', () => {
  assert.deepEqual(play(new Resolution(), 1, 60, card(90)), [1, 0.85])
  assert.deepEqual(play(new Resolution(), 1.25, 60, card(90)), [1.25, 1, 0.85])
})

test('where fewer pixels do not help, all of them come back, for good after a second try', () => {
  // A browser that saves power at 30 pictures a second, or a slow processor.
  assert.deepEqual(play(new Resolution(), 1.75, 600, () => 33), [1.75, 1.4, 1.75, 1.4, 1.75])
})

test('a slow spell just after a step down does not end it', () => {
  // Something else keeps the machine busy from the second to the fifth second.
  const seen = play(new Resolution(), 1.75, 60, (ratio, time) => card(18)(ratio) + (time > 2000 && time < 5000 ? 40 : 0))
  assert.equal(seen.at(-1), 1.14)
})

test('single pictures that are held up change nothing', () => {
  assert.deepEqual(play(new Resolution(), 1.75, 60, (_ratio, time) => (Math.floor(time / 700) !== Math.floor((time + 17) / 700) ? 180 : 17)), [1.75])
})

test('after a slow spell the full resolution returns, but it does not go up and down for ever', () => {
  const resolution = new Resolution()
  assert.equal(play(resolution, 1.75, 4, card(12)).at(-1), 1.4)
  assert.equal(play(resolution, 1.75, 30, card(4)).at(-1), 1.75)
  // 17 ms at the first step looks like room to spare, 27 at the full resolution is too slow.
  const seen = play(new Resolution(), 1.75, 600, card(8.8))
  assert.ok(seen.length <= 6, `${seen.length} changes`)
  assert.equal(seen.at(-1), 1.4)
})

test('test runs keep a fixed resolution unless they ask', () => {
  assert.equal(adaptWanted(''), true)
  assert.equal(adaptWanted('?debug'), false)
  assert.equal(adaptWanted('?debug&adapt'), true)
})
