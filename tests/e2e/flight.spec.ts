/** The opening and the "Fly over" tour in the app. The camera paths themselves are tested in tests/flight. */
import { expect, test, type Page } from '@playwright/test'
import { collectProblems, distance, frames, offscreen, openCampus, overlaps, PHONE, reportDir, setDetail, snapshot, withContext } from './helpers'
import { patience } from './renderer'

const REPORT_DIR = reportDir('flight')
/** Everything the tour takes off the screen. */
const HIDDEN = ['.hud__actions', '.share button', '[data-testid="intro"]', '[data-testid="mode-drive"]', '[data-testid="mode-walk"]', '.dock__bar']
const KEPT = ['.brand', '[data-testid="fly-over"]', '.attribution']

// A small window: a flight advances at most 0.2 s a frame, so slow frames mean a long test.
test.use({ viewport: { width: 960, height: 600 } })

const app = (page: Page) => page.locator('.app')
const camera = async (page: Page) => (await snapshot(page)).camera.position
const flyButton = (page: Page) => page.getByTestId('fly-over')

async function openLow(page: Page) {
  await openCampus(page)
  await setDetail(page, 'low')
}

async function expectTouring(page: Page) {
  await expect(app(page)).toHaveAttribute('data-flight', 'tour')
  await expect(flyButton(page)).toHaveText('Stop flight')
  for (const selector of HIDDEN) await expect(page.locator(selector).first(), selector).toBeHidden()
  for (const selector of KEPT) await expect(page.locator(selector), selector).toBeVisible()
  await expect(page.locator('.attribution')).toContainText('© OpenStreetMap contributors')
}

async function expectInterface(page: Page) {
  await expect(app(page)).not.toHaveAttribute('data-flight')
  await expect(flyButton(page)).toHaveText('Fly over')
  for (const selector of ['.hud__actions', '[data-testid="mode-drive"]', '[data-testid="mode-walk"]', '.dock__bar', '.attribution']) {
    await expect(page.locator(selector), selector).toBeVisible()
  }
  await expect(page.getByTestId('tour-caption')).toHaveAttribute('data-on', 'false')
}

/** Starts the tour and waits until the camera has left where it was. */
async function takeOff(page: Page) {
  const from = await camera(page)
  await flyButton(page).click()
  await expectTouring(page)
  await expect.poll(async () => distance(await camera(page), from), { timeout: patience(60_000) }).toBeGreaterThan(20)
  return from
}

/** The flight has let go: the point looked at stays put while a drag's glide dies down, and the camera comes to rest. */
async function expectRest(page: Page) {
  await frames(page, 2)
  const released = (await snapshot(page)).camera.target
  let last = await camera(page)
  await expect
    .poll(
      async () => {
        await frames(page, 10)
        const now = await camera(page)
        const moved = distance(now, last)
        last = now
        return moved
      },
      { message: 'the camera still flies', timeout: patience(60_000), intervals: [100] },
    )
    .toBeLessThan(1)
  expect(distance((await snapshot(page)).camera.target, released), 'the flight still steers the view').toBeLessThan(0.01)
}

const STOPS: Record<string, (page: Page) => Promise<void>> = {
  'the Esc key': (page) => page.keyboard.press('Escape'),
  'the Stop flight button': (page) => flyButton(page).click(),
  'a drag': async (page) => {
    await page.mouse.move(480, 250)
    await page.mouse.down()
    await page.mouse.move(600, 270, { steps: 6 })
    await page.mouse.up()
  },
  'the wheel': async (page) => {
    await page.mouse.move(480, 250)
    await page.mouse.wheel(0, 200)
  },
}

for (const [what, stop] of Object.entries(STOPS)) {
  test(`the tour hides the interface, and ${what} stops it and brings the interface back`, async ({ page }) => {
    test.setTimeout(patience(180_000))
    const problems = collectProblems(page)
    await openLow(page)
    const from = await takeOff(page)
    await page.screenshot({ path: `${REPORT_DIR}/tour.jpg`, quality: 80 })
    await stop(page)
    await expectInterface(page)
    await expectRest(page)
    // Control is handed back where the flight was, not snapped to the start.
    expect(distance(await camera(page), from)).toBeGreaterThan(10)
    expect(problems).toEqual([])
  })
}

test('the tour names places, ends by itself at the overview and brings the interface back', async ({ page }) => {
  test.setTimeout(patience(600_000))
  const problems = collectProblems(page)
  await openLow(page)
  const home = await camera(page)
  await takeOff(page)
  const captions = new Set<string>()
  await expect
    .poll(
      async () => {
        // All at once: asking for its text would wait for ever if it has just gone.
        for (const caption of await page.locator('[data-testid="tour-caption"][data-on="true"]').allTextContents()) captions.add(caption)
        return app(page).getAttribute('data-flight')
      },
      { timeout: patience(540_000), intervals: [250] },
    )
    .toBeNull()
  await expectInterface(page)
  await expectRest(page)
  expect(distance(await camera(page), home), 'ends at the overview').toBeLessThan(2)
  expect([...captions]).toEqual(expect.arrayContaining(['Main gate', 'Avenue', 'Plaza', 'Blue Building', 'Sports courts', 'University Building']))
  expect(problems).toEqual([])
})

test('the opening raises the campus and then gives the interface and the usual view', async ({ page }) => {
  test.setTimeout(patience(240_000))
  const problems = collectProblems(page)
  await openCampus(page)
  const home = await camera(page)
  await page.goto('/?debug&opening', { waitUntil: 'commit' })
  await expect(app(page)).toHaveAttribute('data-flight', 'opening', { timeout: patience(60_000) })
  // Name badges would float over the flat plan.
  await expect(page.locator('.label-layer')).toHaveCSS('opacity', '0')
  await expect(page.locator('.attribution')).toBeVisible()
  await page.screenshot({ path: `${REPORT_DIR}/opening.jpg`, quality: 80 })
  await expect(app(page)).not.toHaveAttribute('data-flight', { timeout: patience(180_000) })
  await expect(page.locator('.label-layer')).toHaveCSS('opacity', '1')
  await expectRest(page)
  expect(distance(await camera(page), home)).toBeLessThan(2)
  expect(problems).toEqual([])
})

test('a drag ends the opening at once', async ({ page }) => {
  test.setTimeout(patience(180_000))
  const problems = collectProblems(page)
  await page.goto('/?debug&opening', { waitUntil: 'commit' })
  await expect(app(page)).toHaveAttribute('data-flight', 'opening', { timeout: patience(60_000) })
  await page.waitForFunction(() => Boolean(window.__JEC_WORLD__))
  await STOPS['a drag'](page)
  await expect(app(page)).not.toHaveAttribute('data-flight')
  await expect(page.locator('.label-layer')).toHaveCSS('opacity', '1')
  expect(problems).toEqual([])
})

test.describe('reduced motion', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } })

  test('there is no opening, and the tour shows still views', async ({ page }) => {
    test.setTimeout(patience(300_000))
    const problems = collectProblems(page)
    await page.goto('/?debug&opening', { waitUntil: 'networkidle' })
    await page.waitForFunction(() => Boolean(window.__JEC_WORLD__))
    await expect(app(page)).not.toHaveAttribute('data-flight')
    await openLow(page)
    await flyButton(page).click()
    await expectTouring(page)
    // Still views change only by jumping: watched frame by frame, the camera is either still or far off.
    const views: number[][] = []
    let still = 0
    await expect
      .poll(
        async () => {
          await frames(page, 2)
          const now = await camera(page)
          const last = views.at(-1)
          if (last && distance(now, last) < 0.5) still += 1
          else views.push(now)
          return views.length
        },
        { timeout: patience(180_000), intervals: [100] },
      )
      .toBeGreaterThanOrEqual(4)
    const jumps = views.slice(1).map((view, index) => distance(view, views[index]))
    expect(Math.min(...jumps), `jumps ${jumps.map(Math.round)}`).toBeGreaterThan(20)
    expect(still, 'each view is held').toBeGreaterThan(views.length)
    await page.keyboard.press('Escape')
    await expectInterface(page)
    expect(problems).toEqual([])
  })
})

test('on a phone the tour leaves the logo, Stop flight and the map credit, clear of each other', async ({ browser }) => {
  test.setTimeout(patience(240_000))
  await withContext(browser, PHONE, async (page) => {
    const problems = collectProblems(page)
    await openCampus(page)
    await flyButton(page).tap()
    await expectTouring(page)
    // Wait for a place to be named, so that the caption is on screen too.
    await expect(page.locator('[data-testid="tour-caption"][data-on="true"]')).toBeVisible({ timeout: patience(180_000) })
    const shown = [...KEPT, '.tour-caption']
    expect(await overlaps(page, shown)).toEqual([])
    expect(await offscreen(page, shown)).toEqual([])
    await page.screenshot({ path: `${REPORT_DIR}/tour-phone.jpg`, quality: 80, scale: 'css' })
    // A tap on the view hands it back.
    await page.touchscreen.tap(195, 380)
    await expectInterface(page)
    expect(problems).toEqual([])
  })
})
