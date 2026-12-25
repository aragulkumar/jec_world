import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { expect, test, type Page } from '@playwright/test'

interface WorldSnapshot {
  camera: { position: [number, number, number]; target: [number, number, number]; near: number; far: number; fov: number }
  render: { calls: number; triangles: number; points: number; lines: number }
  shadow: { enabled: boolean; type: number }
}

declare global {
  interface Window {
    __JEC_WORLD__?: { snapshot: () => WorldSnapshot }
  }
}

const BASE_URL = `http://127.0.0.1:${process.env.E2E_PORT ?? 4173}`
const REPORT_DIR = fileURLToPath(new URL('../../reports/visual-qa/phase-1', import.meta.url))
const EXPECTED_NUMBERS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '12', '13', '14', '15', '16', '18', '19', '20', '21']
const EXCLUDED_FOOTPRINTS = ['way/1067904812', 'way/1067904818', 'way/1067904831', 'way/1067904832']

function collectErrors(page: Page): string[] {
  const errors: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`)
  })
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`))
  page.on('requestfailed', (request) => errors.push(`requestfailed: ${request.url()}`))
  return errors
}

async function openCampus(page: Page) {
  await page.goto('/?debug', { waitUntil: 'networkidle' })
  await expect(page.locator('[data-testid="building-label"]')).toHaveCount(10)
  await expect(page.locator('[data-testid="building-label"][data-building-number="2"]')).toBeVisible()
  await page.evaluate(() => document.fonts.ready.then(() => true))
  await page.waitForTimeout(450)
}

async function settle(page: Page, milliseconds = 900) {
  await page.waitForTimeout(milliseconds)
}

async function snapshot(page: Page): Promise<WorldSnapshot> {
  return page.evaluate(() => {
    if (!window.__JEC_WORLD__) throw new Error('Debug bridge is not available')
    return window.__JEC_WORLD__.snapshot()
  })
}

function distance(a: [number, number, number], b: [number, number, number]): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
}

async function labelGeometry(page: Page) {
  return page.locator('[data-testid="building-label"]').evaluateAll((elements) =>
    elements.map((element) => {
      const rect = (element.querySelector('.map-label__name') ?? element).getBoundingClientRect()
      return {
        id: element.getAttribute('data-osm-id') ?? '',
        number: element.getAttribute('data-building-number') ?? '',
        visibility: getComputedStyle(element).visibility,
        dot: element.classList.contains('map-label--dot'),
        left: rect.left,
        top: rect.top,
        right: rect.right,
        bottom: rect.bottom,
        width: rect.width,
        height: rect.height,
      }
    }),
  )
}

/** Name pills must never cover each other. Labels folded to a dot are excluded. */
function expectNoLabelOverlaps(labels: Awaited<ReturnType<typeof labelGeometry>>) {
  const visible = labels.filter((label) => label.visibility === 'visible')
  const pills = visible.filter((label) => !label.dot)
  for (let left = 0; left < pills.length; left += 1) {
    for (let right = left + 1; right < pills.length; right += 1) {
      const a = pills[left]
      const b = pills[right]
      const x = Math.min(a.right, b.right) - Math.max(a.left, b.left)
      const y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
      expect(x > 1 && y > 1, `${a.id} overlaps ${b.id}`).toBe(false)
    }
  }
  return visible
}

interface TouchCdp {
  send(
    method: 'Input.dispatchTouchEvent',
    params: { type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel'; touchPoints: Array<{ x: number; y: number; id: number }> },
  ): Promise<unknown>
}

async function dispatchTouch(
  cdp: TouchCdp,
  type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel',
  touchPoints: Array<{ x: number; y: number; id: number }>,
) {
  await cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
}

test.beforeAll(() => {
  mkdirSync(REPORT_DIR, { recursive: true })
})

test('shows the 10 named labels without overlaps, all 18 buildings in the list, and attribution', async ({ page }) => {
  const errors = collectErrors(page)
  const requests: string[] = []
  page.on('request', (request) => requests.push(request.url()))
  await openCampus(page)

  const labels = await labelGeometry(page)
  expect(labels).toHaveLength(10)
  expect(labels.some((label) => label.number === 'none')).toBe(false)
  for (const excluded of EXCLUDED_FOOTPRINTS) {
    expect(labels.some((label) => label.id === excluded)).toBe(false)
  }
  const visible = expectNoLabelOverlaps(labels)
  expect(visible).toHaveLength(10)

  await expect(page.getByRole('heading', { name: 'JEC World' })).toBeVisible()
  await expect(page.getByTestId('campus-status')).toHaveText('Under development')
  await expect(page.locator('.attribution')).toContainText('© OpenStreetMap contributors')
  await expect(page.getByRole('link', { name: 'ODbL 1.0' })).toHaveAttribute(
    'href',
    'https://opendatacommons.org/licenses/odbl/1-0/',
  )
  await page.screenshot({ path: `${REPORT_DIR}/desktop-initial.png` })
  await page.getByTestId('open-directory').click()
  const items = page.getByTestId('directory-item')
  await expect(items).toHaveCount(18)
  const numbers = await items.evaluateAll((list) => list.map((item) => item.getAttribute('data-building-number') ?? ''))
  expect([...numbers].sort((left, right) => Number(left) - Number(right))).toEqual(EXPECTED_NUMBERS)
  await page.getByTestId('close-directory').click()

  const state = await snapshot(page)
  expect(state.camera.position.every(Number.isFinite)).toBe(true)
  expect(state.camera.fov).toBe(38)
  expect(state.render.calls).toBeGreaterThan(20)
  expect(state.render.triangles).toBeGreaterThan(500)
  expect(state.shadow.enabled).toBe(true)

  expect(requests.every((url) => url.startsWith(BASE_URL))).toBe(true)
  expect(errors).toEqual([])
})

test('orbit, zoom, pan and reset work with mouse controls', async ({ page }) => {
  const errors = collectErrors(page)
  await openCampus(page)
  const initial = await snapshot(page)

  await page.mouse.move(720, 470)
  await page.mouse.down()
  await page.mouse.move(900, 535, { steps: 14 })
  await page.mouse.up()
  await settle(page)
  const afterOrbit = await snapshot(page)
  expect(distance(afterOrbit.camera.position, initial.camera.position)).toBeGreaterThan(80)
  expect(distance(afterOrbit.camera.target, initial.camera.target)).toBeLessThan(5)
  await page.screenshot({ path: `${REPORT_DIR}/desktop-orbit.png` })

  const beforeZoom = await snapshot(page)
  await page.mouse.move(760, 440)
  await page.mouse.wheel(0, -650)
  await settle(page)
  const afterZoom = await snapshot(page)
  expect(distance(afterZoom.camera.position, afterZoom.camera.target)).toBeLessThan(
    distance(beforeZoom.camera.position, beforeZoom.camera.target) - 20,
  )

  await page.mouse.move(760, 440)
  await page.mouse.down({ button: 'right' })
  await page.mouse.move(845, 485, { steps: 10 })
  await page.mouse.up({ button: 'right' })
  await settle(page)
  const afterPan = await snapshot(page)
  expect(distance(afterPan.camera.target, initial.camera.target)).toBeGreaterThan(5)

  await page.getByTestId('reset-view').click()
  await settle(page, 600)
  const afterReset = await snapshot(page)
  expect(distance(afterReset.camera.position, initial.camera.position)).toBeLessThan(1)
  expect(distance(afterReset.camera.target, initial.camera.target)).toBeLessThan(0.5)
  expect(errors).toEqual([])
})

test('phone layout supports touch orbit, pinch zoom, two-finger pan and reset', async ({ browser }) => {
  const context = await browser.newContext({
    baseURL: BASE_URL,
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  })
  const page = await context.newPage()
  const errors = collectErrors(page)
  try {
    await openCampus(page)
    const initial = await snapshot(page)

    const labels = await labelGeometry(page)
    const visible = expectNoLabelOverlaps(labels)
    expect(visible).toHaveLength(10)
    for (const label of visible) {
      expect(label.left).toBeGreaterThanOrEqual(0)
      expect(label.right).toBeLessThanOrEqual(390)
      expect(label.top).toBeGreaterThanOrEqual(0)
      expect(label.bottom).toBeLessThanOrEqual(844)
    }
    const layout = await page.evaluate(() => ({
      scrollX: window.scrollX,
      scrollY: window.scrollY,
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      touchAction: getComputedStyle(document.querySelector('canvas') as HTMLCanvasElement).touchAction,
    }))
    expect(layout.scrollX).toBe(0)
    expect(layout.scrollY).toBe(0)
    expect(layout.scrollWidth).toBeLessThanOrEqual(layout.innerWidth)
    expect(layout.touchAction).toBe('none')
    await expect(page.getByTestId('intro')).toBeHidden()
    await expect(page.locator('.dock')).toBeVisible()
    await page.screenshot({ path: `${REPORT_DIR}/mobile-initial.png` })

    const cdp = await context.newCDPSession(page)

    await dispatchTouch(cdp, 'touchStart', [{ x: 195, y: 590, id: 1 }])
    for (let step = 1; step <= 9; step += 1) {
      await dispatchTouch(cdp, 'touchMove', [{ x: 195 + step * 8, y: 590 + step * 3, id: 1 }])
    }
    await dispatchTouch(cdp, 'touchEnd', [])
    await settle(page)
    const afterOrbit = await snapshot(page)
    expect(distance(afterOrbit.camera.position, initial.camera.position)).toBeGreaterThan(40)
    expect(distance(afterOrbit.camera.target, initial.camera.target)).toBeLessThan(5)

    const beforePinch = await snapshot(page)
    const startDistance = distance(beforePinch.camera.position, beforePinch.camera.target)
    await dispatchTouch(cdp, 'touchStart', [
      { x: 175, y: 590, id: 1 },
      { x: 215, y: 590, id: 2 },
    ])
    for (let step = 1; step <= 9; step += 1) {
      await dispatchTouch(cdp, 'touchMove', [
        { x: 175 - step * 5, y: 590, id: 1 },
        { x: 215 + step * 5, y: 590, id: 2 },
      ])
    }
    await dispatchTouch(cdp, 'touchEnd', [])
    await settle(page)
    const afterPinch = await snapshot(page)
    expect(distance(afterPinch.camera.position, afterPinch.camera.target)).toBeLessThan(startDistance - 100)

    await dispatchTouch(cdp, 'touchStart', [
      { x: 160, y: 590, id: 1 },
      { x: 230, y: 590, id: 2 },
    ])
    for (let step = 1; step <= 9; step += 1) {
      await dispatchTouch(cdp, 'touchMove', [
        { x: 160 + step * 6, y: 590 + step * 2, id: 1 },
        { x: 230 + step * 6, y: 590 + step * 2, id: 2 },
      ])
    }
    await dispatchTouch(cdp, 'touchEnd', [])
    await settle(page)
    const afterPan = await snapshot(page)
    expect(distance(afterPan.camera.target, initial.camera.target)).toBeGreaterThan(5)
    await page.screenshot({ path: `${REPORT_DIR}/mobile-after-touch.png` })

    const scrollAfterTouch = await page.evaluate(() => ({ x: window.scrollX, y: window.scrollY }))
    expect(scrollAfterTouch).toEqual({ x: 0, y: 0 })

    await page.getByTestId('reset-view').click()
    await settle(page, 600)
    const afterReset = await snapshot(page)
    expect(distance(afterReset.camera.position, initial.camera.position)).toBeLessThan(1)
    expect(distance(afterReset.camera.target, initial.camera.target)).toBeLessThan(0.5)
    expect(errors).toEqual([])
  } finally {
    await context.close()
  }
})

test('credits dialog exposes OSM attribution and closes cleanly', async ({ page }) => {
  const errors = collectErrors(page)
  await openCampus(page)

  await page.getByTestId('open-credits').click()
  const dialog = page.locator('dialog.credits-dialog')
  await expect(dialog).toBeVisible()
  await expect(dialog).toContainText('© OpenStreetMap contributors')
  await expect(dialog).toContainText('Open Database License 1.0')
  await expect(dialog).toContainText('unknown floor count is drawn with a default and marked estimated')
  await expect(dialog.getByRole('link', { name: 'Open Database License 1.0' })).toHaveAttribute(
    'href',
    'https://opendatacommons.org/licenses/odbl/1-0/',
  )
  await expect(dialog.getByRole('link', { name: 'SSN World' })).toHaveAttribute('href', 'https://github.com/Itz-mehanth/SSN_3D')
  await page.screenshot({ path: `${REPORT_DIR}/desktop-credits.png` })

  await page.getByRole('button', { name: 'Close credits' }).click()
  await expect(dialog).toBeHidden()

  await page.locator('.attribution__link').click()
  await expect(dialog).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  expect(errors).toEqual([])
})
