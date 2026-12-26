/**
 * Side-by-side captures of two builds: same camera, time of day, window and quality, and a measured difference.
 *
 *   node scripts/qa/compare.mjs --set ground --before /path/to/old/dist --after dist --out reports/visual-qa/realism/compare/6-ground
 *   node scripts/qa/compare.mjs --set regression --before /path/to/old/dist --gpu gl,vulkan --max-change 1 --max-specks 40
 *
 * Both halves are screenshots of the running app. Moving things stand still (reduced motion), so that both show the
 * same moment. With --max-change the run fails if any view differs by more than that many percent of full brightness,
 * with --max-specks if any has that many more pixels standing alone among four much darker or much brighter ones:
 * a shader gone wrong at an edge shows as such dots, often on one kind of graphics card only, and hardly moves the mean.
 * Options: --only name,name  --gpu gl|vulkan|swiftshader or several (gl)  --pages 3  --before-label, --after-label (caption text).
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DESKTOP, frames, launch, openCampus, options, PHONE, serve, setLight } from './browser.mjs'
import { COMPARE_SETS } from './compare-views.mjs'
import { sideBySide } from './sheet.mjs'

const { set, before, after = 'dist', out = 'test-results/compare', only, gpu: cards = 'gl', pages = 3, 'max-change': most, 'max-specks': mostSpecks, 'before-label': was = 'before', 'after-label': now = 'after' } = options()
if (!COMPARE_SETS[set] || !before) throw new Error(`Usage: --before <dist> --set ${Object.keys(COMPARE_SETS).join('|')}`)
const wanted = only ? String(only).split(',') : null
const views = COMPARE_SETS[set].filter(({ name }) => !wanted || wanted.includes(name))
const servers = await Promise.all([before, after].map(serve))
const problems = new Set()
const over = []

/** The kinds of window, and how wide each half of a sheet is; `sharp` is a desktop display with two pixels to a point. */
const WINDOWS = { desktop: DESKTOP, phone: PHONE, sharp: { ...DESKTOP, deviceScaleFactor: 2 } }
const HALF = { desktop: 960, phone: 390, sharp: 960 }
const kindOf = ({ phone, sharp }) => (phone ? 'phone' : sharp ? 'sharp' : 'desktop')
const detailOf = ({ quality, phone }) => quality ?? (phone ? 'low' : 'high')
const orderOf = (view) => `${detailOf(view)} ${view.light ?? 'day'}`

/** One build in one kind of window, with everything that moves standing still. */
async function open(browser, url, kind) {
  const context = await browser.newContext({ ...WINDOWS[kind], reducedMotion: 'reduce' })
  const page = await context.newPage()
  page.on('pageerror', (error) => problems.add(error.message))
  page.on('console', (message) => message.type() === 'error' && problems.add(message.text()))
  await openCampus(page, url)
  await page.addStyleTag({ content: '.hud, [data-testid="building-label"] { visibility: hidden !important }' })
  return page
}

/** The other detail level is on the screen once the card has its shaders; it holds another number of triangles. */
async function setDetail(page, wish) {
  const drawn = await page.evaluate(() => window.__JEC_WORLD__.snapshot().render.triangles)
  if (!(await page.locator('[data-testid="toggle-quality"]').evaluate((button, wish) => button.dataset.quality !== wish && (button.click(), true), wish))) return
  await page.waitForFunction((drawn) => window.__JEC_WORLD__.snapshot().render.triangles !== drawn, drawn, { timeout: 90_000 })
  await page.waitForTimeout(1500)
}

/**
 * Draws until the clouds are painted in full. That is done bit by bit with the pictures that are drawn, and far slower
 * where a picture takes long; so only one page at a time does it.
 */
const paintClouds = (page, pose) =>
  page.evaluate(async (pose) => {
    const from = performance.now()
    for (let count = 1; ; count += 1) {
      window.__JEC_WORLD__.view(pose)
      await new Promise((done) => requestAnimationFrame(done))
      const passed = performance.now() - from
      if (count >= 150 || (passed > 2400 && passed / count < 35)) return
    }
  }, pose)

const looks = new WeakMap()

async function shoot(page, view, queue) {
  const { position, target, fov = 50, light = 'day', sharp } = view
  const pose = { position, target, fov }
  await setDetail(page, detailOf(view))
  await setLight(page, light)
  if (looks.get(page) !== orderOf(view)) {
    looks.set(page, orderOf(view))
    queue.last = queue.last.then(() => paintClouds(page, pose))
    await queue.last
  }
  await page.evaluate((pose) => window.__JEC_WORLD__.view(pose), pose)
  // Shadows, plants and people near the camera follow a few pictures later.
  await frames(page, 12)
  await page.waitForTimeout(600)
  await frames(page, 3)
  const { render } = await page.evaluate(() => window.__JEC_WORLD__.snapshot())
  return { picture: await page.screenshot({ scale: sharp ? 'device' : 'css' }), calls: render.calls, triangles: render.triangles }
}

/** Deals views out in turn, grouped by detail and time of day so that both change as seldom as possible. */
const desktop = views.filter((view) => kindOf(view) === 'desktop').sort((a, b) => orderOf(a).localeCompare(orderOf(b)))
const each = Math.ceil(desktop.length / Math.max(1, Number(pages) - 1))
const hands = Array.from({ length: Math.max(1, Number(pages) - 1) }, (_, hand) => desktop.slice(hand * each, (hand + 1) * each))

/** All views on one graphics card. */
async function run(gpu, folder) {
  mkdirSync(folder, { recursive: true })
  const browser = await launch(gpu)
  const queue = { last: Promise.resolve() }
  const rows = []
  async function work(list, kind) {
    if (!list.length) return
    const both = await Promise.all(servers.map(({ url }) => open(browser, url, kind)))
    for (const view of list) {
      const shots = await Promise.all(both.map((page) => shoot(page, view, queue)))
      const enlarged = view.crop && HALF[kind] / view.crop[2]
      const how = [kind === 'sharp' ? 'desktop at 2x' : kind, view.light ?? 'day', detailOf(view), ...(enlarged > 1 ? [`enlarged ${enlarged.toFixed(1)}x`] : [])].join(', ')
      const { data, mean, changed, specks } = await sideBySide(both[1], shots.map(({ picture }) => picture), [`Before: ${was}`, `After: ${now}  (${how})`], HALF[kind], view.crop)
      const file = `${view.name}.jpg`
      writeFileSync(join(folder, file), Buffer.from(data, 'base64'))
      const [a, b] = shots
      rows.push({ file, title: view.title, conditions: how, changePercent: Number(mean.toFixed(2)), changedPixelsPercent: Number(changed.toFixed(1)), specks, calls: [a.calls, b.calls], triangles: [a.triangles, b.triangles] })
    }
    await Promise.all(both.map((page) => page.context().close()))
  }
  try {
    await Promise.all([...hands.map((list) => work(list, 'desktop')), ...['phone', 'sharp'].map((kind) => work(views.filter((view) => kindOf(view) === kind), kind))])
  } finally {
    await browser.close()
  }

  const order = views.map(({ name }) => `${name}.jpg`)
  const found = [...rows]
  const all = COMPARE_SETS[set].map(({ name }) => `${name}.jpg`)
  if (wanted) {
    // Only some were taken again: keep what is known of the others, as far as they are still in the set.
    try {
      const { pairs } = JSON.parse(readFileSync(join(folder, 'index.json'), 'utf8'))
      found.push(...pairs.filter(({ file }) => !order.includes(file) && all.includes(file)))
    } catch {
      // nothing there yet
    }
  }
  found.sort((a, b) => all.indexOf(a.file) - all.indexOf(b.file))
  writeFileSync(join(folder, 'index.json'), `${JSON.stringify({ set, before: was, after: now, gpu, pairs: found }, null, 2)}\n`)
  console.log(gpu)
  console.table(rows.map(({ file, conditions, changePercent, changedPixelsPercent, specks, calls, triangles }) => ({ file, conditions, changePercent, changedPixelsPercent, specks: specks.join(' > '), calls: calls.join(' > '), triangles: triangles.join(' > ') })))
  for (const { file, changePercent, specks } of rows) {
    if (most !== undefined && changePercent > Number(most)) over.push(`${gpu} ${file}: ${changePercent} % change`)
    if (mostSpecks !== undefined && specks[1] - specks[0] > Number(mostSpecks)) over.push(`${gpu} ${file}: ${specks[1] - specks[0]} more pixels stand alone`)
  }
}

const list = String(cards).split(',')
try {
  // Both cards work at the same time; what is drawn does not depend on how long it takes.
  await Promise.all(list.map((gpu) => run(gpu, list.length > 1 ? join(out, gpu) : out)))
} finally {
  for (const server of servers) server.close()
}
if (problems.size) console.error(`Problems on the pages:\n${[...problems].join('\n')}`)
if (over.length) console.error(`Over the limit:\n${over.join('\n')}`)
if (problems.size || over.length) process.exitCode = 1
