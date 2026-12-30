/** Switching between looking, walking and driving, "Walk here", and the sound switch. Sound is checked by state only. */
import { expect, test, type Locator, type Page } from '@playwright/test'
import { badge, collectProblems, distance, openCampus, PHONE, reportDir, snapshot, withContext } from './helpers'
import { campus, inBuilding, inRing, type Point } from './geo'
import { driven, expectDriving, startDrive } from './drive'
import { enterWalk, walker } from './walk'
import { readFileSync } from 'node:fs'
import { patience } from './renderer'

const REPORT_DIR = reportDir('modes')
const records = JSON.parse(readFileSync(new URL('../../data/buildings.json', import.meta.url), 'utf8')).buildings as {
  number: number
  osm_id: string
}[]
const footprints = (number: number) =>
  campus.buildings.find((building) => building.id === records.find((record) => record.number === number)!.osm_id)!.polygons

/** True when walking straight ahead from here reaches the building within `reach` metres. */
function faces(position: number[], heading: number, number: number, reach = 30) {
  const polygons = footprints(number)
  for (let along = 0.5; along <= reach; along += 0.5) {
    const point: Point = [position[0] + Math.sin(heading) * along, position[1] - Math.cos(heading) * along]
    if (polygons.some(([outer]) => inRing(point, outer))) return true
  }
  return false
}

async function expectStartsFacing(page: Page, number: number) {
  await expect(page.locator('.app')).toHaveAttribute('data-mode', 'walk')
  await expect.poll(async () => (await snapshot(page)).walk !== null).toBe(true)
  const { position, heading, camera } = await walker(page)
  expect(inBuilding(position), `start inside a building at ${position}`).toBe(false)
  expect(faces(position, heading, number), `building ${number} ahead of ${position}`).toBe(true)
  // The follow camera is behind the student.
  const behind = (camera.position[0] - position[0]) * Math.sin(heading) - (camera.position[2] - position[1]) * Math.cos(heading)
  expect(behind).toBeLessThan(0)
}

test('Walk here starts in front of the chosen building, and leaving brings its details back', async ({ page }) => {
  test.setTimeout(patience(150_000))
  const problems = collectProblems(page)
  await openCampus(page)
  const orbit = await snapshot(page)
  for (const number of [8, 13, 2]) {
    // The search list reaches any building, wherever the camera was left.
    await page.getByTestId('open-directory').click()
    await page.locator(`[data-testid="directory-item"][data-building-number="${number}"]`).click()
    await expect(page.getByTestId('building-details')).toBeVisible()
    await page.getByTestId('mode-walk').click()
    await expectStartsFacing(page, number)
    await expect(page.getByTestId('building-details')).toHaveCount(0)
    await expect(page.getByTestId('walk-readout')).toBeVisible()
    await page.screenshot({ path: `${REPORT_DIR}/walk-here-${number}.jpg`, quality: 75 })
    await page.getByTestId('walk-exit').click()
    await expect(page.locator('.app')).toHaveAttribute('data-mode', 'orbit')
    await expect(page.getByTestId('building-details')).toBeVisible()
    await page.getByTestId('close-details').click()
  }
  await expect.poll(async () => (await snapshot(page)).camera.fov).toBe(orbit.camera.fov)
  expect(problems).toEqual([])
})

test('on a phone, Walk here in the building sheet starts in front of that building', async ({ browser }) => {
  await withContext(browser, PHONE, async (page) => {
    const problems = collectProblems(page)
    await openCampus(page)
    await badge(page, 8).tap()
    const walk = page.getByTestId('details-walk')
    await expect(walk).toBeVisible()
    await walk.tap()
    await expectStartsFacing(page, 8)
    await expect(page.getByTestId('building-details')).toHaveCount(0)
    await expect(page.getByTestId('joystick')).toBeVisible()
    await page.screenshot({ path: `${REPORT_DIR}/walk-here-phone.jpg`, quality: 75 })
    expect(problems).toEqual([])
  })
})

test('every way in and out of walking and driving leaves a clean view', async ({ page }) => {
  test.setTimeout(patience(150_000))
  const problems = collectProblems(page)
  await openCampus(page)
  const orbit = await snapshot(page)
  const app = page.locator('.app')

  const expectOrbit = async () => {
    await expect(app).toHaveAttribute('data-mode', 'orbit')
    await expect.poll(async () => (await snapshot(page)).mode).toBe('orbit')
    const now = await snapshot(page)
    expect([now.walk, now.drive]).toEqual([null, null])
    expect(now.camera.fov).toBe(orbit.camera.fov)
    for (const id of ['joystick', 'walk-exit', 'walk-drive', 'minimap', 'speed', 'get-out', 'get-in', 'drive-back']) {
      await expect(page.getByTestId(id), id).toHaveCount(0)
    }
    await expect(page.getByTestId('mode-walk')).toBeVisible()
    await expect(page.getByTestId('mode-drive')).toBeVisible()
  }
  const expectNoWayIn = async () => {
    await expect(page.getByTestId('mode-walk')).toHaveCount(0)
    await expect(page.getByTestId('mode-drive')).toHaveCount(0)
  }

  for (const leave of [
    () => page.getByTestId('walk-exit').click(),
    () => page.keyboard.press('Escape'),
    () => page.getByTestId('reset-view').click(),
  ]) {
    await enterWalk(page)
    await expectNoWayIn()
    await leave()
    await expectOrbit()
  }
  for (const leave of [
    () => page.getByTestId('drive-back').click(),
    () => page.keyboard.press('Escape'),
    () => page.getByTestId('reset-view').click(),
  ]) {
    await startDrive(page)
    await expectNoWayIn()
    await leave()
    await expectOrbit()
  }

  // Drive, get out, walk a little, get back in: the car is still there to take.
  await startDrive(page)
  await page.keyboard.press('e')
  await expect(app).toHaveAttribute('data-mode', 'walk')
  await expect(page.getByTestId('get-in')).toBeVisible()
  const beside = (await walker(page)).position
  await page.keyboard.down('s')
  await expect.poll(async () => distance((await walker(page)).position, beside), { timeout: patience(45_000) }).toBeGreaterThan(4)
  await page.keyboard.up('s')
  await expect(page.getByTestId('get-in'), 'too far to get in').toHaveCount(0)
  await page.keyboard.press('e')
  await expect(app).toHaveAttribute('data-mode', 'walk')
  await page.keyboard.down('w')
  await expect(page.getByTestId('get-in')).toBeVisible({ timeout: patience(45_000) })
  await page.keyboard.up('w')
  await page.getByTestId('get-in').click()
  await expectDriving(page, 'car')
  await page.getByTestId('drive-back').click()
  await expectOrbit()

  // Whoever walks need not go back to the overview for a vehicle.
  await enterWalk(page)
  const walked = (await walker(page)).position
  await page.getByTestId('walk-drive').click()
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('vehicle-bicycle')).toHaveCount(0)
  await expect(app, 'Escape closes the list only').toHaveAttribute('data-mode', 'walk')
  await page.getByTestId('walk-drive').click()
  await page.getByTestId('vehicle-bicycle').click()
  await expectDriving(page, 'bicycle')
  expect(distance((await driven(page)).position, walked), 'brought to the road nearby').toBeLessThan(60)
  await page.keyboard.press('Escape')
  await expectOrbit()
  expect(problems).toEqual([])
})

/** Counts the audio contexts the page opens and closes. Nothing is played or listened to. */
const trackAudio = (page: Page) =>
  page.addInitScript(() => {
    const made: AudioContext[] = []
    const Original = window.AudioContext
    window.AudioContext = class extends Original {
      constructor(options?: AudioContextOptions) {
        super(options)
        made.push(this)
      }
    }
    Object.assign(window, { __audio: () => made.map((context) => context.state) })
  })
const audio = (page: Page) => page.evaluate(() => (window as unknown as { __audio: () => string[] }).__audio())
const open = async (page: Page) => (await audio(page)).filter((state) => state !== 'closed').length

test('a button works right after a quick swipe', async ({ browser }) => {
  test.setTimeout(patience(120_000))
  await withContext(browser, { ...PHONE, reducedMotion: 'reduce' }, async (page) => {
    await openCampus(page)
    const cdp = await page.context().newCDPSession(page)
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', ...touchPoints: { x: number; y: number }[]) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
    const middle = async (one: Locator) => {
      const { x, y, width, height } = (await one.boundingBox())!
      return { x: x + width / 2, y: y + height / 2 }
    }
    const search = page.getByTestId('open-directory')
    const swipe = async (what: string, from: { x: number; y: number }) => {
      const button = await middle(search)
      await touch('touchStart', from)
      for (let step = 1; step <= 8; step += 1) await touch('touchMove', { ...from, x: from.x + (from.x < 195 ? 12 : -12) * step })
      await touch('touchEnd')
      await Promise.all([touch('touchStart', button), touch('touchEnd')])
      const list = page.getByTestId('building-directory')
      await expect.soft(list, `the tap after a swipe over ${what}`).toBeVisible()
      if (await list.isVisible()) await page.keyboard.press('Escape')
      await expect(list).toBeHidden()
    }
    const view = { x: 330, y: 300 }
    await swipe('the campus', view)
    await swipe('a name', await middle(page.locator('[data-testid="building-label"]:visible').first()))
    await enterWalk(page)
    await swipe('the view on foot', view)
    await swipe('the joystick', await middle(page.getByTestId('joystick')))
    await page.getByTestId('walk-exit').tap()
    await startDrive(page)
    await swipe('the view from the car', view)
    await swipe('the arrows', await middle(page.getByTestId('drive-left')))
  })
})

test('sound is off until turned on, lasts through modes and reloads, and closes when off', async ({ page }) => {
  test.setTimeout(patience(150_000))
  const problems = collectProblems(page)
  await trackAudio(page)
  await openCampus(page)
  const sound = page.getByTestId('toggle-sound')
  await expect(sound).toHaveAttribute('aria-pressed', 'false')
  await expect(sound).toHaveAttribute('title', 'Sound: off')
  await page.mouse.click(700, 300)
  await page.keyboard.press('Shift')
  expect(await audio(page), 'no audio before it is asked for').toEqual([])

  await sound.click()
  await expect(sound).toHaveAttribute('aria-pressed', 'true')
  await expect(sound).toHaveAttribute('title', 'Sound: on')
  await expect.poll(() => open(page)).toBe(1)

  await enterWalk(page)
  await page.getByTestId('walk-exit').click()
  await startDrive(page)
  await expect(sound).toHaveAttribute('aria-pressed', 'true')
  await page.getByTestId('drive-back').click()
  expect(await open(page), 'one context for the whole visit').toBe(1)
  expect((await audio(page)).length).toBe(1)

  await sound.click()
  await expect(sound).toHaveAttribute('aria-pressed', 'false')
  await expect.poll(() => open(page)).toBe(0)

  // Remembered across a reload; an "on" still waits for the first tap or key.
  await sound.click()
  await openCampus(page)
  await expect(sound).toHaveAttribute('aria-pressed', 'true')
  expect(await audio(page)).toEqual([])
  await page.keyboard.press('Shift')
  await expect.poll(() => open(page)).toBe(1)
  await sound.click()
  await openCampus(page)
  await expect(sound).toHaveAttribute('aria-pressed', 'false')
  await page.keyboard.press('Shift')
  expect(await audio(page)).toEqual([])
  expect(problems).toEqual([])
})
