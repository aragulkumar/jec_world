import { expect, test, type Page } from '@playwright/test'
import {
  DIRECTORY, HUD, LANDSCAPE, PHONE, badge, collectProblems, distance, frames, offscreen, openCampus, overlaps, reportDir, snapshot, waitForStill,
  withContext,
} from './helpers'
import {
  campus, distanceToBoundary, distanceToBuildings, inBuilding, inRing, loadBlockers, openWallRings, straightTarget, type Point,
} from './geo'
import { enterWalk, waitForRest, walker } from './walk'
import { patience } from './renderer'

const REPORT_DIR = reportDir(4)
const items = (page: Page) => page.getByTestId('directory-item')
const WALK_HUD = [...HUD, '.joystick', '.walk__buttons button', '.readout']

const resultNumbers = (page: Page) =>
  items(page).evaluateAll((list) => list.map((item) => item.getAttribute('data-building-number')))

test('search matches numbers and supplied names only, and works from the keyboard', async ({ page }) => {
  const problems = collectProblems(page)
  await openCampus(page)
  await page.keyboard.press('/')
  const input = page.getByTestId('search-input')
  await expect(input).toBeFocused()
  await expect(input).toHaveValue('')

  for (const [query, expected] of [
    ['cse', ['13']],
    ['CSE', ['13']],
    ['ai ds', ['3']],
    ['mech', ['2']],
    ['13', ['13']],
    ['building 20', ['20']],
    ['it', ['14']],
  ] as const) {
    await input.fill(query)
    expect(await resultNumbers(page), query).toEqual(expected)
  }
  for (const query of ['10', '11', '17', 'library', 'zzz', '!!']) {
    await input.fill(query)
    await expect(items(page), query).toHaveCount(0)
    await expect(page.getByTestId('search-empty')).toBeVisible()
  }
  await input.fill('1')
  for (const unused of ['10', '11', '17']) expect(await resultNumbers(page)).not.toContain(unused)
  await input.fill('')
  expect(await resultNumbers(page)).toEqual(DIRECTORY.map((record) => String(record.number)))

  await input.fill('blue')
  await page.screenshot({ path: `${REPORT_DIR}/search-results.png` })
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('building-details')).toContainText('Blue Building')
  await expect(badge(page, 8)).toHaveAttribute('aria-pressed', 'true')

  await input.focus()
  await page.keyboard.press('Escape')
  await expect(input).toHaveValue('')
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('building-directory')).toBeHidden()
  expect(problems).toEqual([])
})

test('walk mode moves with the keys, runs with Shift, and exit restores the orbit view', async ({ page }) => {
  test.setTimeout(patience(180_000))
  const problems = collectProblems(page)
  await openCampus(page)
  const orbit = await snapshot(page)
  expect(orbit.mode).toBe('orbit')
  expect(orbit.walk).toBeNull()

  await enterWalk(page)
  const start = await walker(page)
  // With nothing selected, walking starts on open ground at the spot the camera was looking at.
  expect(distance(start.position, [orbit.camera.target[0], orbit.camera.target[2]])).toBeLessThan(40)
  expectLegal([{ position: start.position, camera: start.camera.position }])
  expect((await snapshot(page)).mode).toBe('walk')
  await expect(page.getByTestId('mode-walk')).toHaveCount(0)
  await expect(page.getByTestId('reset-view')).toBeVisible()
  expect(start.camera.position[1]).toBeLessThan(12)
  await page.screenshot({ path: `${REPORT_DIR}/walk-desktop.png` })

  // Keys stay down until the walker has visibly moved, so slow frames cannot swallow a short press.
  const hold = async (keys: string[], metres: number) => {
    const before = await walker(page)
    for (const key of keys) await page.keyboard.down(key)
    await expect
      .poll(async () => distance((await walker(page)).position, before.position), { message: keys.join('+'), timeout: patience(20_000) })
      .toBeGreaterThan(metres)
    for (const key of [...keys].reverse()) await page.keyboard.up(key)
    const after = await waitForRest(page)
    return { before, after }
  }
  // Movement is measured in time held, so walk and run are compared over the same duration.
  const timed = async (keys: string[]) => {
    const before = await walker(page)
    for (const key of keys) await page.keyboard.down(key)
    await page.waitForTimeout(1500)
    for (const key of [...keys].reverse()) await page.keyboard.up(key)
    return distance((await waitForRest(page)).position, before.position)
  }

  const forward = await hold(['w'], 3)
  const heading = Math.atan2(forward.after.position[0] - forward.before.position[0], forward.before.position[1] - forward.after.position[1])
  expect(Math.cos(heading - start.heading)).toBeGreaterThan(0.9)

  const back = await hold(['ArrowDown'], 1)
  expect(distance(back.after.position, start.position)).toBeLessThan(distance(back.before.position, start.position))
  for (const key of ['a', 'd', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 's']) await hold([key], 0.3)
  // Released keys stop the walker.
  const rest = await waitForRest(page)
  await page.waitForTimeout(1000)
  expect(distance((await walker(page)).position, rest.position)).toBeLessThan(0.05)

  const walked = await timed(['w'])
  const ran = await timed(['Shift', 's'])
  expect(walked).toBeGreaterThan(0.5)
  expect(ran).toBeGreaterThan(walked * 1.4)

  // Drag to look turns the camera without moving the character.
  const beforeLook = await walker(page)
  await page.mouse.move(600, 500)
  await page.mouse.down()
  await page.mouse.move(850, 500, { steps: 8 })
  await page.mouse.up()
  await expect.poll(async () => distance((await walker(page)).camera.position, beforeLook.camera.position)).toBeGreaterThan(2)
  const afterLook = await waitForRest(page)
  expect(distance(afterLook.position, beforeLook.position)).toBeLessThan(0.05)

  await page.keyboard.press('Escape')
  await expect(page.locator('.app')).toHaveAttribute('data-mode', 'orbit')
  await waitForStill(page)
  const restored = await snapshot(page)
  expect(restored.mode).toBe('orbit')
  expect(restored.walk).toBeNull()
  expect(restored.camera.fov).toBe(38)
  expect(distance(restored.camera.position, orbit.camera.position)).toBeLessThan(1)
  expect(distance(restored.camera.target, orbit.camera.target)).toBeLessThan(0.5)
  await expect(badge(page, 2)).toBeVisible()
  // Orbit controls are live again.
  await page.mouse.move(600, 500)
  await page.mouse.down()
  await page.mouse.move(800, 540, { steps: 8 })
  await page.mouse.up()
  await waitForStill(page)
  expect(distance((await snapshot(page)).camera.position, orbit.camera.position)).toBeGreaterThan(50)
  expect(problems).toEqual([])
})

/** Turns to face a target, then runs at it for longer than it takes to arrive, sampling all the way. */
async function runAt(page: Page, rings: Parameters<typeof straightTarget>[0]) {
  // A passing vehicle or person must not be what stops the walker.
  await page.evaluate(() => window.__JEC_WORLD__!.quiet(true))
  const start = await walker(page)
  const target = straightTarget(rings, start.position, await loadBlockers())
  const turn = Math.atan2(Math.sin(target.yaw - start.heading), Math.cos(target.yaw - start.heading))
  const drag = turn / 0.0055 // the walk controller turns 0.0055 rad per dragged pixel
  await page.mouse.move(720 - drag / 2, 500)
  await page.mouse.down()
  await page.mouse.move(720 + drag / 2, 500, { steps: 10 })
  await page.mouse.up()

  const samples: { position: Point; camera: [number, number, number] }[] = []
  await page.keyboard.down('Shift')
  await page.keyboard.down('w')
  const origin = start.position
  let still = 0
  const deadline = Date.now() + patience(120_000)
  while (still < 6 && Date.now() < deadline) {
    await Promise.all([page.waitForTimeout(350), frames(page, 2)])
    const now = await walker(page)
    const previous = samples.at(-1)
    // Only count standing still once the walker has actually set off.
    const started = distance(now.position, origin) > 2
    still = started && previous && distance(now.position, previous.position) < 0.15 ? still + 1 : 0
    samples.push({ position: now.position, camera: now.camera.position })
  }
  await page.keyboard.up('w')
  await page.keyboard.up('Shift')
  return { samples, target }
}

function expectLegal(samples: { position: Point; camera: [number, number, number] }[]) {
  for (const { position, camera } of samples) {
    const where = JSON.stringify(position)
    expect(inBuilding(position), `walker inside a building at ${where}`).toBe(false)
    expect(inRing(position, campus.boundary), `walker left the campus at ${where}`).toBe(true)
    expect(distanceToBuildings(position), `walker clips a wall at ${where}`).toBeGreaterThan(0.4)
    expect(distanceToBoundary(position), `walker clips the boundary at ${where}`).toBeGreaterThan(0.4)
    // Below roof height the follow camera must not be inside a footprint.
    if (camera[1] < 9) expect(inBuilding([camera[0], camera[2]]), `camera inside a building at ${where}`).toBe(false)
  }
}

test('the walker cannot enter a building', async ({ page }) => {
  test.setTimeout(patience(240_000))
  const problems = collectProblems(page)
  await openCampus(page)
  await enterWalk(page)
  const { samples, target } = await runAt(page, openWallRings)
  expectLegal(samples)
  const end = samples.at(-1)!.position
  expect(distanceToBuildings(end), `did not reach the wall ${target.distance.toFixed(0)} m away`).toBeLessThan(1.5)
  await page.screenshot({ path: `${REPORT_DIR}/walk-collision.png` })
  expect(problems).toEqual([])
})

/** A spot a short way inside the boundary with a clear straight walk out to it. */
async function besideBoundary(): Promise<Point> {
  const blockers = await loadBlockers()
  for (const [index, a] of campus.boundary.entries()) {
    const b = campus.boundary[(index + 1) % campus.boundary.length]
    const length = Math.hypot(b[0] - a[0], b[1] - a[1])
    for (let along = 5; along < length - 5; along += 10) {
      for (const inward of [-18, 18]) {
        const start: Point = [
          a[0] + ((b[0] - a[0]) * along - (b[1] - a[1]) * inward) / length,
          a[1] + ((b[1] - a[1]) * along + (b[0] - a[0]) * inward) / length,
        ]
        if (!inRing(start, campus.boundary) || inBuilding(start) || distanceToBuildings(start) < 4) continue
        if (blockers.posts.some((post) => Math.hypot(start[0] - post.x, start[1] - post.z) < post.r + 2)) continue
        try {
          // This stretch of the wall only: searching all of it from every spot takes too long.
          if (straightTarget([[a, b]], start, blockers).distance < 30) return start
        } catch {
          // Nothing reaches the wall from here.
        }
      }
    }
  }
  throw new Error('no clear spot beside the boundary')
}

test('the walker cannot leave the campus boundary', async ({ page }) => {
  test.setTimeout(patience(240_000))
  const problems = collectProblems(page)
  await openCampus(page)
  // Walking starts where the camera looks, so look at a spot with nothing between it and the wall:
  // from the middle of the campus the landmarks are in the way.
  const [x, z] = await besideBoundary()
  await page.evaluate((pose) => window.__JEC_WORLD__!.view(pose), {
    position: [x, 120, z + 90] as [number, number, number],
    target: [x, 0, z] as [number, number, number],
  })
  await frames(page, 4)
  await enterWalk(page)
  await page.evaluate(() => window.__JEC_WORLD__!.view(null))
  await waitForRest(page)
  expect(distance((await walker(page)).position, [x, z]), 'started at the chosen spot').toBeLessThan(1)
  const { samples, target } = await runAt(page, [campus.boundary])
  expectLegal(samples)
  // The boundary may be met at an angle, so the walker can slide along it after arriving.
  const closest = Math.min(...samples.map((sample) => distanceToBoundary(sample.position)))
  expect(closest, `did not reach the boundary ${target.distance.toFixed(0)} m away`).toBeLessThan(1.5)
  await page.screenshot({ path: `${REPORT_DIR}/walk-boundary.png` })
  expect(problems).toEqual([])
})

test('walk mode shows the distance to a searched building and keeps Escape layered', async ({ page }) => {
  const problems = collectProblems(page)
  await openCampus(page)
  await enterWalk(page)
  const position = (await walker(page)).position

  await page.keyboard.press('/')
  await page.getByTestId('search-input').fill('cse')
  // Typing movement letters into the field must not walk.
  await page.getByTestId('search-input').pressSequentially('wasd', { delay: 250 })
  await frames(page, 10)
  await page.waitForTimeout(500)
  expect(distance((await walker(page)).position, position)).toBeLessThan(0.05)
  await page.getByTestId('search-input').fill('cse')
  await page.keyboard.press('Enter')

  const readout = page.getByTestId('walk-readout')
  await expect(readout).toBeVisible()
  await expect(readout).toContainText('CSE')
  const cse = campus.buildings.find((building) => building.id === 'way/1067904814')!
  const expected = Math.round(distance(position, cse.anchor))
  await expect(page.getByTestId('walk-distance')).toHaveText(new RegExp(`^${expected} m .+, straight line$`))
  expect.soft(await overlaps(page, [...HUD, '.walk__buttons button', '.readout']), 'desktop walk readout overlap').toEqual([])
  // CSE can be behind the walker, so turn until it is in view; the label must then show. Eight of these turns make a circle.
  let shown = await badge(page, 13).isVisible()
  for (let turn = 0; turn < 9 && !shown; turn += 1) {
    await page.mouse.move(600, 500)
    await page.mouse.down()
    await page.mouse.move(750, 500, { steps: 2 })
    await page.mouse.up()
    await frames(page, 4)
    shown = await badge(page, 13).isVisible()
  }
  expect(shown, 'selected label while walking').toBe(true)
  await expect(badge(page, 2)).toBeHidden()

  if (await page.getByTestId('building-directory').isVisible()) await page.getByTestId('close-directory').click()
  await page.screenshot({ path: `${REPORT_DIR}/building-beacon.png` })
  await page.getByTestId('walk-details').click()
  await expect(page.getByTestId('building-details')).toContainText('CSE')
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('building-details')).toBeHidden()
  await expect(readout).toBeVisible()
  await page.getByTestId('walk-clear').click()
  await expect(readout).toBeHidden()
  await page.keyboard.press('Escape')
  await expect(page.locator('.app')).toHaveAttribute('data-mode', 'orbit')
  expect(problems).toEqual([])
})

test('walking from a selected building starts in front of it; Whole campus leaves walk mode', async ({ page }) => {
  const problems = collectProblems(page)
  await openCampus(page)
  const home = await snapshot(page)
  await badge(page, 13).click()
  await waitForStill(page)
  await enterWalk(page)
  const start = await walker(page)
  const cse = campus.buildings.find((building) => building.id === 'way/1067904814')!
  expect(distance(start.position, cse.anchor)).toBeLessThan(60)
  expectLegal([{ position: start.position, camera: start.camera.position }])
  // Facing the building.
  const bearing = Math.atan2(cse.anchor[0] - start.position[0], start.position[1] - cse.anchor[1])
  expect(Math.cos(bearing - start.heading)).toBeGreaterThan(0.5)
  await page.screenshot({ path: `${REPORT_DIR}/walk-from-building.png` })

  await page.getByTestId('reset-view').click()
  await expect(page.locator('.app')).toHaveAttribute('data-mode', 'orbit')
  await expect(page.getByTestId('building-details')).toBeHidden()
  await waitForStill(page)
  expect(distance((await snapshot(page)).camera.position, home.camera.position)).toBeLessThan(1)
  expect(problems).toEqual([])
})

for (const [name, options, width] of [
  ['portrait', PHONE, 390],
  ['landscape', LANDSCAPE, 844],
] as const) {
  test(`phone ${name}: joystick moves while the other finger looks, and nothing overlaps`, async ({ browser }) => {
    await withContext(browser, options, async (page) => {
      const problems = collectProblems(page)
      await openCampus(page)
      await enterWalk(page)
      await expect(page.getByTestId('joystick')).toBeVisible()
      expect.soft(await offscreen(page, WALK_HUD), 'walk HUD offscreen').toEqual([])
      expect.soft(await overlaps(page, WALK_HUD), 'walk HUD overlap').toEqual([])
      await page.screenshot({ path: `${REPORT_DIR}/walk-mobile-${name}.png` })

      const cdp = await page.context().newCDPSession(page)
      const box = (await page.getByTestId('joystick').boundingBox())!
      const stick = { x: box.x + box.width / 2, y: box.y + box.height / 2, id: 1 }
      const view = { x: width * 0.7, y: page.viewportSize()!.height * 0.5, id: 2 }
      const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: (typeof stick)[]) =>
        cdp.send('Input.dispatchTouchEvent', { type, touchPoints })

      const before = await walker(page)
      await touch('touchStart', [stick])
      await touch('touchMove', [{ ...stick, y: stick.y - 44 }])
      const travelled = async () => distance((await walker(page)).position, before.position)
      await expect.poll(travelled, { timeout: patience(20_000) }).toBeGreaterThan(2)
      const straight = await walker(page)
      await touch('touchStart', [{ ...stick, y: stick.y - 44 }, view])
      for (let step = 1; step <= 8; step += 1) {
        await touch('touchMove', [{ ...stick, y: stick.y - 44 }, { ...view, x: view.x - step * 15 }])
      }
      // The look drag turned the walk direction while the stick stayed forward.
      await expect
        .poll(async () => Math.abs(Math.sin((await walker(page)).heading - straight.heading)), { timeout: patience(20_000) })
        .toBeGreaterThan(0.2)
      await touch('touchEnd', [])
      const after = await waitForRest(page)
      await page.waitForTimeout(1000)
      expect(distance((await walker(page)).position, after.position)).toBeLessThan(0.05)
      expect(await page.evaluate(() => [window.scrollX, window.scrollY, window.visualViewport?.scale])).toEqual([0, 0, 1])

      // Destination readout and its details keep clear of the controls.
      await page.getByTestId('open-directory').tap()
      await page.getByTestId('search-input').fill('cse')
      expect.soft(await offscreen(page, ['.panel']), 'walk search offscreen').toEqual([])
      expect.soft(await overlaps(page, ['.panel', '.attribution', '.hud__actions button']), 'walk search overlap').toEqual([])
      await items(page).first().tap()
      await expect(page.getByTestId('walk-readout')).toBeVisible()
      expect.soft(await offscreen(page, WALK_HUD), 'readout offscreen').toEqual([])
      expect.soft(await overlaps(page, WALK_HUD), 'readout overlap').toEqual([])
      await page.screenshot({ path: `${REPORT_DIR}/walk-mobile-${name}-readout.png` })
      await page.getByTestId('walk-details').tap()
      await expect(page.getByTestId('building-details')).toBeVisible()
      expect.soft(await offscreen(page, ['.panel']), 'walk details offscreen').toEqual([])
      const covered = ['.panel', '.attribution', '.hud__actions button', '.joystick', '.walk__buttons button']
      expect.soft(await overlaps(page, covered), 'walk details overlap').toEqual([])
      await page.screenshot({ path: `${REPORT_DIR}/walk-mobile-${name}-details.png` })
      await page.getByTestId('close-details').tap()

      await page.getByTestId('walk-exit').tap()
      await expect(page.locator('.app')).toHaveAttribute('data-mode', 'orbit')
      await expect(page.getByTestId('joystick')).toHaveCount(0)
      expect(problems).toEqual([])
    })
  })
}
