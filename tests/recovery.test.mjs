import './ts-resolve.mjs'
import assert from 'node:assert/strict'
import test from 'node:test'

const { afterLoss, EARLY_MS, recentLosses, REMEMBERED_MS } = await import('../src/sim/recovery.ts')

const NOW = 1_800_000_000_000

/** Plays crashes one after the other: how long pictures had been shown before each, and what the page did. */
function play(quality, ...shown) {
  const steps = []
  let losses = []
  let now = NOW
  let detail = quality
  for (const ms of shown) {
    now += ms
    losses = recentLosses(losses, now)
    const step = afterLoss(losses.length, detail, ms)
    losses.push(now)
    steps.push(step)
    if (step === 'lighter') detail = 'low'
    if (step === 'stop') break
  }
  return steps
}

test('high detail that crashes at once comes back lighter, and the next crash is the last', () => {
  assert.deepEqual(play('high', 0, 5_000, 5_000), ['lighter', 'stop'])
  assert.deepEqual(play('high', EARLY_MS - 1, 5_000), ['lighter', 'stop'])
})

test('a crash after a while, or in low detail, starts the same again', () => {
  assert.deepEqual(play('high', EARLY_MS), ['again'])
  assert.deepEqual(play('low', 0, 1_000), ['again', 'stop'])
})

test('no two crashes within ten minutes are both answered with a new start', () => {
  for (const gap of [0, 1_000, EARLY_MS, REMEMBERED_MS - 1]) {
    for (const quality of ['high', 'low']) assert.equal(play(quality, 70_000, gap).at(-1), 'stop', `${quality}, ${gap} ms`)
  }
  // Whoever has a crash now and then gets the scene back every time.
  assert.deepEqual(play('high', 70_000, REMEMBERED_MS, REMEMBERED_MS), ['again', 'again', 'again'])
})

test('only times of the last ten minutes are read from storage', () => {
  assert.deepEqual(recentLosses([NOW - REMEMBERED_MS, NOW - REMEMBERED_MS + 1, NOW], NOW), [NOW - REMEMBERED_MS + 1, NOW])
  // A clock that was set back, and whatever else may stand there.
  assert.deepEqual(recentLosses([NOW + 1, '5', null, Number.NaN], NOW), [])
  for (const odd of [null, undefined, 7, 'x', { 0: NOW }]) assert.deepEqual(recentLosses(odd, NOW), [])
})
