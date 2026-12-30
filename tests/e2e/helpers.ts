import { mkdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { expect, type Browser, type BrowserContextOptions, type Page } from '@playwright/test'
import type { WorldSnapshot } from '../../src/world/DebugBridge'
import { BY_PROCESSOR, patience } from './renderer'

export const BASE_URL = `http://127.0.0.1:${process.env.E2E_PORT ?? 4173}`
export const NUMBERS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '12', '13', '14', '15', '16', '18', '19', '20', '21']

const read = (path: string) => JSON.parse(readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8'))
const records = read('data/buildings.json').buildings as { number: number; name: string; osm_id: string }[]
const areas = new Map<string, number>(
  (read('data/generated/campus.json').buildings as { id: string; areaM2: number }[]).map((item) => [item.id, item.areaM2]),
)

/** The order the list must use: named buildings A to Z, then unnamed ones from largest to smallest. */
export const DIRECTORY = [...records].sort((a, b) => {
  if (a.name && b.name) return a.name.localeCompare(b.name)
  if (a.name || b.name) return a.name ? -1 : 1
  return areas.get(b.osm_id)! - areas.get(a.osm_id)!
})
export const NAMED = DIRECTORY.filter((record) => record.name)

export const DESKTOP = { width: 1440, height: 900 }
export const PHONE: BrowserContextOptions = {
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
}
export const LANDSCAPE: BrowserContextOptions = { ...PHONE, viewport: { width: 844, height: 390 } }

/** A phase number, or the name of a later feature. */
export function reportDir(phase: number | string): string {
  const name = typeof phase === 'number' ? `phase-${phase}` : phase
  const dir = fileURLToPath(new URL(`../../reports/visual-qa/${name}`, import.meta.url))
  mkdirSync(dir, { recursive: true })
  return dir
}

/** What `collectProblems` finds when the graphics have crashed. The scene starts again by itself, so little else would tell. */
export const CRASH = 'the graphics crashed'

/** Collects console errors, page errors, failed requests and any request leaving the origin. */
export function collectProblems(page: Page): string[] {
  const problems: string[] = []
  page.on('console', (message) => {
    if (message.text().includes('Context Lost')) problems.push(CRASH)
    else if (message.type() === 'error') problems.push(`console: ${message.text()}`)
  })
  page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`))
  page.on('requestfailed', (request) => problems.push(`requestfailed: ${request.url()}`))
  page.on('request', (request) => {
    const url = request.url()
    if (!url.startsWith(BASE_URL) && !url.startsWith('data:') && !url.startsWith('blob:')) problems.push(`external: ${url}`)
  })
  return problems
}

export async function snapshot(page: Page): Promise<WorldSnapshot> {
  return page.evaluate(() => {
    if (!window.__JEC_WORLD__) throw new Error('Debug bridge is not available')
    return window.__JEC_WORLD__.snapshot()
  })
}

export const distance = (a: number[], b: number[]) => Math.hypot(...a.map((value, index) => value - b[index]))

/** Resolves after the page has drawn this many animation frames. */
export const frames = (page: Page, count: number) =>
  page.evaluate(
    (total) =>
      new Promise<void>((resolve) => {
        let left = total
        const tick = () => (--left <= 0 ? resolve() : requestAnimationFrame(tick))
        requestAnimationFrame(tick)
      }),
    count,
  )

/**
 * Waits until a fly-to and its damping have finished: past the flight time, and then until two looks in a row
 * are the same. Every look follows new pictures, which can take seconds in software.
 */
export async function waitForStill(page: Page) {
  await page.waitForTimeout(1500)
  // Badges also move when only the optical centre shifts (focus framing), which the camera position does not show.
  const badges = () =>
    page
      .locator('[data-testid="building-label"]')
      .evaluateAll((list) => list.flatMap((item) => [item.getBoundingClientRect().x, item.getBoundingClientRect().y]))
  // A pixel of tolerance: orbit damping keeps creeping by fractions of a pixel for a long time.
  const same = (a: number[], b: number[]) => a.length === b.length && a.every((value, index) => Math.abs(value - b[index]) < 1)
  let last = await snapshot(page)
  let placed = await badges()
  let still = 0
  await expect
    .poll(
      async () => {
        await Promise.all([page.waitForTimeout(500), frames(page, 2)])
        const next = await snapshot(page)
        const nowPlaced = await badges()
        still = distance(next.camera.position, last.camera.position) < 0.3 && same(nowPlaced, placed) ? still + 1 : 0
        last = next
        placed = nowPlaced
        return still
      },
      { timeout: patience(30_000), intervals: [100] },
    )
    .toBeGreaterThanOrEqual(2)
}

export const badge = (page: Page, number: string | number) =>
  page.locator(`[data-testid="building-label"][data-building-number="${number}"]`)

/** `?debug` keeps the pictures comparable: no opening, and always all pixels. Without a graphics card that would take too long. */
export async function openCampus(page: Page, query = BY_PROCESSOR ? '?debug&adapt' : '?debug') {
  await page.goto(`/${query}`, { waitUntil: 'networkidle' })
  await expect(page.locator('[data-testid="building-label"]')).toHaveCount(NAMED.length)
  // With the first picture; a browser that has to compile every shader takes its time.
  await expect(badge(page, 2)).toBeVisible({ timeout: patience(45_000) })
  await page.waitForFunction(() => Boolean(window.__JEC_WORLD__))
  await page.evaluate(() => document.fonts.ready.then(() => true))
  await page.waitForTimeout(600)
}

/** The size of all shadow maps together, which each detail level has its own of. */
export const texels = (state: WorldSnapshot) => state.lights.reduce((sum, light) => sum + (light.shadowMap ?? 0) ** 2, 0)

/** Switches the detail if need be and waits until the scene is drawn with it: its shaders are compiled first. */
export async function setDetail(page: Page, detail: 'high' | 'low') {
  const button = page.getByTestId('toggle-quality')
  if ((await button.getAttribute('data-quality')) === detail) return
  const before = texels(await snapshot(page))
  await button.click()
  await expect(button).toHaveAttribute('data-quality', detail)
  await expect.poll(async () => texels(await snapshot(page)), { timeout: patience(60_000) }).not.toBe(before)
  // The new shadow maps are there a moment before the first whole picture.
  await expect.poll(async () => (await snapshot(page)).render.triangles, { timeout: patience(60_000) }).toBeGreaterThan(1000)
}

export async function withContext(browser: Browser, options: BrowserContextOptions, run: (page: Page) => Promise<void>) {
  const context = await browser.newContext({ baseURL: BASE_URL, ...options })
  try {
    await run(await context.newPage())
  } finally {
    await context.close()
  }
}

/** Pairs of visible elements whose boxes intersect. Selectors that match nothing are skipped. */
export async function overlaps(page: Page, selectors: string[]): Promise<string[]> {
  return page.evaluate((list) => {
    const boxes = list.flatMap((selector) =>
      Array.from(document.querySelectorAll(selector))
        .filter((element) => element.checkVisibility({ visibilityProperty: true, opacityProperty: true }))
        .map((element) => ({ selector, element, rect: element.getBoundingClientRect() }))
        .filter(({ rect }) => rect.width > 1 && rect.height > 1),
    )
    const found: string[] = []
    for (let i = 0; i < boxes.length; i += 1) {
      for (let j = i + 1; j < boxes.length; j += 1) {
        const a = boxes[i]
        const b = boxes[j]
        if (a.element.contains(b.element) || b.element.contains(a.element)) continue
        const x = Math.min(a.rect.right, b.rect.right) - Math.max(a.rect.left, b.rect.left)
        const y = Math.min(a.rect.bottom, b.rect.bottom) - Math.max(a.rect.top, b.rect.top)
        if (x > 1 && y > 1) found.push(`${a.selector} overlaps ${b.selector} by ${Math.round(x)}x${Math.round(y)}px`)
      }
    }
    return found
  }, selectors)
}

/** Visible elements that stick out of the viewport. */
export async function offscreen(page: Page, selectors: string[]): Promise<string[]> {
  return page.evaluate((list) => {
    return list.flatMap((selector) =>
      Array.from(document.querySelectorAll(selector))
        .filter((element) => element.checkVisibility({ visibilityProperty: true }))
        .flatMap((element) => {
          const rect = element.getBoundingClientRect()
          const inside =
            rect.left >= -1 && rect.top >= -1 && rect.right <= window.innerWidth + 1 && rect.bottom <= window.innerHeight + 1
          return inside ? [] : [`${selector} outside viewport: ${JSON.stringify(rect)}`]
        }),
    )
  }, selectors)
}

export const HUD = [
  '.brand', '.share button', '[data-testid="star-github"]', '.hud__status', '.hud__actions button', '.places',
  '.dock__controls', '.walk-here', '.intro', '.hint', '.attribution', '.panel',
]
