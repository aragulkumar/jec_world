import { expect, test, type Page } from '@playwright/test'
import {
  DIRECTORY, HUD, NUMBERS, PHONE, badge, collectProblems, offscreen, openCampus, overlaps, reportDir, snapshot, distance, waitForStill, withContext,
} from './helpers'

const REPORT_DIR = reportDir(2)

const details = (page: Page) => page.getByTestId('building-details')
const items = (page: Page) => page.getByTestId('directory-item')

async function expectAttribution(page: Page) {
  await expect(page.locator('.attribution')).toBeVisible()
  await expect(page.locator('.attribution')).toContainText('© OpenStreetMap contributors')
  await expect(page.getByRole('link', { name: 'ODbL 1.0' })).toHaveAttribute('href', 'https://opendatacommons.org/licenses/odbl/1-0/')
}

test('a badge selects its building, opens details and flies the camera; close restores focus', async ({ page }) => {
  const problems = collectProblems(page)
  await openCampus(page)
  const before = await snapshot(page)

  await badge(page, 2).click()
  await expect(details(page)).toBeVisible()
  await expect(badge(page, 2)).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('details-name')).toHaveText('Mechanical Department')
  await expect(page.getByTestId('details-floors')).toContainText('3')
  await expect(page.getByTestId('details-floors')).toContainText('Confirmed')
  await expect(page.getByTestId('details-area')).toContainText(/[\d,]+ m²/)
  await expect(page.getByTestId('details-osm')).toContainText('way/1067904821')
  await expect(page.getByTestId('photo-empty')).toBeVisible()
  await expect(page.getByTestId('details-name')).toBeFocused()
  await waitForStill(page)
  const after = await snapshot(page)
  expect(distance(after.camera.target, before.camera.target)).toBeGreaterThan(20)
  await expectAttribution(page)
  await page.screenshot({ path: `${REPORT_DIR}/desktop-details.png` })

  await page.getByTestId('close-details').click()
  await expect(details(page)).toBeHidden()
  await expect(badge(page, 2)).toHaveAttribute('aria-pressed', 'false')
  await expect(badge(page, 2)).toBeFocused()

  await page.getByTestId('reset-view').click()
  await waitForStill(page)
  expect(distance((await snapshot(page)).camera.position, before.camera.position)).toBeLessThan(1)
  expect(problems).toEqual([])
})

test('blank names and unknown floors are shown honestly', async ({ page }) => {
  await openCampus(page)
  await expect(badge(page, 7)).toHaveCount(0)
  await page.getByTestId('open-directory').click()
  await items(page).and(page.locator('[data-building-number="7"]')).click()
  await expect(page.getByTestId('details-name')).toHaveText('Unnamed building')
  await expect(page.getByTestId('details-floors')).toContainText('3')
  await expect(page.getByTestId('details-floors')).toContainText('Estimated')
})

test('clicking a building mesh selects it and clicking empty ground clears it', async ({ page }) => {
  const problems = collectProblems(page)
  await openCampus(page)
  await badge(page, 2).click()
  await waitForStill(page)
  await page.getByTestId('close-details').click()
  await expect(details(page)).toBeHidden()
  // Closing eases the optical centre back from beside the panel to the screen centre.
  await waitForStill(page)

  // The fly-to leaves the building centred, so the screen centre is on its mesh.
  const centre = { x: 720, y: 450 }
  expect(await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.tagName, centre)).toBe('CANVAS')
  await page.mouse.click(centre.x, centre.y)
  await expect(details(page)).toBeVisible()
  await expect(details(page)).toContainText('Mechanical Department')
  await expect(badge(page, 2)).toHaveAttribute('aria-pressed', 'true')
  await page.screenshot({ path: `${REPORT_DIR}/desktop-mesh-selected.png` })

  await waitForStill(page)
  // A drag that starts on the mesh must orbit, not change the selection.
  await page.mouse.move(600, 450)
  await page.mouse.down()
  await page.mouse.move(700, 470, { steps: 8 })
  await page.mouse.up()
  await expect(details(page)).toContainText('Mechanical Department')

  await page.getByTestId('reset-view').click()
  await waitForStill(page)
  // Far top-left of the canvas below the header is sky or bare ground.
  await page.mouse.click(60, 200)
  await expect(details(page)).toBeHidden()
  expect(problems).toEqual([])
})

test('directory lists the 18 buildings by name then size and selects from the list', async ({ page }) => {
  const problems = collectProblems(page)
  await openCampus(page)
  const toggle = page.getByTestId('open-directory')
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  await expect(items(page)).toHaveCount(18)
  const numbers = await items(page).evaluateAll((list) => list.map((item) => item.getAttribute('data-building-number')))
  expect(numbers).toEqual(DIRECTORY.map((record) => String(record.number)))
  expect([...numbers].sort((a, b) => Number(a) - Number(b))).toEqual(NUMBERS)
  await expect(items(page).locator('.directory__name')).toHaveText(DIRECTORY.map((record) => record.name || 'Unnamed building'))
  for (const unused of ['10', '11', '17']) {
    expect(numbers).not.toContain(unused)
    await expect(badge(page, unused)).toHaveCount(0)
  }
  await expect(page.getByTestId('building-directory').locator('.directory__name--blank')).toHaveCount(7)

  await items(page).filter({ hasText: 'CSE' }).click()
  await expect(details(page)).toContainText('CSE')
  await expect(items(page).filter({ hasText: 'CSE' })).toHaveAttribute('aria-current', 'true')
  await expect(page.getByTestId('details-appearance')).toContainText('Based on photo')
  await waitForStill(page)
  await expectAttribution(page)
  expect(await offscreen(page, ['.panel', '.attribution'])).toEqual([])
  expect(await overlaps(page, HUD)).toEqual([])
  await page.screenshot({ path: `${REPORT_DIR}/desktop-directory.png` })
  expect(problems).toEqual([])
})

test('keyboard: open directory, move with arrows, select, and Escape back out', async ({ page }) => {
  const problems = collectProblems(page)
  await openCampus(page)
  const toggle = page.getByTestId('open-directory')
  await toggle.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('building-directory')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Buildings' })).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(items(page).nth(0)).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(items(page).nth(1)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('details-name')).toHaveText(DIRECTORY[1].name)
  await page.keyboard.press('Escape')
  await expect(details(page)).toBeHidden()
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('building-directory')).toBeHidden()
  await expect(toggle).toBeFocused()

  // A focused badge is activated from the keyboard too. From the building chosen before, this one is out of view.
  await page.getByTestId('reset-view').click()
  await waitForStill(page)
  await badge(page, 9).focus()
  await page.keyboard.press('Enter')
  await expect(details(page)).toContainText('EC Department')
  await page.keyboard.press('Escape')
  await expect(badge(page, 9)).toBeFocused()
  expect(problems).toEqual([])
})

test('phone: details and directory use a bottom sheet clear of controls and attribution', async ({ browser }) => {
  await withContext(browser, PHONE, async (page) => {
    const problems = collectProblems(page)
    await openCampus(page)

    await badge(page, 20).tap()
    await expect(details(page)).toBeVisible()
    await waitForStill(page)
    const box = (await details(page).boundingBox())!
    expect(box.width).toBeGreaterThan(390 * 0.85)
    expect(box.y).toBeGreaterThan(844 * 0.3)
    expect(box.y + box.height).toBeGreaterThan(844 * 0.8)
    await expectAttribution(page)
    const chrome = HUD
    expect(await offscreen(page, chrome)).toEqual([])
    await page.screenshot({ path: `${REPORT_DIR}/mobile-details.png` })
    // Acceptance: the sheet must not cover controls or attribution. Soft, so the rest still runs.
    expect.soft(await overlaps(page, chrome), 'details sheet overlap').toEqual([])

    await page.getByTestId('close-details').tap()
    await expect(details(page)).toBeHidden()
    await page.getByTestId('open-directory').tap()
    await expect(page.getByTestId('building-directory')).toBeVisible()
    await expect(items(page)).toHaveCount(18)
    expect.soft(await overlaps(page, chrome), 'directory sheet overlap').toEqual([])
    await page.screenshot({ path: `${REPORT_DIR}/mobile-directory.png` })

    await items(page).nth(17).scrollIntoViewIfNeeded()
    await items(page).nth(17).tap()
    await expect(page.getByTestId('details-osm')).toContainText(DIRECTORY[17].osm_id)
    await expect(page.getByTestId('building-directory')).toBeHidden()
    await page.getByTestId('close-details').tap()
    await expect(details(page)).toBeHidden()
    expect(problems).toEqual([])
  })
})
