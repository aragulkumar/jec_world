/** The phone budget at the busiest places, in total: everything drawn in a frame, scene and movers together. */
import { expect, test, type Page } from '@playwright/test'
import { collectProblems, LANDSCAPE, offscreen, openCampus, PHONE, reportDir, withContext } from './helpers'
import type { HeldView } from '../../src/world/DebugBridge'
import { BY_PROCESSOR, patience } from './renderer'

const REPORT_DIR = reportDir('budget')
/** The limits are for phones, which have a graphics card. Without one level ground is cut into more triangles (`Mesher`). */
const CUT_GROUND = BY_PROCESSOR ? 6_100 : 0
/** What is drawn picture after picture. */
const MAX = { triangles: 150_000 + CUT_GROUND, calls: 110 }
/** Now and then one picture also draws the shadows anew that are otherwise kept. */
const MAX_ONCE = { triangles: 170_000 + CUT_GROUND, calls: 130 }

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

/** Goes to a view and watches the pictures until the same amount has been drawn for a while. */
async function measure(page: Page, label: string, view: HeldView | null, results: string[]) {
  const { calls, triangles, most } = await page.evaluate(async (pose) => {
    const world = window.__JEC_WORLD__!
    if (pose) world.view(pose)
    const most = { calls: 0, triangles: 0 }
    let last = { calls: 0, triangles: 0 }
    for (let same = 0, frame = 0; same < 12 && frame < 240; frame += 1) {
      await new Promise((done) => requestAnimationFrame(done))
      const { calls, triangles } = world.snapshot().render
      same = triangles === last.triangles && calls === last.calls ? same + 1 : 0
      last = { calls, triangles }
      most.calls = Math.max(most.calls, calls)
      most.triangles = Math.max(most.triangles, triangles)
    }
    return { ...last, most }
  }, view)
  results.push(`${label} ${calls} calls ${triangles} triangles (at most ${most.calls}, ${most.triangles})`)
  expect.soft(triangles, `${label} triangles`).toBeLessThan(MAX.triangles)
  expect.soft(calls, `${label} draw calls`).toBeLessThan(MAX.calls)
  expect.soft(most.triangles, `${label} triangles with new shadows`).toBeLessThan(MAX_ONCE.triangles)
  expect.soft(most.calls, `${label} draw calls with new shadows`).toBeLessThan(MAX_ONCE.calls)
  await expectAttribution(page, label)
}

for (const [name, options] of [['portrait', PHONE], ['landscape', LANDSCAPE]] as const) {
  test(`phone ${name}: within budget at the overview, plaza, avenue, sports ground and gate`, async ({ browser }) => {
    test.setTimeout(patience(300_000))
    await withContext(browser, options, async (page) => {
      const problems = collectProblems(page)
      const results: string[] = []
      await openCampus(page)
      await expect(page.getByTestId('toggle-quality')).toHaveAttribute('data-quality', 'low')
      await measure(page, 'overview', null, results)
      for (const [label, view] of Object.entries(VIEWS)) {
        await measure(page, label, view, results)
        if (name === 'portrait') await page.screenshot({ path: `${REPORT_DIR}/${label}.jpg`, quality: 70, scale: 'css' })
      }
      await page.evaluate(() => window.__JEC_WORLD__!.view(null))
      console.log(`${name}: ${results.join('; ')}`)
      expect(problems).toEqual([])
    })
  })
}
