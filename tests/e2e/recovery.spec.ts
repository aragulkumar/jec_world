/** When the graphics of the browser crash, or a driver refuses a shader. */
import { expect, test, type Browser, type Page } from '@playwright/test'
import { collectProblems, CRASH, DESKTOP, frames, NAMED, openCampus, PHONE, setDetail, snapshot, withContext } from './helpers'
import { BY_PROCESSOR, patience, WINDOWS } from './renderer'

const restarting = (page: Page) => page.getByTestId('scene-loading')
const stopped = (page: Page) => page.getByTestId('scene-error')
const detail = (page: Page) => page.getByTestId('toggle-quality').getAttribute('data-quality')
const labels = (page: Page) =>
  page
    .getByTestId('building-label')
    .evaluateAll((list) => list.filter((label) => label.checkVisibility({ visibilityProperty: true, opacityProperty: true })).length)

/** Crashes the graphics of the whole browser. After the third time within minutes no page in it would get any. */
async function crash(browser: Browser) {
  const session = await browser.newBrowserCDPSession()
  // The answer goes down with them.
  session.send('Browser.crashGpuProcess').catch(() => {})
}

/** Takes the graphics from this page alone; with `back` it gets them again after so many milliseconds. */
const lose = (page: Page, back?: number) =>
  page.evaluate((ms) => {
    const card = document.querySelector<HTMLCanvasElement>('.stage canvas')!.getContext('webgl2')!.getExtension('WEBGL_lose_context')!
    card.loseContext()
    if (ms !== undefined) window.setTimeout(() => card.restoreContext(), ms)
  }, back)

async function comesBack(page: Page) {
  await expect(restarting(page)).toHaveCount(0, { timeout: patience(60_000) })
  await expect(stopped(page)).toHaveCount(0)
  await frames(page, 5)
  expect((await snapshot(page)).render.triangles).toBeGreaterThan(1000)
}

test('the first crash brings the scene back with less detail, the second ends it', async ({ browser }) => {
  test.setTimeout(patience(180_000))
  await withContext(browser, { viewport: DESKTOP }, async (page) => {
    const problems = collectProblems(page)
    await openCampus(page)
    expect(await detail(page)).toBe(BY_PROCESSOR ? 'low' : 'high')
    // It goes on in the same canvas, with what the browser gives back to it.
    await page.evaluate(() => (document.querySelector<HTMLCanvasElement>('.stage canvas')!.dataset.first = 'yes'))

    await crash(browser)
    await expect(restarting(page)).toContainText('starting again')
    expect(await labels(page), 'names without anything to stand on').toBe(0)
    await expect(page.getByTestId('mode-walk')).toHaveCount(0)
    await comesBack(page)
    expect(await detail(page)).toBe('low')
    await expect(page.locator('.stage canvas[data-first="yes"]')).toHaveCount(1)
    await expect.poll(() => labels(page)).toBeGreaterThan(3)
    await expect(page.getByTestId('mode-walk')).toBeVisible()

    await crash(browser)
    await expect(stopped(page)).toContainText('The 3D view stopped')
    await expect(page.locator('.stage canvas')).toHaveCount(0)
    expect(await labels(page)).toBe(0)
    // The flat map and the list are left.
    await page.getByTestId('scene-map').click()
    await expect(page.getByTestId('map-name')).toHaveCount(NAMED.length)
    await page.getByTestId('map-name').filter({ hasText: NAMED[0].name }).first().click()
    await expect(page.getByTestId('full-map')).toHaveCount(0)
    await expect(page.getByTestId('details-name')).toHaveText(NAMED[0].name)

    // Another try is up to the visitor, for the browser refuses it to the page itself, and begins with low detail.
    await page.reload()
    await expect(stopped(page)).toHaveCount(0)
    await comesBack(page)
    expect(await detail(page)).toBe('low')
    expect(problems).toEqual([CRASH, CRASH])
  })
})

test('a crash while the scene is still loading starts it again', async ({ browser }) => {
  test.setTimeout(patience(120_000))
  await withContext(browser, { viewport: DESKTOP }, async (page) => {
    // In the middle of compiling.
    await page.addInitScript(() => {
      const { linkProgram } = WebGL2RenderingContext.prototype
      let left = 10
      WebGL2RenderingContext.prototype.linkProgram = function (program) {
        linkProgram.call(this, program)
        left -= 1
        if (left !== 0) return
        document.title = document.querySelector('[data-testid="scene-loading"]')?.textContent ?? 'nothing'
        const card = this.getExtension('WEBGL_lose_context')!
        card.loseContext()
        window.setTimeout(() => card.restoreContext(), 800)
      }
    })
    const problems = collectProblems(page)
    await openCampus(page)
    expect(await page.title()).toContain('Loading the campus')
    await comesBack(page)
    expect(await detail(page)).toBe('low')
    expect(problems).toEqual([CRASH])
  })
})

test('graphics that do not come back are given up', async ({ page }) => {
  await openCampus(page)
  await lose(page)
  await expect(restarting(page)).toBeVisible()
  await expect(stopped(page)).toContainText('The 3D view stopped', { timeout: 30_000 })
})

test('a page nobody looks at may lose its graphics again and again', async ({ browser }) => {
  test.setTimeout(patience(120_000))
  await withContext(browser, { ...PHONE, reducedMotion: 'reduce' }, async (page) => {
    await openCampus(page)
    const look = (away: boolean) =>
      page.evaluate((hidden) => {
        Object.defineProperty(document, 'hidden', { value: hidden, configurable: true })
        document.dispatchEvent(new Event('visibilitychange'))
      }, away)
    for (let visit = 0; visit < 3; visit += 1) {
      await look(true)
      await lose(page, 300)
      await look(false)
      await expect(restarting(page)).toBeVisible()
      await comesBack(page)
    }
    await expect(page.getByTestId('mode-drive')).toBeVisible()
  })
})

test('a shader the driver refuses costs only what it draws', async ({ browser }) => {
  test.setTimeout(patience(120_000))
  await withContext(browser, { viewport: DESKTOP }, async (page) => {
    // Grass. On Windows with the very mistake that once crashed Chrome and Edge there: they call such a program linked.
    await page.addInitScript((windows) => {
      const { shaderSource } = WebGL2RenderingContext.prototype
      WebGL2RenderingContext.prototype.shaderSource = function (shader, text) {
        const grass = text.includes('#define FROM_CORNERS\n')
        shaderSource.call(this, shader, grass ? (windows ? text.replace('#define FROM_CORNERS\n', '') : text.replace('void main()', 'void other()')) : text)
      }
    }, WINDOWS)
    const problems = collectProblems(page)
    await openCampus(page)
    await setDetail(page, 'high')
    await expect.poll(async () => (await snapshot(page)).shadersSettled, { timeout: patience(60_000) }).toBe(true)
    // Low over the lawns, where grass would be drawn.
    await page.evaluate(() => window.__JEC_WORLD__!.view({ position: [66, 1.7, 9], target: [-60, 5.5, 26], fov: 60 }))
    await frames(page, 30)
    expect((await snapshot(page)).render.triangles).toBeGreaterThan(1000)
    await expect(stopped(page)).toHaveCount(0)
    expect(problems.length).toBeGreaterThan(0)
    expect(problems.filter((problem) => !problem.includes('refuses the shader'))).toEqual([])
  })
})
