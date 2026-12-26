/**
 * Side-by-side captures of two builds: same camera, time of day, window and quality, and a measured difference.
 *
 *   node scripts/qa/compare.mjs --set ground --before /path/to/old/dist --after dist --out reports/visual-qa/realism/compare/6-ground
 *   node scripts/qa/compare.mjs --set regression --before /path/to/old/dist --max-change 1
 *
 * Both halves are screenshots of the running app. Moving things stand still (reduced motion), so that both show the
 * same moment. With --max-change the run fails if any view differs by more than that many percent of full brightness.
 * Options: --only name,name  --gpu gl|vulkan|swiftshader (gl)  --pages 3  --before-label, --after-label (caption text).
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DESKTOP, frames, launch, openCampus, options, PHONE, serve, setLight } from './browser.mjs'
import { COMPARE_SETS } from './compare-views.mjs'

const { set, before, after = 'dist', out = 'test-results/compare', only, gpu = 'gl', pages = 3, 'max-change': most, 'before-label': was = 'before', 'after-label': now = 'after' } = options()
if (!COMPARE_SETS[set] || !before) throw new Error(`Usage: --before <dist> --set ${Object.keys(COMPARE_SETS).join('|')}`)
const wanted = only ? String(only).split(',') : null
const views = COMPARE_SETS[set].filter(({ name }) => !wanted || wanted.includes(name))
mkdirSync(out, { recursive: true })

const servers = await Promise.all([before, after].map(serve))
const browser = await launch(gpu)
const problems = new Set()

/** One build in one kind of window, with everything that moves standing still. */
async function open(url, phone) {
  const context = await browser.newContext({ ...(phone ? PHONE : DESKTOP), reducedMotion: 'reduce' })
  const page = await context.newPage()
  page.on('pageerror', (error) => problems.add(error.message))
  page.on('console', (message) => message.type() === 'error' && problems.add(message.text()))
  await openCampus(page, url)
  await page.addStyleTag({ content: '.hud, [data-testid="building-label"] { visibility: hidden !important }' })
  return page
}

async function shoot(page, { position, target, fov = 50, light = 'day', quality }) {
  if (quality) await page.locator('[data-testid="toggle-quality"]').evaluate((button, wish) => button.dataset.quality !== wish && button.click(), quality)
  await setLight(page, light)
  await page.evaluate((pose) => window.__JEC_WORLD__.view(pose), { position, target, fov })
  // Shadows, plants and people near the camera follow a few pictures later.
  await frames(page, 12)
  await page.waitForTimeout(600)
  await frames(page, 3)
  const { render } = await page.evaluate(() => window.__JEC_WORLD__.snapshot())
  return { picture: await page.screenshot({ scale: 'css' }), calls: render.calls, triangles: render.triangles }
}

/** Puts both pictures beside each other under one line of text and measures how far they are apart. */
async function join2(page, pictures, captions, phone) {
  return page.evaluate(
    async ({ sources, captions, half }) => {
      const images = await Promise.all(sources.map(async (data) => createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob())))
      const [width, height] = [half, Math.round((half * images[0].height) / images[0].width)]
      const [bar, gap] = [30, 4]
      const sheet = new OffscreenCanvas(width * 2 + gap, height + bar)
      const context = sheet.getContext('2d')
      context.fillStyle = '#fff'
      context.fillRect(0, 0, sheet.width, sheet.height)
      context.imageSmoothingQuality = 'high'
      const pixels = images.map((image, index) => {
        context.drawImage(image, index * (width + gap), bar, width, height)
        context.fillStyle = '#111'
        context.font = `600 ${half < 700 ? 13 : 16}px sans-serif`
        context.fillText(captions[index], index * (width + gap) + 8, 21, width - 16)
        return context.getImageData(index * (width + gap), bar, width, height).data
      })
      let [sum, changed] = [0, 0]
      for (let at = 0; at < pixels[0].length; at += 4) {
        const off = Math.abs(pixels[0][at] - pixels[1][at]) + Math.abs(pixels[0][at + 1] - pixels[1][at + 1]) + Math.abs(pixels[0][at + 2] - pixels[1][at + 2])
        sum += off
        if (off > 36) changed += 1
      }
      const count = pixels[0].length / 4
      const blob = await sheet.convertToBlob({ type: 'image/jpeg', quality: 0.84 })
      const bytes = new Uint8Array(await blob.arrayBuffer())
      let text = ''
      for (let at = 0; at < bytes.length; at += 32768) text += String.fromCharCode(...bytes.subarray(at, at + 32768))
      return { data: btoa(text), mean: (sum / count / 765) * 100, changed: (changed / count) * 100 }
    },
    { sources: pictures.map((picture) => picture.toString('base64')), captions, half: phone ? 390 : 960 },
  )
}

const rows = []
async function work(list, phone) {
  if (!list.length) return
  const both = await Promise.all(servers.map(({ url }) => open(url, phone)))
  for (const view of list) {
    const shots = await Promise.all(both.map((page) => shoot(page, view)))
    const how = [phone ? 'phone' : 'desktop', view.light ?? 'day', view.quality ?? (phone ? 'low' : 'high')].join(', ')
    const { data, mean, changed } = await join2(both[1], shots.map(({ picture }) => picture), [`Before: ${was}`, `After: ${now}  (${how})`], phone)
    const file = `${view.name}.jpg`
    writeFileSync(join(out, file), Buffer.from(data, 'base64'))
    const [a, b] = shots
    rows.push({ file, title: view.title, conditions: how, changePercent: Number(mean.toFixed(2)), changedPixelsPercent: Number(changed.toFixed(1)), calls: [a.calls, b.calls], triangles: [a.triangles, b.triangles] })
  }
  await Promise.all(both.map((page) => page.context().close()))
}

/** Deals views out in turn, grouped by time of day so that the light changes as seldom as possible. */
const desktop = views.filter((view) => !view.phone).sort((a, b) => (a.light ?? 'day').localeCompare(b.light ?? 'day'))
const each = Math.ceil(desktop.length / Math.max(1, Number(pages) - 1))
const hands = Array.from({ length: Math.max(1, Number(pages) - 1) }, (_, hand) => desktop.slice(hand * each, (hand + 1) * each))
try {
  await Promise.all([...hands.map((list) => work(list, false)), work(views.filter((view) => view.phone), true)])
} finally {
  await browser.close()
  for (const server of servers) server.close()
}

const order = views.map(({ name }) => `${name}.jpg`)
const found = [...rows]
if (wanted) {
  // Only some were taken again: keep what is known of the others.
  try {
    const { pairs } = JSON.parse(readFileSync(join(out, 'index.json'), 'utf8'))
    found.push(...pairs.filter(({ file }) => !order.includes(file)))
    order.push(...pairs.map(({ file }) => file).filter((file) => !order.includes(file)))
  } catch {
    // nothing there yet
  }
}
const all = COMPARE_SETS[set].map(({ name }) => `${name}.jpg`)
found.sort((a, b) => all.indexOf(a.file) - all.indexOf(b.file))
writeFileSync(join(out, 'index.json'), `${JSON.stringify({ set, before: was, after: now, gpu, pairs: found }, null, 2)}\n`)
console.table(rows.map(({ file, conditions, changePercent, changedPixelsPercent, calls, triangles }) => ({ file, conditions, changePercent, changedPixelsPercent, calls: calls.join(' > '), triangles: triangles.join(' > ') })))
if (problems.size) console.error(`Problems on the pages:\n${[...problems].join('\n')}`)
const over = most === undefined ? [] : rows.filter(({ changePercent }) => changePercent > Number(most))
if (over.length) console.error(`More than ${most} % change: ${over.map(({ file }) => file).join(', ')}`)
if (problems.size || over.length) process.exitCode = 1
