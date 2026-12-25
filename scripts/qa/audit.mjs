/**
 * Captures the ten fixed viewpoints of the visual audit from a built folder.
 *
 *   node scripts/qa/audit.mjs --out reports/visual-qa/realism/after
 *   node scripts/qa/audit.mjs --dist /path/to/old/dist --out reports/visual-qa/realism/before
 *
 * Options: --dist <folder> (dist), --gpu gl|vulkan|swiftshader (gl), --only 04,07, --low, --png.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DESKTOP, frames, launch, openCampus, options, PHONE, serve, setLight } from './browser.mjs'
import { AUDIT_VIEWS } from './views.mjs'

const { dist = 'dist', out = 'test-results/audit', gpu = 'gl', only, low, png } = options()
mkdirSync(out, { recursive: true })
const wanted = only ? String(only).split(',') : null
const views = AUDIT_VIEWS.filter((view) => !wanted || wanted.some((prefix) => view.name.startsWith(prefix)))

const server = await serve(dist)
const browser = await launch(gpu)
const numbers = []
const problems = []

async function capture(group, device) {
  if (!group.length) return
  const context = await browser.newContext(device)
  const page = await context.newPage()
  page.on('pageerror', (error) => problems.push(error.message))
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()))
  await openCampus(page, server.url)
  if (low) await page.locator('[data-testid="toggle-quality"]').evaluate((button) => button.dataset.quality === 'high' && button.click())
  const bare = await page.addStyleTag({ content: '.hud, [data-testid="building-label"] { visibility: hidden !important }' })
  let hidden = true
  for (const view of group) {
    if (hidden === Boolean(view.ui)) {
      await bare.evaluate((style, off) => (style.disabled = off), Boolean(view.ui))
      hidden = !view.ui
    }
    await setLight(page, view.light ?? 'day')
    await page.evaluate((pose) => window.__JEC_WORLD__.view(pose), { position: view.position, target: view.target, fov: view.fov })
    // Shadows and nearby planting follow the camera a frame or two later.
    await frames(page, 12)
    await page.waitForTimeout(700)
    await frames(page, 3)
    const { render, dpr } = await page.evaluate(() => window.__JEC_WORLD__.snapshot())
    numbers.push({ view: view.name, title: view.title, calls: render.calls, triangles: render.triangles, dpr })
    const file = join(out, `${view.name}.${png ? 'png' : 'jpg'}`)
    await page.screenshot({ path: file, scale: 'css', ...(png ? {} : { quality: 88 }) })
  }
  await context.close()
}

try {
  await Promise.all([
    capture(views.filter((view) => !view.phone), DESKTOP),
    capture(views.filter((view) => view.phone), PHONE),
  ])
} finally {
  await browser.close()
  server.close()
}
numbers.sort((a, b) => a.view.localeCompare(b.view))
writeFileSync(join(out, 'numbers.json'), `${JSON.stringify(numbers, null, 2)}\n`)
console.table(numbers.map(({ view, calls, triangles, dpr }) => ({ view, calls, triangles, dpr })))
if (problems.length) {
  console.error(`Problems on the page:\n${[...new Set(problems)].join('\n')}`)
  process.exitCode = 1
}
