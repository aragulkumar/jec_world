/** The sky as it is drawn: clouds in it, carried by the wind, and still when less motion is wanted. */
import { expect, test, type Page } from '@playwright/test'
import { collectProblems, openCampus, PHONE, snapshot, withContext } from './helpers'

/** From above the trees in the south-east across the campus: the sky fills the upper half of the picture. */
const UP = { position: [300, 60, 300] as [number, number, number], target: [-200, 66, -300] as [number, number, number], fov: 60 }
test.use({ viewport: { width: 960, height: 600 } })
/** Pictures are compared here, so the app must not change its resolution between them. */
const FIXED = '?debug'

/** Colours of the middle of the picture, away from the buttons: shares of white and of blue, and the pixels themselves. */
async function sky(page: Page) {
  const { width, height } = page.viewportSize()!
  const clip = { x: Math.round(width * 0.25), y: Math.round(height * 0.16), width: Math.round(width * 0.5), height: Math.round(height * 0.3) }
  const picture = (await page.screenshot({ clip, scale: 'css' })).toString('base64')
  return page.evaluate(async (data) => {
    const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob())
    const context = new OffscreenCanvas(image.width, image.height).getContext('2d')!
    context.drawImage(image, 0, 0)
    const pixels = Array.from(context.getImageData(0, 0, image.width, image.height).data).filter((_, index) => index % 4 !== 3)
    let [white, blue] = [0, 0]
    for (let at = 0; at < pixels.length; at += 3) {
      const [r, , b] = pixels.slice(at, at + 3)
      if (b - r < 22 && r > 190) white += 3
      if (b - r > 28) blue += 3
    }
    return { white: white / pixels.length, blue: blue / pixels.length, pixels }
  }, picture)
}

const change = (a: number[], b: number[]) => a.reduce((sum, value, index) => sum + Math.abs(value - b[index]), 0) / a.length
const settled = (page: Page) => page.waitForFunction(() => window.__JEC_WORLD__!.snapshot().skySettled && window.__JEC_WORLD__!.snapshot().lightSettled)

/** Looks up and lets the scene be drawn without a break for some seconds, as it is while someone walks. */
async function look(page: Page, seconds: number) {
  await page.evaluate(
    ([pose, time]) =>
      new Promise<void>((done) => {
        const until = performance.now() + time * 1000
        const next = () => {
          window.__JEC_WORLD__!.view(pose)
          if (performance.now() < until) requestAnimationFrame(next)
          else done()
        }
        next()
      }),
    [UP, seconds] as const,
  )
}

test('clouds stand in a blue sky and drift with the wind', async ({ page }) => {
  const problems = collectProblems(page)
  await openCampus(page, FIXED)
  await page.evaluate(() => window.__JEC_WORLD__!.quiet(true))
  await look(page, 1)
  await settled(page)
  const before = await sky(page)
  expect(before.white, 'clouds').toBeGreaterThan(0.15)
  expect(before.blue, 'sky between them').toBeGreaterThan(0.08)
  await look(page, 4)
  expect(change(before.pixels, (await sky(page)).pixels), 'moved in the wind').toBeGreaterThan(0.1)

  // The clouds take on the colour of the evening.
  await page.getByTestId('lighting-dusk').click()
  await page.waitForTimeout(300)
  await settled(page)
  const evening = await sky(page)
  expect(evening.blue).toBeLessThan(before.blue)
  expect(problems).toEqual([])
})

test('nothing drifts or ripples when less motion is wanted', async ({ browser }) => {
  for (const options of [{ viewport: { width: 960, height: 600 } }, PHONE]) {
    await withContext(browser, { ...options, reducedMotion: 'reduce' }, async (page) => {
      await openCampus(page, FIXED)
      await look(page, 1)
      await settled(page)
      const before = await sky(page)
      await look(page, 1.5)
      expect(change(before.pixels, (await sky(page)).pixels)).toBeLessThan(0.02)
      expect((await snapshot(page)).skySettled).toBe(true)
    })
  }
})
