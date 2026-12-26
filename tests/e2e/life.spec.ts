/** Traffic and people as wired into the app. The simulations' own rules are tested in tests/traffic and tests/crowd. */
import { expect, test, type Page } from '@playwright/test'
import { collectProblems, distance, openCampus, reportDir, snapshot } from './helpers'
import { campus, inBuilding, inRing, type Point } from './geo'
import { bodyPoints, expectDriving } from './drive'
import { frames, walker } from './walk'

const REPORT_DIR = reportDir('life')
/** Length and width of what drives round by itself, and of the player's car. */
const SIZE: Record<string, [number, number]> = { car: [4.1, 1.75], bus: [10.5, 2.5] }
// A small window: the simulations advance at most 0.25 s a frame, so slow frames mean slow traffic.
test.use({ viewport: { width: 960, height: 600 } })

const life = async (page: Page) => (await snapshot(page)).life!

/** Resolves once traffic and people have moved for this long in their own time, however fast the machine draws. */
async function moving(page: Page, seconds: number) {
  const until = (await life(page)).seconds + seconds
  await page.waitForFunction((end) => window.__JEC_WORLD__!.snapshot().life!.seconds >= end, until)
}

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

/**
 * A place a little way ahead of a vehicle that is on the move. The buses go round one after another,
 * so ahead of a bus another is sure to follow; the one tried least is taken.
 */
async function aheadOfTraffic(page: Page, tried: string[], metres: number): Promise<Point> {
  const times = (id: string) => tried.filter((other) => other === id).length
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const first = (await life(page)).traffic
    await moving(page, 0.25)
    const found: { id: string; kind: string; point: Point }[] = []
    for (const [index, now] of (await life(page)).traffic.entries()) {
      const dx = now.position[0] - first[index].position[0]
      const dz = now.position[1] - first[index].position[1]
      const moved = Math.hypot(dx, dz)
      if (moved < 0.5 || moved > 5) continue
      // From the nose, not the middle, so that there is room to take up the place.
      const reach = SIZE[now.kind][0] / 2 + metres
      const point: Point = [now.position[0] + (dx / moved) * reach, now.position[1] + (dz / moved) * reach]
      if (!inRing(point, campus.boundary) || inBuilding(point)) continue
      found.push({ id: now.id, kind: now.kind, point })
    }
    found.sort((a, b) => times(a.id) - times(b.id) || Number(b.kind === 'bus') - Number(a.kind === 'bus'))
    if (found.length) {
      tried.push(found[0].id)
      return found[0].point
    }
  }
  throw new Error('no vehicle is moving on open road')
}

/** Metres from a point to a vehicle's outline, negative inside it, and how far ahead of its middle it is. */
function clearance([x, z]: Point, [vx, vz]: number[], [fx, fz]: Point, kind: string) {
  const [length, width] = SIZE[kind]
  const along = (x - vx) * fx + (z - vz) * fz
  const dx = Math.abs(along) - length / 2
  const dz = Math.abs((x - vx) * -fz + (z - vz) * fx) - width / 2
  return { gap: dx < 0 && dz < 0 ? Math.max(dx, dz) : Math.hypot(Math.max(dx, 0), Math.max(dz, 0)), along }
}

/**
 * Watches the traffic until a vehicle stands close in front of the player, whose body is `points()`.
 * `closest` is the smallest clearance seen, negative once a vehicle is over one of them.
 */
async function waitForStop(page: Page, points: () => Promise<Point[]>, seconds = 24) {
  let previous = (await life(page)).traffic
  /** which way each vehicle faces, known once it has been seen moving */
  const facing = new Map<string, Point>()
  let closest = Infinity
  const until = (await life(page)).seconds + seconds
  for (let time = 0; time < until; ) {
    await moving(page, 0.12)
    const { traffic: now, seconds: at } = await life(page)
    time = at
    const body = await points()
    for (const [index, vehicle] of now.entries()) {
      const dx = vehicle.position[0] - previous[index].position[0]
      const dz = vehicle.position[1] - previous[index].position[1]
      const moved = Math.hypot(dx, dz)
      // Moved elsewhere for being stuck: which way it faces is unknown again.
      if (moved >= 5) facing.delete(vehicle.id)
      else if (moved > 0.05) facing.set(vehicle.id, [dx / moved, dz / moved])
      const heading = facing.get(vehicle.id)
      if (!heading) continue
      const near = body.map((point) => clearance(point, vehicle.position, heading, vehicle.kind))
      const gap = Math.min(...near.map((item) => item.gap))
      closest = Math.min(closest, gap)
      if (gap < 3.5 && moved < 0.01 && near.some((item) => item.along > 0)) return { vehicle, closest }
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
  expect(first.traffic.map((vehicle) => vehicle.kind).sort()).toEqual(['bus', 'bus', 'bus', 'car'])
  expect(first.people.length).toBeGreaterThanOrEqual(50)
  const travelled = first.traffic.map(() => 0)
  const walked = first.people.map(() => 0)
  let previous = first
  for (let i = 0; i < 40; i += 1) {
    await moving(page, 0.15)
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
  expect(travelled.filter((metres) => metres > 3).length, `metres: ${travelled.map(Math.round)}`).toBeGreaterThanOrEqual(3)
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
  const tried: string[] = []
  let stopped = false
  for (let attempt = 0; attempt < 6 && !stopped; attempt += 1) {
    const point = await aheadOfTraffic(page, tried, 14)
    await page.getByTestId('walk-exit').click()
    await beginAt(page, 'walk', point)
    const { vehicle, closest } = await waitForStop(page, async () => [(await walker(page)).position as Point])
    expect(closest, 'a vehicle drove over the player').toBeGreaterThan(0.2)
    stopped = vehicle !== null
  }
  expect(stopped, 'no vehicle came up to the player and stopped').toBe(true)
  await page.screenshot({ path: `${REPORT_DIR}/stopped-for-walker.jpg`, quality: 80 })
  expect(problems).toEqual([])
})

test("traffic stops for the player's vehicle", async ({ page }) => {
  test.setTimeout(300_000)
  const problems = collectProblems(page)
  const tried: string[] = []
  let stopped = false
  for (let attempt = 0; attempt < 6 && !stopped; attempt += 1) {
    // Loaded afresh each time: a car once brought stays where it was left.
    await openLow(page)
    await page.getByTestId('mode-walk').click()
    await expect.poll(async () => (await snapshot(page)).walk !== null).toBe(true)
    const point = await aheadOfTraffic(page, tried, 18)
    await page.getByTestId('walk-exit').click()
    await beginAt(page, 'drive', point)
    const own = async () => bodyPoints((await snapshot(page)).drive!)
    const { vehicle, closest } = await waitForStop(page, own)
    expect(closest, "a vehicle drove into the player's car").toBeGreaterThan(0)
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
