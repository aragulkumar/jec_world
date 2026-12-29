import { expect, test, type Page } from '@playwright/test'
import { PHONE, collectProblems, openCampus, reportDir, setDetail, snapshot, waitForStill, withContext } from './helpers'
import { BY_PROCESSOR, patience } from './renderer'

const REPORT_DIR = reportDir(3)
const MASSING_TRIANGLES = 1_277 // Phase 1 baseline: plain extruded blocks and flat ground.

/** Mean brightness (0-255) of the rendered page, decoded in the browser from a screenshot. */
async function brightness(page: Page, png: Buffer): Promise<number> {
  return page.evaluate(async (source) => {
    const image = new Image()
    image.src = source
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = 64
    canvas.height = 64
    const context = canvas.getContext('2d')!
    context.drawImage(image, 0, 0, 64, 64)
    const { data } = context.getImageData(0, 0, 64, 64)
    let total = 0
    for (let index = 0; index < data.length; index += 4) total += (data[index] + data[index + 1] + data[index + 2]) / 3
    return total / (64 * 64)
  }, `data:image/png;base64,${png.toString('base64')}`)
}

const TIMES = ['day', 'noon', 'golden', 'dusk', 'night'] as const

async function light(page: Page, mode: (typeof TIMES)[number]) {
  await page.getByTestId(`lighting-${mode}`).click()
  await expect(page.getByTestId(`lighting-${mode}`)).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.app')).toHaveAttribute('data-lighting', mode)
  // One time of day glides into the next.
  await expect.poll(async () => (await snapshot(page)).lightSettled, { timeout: patience(20_000) }).toBe(true)
}

async function cycle(page: Page, prefix: string, budget: boolean) {
  const results: Record<string, { calls: number; triangles: number; brightness: number; sun: number }> = {}
  for (const mode of TIMES) {
    await light(page, mode)
    const state = await snapshot(page)
    const png = await page.screenshot({ path: `${REPORT_DIR}/${prefix}-${mode}.png` })
    results[mode] = {
      calls: state.render.calls,
      triangles: state.render.triangles,
      brightness: await brightness(page, png),
      sun: Math.max(...state.lights.map((item) => item.intensity)),
    }
    expect(state.render.triangles, `${prefix} ${mode}: scene detail present`).toBeGreaterThan(MASSING_TRIANGLES * 8)
    if (budget) {
      expect.soft(state.render.calls, `${prefix} ${mode} draw calls`).toBeLessThan(100)
      expect.soft(state.render.triangles, `${prefix} ${mode} triangles`).toBeLessThan(150_000)
    }
  }
  console.log(`${prefix}: ${JSON.stringify(results)}`)
  expect(results.night.brightness).toBeLessThan(results.dusk.brightness)
  expect(results.dusk.brightness).toBeLessThan(results.day.brightness)
  expect(results.golden.brightness).toBeLessThan(results.noon.brightness)
  expect(results.night.sun).toBeLessThan(results.day.sun)
  await light(page, 'day')
}

test('desktop: every time of day renders a detailed scene without errors', async ({ page }) => {
  const problems = collectProblems(page)
  await openCampus(page)
  await expect(page.getByTestId('toggle-quality')).toHaveAttribute('data-quality', BY_PROCESSOR ? 'low' : 'high')
  await setDetail(page, 'high')
  await expect(page.locator('.attribution')).toContainText('Scenery is illustrative')
  await cycle(page, 'desktop', false)

  // Close-ups of the two photo-referenced buildings for visual review.
  for (const [number, name] of [['20', 'main-block'], ['13', 'cse']] as const) {
    await page.locator(`[data-testid="building-label"][data-building-number="${number}"]`).click()
    await waitForStill(page)
    await page.screenshot({ path: `${REPORT_DIR}/desktop-${name}.png` })
    await light(page, 'night')
    await page.screenshot({ path: `${REPORT_DIR}/desktop-${name}-night.png` })
    await light(page, 'day')
    await page.getByTestId('close-details').click()
    await page.getByTestId('reset-view').click()
    await waitForStill(page)
  }
  await expect(page.locator('.attribution')).toContainText('© OpenStreetMap contributors')
  expect(problems).toEqual([])
})

test('desktop low detail stays within the phone budget', async ({ page }) => {
  const problems = collectProblems(page)
  await openCampus(page)
  await setDetail(page, 'low')
  await page.waitForTimeout(800)
  await cycle(page, 'desktop-low', true)
  expect(problems).toEqual([])
})

test('phone: low quality by default and within budget in all lighting modes', async ({ browser }) => {
  await withContext(browser, PHONE, async (page) => {
    const problems = collectProblems(page)
    await openCampus(page)
    await expect(page.getByTestId('toggle-quality')).toHaveAttribute('data-quality', 'low')
    await cycle(page, 'mobile', true)
    expect(problems).toEqual([])
  })
})
