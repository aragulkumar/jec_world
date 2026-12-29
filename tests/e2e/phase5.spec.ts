import { expect, test, type Page } from '@playwright/test'
import {
  DESKTOP, HUD, LANDSCAPE, NAMED, PHONE, badge, collectProblems, distance, offscreen, openCampus, overlaps, reportDir, setDetail, snapshot, texels,
  waitForStill, withContext,
} from './helpers'
import { patience } from './renderer'

const REPORT_DIR = reportDir(5)
const VIEWS = [
  ['desktop-1440x900', { viewport: DESKTOP }],
  ['phone-390x844', PHONE],
  ['landscape-844x390', LANDSCAPE],
] as const

const quality = (page: Page) => page.getByTestId('toggle-quality')

for (const [name, options] of VIEWS) {
  test(`${name}: HUD has no overlaps with nothing, the list or details open`, async ({ browser }) => {
    await withContext(browser, options, async (page) => {
      const problems = collectProblems(page)
      await openCampus(page)
      const check = async (state: string) => {
        expect.soft(await offscreen(page, HUD), `${state}: offscreen`).toEqual([])
        expect.soft(await overlaps(page, HUD), `${state}: overlap`).toEqual([])
        await expect(page.locator('.attribution')).toContainText('© OpenStreetMap contributors')
        await page.screenshot({ path: `${REPORT_DIR}/${name}-${state}.png` })
      }
      await check('initial')
      // A name under the bottom bar cannot be read (labels folded to a dot are exempt).
      const hidden = await overlaps(page, ['.map-label:not(.map-label--dot) .map-label__name', '.dock__bar'])
      expect.soft(hidden.filter((entry) => entry.includes('.dock__bar')), 'labels under the bottom bar').toEqual([])
      await page.getByTestId('open-directory').click()
      await check('directory')
      await page.getByTestId('directory-item').nth(1).click()
      await waitForStill(page)
      await check('details')
      await page.getByTestId('close-details').click()
      await page.getByTestId('open-credits').click()
      await expect(page.locator('dialog.credits-dialog')).toBeVisible()
      expect.soft(await offscreen(page, ['.credits-dialog__card']), 'credits offscreen').toEqual([])
      await page.screenshot({ path: `${REPORT_DIR}/${name}-credits.png` })
      expect(problems).toEqual([])
    })
  })

  test(`${name}: visible buttons are at least 24px and reachable`, async ({ browser }) => {
    await withContext(browser, options, async (page) => {
      await openCampus(page)
      const small = await page.locator('.hud button:visible, .hud a.button:visible').evaluateAll((buttons) =>
        buttons.flatMap((button) => {
          // The place strip scrolls sideways; bring each entry into view before testing it.
          button.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'instant' })
          const rect = button.getBoundingClientRect()
          const covered = !button.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2))
          const label = button.textContent?.trim() || button.getAttribute('aria-label')
          // WCAG 2.2 minimum target size; inline links in the attribution line are exempt.
          const tiny = !button.classList.contains('attribution__link') && (rect.width < 24 || rect.height < 24)
          return tiny || covered ? [`${label}: ${rect.width}x${rect.height}${covered ? ' covered' : ''}`] : []
        }),
      )
      expect(small).toEqual([])
    })
  })
}

for (const [name, options] of VIEWS) {
  test(`${name}: header, place strip and intro`, async ({ browser }) => {
    await withContext(browser, options, async (page) => {
      const problems = collectProblems(page)
      await openCampus(page)
      const logo = page.locator('.brand img')
      await expect(logo).toBeVisible()
      expect(await logo.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true)
      await expect(page.getByTestId('campus-status')).toHaveText('Under development')
      const star = page.getByTestId('star-github')
      await expect(star).toBeVisible()
      await expect(star).toHaveAttribute('href', 'https://github.com/aragulkumar/jec_world')
      await expect(page.getByTestId('place')).toHaveText(NAMED.map((record) => record.name))

      // The headline shows on roomy screens only and leaves at the first input.
      const intro = page.getByTestId('intro')
      if (name.startsWith('desktop')) {
        await expect(intro).toBeVisible()
        await page.mouse.click(700, 300)
        await expect(intro).toHaveCount(0)
      } else await expect(intro).toBeHidden()

      await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
      await page.evaluate(() => Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }))
      await page.getByTestId('share').click()
      await expect(page.getByTestId('share-status')).toHaveText('Link copied')
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`${new URL(page.url()).origin}/`)
      await page.screenshot({ path: `${REPORT_DIR}/${name}-header.png` })

      const place = page.getByTestId('place').filter({ hasText: 'University Building' })
      await place.click()
      await expect(place).toHaveAttribute('aria-pressed', 'true')
      await expect(page.getByTestId('details-name')).toHaveText('University Building')
      expect(problems).toEqual([])
    })
  })
}

test('detail toggle changes pixel ratio, shadows and workload, and survives lighting changes', async ({ browser }) => {
  test.setTimeout(patience(150_000))
  await withContext(browser, { viewport: DESKTOP, deviceScaleFactor: 2 }, async (page) => {
    const problems = collectProblems(page)
    await openCampus(page, '?debug')
    await setDetail(page, 'high')
    const high = await snapshot(page)
    expect(high.dpr).toBeCloseTo(1.75)
    expect(texels(high)).toBeGreaterThan(0)

    await quality(page).click()
    await expect(quality(page)).toHaveAttribute('data-quality', 'low')
    await expect(quality(page)).toHaveText('SD')
    await expect(quality(page)).toHaveAccessibleName('Detail: Low')
    // Low detail caps the pixel ratio at 1.25 (src/ui/SceneView.tsx), within the 1.75 budget. Its shaders are compiled first.
    await expect.poll(async () => (await snapshot(page)).dpr, { timeout: patience(60_000) }).toBe(1.25)
    // Phones have shadows too, from smaller maps.
    await expect.poll(async () => texels(await snapshot(page))).toBeLessThan(texels(high) / 3)
    expect(texels(await snapshot(page))).toBeGreaterThan(0)
    await expect.poll(async () => (await snapshot(page)).render.triangles).toBeLessThan(high.render.triangles)
    const low = await snapshot(page)
    await page.screenshot({ path: `${REPORT_DIR}/quality-low.png` })

    // A re-render of the app must not undo the chosen detail level.
    await page.getByTestId('lighting-dusk').click()
    await badge(page, 2).click()
    await waitForStill(page)
    expect((await snapshot(page)).dpr).toBe(1.25)

    await quality(page).click()
    await page.getByTestId('lighting-day').click()
    await expect.poll(async () => (await snapshot(page)).dpr, { timeout: patience(60_000) }).toBeCloseTo(1.75)
    await page.screenshot({ path: `${REPORT_DIR}/quality-high.png` })
    expect(problems).toEqual([])
  })
})

test('without a graphics card the app starts with low detail and fewer pixels', async ({ browser }) => {
  await withContext(browser, { viewport: DESKTOP }, async (page) => {
    await page.addInitScript(() => {
      const { getParameter } = WebGL2RenderingContext.prototype
      const UNMASKED_RENDERER = 0x9246
      WebGL2RenderingContext.prototype.getParameter = function (name) {
        return name === UNMASKED_RENDERER ? 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)' : getParameter.call(this, name)
      }
    })
    const problems = collectProblems(page)
    await openCampus(page, '?debug&adapt')
    await expect(quality(page)).toHaveAttribute('data-quality', 'low')
    expect((await snapshot(page)).dpr).toBeCloseTo(0.5)
    // Whoever wants all detail still gets it.
    const { triangles } = (await snapshot(page)).render
    await quality(page).click()
    await expect(quality(page)).toHaveAttribute('data-quality', 'high')
    await expect.poll(async () => (await snapshot(page)).render.triangles, { timeout: patience(30_000) }).toBeGreaterThan(triangles * 1.5)
    expect(problems).toEqual([])
  })
})

test('with four pictures a second the view comes to rest after a drag as soon as with sixty', async ({ browser }) => {
  await withContext(browser, { viewport: DESKTOP }, async (page) => {
    await page.addInitScript(() => {
      const next = window.requestAnimationFrame.bind(window)
      window.requestAnimationFrame = (callback) => window.setTimeout(() => next(callback), 240)
      window.cancelAnimationFrame = (request) => window.clearTimeout(request)
    })
    await openCampus(page)
    const { camera: before } = await snapshot(page)
    await page.mouse.move(720, 470)
    await page.mouse.down()
    await page.mouse.move(900, 535, { steps: 6 })
    await page.mouse.up()
    await page.waitForTimeout(2500)
    const { camera: rested } = await snapshot(page)
    expect(distance(rested.position, before.position)).toBeGreaterThan(80)
    await page.waitForTimeout(1000)
    expect(distance((await snapshot(page)).camera.position, rested.position)).toBeLessThan(1)
  })
})

test('phone defaults to low detail', async ({ browser }) => {
  await withContext(browser, PHONE, async (page) => {
    await openCampus(page, '?debug')
    await expect(quality(page)).toHaveAttribute('data-quality', 'low')
    expect((await snapshot(page)).dpr).toBe(1.25)
  })
})

test('reduced motion jumps to a building instead of flying and shortens transitions', async ({ browser }) => {
  await withContext(browser, { viewport: DESKTOP, reducedMotion: 'reduce' }, async (page) => {
    const problems = collectProblems(page)
    await openCampus(page)
    // Record the camera target on every frame: a jump shows only the start and end positions.
    await page.evaluate(() => {
      const seen: string[] = []
      ;(window as unknown as { seen: string[] }).seen = seen
      const tick = () => {
        const target = window.__JEC_WORLD__!.snapshot().camera.target.map((value) => value.toFixed(1)).join()
        if (seen.at(-1) !== target) seen.push(target)
        requestAnimationFrame(tick)
      }
      tick()
    })
    const seen = () => page.evaluate(() => (window as unknown as { seen: string[] }).seen)
    await badge(page, 2).click()
    await expect.poll(async () => (await seen()).length).toBeGreaterThan(1)
    await waitForStill(page)
    const targets = await seen()
    expect(targets, 'the camera passed through in-between positions').toHaveLength(2)
    const [from, to] = targets.map((target) => target.split(',').map(Number))
    expect(distance(to, from)).toBeGreaterThan(20)
    const longest = await page.evaluate(() =>
      Math.max(...Array.from(document.querySelectorAll('*'), (element) => parseFloat(getComputedStyle(element).transitionDuration) || 0)),
    )
    expect(longest).toBeLessThan(0.02)
    expect(problems).toEqual([])
  })
})

for (const [name, options] of VIEWS) {
  test(`${name}: without WebGL the message shows and buildings stay browsable`, async ({ browser }) => {
    await withContext(browser, options, async (page) => {
      await page.addInitScript(() => {
        const original = HTMLCanvasElement.prototype.getContext
        HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
          return type.includes('webgl') ? null : (original as (...args: unknown[]) => unknown).call(this, type, ...rest)
        } as typeof original
      })
      const problems = collectProblems(page)
      await page.goto('/', { waitUntil: 'networkidle' })
      const message = page.getByTestId('scene-error')
      await expect(message).toBeVisible()
      await expect(message).toContainText('3D view unavailable')
      await expect(page.locator('.attribution')).toContainText('© OpenStreetMap contributors')
      await page.screenshot({ path: `${REPORT_DIR}/${name}-no-webgl.png` })
      // Badges have no camera to place them, so none may be left piled on the page.
      await expect.soft(page.locator('[data-testid="building-label"]:visible'), 'unplaced badges').toHaveCount(0)
      // There is nothing to walk through without a 3D view.
      await expect.soft(page.getByTestId('mode-walk'), 'walk offered without 3D').toHaveCount(0)
      await page.getByTestId('open-directory').click()
      await expect(page.getByTestId('directory-item')).toHaveCount(18)
      await page.getByTestId('directory-item').first().click()
      await expect(page.getByTestId('details-name')).toHaveText(NAMED[0].name)
      expect(problems).toEqual([])
    })
  })
}

test('a lost graphics context is reported', async ({ page }) => {
  await openCampus(page)
  await page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('.stage canvas')!
    canvas.getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext()
  })
  await expect(page.getByTestId('scene-error')).toContainText('The 3D view stopped')
})
