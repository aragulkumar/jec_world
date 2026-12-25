/** Traffic and people as wired into the app. The simulations' own rules are tested in tests/traffic and tests/crowd. */
import { expect, test, type Page } from '@playwright/test'
import { collectProblems, distance, openCampus, reportDir, snapshot } from './helpers'
import { campus, inBuilding, inRing, type Point } from './geo'
import { expectDriving } from './drive'
import { frames, walker } from './walk'

const REPORT_DIR = reportDir('life')
/** Half lengths, metres: a vehicle standing in front of something keeps its nose off it. */
const HALF: Record<string, number> = { car: 2.05, motorbike: 1, rickshaw: 1.35, bicycle: 0.9, bus: 5 }

// A small window: the simulations advance at most 0.25 s a frame, so slow frames mean slow traffic.
test.use({ viewport: { width: 960, height: 600 } })

const life = async (page: Page) => (await snapshot(page)).life!

async function openLow(page: Page) {
  await openCampus(page)
  const detail = page.getByTestId('toggle-quality')
  if ((await detail.getAttribute('data-quality')) === 'high') await detail.click()
}

/** Starts walking or driving at a chosen place: both begin at the spot the camera looks at. */
async function beginAt(page: Page, mode: 'walk' | 'drive', [x, z]: Point) {
  await page.evaluate((pose) => window.__JEC_WORLD__!.view(pose), {
    position: [x, 120, z + 90] as [number, number, number],
    target: [x, 0, z] as [number, number, number],
  })
  await frames(page, 4)
  await page.getByTestId(`mode-${mode}`).click()
  if (mode === 'drive') await expectDriving(page, 'car')
  else await expect.poll(async () => (await snapshot(page)).walk !== null).toBe(true)
  await page.evaluate(() => window.__JEC_WORLD__!.view(null))
}

/** A place a little way ahead of a vehicle that is on the move. */
async function aheadOfTraffic(page: Page, tried: Set<string>, metres: number): Promise<{ id: string; point: Point }> {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const first = (await life(page)).traffic
    await frames(page, 4)
    const second = (await life(page)).traffic
    for (const [index, now] of second.entries()) {
      const dx = now.position[0] - first[index].position[0]
      const dz = now.position[1] - first[index].position[1]
      const moved = Math.hypot(dx, dz)
      if (tried.has(now.id) || moved < 0.5 || moved > 5) continue
      const point: Point = [now.position[0] + (dx / moved) * metres, now.position[1] + (dz / moved) * metres]
      if (!inRing(point, campus.boundary) || inBuilding(point)) continue
      tried.add(now.id)
      return { id: now.id, point }
    }
  }
  throw new Error('no vehicle is moving on open road')
}

/**
 * Watches the traffic until a vehicle stands close to `point`. Returns it, or null after `tries` samples.
 * `closest` is the smallest nose gap seen, negative once a vehicle is over the point.
 */
async function waitForStop(page: Page, point: () => Promise<Point>, tries = 60) {
  let previous = (await life(page)).traffic
  let closest = Infinity
  for (let i = 0; i < tries; i += 1) {
    await frames(page, 3)
    const now = (await life(page)).traffic
    const at = await point()
    for (const [index, vehicle] of now.entries()) {
      const gap = distance(vehicle.position, at) - HALF[vehicle.kind]
      const moved = distance(vehicle.position, previous[index].position)
      // Only vehicles close enough to matter, and not one that was just moved elsewhere.
      if (gap < 8 && moved < 5) closest = Math.min(closest, gap)
      if (gap < 3.5 && moved < 0.01) return { vehicle, closest }
    }
    previous = now
  }
  return { vehicle: null, closest }
}

test('traffic and people move, and stay out of buildings and on the campus', async ({ page }) => {
  test.setTimeout(240_000)
  const problems = collectProblems(page)
  await openLow(page)
  await page.getByTestId('mode-walk').click()
  await expect.poll(async () => (await snapshot(page)).walk !== null).toBe(true)
  const first = await life(page)
  expect(first.traffic.length).toBeGreaterThanOrEqual(8)
  expect(first.people.length).toBeGreaterThanOrEqual(50)
  const travelled = first.traffic.map(() => 0)
  const walked = first.people.map(() => 0)
  let previous = first
  for (let i = 0; i < 40; i += 1) {
    await frames(page, 6)
    const now = await life(page)
    for (const [index, { id, position }] of now.traffic.entries()) {
      expect(inBuilding(position), `${id} in a building at ${position}`).toBe(false)
      expect(inRing(position, campus.boundary), `${id} off the campus at ${position}`).toBe(true)
      const moved = distance(position, previous.traffic[index].position)
      if (moved < 10) travelled[index] += moved
    }
    now.people.forEach((position, index) => {
      expect(inBuilding(position), `person ${index} in a building at ${position}`).toBe(false)
      expect(inRing(position, campus.boundary), `person ${index} off the campus at ${position}`).toBe(true)
      walked[index] += distance(position, previous.people[index])
    })
    previous = now
  }
  await page.screenshot({ path: `${REPORT_DIR}/traffic.jpg`, quality: 80 })
  expect(travelled.filter((metres) => metres > 3).length, `metres: ${travelled.map(Math.round)}`).toBeGreaterThanOrEqual(7)
  expect(walked.filter((metres) => metres > 1).length).toBeGreaterThanOrEqual(20)
  expect(problems).toEqual([])
})

test('traffic stops for the player on foot', async ({ page }) => {
  test.setTimeout(300_000)
  const problems = collectProblems(page)
  await openLow(page)
  // Traffic only runs once someone walks or drives, or looks closely.
  await page.getByTestId('mode-walk').click()
  await expect.poll(async () => (await snapshot(page)).walk !== null).toBe(true)
  const tried = new Set<string>()
  let stopped = false
  for (let attempt = 0; attempt < 6 && !stopped; attempt += 1) {
    const { point } = await aheadOfTraffic(page, tried, 18)
    await page.getByTestId('walk-exit').click()
    await beginAt(page, 'walk', point)
    const { vehicle, closest } = await waitForStop(page, async () => (await walker(page)).position as Point)
    expect(closest, 'a vehicle drove over the player').toBeGreaterThan(-0.3)
    stopped = vehicle !== null
  }
  expect(stopped, 'no vehicle came up to the player and stopped').toBe(true)
  await page.screenshot({ path: `${REPORT_DIR}/stopped-for-walker.jpg`, quality: 80 })
  expect(problems).toEqual([])
})

test("traffic stops for the player's vehicle", async ({ page }) => {
  test.setTimeout(300_000)
  const problems = collectProblems(page)
  const tried = new Set<string>()
  let stopped = false
  for (let attempt = 0; attempt < 6 && !stopped; attempt += 1) {
    // Loaded afresh each time: a car once brought stays where it was left.
    await openLow(page)
    await page.getByTestId('mode-walk').click()
    await expect.poll(async () => (await snapshot(page)).walk !== null).toBe(true)
    const { point } = await aheadOfTraffic(page, tried, 22)
    await page.getByTestId('walk-exit').click()
    await beginAt(page, 'drive', point)
    const own = async () => (await snapshot(page)).drive!.position as Point
    const { vehicle, closest } = await waitForStop(page, own)
    // Centre to centre less the other's half length: under a metre would be two bodies in one place.
    expect(closest, "a vehicle drove into the player's car").toBeGreaterThan(0.8)
    stopped = vehicle !== null
  }
  expect(stopped, "no vehicle came up to the player's car and stopped").toBe(true)
  await page.screenshot({ path: `${REPORT_DIR}/stopped-for-car.jpg`, quality: 80 })
  expect(problems).toEqual([])
})

test.describe('reduced motion', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } })

  test('traffic and people stand still', async ({ page }) => {
    test.setTimeout(150_000)
    const problems = collectProblems(page)
    await openLow(page)
    await page.getByTestId('mode-walk').click()
    await expect.poll(async () => (await snapshot(page)).walk !== null).toBe(true)
    const first = await life(page)
    expect(first.traffic.length).toBeGreaterThan(0)
    // Walking renders while a key is held; the others must not move for all that.
    await page.keyboard.down('a')
    await frames(page, 20)
    await page.keyboard.up('a')
    const later = await life(page)
    expect(later.traffic).toEqual(first.traffic)
    expect(later.people).toEqual(first.people)
    expect(problems).toEqual([])
  })
})
