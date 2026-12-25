/** The phone budget at the busiest places, in total: everything drawn in a frame, scene and movers together. */
import { expect, test, type Page } from '@playwright/test'
import { collectProblems, LANDSCAPE, offscreen, openCampus, PHONE, reportDir, snapshot, withContext } from './helpers'
import { frames } from './walk'
import type { HeldView } from '../../src/world/DebugBridge'

const REPORT_DIR = reportDir('budget')
const MAX_TRIANGLES = 150_000
const MAX_CALLS = 110

const at = (position: HeldView['position'], target: HeldView['target']): HeldView => ({ position, target })
/** A low and a raised view of each place, high enough to see past the planting and aimed to take in as much as possible. */
const VIEWS: Record<string, HeldView> = {
  'plaza-west': at([80, 4, 30], [-45, 4, 2]),
  'plaza-east': at([-80, 4, -2], [70, 4, 28]),
  'plaza-high': at([110, 60, 90], [-20, 0, 5]),
  'avenue-east': at([170, 9, 21], [325, 4, 43]),
  'avenue-west': at([300, 9, 45], [60, 4, -3]),
  'avenue-high': at([330, 55, 110], [200, 0, 10]),
  'sports-ground': at([70, 4, 245], [-60, 1, 270]),
  'sports-north': at([0, 6, 300], [-60, 2, 60]),
  'sports-high': at([110, 90, 380], [-40, 0, 150]),
  'gate-inside': at([285, 9, 42], [326, 4, 43]),
  'gate-outside': at([370, 14, 51], [200, 3, 20]),
  'gate-high': at([390, 50, 90], [260, 0, 30]),
}

async function expectAttribution(page: Page, where: string) {
  const attribution = page.locator('.attribution')
  await expect(attribution, where).toBeVisible()
  await expect(attribution, where).toContainText('© OpenStreetMap contributors')
  expect(await offscreen(page, ['.attribution']), where).toEqual([])
  // Nothing lies over its links.
  for (const link of await attribution.locator('a').all()) {
    const clear = await link.evaluate((element) => {
      const { x, y, width, height } = element.getBoundingClientRect()
      return element.contains(document.elementFromPoint(x + width / 2, y + height / 2))
    })
    expect(clear, `${where}: a link in the attribution is covered`).toBe(true)
  }
}

async function measure(page: Page, label: string, results: string[]) {
  const { render } = await snapshot(page)
  results.push(`${label} ${render.calls} calls ${render.triangles} triangles`)
  expect.soft(render.triangles, `${label} triangles`).toBeLessThan(MAX_TRIANGLES)
  expect.soft(render.calls, `${label} draw calls`).toBeLessThan(MAX_CALLS)
  await expectAttribution(page, label)
}

for (const [name, options] of [['portrait', PHONE], ['landscape', LANDSCAPE]] as const) {
  test(`phone ${name}: within budget at the overview, plaza, avenue, sports ground and gate`, async ({ browser }) => {
    test.setTimeout(300_000)
    await withContext(browser, options, async (page) => {
      const problems = collectProblems(page)
      const results: string[] = []
      await openCampus(page)
      await expect(page.getByTestId('toggle-quality')).toHaveAttribute('data-quality', 'low')
      await measure(page, 'overview', results)
      for (const [label, view] of Object.entries(VIEWS)) {
        await page.evaluate((pose) => window.__JEC_WORLD__!.view(pose), view)
        await frames(page, 5)
        await measure(page, label, results)
        if (name === 'portrait') await page.screenshot({ path: `${REPORT_DIR}/${label}.jpg`, quality: 70, scale: 'css' })
      }
      await page.evaluate(() => window.__JEC_WORLD__!.view(null))
      console.log(`${name}: ${results.join('; ')}`)
      expect(problems).toEqual([])
    })
  })
}
