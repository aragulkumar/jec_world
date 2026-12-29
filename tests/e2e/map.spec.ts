/** The corner minimap and the full campus map, while walking and driving. */
import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { collectProblems, DESKTOP, distance, LANDSCAPE, NAMED, offscreen, openCampus, overlaps, PHONE, reportDir, snapshot, withContext } from './helpers'
import { startDrive } from './drive'
import { enterWalk, waitForRest } from './walk'
import { patience } from './renderer'

const REPORT_DIR = reportDir('map')
const read = (path: string) => JSON.parse(readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8'))
const campus = read('data/generated/campus.json') as {
  meta: { extent: { minX: number; minZ: number; widthM: number; depthM: number } }
  buildings: { id: string; anchor: [number, number] }[]
}
const records = read('data/buildings.json').buildings as { number: number; name: string; osm_id: string }[]

/** The full map shows the campus with 40 m around it, north up. */
const { extent } = campus.meta
const VIEW = { x: extent.minX - 40, z: extent.minZ - 40, width: extent.widthM + 80, depth: extent.depthM + 80 }
const onMap = ([x, z]: number[]) => [(x - VIEW.x) / VIEW.width, (z - VIEW.z) / VIEW.depth] as const

/** Colour of the canvas at a point given as fractions of its size. */
const pixel = (page: Page, selector: string, [u, v]: readonly [number, number]) =>
  page.locator(selector).evaluate(
    (canvas: HTMLCanvasElement, at) =>
      Array.from(canvas.getContext('2d')!.getImageData(Math.floor(at[0] * canvas.width), Math.floor(at[1] * canvas.height), 1, 1).data.slice(0, 3)),
    [u, v],
  )
const ARROW = [29, 79, 143]
const picture = (page: Page) => page.locator('.minimap canvas').evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL())

test('the minimap shows only on the ground, follows the walker and opens the full map', async ({ page }) => {
  const problems = collectProblems(page)
  await openCampus(page)
  await expect(page.getByTestId('minimap')).toHaveCount(0)
  await page.keyboard.press('m')
  await expect(page.getByTestId('full-map')).toHaveCount(0)

  await enterWalk(page)
  const minimap = page.getByTestId('minimap')
  await expect(minimap).toBeVisible()
  await page.screenshot({ path: `${REPORT_DIR}/minimap-desktop.jpg`, quality: 80 })
  // The visitor's arrow sits in the middle.
  expect(distance(await pixel(page, '.minimap canvas', [0.5, 0.5]), ARROW)).toBeLessThan(40)

  const before = await picture(page)
  const from = (await snapshot(page)).walk!.position
  await page.keyboard.down('w')
  await expect.poll(async () => distance((await snapshot(page)).walk!.position, from), { timeout: patience(45_000) }).toBeGreaterThan(6)
  await page.keyboard.up('w')
  await waitForRest(page)
  expect(await picture(page), 'the map moves with the walker').not.toBe(before)

  // The key, the button, Escape, the cross and the backdrop.
  const map = page.getByTestId('full-map')
  await page.keyboard.press('m')
  await expect(map).toBeVisible()
  await page.keyboard.press('m')
  await expect(map).toHaveCount(0)
  await minimap.click()
  await expect(map).toBeVisible()
  const here = (await snapshot(page)).walk!.position
  expect(distance(await pixel(page, '[data-testid="full-map"] canvas', onMap(here)), ARROW), 'arrow where the walker is').toBeLessThan(40)
  await page.screenshot({ path: `${REPORT_DIR}/full-map-desktop.jpg`, quality: 80 })
  await page.keyboard.press('Escape')
  await expect(map).toHaveCount(0)
  await expect(page.locator('.app'), 'Escape closes the map, not the walk').toHaveAttribute('data-mode', 'walk')
  await minimap.click()
  await page.getByTestId('close-map').click()
  await expect(map).toHaveCount(0)
  await minimap.click()
  await page.mouse.click(20, 450)
  await expect(map).toHaveCount(0)
  await expect(page.locator('.app')).toHaveAttribute('data-mode', 'walk')

  // Opening the map does not set the walker moving, and the keys work again afterwards.
  const still = (await snapshot(page)).walk!.position
  await minimap.click()
  await page.keyboard.down('w')
  await page.waitForTimeout(1200)
  await page.keyboard.up('w')
  expect(distance((await snapshot(page)).walk!.position, still), 'walked with the map open').toBeLessThan(0.3)
  await page.keyboard.press('Escape')
  await page.keyboard.down('w')
  await expect.poll(async () => distance((await snapshot(page)).walk!.position, still), { timeout: patience(45_000) }).toBeGreaterThan(1)
  await page.keyboard.up('w')
  expect(problems).toEqual([])
})

test('a building chosen on the map becomes the destination, named or not', async ({ page }) => {
  const problems = collectProblems(page)
  await openCampus(page)
  await enterWalk(page)
  const map = page.getByTestId('full-map')
  const names = page.getByTestId('map-name')
  const readout = page.getByTestId('walk-readout')

  await page.getByTestId('minimap').click()
  await names.filter({ hasText: 'Food Mess' }).click()
  await expect(map).toHaveCount(0)
  await expect(readout).toContainText('Food Mess')
  await page.getByTestId('minimap').click()
  await expect(names.filter({ hasText: 'Food Mess' })).toHaveAttribute('aria-pressed', 'true')

  // A click on open ground does nothing; a click on an unnamed footprint chooses it.
  const canvas = map.locator('canvas')
  const box = (await canvas.boundingBox())!
  await canvas.click({ position: { x: 4, y: 4 } })
  await expect(map).toBeVisible()
  const unnamed = records
    .filter((record) => !record.name)
    .map((record) => onMap(campus.buildings.find((building) => building.id === record.osm_id)!.anchor))
  const free = await canvas.evaluate(
    (element, list) => {
      const rect = element.getBoundingClientRect()
      return list.find(([u, v]) => document.elementFromPoint(rect.x + u * rect.width, rect.y + v * rect.height) === element) ?? null
    },
    unnamed,
  )
  expect(free, 'an unnamed building not hidden under a name').not.toBeNull()
  await canvas.click({ position: { x: free![0] * box.width, y: free![1] * box.height } })
  await expect(map).toHaveCount(0)
  // No number and no made-up name for a building that has none.
  await expect(readout.locator('.readout__name')).toHaveText('Unnamed building')
  expect(problems).toEqual([])
})

for (const [name, options] of [
  ['desktop-1440x900', { viewport: DESKTOP }],
  ['phone-390x844', PHONE],
  ['landscape-844x390', LANDSCAPE],
] as const) {
  test(`${name}: the full map shows every building name, inside the map and apart`, async ({ browser }) => {
    await withContext(browser, options, async (page) => {
      const problems = collectProblems(page)
      await openCampus(page)
      await startDrive(page)
      await page.getByTestId('minimap').click()
      await expect(page.getByTestId('full-map')).toBeVisible()
      await page.screenshot({ path: `${REPORT_DIR}/full-map-${name}.jpg`, quality: 80 })
      expect(await offscreen(page, ['[data-testid="full-map"] .sheet-dialog__card'])).toEqual([])

      const labels = page.getByTestId('map-name')
      expect((await labels.allTextContents()).sort()).toEqual(NAMED.map((record) => record.name).sort())
      const hidden = await labels.evaluateAll((list) =>
        list.flatMap((label) => {
          const rect = label.getBoundingClientRect()
          const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)
          return label.contains(hit) ? [] : [`${label.textContent} at y ${Math.round(rect.y)} cannot be seen or pressed`]
        }),
      )
      expect.soft(hidden).toEqual([])
      expect.soft(await overlaps(page, ['.fullmap__name']), 'names on top of each other').toEqual([])
      await expect(page.locator('.attribution')).toContainText('© OpenStreetMap contributors')
      expect(problems).toEqual([])
    })
  })
}
