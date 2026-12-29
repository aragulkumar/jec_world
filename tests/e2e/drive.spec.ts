import { expect, test, type Page } from '@playwright/test'
import { badge, collectProblems, DESKTOP, distance, openCampus, PHONE, reportDir, snapshot, withContext } from './helpers'
import { campus, distanceToBoundary, distanceToBuilding, inBuilding, inRing, type Point } from './geo'
import { bodyPoints, driven, expectDriving, fresh, offset, speed, standstill, startDrive, turned, type Pose } from './drive'
import { waitForRest } from './walk'
import { patience } from './renderer'

const REPORT_DIR = reportDir('drive')
const KINDS = ['car', 'bicycle', 'motorbike', 'rickshaw', 'bus'] as const

// With reduced motion the traffic and the crowd stand still, so these tests measure only the player's
// vehicle. Parked vehicles are still there. Moving traffic and people have their own tests.
test.use({ contextOptions: { reducedMotion: 'reduce' } })

const faster = (page: Page, kmh: number) => expect.poll(() => speed(page), { timeout: patience(45_000), intervals: [100] }).toBeGreaterThan(kmh)
const reversing = (page: Page, kmh: number) => expect.poll(() => speed(page), { timeout: patience(45_000), intervals: [100] }).toBeLessThan(-kmh)

/** Samples a vehicle that should be standing, and fails if it creeps or starts to reverse. */
async function staysStopped(page: Page) {
  const first = await standstill(page)
  for (let i = 0; i < 4; i += 1) {
    await page.waitForTimeout(400)
    const now = await fresh(page)
    expect(Math.abs(now.speedKmh), 'speed while held').toBeLessThan(0.2)
    expect(distance(now.position, first.position), 'creep while held').toBeLessThan(0.1)
  }
}

test('the keys drive and steer, and the brake held on stops the car, then reverses', async ({ page }) => {
  test.setTimeout(patience(150_000))
  const problems = collectProblems(page)
  await openCampus(page)
  await startDrive(page)
  const start = await driven(page)
  expect(start).toMatchObject({ vehicleId: 'own-car', kind: 'car', horn: false })
  expect(Math.abs(start.speedKmh)).toBeLessThan(0.1)
  await expect(page.getByTestId('speed')).toHaveText(/^0\s*km\/h$/)
  await expect(page.getByTestId('drive-hints')).toBeVisible()
  await expect(page.getByTestId('drive-touch')).toHaveCount(0)
  await expect(page.getByTestId('start-tip')).toHaveText(/Hold\s*W\s*or\s*↑\s*to drive/)

  await page.keyboard.down('w')
  await faster(page, 20)
  await expect(page.getByTestId('start-tip'), 'told once').toHaveCount(0)
  await page.screenshot({ path: `${REPORT_DIR}/driving-desktop.jpg`, quality: 80 })
  await page.keyboard.up('w')
  const rolling = await fresh(page)
  const travel = offset(start, rolling)
  expect(travel.ahead).toBeGreaterThan(3)
  expect(Math.abs(travel.right), 'straight without steering').toBeLessThan(0.5)
  // Off the pedals the car coasts: it must not gain speed.
  await page.waitForTimeout(1500)
  const coasting = await fresh(page)
  expect(coasting.speedKmh).toBeLessThan(rolling.speedKmh)
  expect(coasting.speedKmh).toBeGreaterThan(0)

  // No second press: neither for reversing nor for going on from it.
  await expect(page.getByTestId('speed')).not.toContainText('reverse')
  await page.keyboard.down('s')
  await reversing(page, 4)
  await expect(page.getByTestId('speed')).toContainText('reverse')
  await page.keyboard.up('s')
  await page.keyboard.down('ArrowUp')
  await faster(page, 8)
  const straight = await fresh(page)
  await page.keyboard.down('d')
  await expect.poll(async () => turned(straight.heading, (await driven(page)).heading), { timeout: patience(45_000) }).toBeGreaterThan(0.2)
  await page.keyboard.up('d')
  const right = await fresh(page)
  await page.keyboard.down('a')
  await expect.poll(async () => turned(right.heading, (await driven(page)).heading), { timeout: patience(45_000) }).toBeLessThan(-0.2)
  await page.keyboard.up('a')
  await page.keyboard.up('ArrowUp')

  await page.keyboard.down('Space')
  await staysStopped(page)
  await page.keyboard.up('Space')

  await page.keyboard.down('g')
  await expect.poll(async () => (await driven(page)).horn).toBe(true)
  await page.keyboard.up('g')
  await expect.poll(async () => (await driven(page)).horn).toBe(false)
  expect(problems).toEqual([])
})

// Backing with full lock from the spawn by building 2 meets that building; straight back from the one by
// building 20 meets the compound wall. Holding the steering key first makes the path the same every time.
for (const wall of [
  { what: 'a building', select: 2, steer: 'a', gap: (point: Point) => distanceToBuilding(point, 2), rescue: (page: Page) => page.getByTestId('back-to-road').click() },
  { what: 'the compound wall', select: 20, steer: null, gap: distanceToBoundary, rescue: (page: Page) => page.keyboard.press('r') },
]) {
  test(`${wall.what} stops the car, and there is a way back to the road`, async ({ page }) => {
    test.setTimeout(patience(150_000))
    const problems = collectProblems(page)
    await openCampus(page)
    await badge(page, wall.select).click()
    await startDrive(page)
    const start = await driven(page)
    const path: Pose[] = [start]
    if (wall.steer) {
      await page.keyboard.down(wall.steer)
      await page.waitForTimeout(1000)
    }
    await page.keyboard.down('s')
    await expect
      .poll(
        async () => {
          const now = await driven(page)
          path.push(now)
          return distance(now.position, start.position) > 1 && Math.abs(now.speedKmh) < 0.5
        },
        { timeout: patience(90_000), intervals: [200] },
      )
      .toBe(true)
    // The pedal is still down: it must stay at the wall, not go through.
    await page.waitForTimeout(2000)
    const end = await fresh(page)
    path.push(end)
    await expect(page.getByTestId('back-to-road')).toBeVisible({ timeout: patience(45_000) })
    await page.screenshot({ path: `${REPORT_DIR}/against-${wall.what.split(' ').pop()}.jpg`, quality: 80 })
    await page.keyboard.up('s')
    if (wall.steer) await page.keyboard.up(wall.steer)

    expect(Math.abs(end.speedKmh)).toBeLessThan(1)
    test.info().annotations.push({ type: 'travel', description: `${distance(start.position, end.position).toFixed(1)} m in reverse` })
    for (const pose of path) {
      for (const point of bodyPoints(pose)) {
        expect(inRing(point, campus.boundary), `left the campus at ${pose.position}`).toBe(true)
        expect(inBuilding(point), `inside a building at ${pose.position}`).toBe(false)
      }
    }
    expect(Math.min(...bodyPoints(end, 4.1, 1.75, 0).map(wall.gap)), 'gap to the wall').toBeLessThan(0.3)

    // The same car, on the road again and free to go.
    await wall.rescue(page)
    await expect(page.getByTestId('back-to-road')).toHaveCount(0)
    const back = await fresh(page)
    expect(back).toMatchObject({ vehicleId: start.vehicleId, stuck: false })
    expect(Math.min(...bodyPoints(back, 4.1, 1.75, 0).map(wall.gap)), 'room to the wall').toBeGreaterThan(0.5)
    expect(distance(back.position, end.position), 'the road nearest to where it was').toBeLessThan(40)
    await page.keyboard.down('w')
    await faster(page, 15)
    await page.keyboard.up('w')
    expect(offset(back, await fresh(page)).ahead).toBeGreaterThan(2)
    expect(problems).toEqual([])
  })
}

test('getting out is refused above 5 km/h, and the same car can be taken again', async ({ page }) => {
  test.setTimeout(patience(150_000))
  const problems = collectProblems(page)
  await openCampus(page)
  await startDrive(page)
  const pill = page.getByTestId('get-out')
  await expect(pill).toHaveText(/Get out/)
  await page.keyboard.down('w')
  await faster(page, 30)
  await page.keyboard.up('w')

  await expect(pill).toHaveText(/Slow down to get out/)
  await expect(pill).toHaveAttribute('aria-disabled', 'true')
  await page.keyboard.press('e')
  await pill.click({ force: true })
  const still = await fresh(page)
  expect(still.speedKmh, 'the check must run while the car is still fast').toBeGreaterThan(5)
  expect((await snapshot(page)).mode).toBe('drive')

  await page.keyboard.down('Space')
  const parked = await standstill(page)
  await page.keyboard.up('Space')
  await expect(pill).toHaveText(/Get out/)
  await expect(pill).toHaveAttribute('aria-disabled', 'false')
  await page.keyboard.press('e')
  await expect(page.locator('.app')).toHaveAttribute('data-mode', 'walk')
  await expect.poll(async () => (await snapshot(page)).walk !== null).toBe(true)
  const walker = await waitForRest(page)
  expect((await snapshot(page)).drive).toBeNull()
  // Beside the driver's door: clear of the body, on the right, within a couple of steps.
  const beside = offset(parked, walker)
  expect(beside.right).toBeGreaterThan(1.75 / 2 + 0.2)
  expect(distance(walker.position, parked.position)).toBeLessThan(5)
  expect(inBuilding(walker.position)).toBe(false)
  await page.screenshot({ path: `${REPORT_DIR}/got-out.jpg`, quality: 80 })

  await expect(page.getByTestId('get-in')).toHaveText(/Get in car/)
  await page.keyboard.press('e')
  await expectDriving(page, 'car')
  const again = await fresh(page)
  expect(again.vehicleId).toBe('own-car')
  expect(distance(again.position, parked.position), 'the car stayed where it was left').toBeLessThan(0.2)
  expect(Math.abs(turned(parked.heading, again.heading))).toBeLessThan(0.05)
  expect(Math.abs(again.speedKmh)).toBeLessThan(0.1)
  expect(problems).toEqual([])
})

test('the vehicle picker offers five vehicles, before and during a drive', async ({ page }) => {
  test.setTimeout(patience(150_000))
  const problems = collectProblems(page)
  await openCampus(page)
  const menu = page.getByTestId('vehicle-menu')
  await menu.click()
  await expect(menu).toHaveAttribute('aria-expanded', 'true')
  for (const kind of KINDS) await expect(page.getByTestId(`vehicle-${kind}`)).toBeVisible()
  await expect(page.locator('.picker__list button')).toHaveCount(KINDS.length)
  await page.screenshot({ path: `${REPORT_DIR}/picker-desktop.jpg`, quality: 80 })
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('vehicle-car')).toHaveCount(0)
  await expect(page.locator('.app')).toHaveAttribute('data-mode', 'orbit')
  await menu.click()
  await page.mouse.click(700, 250)
  await expect(page.getByTestId('vehicle-car')).toHaveCount(0)

  await startDrive(page, 'bicycle')
  expect((await driven(page)).vehicleId).toBe('own-bicycle')

  const change = page.getByTestId('vehicle-switch')
  // Escape closes the list only; the drive goes on.
  await change.click()
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('vehicle-car')).toHaveCount(0)
  await expect(page.locator('.app')).toHaveAttribute('data-mode', 'drive')
  for (const kind of ['motorbike', 'rickshaw', 'bus', 'car'] as const) {
    await change.click()
    await page.getByTestId(`vehicle-${kind}`).click()
    await expectDriving(page, kind)
    const before = await fresh(page)
    expect(before.vehicleId).toBe(`own-${kind}`)
    expect(Math.abs(before.speedKmh), `${kind} starts at rest`).toBeLessThan(0.1)
    await page.keyboard.down('w')
    await faster(page, 4)
    await page.keyboard.up('w')
    expect(offset(before, await fresh(page)).ahead, kind).toBeGreaterThan(0)
    await page.screenshot({ path: `${REPORT_DIR}/drive-${kind}.jpg`, quality: 80 })
  }
  expect(problems).toEqual([])
})

test('leaving drive restores the view and drops held keys', async ({ page }) => {
  test.setTimeout(patience(150_000))
  const problems = collectProblems(page)
  await openCampus(page)
  const orbit = await snapshot(page)

  const expectOrbit = async () => {
    await expect(page.locator('.app')).toHaveAttribute('data-mode', 'orbit')
    await expect.poll(async () => (await snapshot(page)).drive).toBeNull()
    expect((await snapshot(page)).mode).toBe('orbit')
    await expect.poll(async () => (await snapshot(page)).camera.fov).toBe(orbit.camera.fov)
    for (const id of ['speed', 'get-out', 'drive-hints', 'drive-back', 'vehicle-switch', 'drive-touch']) {
      await expect(page.getByTestId(id), id).toHaveCount(0)
    }
    await expect(page.getByTestId('mode-drive')).toBeVisible()
  }

  // Escape with the accelerator still down.
  await startDrive(page)
  await page.keyboard.down('w')
  await faster(page, 10)
  await page.keyboard.press('Escape')
  await expectOrbit()
  await startDrive(page)
  await page.waitForTimeout(1500)
  expect(Math.abs((await fresh(page)).speedKmh), 'the key held on leaving must not stick').toBeLessThan(0.1)
  await page.keyboard.up('w')

  await page.getByTestId('drive-back').click()
  await expectOrbit()

  await startDrive(page)
  await page.getByTestId('reset-view').click()
  await expectOrbit()

  // Driving keys do nothing from above.
  await page.waitForTimeout(3000)
  const still = await snapshot(page)
  await page.keyboard.down('w')
  await page.waitForTimeout(1500)
  await page.keyboard.up('w')
  expect(distance((await snapshot(page)).camera.position, still.camera.position)).toBeLessThan(1)
  expect(problems).toEqual([])
})

test('on a phone the pedals drive, steer, brake and reverse', async ({ browser }) => {
  test.setTimeout(patience(150_000))
  await withContext(browser, { ...PHONE, reducedMotion: 'reduce' }, async (page) => {
    const problems = collectProblems(page)
    await openCampus(page)
    await page.getByTestId('mode-drive').tap()
    await expectDriving(page, 'car')
    for (const name of ['left', 'right', 'brake', 'accelerate', 'handbrake', 'horn']) {
      await expect(page.getByTestId(`drive-${name}`), name).toBeVisible()
    }
    await expect(page.getByTestId('drive-hints')).toHaveCount(0)

    // Real touch events through the DevTools protocol, so two fingers can be down at once.
    const session = await page.context().newCDPSession(page)
    const centre = async (id: string, finger: number) => {
      const box = (await page.getByTestId(id).boundingBox())!
      return { id: finger, x: box.x + box.width / 2, y: box.y + box.height / 2 }
    }
    const [go, right, brake, handbrake, horn, left] = await Promise.all(
      ['accelerate', 'right', 'brake', 'handbrake', 'horn', 'left'].map((name, finger) => centre(`drive-${name}`, finger)),
    )
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: typeof go[]) =>
      session.send('Input.dispatchTouchEvent', { type, touchPoints })
    const held = (name: string) => page.getByTestId(`drive-${name}`)

    // A tap is seen to do something, and the tip says what does more.
    const start = await driven(page)
    await expect(page.getByTestId('start-tip')).toHaveText('Hold Go to drive')
    await expect(held('brake')).toHaveText('Reverse')
    await held('accelerate').tap()
    await expect.poll(async () => offset(start, await driven(page)).ahead, { timeout: patience(45_000) }).toBeGreaterThan(0.05)

    await touch('touchStart', [go])
    await expect(held('accelerate')).toHaveAttribute('data-held', 'true')
    await faster(page, 20)
    await expect(held('brake')).toHaveText('Brake')
    await expect(page.getByTestId('start-tip')).toHaveCount(0)
    expect(offset(start, await fresh(page)).ahead).toBeGreaterThan(1)
    await touch('touchEnd', [])
    await expect(held('accelerate')).not.toHaveAttribute('data-held', 'true')
    const rolling = await fresh(page)
    await page.waitForTimeout(1200)
    const coasting = await fresh(page)
    expect(coasting.speedKmh, 'no gain after lifting off').toBeLessThan(rolling.speedKmh)
    expect(coasting.speedKmh).toBeGreaterThan(0)

    await touch('touchStart', [brake])
    await reversing(page, 4)
    await expect(held('brake')).toHaveText('Reverse')
    // One thumb is enough for both pedals: it slides across.
    await touch('touchMove', [{ ...go, id: brake.id }])
    await expect(held('accelerate')).toHaveAttribute('data-held', 'true')
    await expect(held('brake')).not.toHaveAttribute('data-held', 'true')
    await faster(page, 4)
    await touch('touchEnd', [])
    await touch('touchStart', [handbrake])
    await staysStopped(page)
    await touch('touchEnd', [])

    // Leaving with a finger still on the accelerator must not leave it pressed.
    await touch('touchStart', [go])
    await faster(page, 8)
    await page.keyboard.press('Escape')
    await expect(page.locator('.app')).toHaveAttribute('data-mode', 'orbit')
    await touch('touchEnd', [])
    await page.getByTestId('mode-drive').tap()
    await expectDriving(page, 'car')
    await page.waitForTimeout(1500)
    expect(Math.abs((await fresh(page)).speedKmh)).toBeLessThan(0.1)

    // Two fingers: accelerate and steer together, then lift only the steering one.
    const straight = await fresh(page)
    await touch('touchStart', [go])
    await faster(page, 4)
    await touch('touchStart', [go, right])
    await expect(held('right')).toHaveAttribute('data-held', 'true')
    await expect.poll(async () => turned(straight.heading, (await driven(page)).heading), { timeout: patience(45_000), intervals: [100] }).toBeGreaterThan(0.15)
    await page.screenshot({ path: `${REPORT_DIR}/driving-phone.jpg`, quality: 80 })
    // The thumb on the arrows slides as well, and turns the wheel the other way.
    const bent = await fresh(page)
    await touch('touchMove', [go, { ...left, id: right.id }])
    await expect(held('left')).toHaveAttribute('data-held', 'true')
    await expect(held('right')).not.toHaveAttribute('data-held', 'true')
    await expect.poll(async () => turned(bent.heading, (await driven(page)).heading), { timeout: patience(45_000), intervals: [100] }).toBeLessThan(-0.1)
    // Naming one point in touchEnd lifts only that finger.
    await touch('touchEnd', [{ ...left, id: right.id }])
    await expect(held('left')).not.toHaveAttribute('data-held', 'true')
    await expect(held('accelerate')).toHaveAttribute('data-held', 'true')
    await touch('touchEnd', [])

    await touch('touchStart', [horn])
    await expect.poll(async () => (await driven(page)).horn).toBe(true)
    await touch('touchEnd', [])
    await expect.poll(async () => (await driven(page)).horn).toBe(false)

    await touch('touchStart', [handbrake])
    await standstill(page)
    await touch('touchEnd', [])
    await page.getByTestId('get-out').tap()
    await expect(page.locator('.app')).toHaveAttribute('data-mode', 'walk')
    await expect(page.getByTestId('drive-touch')).toHaveCount(0)
    await expect(page.getByTestId('joystick')).toBeVisible()
    expect(problems).toEqual([])
  })
})

test('the first touch brings the pedals, also on what calls itself a computer', async ({ browser }) => {
  await withContext(browser, { viewport: DESKTOP, hasTouch: true, reducedMotion: 'reduce' }, async (page) => {
    const problems = collectProblems(page)
    // Tablets with a keyboard and laptops with a touch screen say that they have a mouse; the emulated one does not.
    await page.addInitScript(() => {
      const ask = window.matchMedia.bind(window)
      window.matchMedia = (query) => ask(query === '(pointer: coarse)' ? '(max-width: 0px)' : query)
    })
    await openCampus(page)
    await startDrive(page)
    await expect(page.getByTestId('drive-touch')).toHaveCount(0)
    await expect(page.getByTestId('drive-hints')).toBeVisible()
    await page.touchscreen.tap(720, 300)
    await expect(page.getByTestId('drive-accelerate')).toBeVisible()
    await expect(page.getByTestId('drive-hints')).toHaveCount(0)
    const start = await driven(page)
    await page.getByTestId('drive-accelerate').tap()
    await expect.poll(async () => offset(start, await driven(page)).ahead, { timeout: patience(45_000) }).toBeGreaterThan(0.05)
    expect(problems).toEqual([])
  })
})
