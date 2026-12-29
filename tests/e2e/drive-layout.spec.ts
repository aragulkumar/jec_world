/** The driving HUD must fit every shape of screen without anything covering anything else. */
import { expect, test, type Page } from '@playwright/test'
import { collectProblems, DESKTOP, frames, HUD, LANDSCAPE, offscreen, openCampus, overlaps, PHONE, reportDir, withContext } from './helpers'
import { expectDriving } from './drive'
import { patience } from './renderer'

const REPORT_DIR = reportDir('drive')
const VIEWS = [
  ['desktop-1440x900', { viewport: DESKTOP }, false],
  ['phone-390x844', PHONE, true],
  ['landscape-844x390', LANDSCAPE, true],
] as const

const DRIVE_HUD = [
  ...HUD,
  '[data-testid="drive-back"]',
  '.go button',
  '.picker__list',
  '.minimap',
  '.speed',
  '.pill',
  '.hold',
  '.keys',
  '.readout',
]

/** Buttons that are too small to hit, or have something else on top of their middle. The list of places scrolls sideways. */
const unreachable = (page: Page) =>
  page.locator('.hud button:visible, .hud a.button:visible').evaluateAll((buttons) =>
    buttons.flatMap((button) => {
      if (button.closest('.places__list')) return []
      const rect = button.getBoundingClientRect()
      const covered = !button.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2))
      const label = button.getAttribute('aria-label') || button.textContent?.trim()
      const tiny = !button.classList.contains('attribution__link') && (rect.width < 24 || rect.height < 24)
      return tiny || covered ? [`${label}: ${Math.round(rect.width)}x${Math.round(rect.height)}${covered ? ' covered' : ''}`] : []
    }),
  )

for (const [name, options, touch] of VIEWS) {
  test(`${name}: the driving HUD fits, with a destination, its details and the picker`, async ({ browser }) => {
    test.setTimeout(patience(150_000))
    await withContext(browser, options, async (page) => {
      const problems = collectProblems(page)
      await openCampus(page)
      await page.getByTestId('mode-drive').click()
      await expectDriving(page, 'car')

      const check = async (state: string) => {
        expect.soft(await offscreen(page, DRIVE_HUD), `${state}: offscreen`).toEqual([])
        expect.soft(await overlaps(page, DRIVE_HUD), `${state}: overlap`).toEqual([])
        expect.soft(await unreachable(page), `${state}: unreachable buttons`).toEqual([])
        await expect(page.locator('.attribution')).toBeVisible()
        await expect(page.locator('.attribution')).toContainText('© OpenStreetMap contributors')
        await page.screenshot({ path: `${REPORT_DIR}/layout-${name}-${state}.jpg`, quality: 75 })
      }

      for (const pedal of ['left', 'right', 'brake', 'accelerate', 'handbrake', 'horn']) {
        await expect(page.getByTestId(`drive-${pedal}`), pedal).toHaveCount(touch ? 1 : 0)
      }
      await expect(page.getByTestId('drive-hints')).toHaveCount(touch ? 0 : 1)
      await check('driving')

      await page.getByTestId('vehicle-switch').click()
      // The open list may cover controls behind it, but all of it must be on screen and usable.
      expect.soft(await offscreen(page, ['.picker__list']), 'picker offscreen').toEqual([])
      await expect(page.locator('.picker__list button')).toHaveCount(5)
      for (const kind of ['car', 'bicycle', 'motorbike', 'rickshaw', 'bus']) {
        const reachable = await page.getByTestId(`vehicle-${kind}`).evaluate((button) => {
          const rect = button.getBoundingClientRect()
          return button.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2))
        })
        expect.soft(reachable, `picker entry ${kind} is covered`).toBe(true)
      }
      await page.screenshot({ path: `${REPORT_DIR}/layout-${name}-picker.jpg`, quality: 75 })
      await page.keyboard.press('Escape')

      await page.getByTestId('open-directory').click()
      await page.getByTestId('search-input').fill('CSE')
      await page.keyboard.press('Enter')
      await expect(page.getByTestId('walk-readout')).toBeVisible()
      if (await page.getByTestId('building-directory').isVisible()) await page.getByTestId('open-directory').click()
      await check('destination')

      await page.getByTestId('walk-details').click()
      await expect(page.getByTestId('building-details')).toBeVisible()
      expect.soft(await offscreen(page, ['.panel']), 'details offscreen').toEqual([])
      await check('details')
      await page.getByTestId('close-details').click()

      await page.getByTestId('minimap').click()
      await expect(page.getByTestId('full-map')).toBeVisible()
      expect.soft(await offscreen(page, ['[data-testid="close-map"]']), 'map close button offscreen').toEqual([])
      await page.screenshot({ path: `${REPORT_DIR}/layout-${name}-map.jpg`, quality: 75 })
      await page.getByTestId('close-map').click()
      await expect(page.getByTestId('full-map')).toHaveCount(0)

      if (!touch) {
        await page.keyboard.press('h')
        await expect(page.getByTestId('drive-controls')).toBeVisible()
        await page.screenshot({ path: `${REPORT_DIR}/layout-${name}-controls.jpg`, quality: 75 })
        await page.keyboard.press('h')
        await expect(page.getByTestId('drive-controls')).toHaveCount(0)
      }
      await expectDriving(page, 'car')
      expect(problems).toEqual([])
    })
  })
}

test('the pads fit phones, tablets and windows of any shape, driving and walking', async ({ browser }) => {
  test.setTimeout(patience(150_000))
  await withContext(browser, PHONE, async (page) => {
    const problems = collectProblems(page)
    await openCampus(page)
    const WALK_HUD = [...HUD, '.go button', '.minimap', '.joystick', '.walk__buttons button']
    for (const mode of ['walk', 'drive'] as const) {
      await page.setViewportSize({ width: 390, height: 844 })
      await page.getByTestId(`mode-${mode}`).tap()
      if (mode === 'drive') await expectDriving(page, 'car')
      else await expect(page.getByTestId('joystick')).toBeVisible()
      for (const [width, height] of [[320, 568], [360, 640], [412, 915], [600, 960], [820, 1180], [1180, 820], [932, 430], [640, 300]]) {
        await page.setViewportSize({ width, height })
        await frames(page, 3)
        const list = mode === 'drive' ? DRIVE_HUD : WALK_HUD
        expect.soft(await offscreen(page, list), `${mode} ${width}x${height}: offscreen`).toEqual([])
        expect.soft(await overlaps(page, list), `${mode} ${width}x${height}: overlap`).toEqual([])
        expect.soft(await unreachable(page), `${mode} ${width}x${height}: unreachable buttons`).toEqual([])
      }
      await page.screenshot({ path: `${REPORT_DIR}/layout-smallest-${mode}.jpg`, quality: 75 })
      await page.getByTestId(mode === 'drive' ? 'drive-back' : 'walk-exit').tap()
    }
    expect(problems).toEqual([])
  })
})
