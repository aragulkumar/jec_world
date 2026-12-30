/** What is drawn does not depend on what came before: a detail level changed there and back, a graphics card that had lost everything. */
import { expect, test, type Page } from '@playwright/test'
import type { HeldView } from '../../src/world/DebugBridge'
import { collectProblems, CRASH, frames, openCampus, PHONE, setDetail, snapshot, withContext } from './helpers'
import { patience } from './renderer'

/** Shadows on paving, blades of grass, and glass that mirrors the skyline. */
const GREEN: HeldView = { position: [66, 1.7, 9], target: [-60, 5.5, 26], fov: 60 }

async function picture(page: Page): Promise<string> {
  await page.evaluate((view) => window.__JEC_WORLD__!.view(view), GREEN)
  await frames(page, 10)
  await expect.poll(async () => snapshot(page).then(({ lightSettled, skySettled }) => lightSettled && skySettled), { timeout: patience(60_000) }).toBe(true)
  await frames(page, 5)
  return (await page.screenshot()).toString('base64')
}

/** How much of two pictures is clearly not the same, in percent. */
const changed = (page: Page, before: string, after: string) =>
  page.evaluate(
    async (sources) => {
      const [a, b] = await Promise.all(
        sources.map(async (source) => {
          const image = new Image()
          image.src = `data:image/png;base64,${source}`
          await image.decode()
          const context = new OffscreenCanvas(image.width, image.height).getContext('2d')!
          context.drawImage(image, 0, 0)
          return context.getImageData(0, 0, image.width, image.height).data
        }),
      )
      let count = 0
      for (let at = 0; at < a.length; at += 1) if (Math.abs(a[at] - b[at]) > 8) count += 1
      return (count / a.length) * 100
    },
    [before, after],
  )

const LOST = 'the graphics card had lost everything'
const CHANGES: Record<string, (page: Page) => Promise<void>> = {
  'the detail level went up and down again': async (page) => {
    await setDetail(page, 'high')
    await setDetail(page, 'low')
  },
  [LOST]: async (page) => {
    await page.evaluate(() => {
      const card = document.querySelector<HTMLCanvasElement>('.stage canvas')!.getContext('webgl2')!.getExtension('WEBGL_lose_context')!
      card.loseContext()
      window.setTimeout(() => card.restoreContext(), 1000)
    })
    await expect(page.getByTestId('scene-loading')).toBeVisible()
    await expect(page.getByTestId('scene-loading')).toHaveCount(0, { timeout: patience(60_000) })
  },
}

for (const [name, change] of Object.entries(CHANGES)) {
  test(`the picture is the same after ${name}`, async ({ browser }) => {
    test.setTimeout(patience(240_000))
    await withContext(browser, { ...PHONE, reducedMotion: 'reduce' }, async (page) => {
      const problems = collectProblems(page)
      await openCampus(page, '?debug')
      await page.addStyleTag({ content: '.hud, [data-testid="building-label"] { opacity: 0 !important }' })
      await page.evaluate(() => window.__JEC_WORLD__!.quiet(true))
      let first = await picture(page)
      // What is seen from close by joins in a little later.
      await expect.poll(async () => changed(page, first, (first = await picture(page))), { timeout: patience(60_000), intervals: [2000] }).toBe(0)

      const { programs } = await snapshot(page)
      await change(page)
      await expect.poll(async () => changed(page, first, await picture(page)), { timeout: patience(60_000), intervals: [2000] }).toBeLessThan(0.05)
      expect((await snapshot(page)).programs, 'shader programs that nobody needs any more').toBeLessThanOrEqual(programs)
      expect(problems).toEqual(change === CHANGES[LOST] ? [CRASH] : [])
    })
  })
}
