/**
 * What a visitor without a graphics card gets, where the browser's own software works out every pixel.
 *
 *   node scripts/qa/processor.mjs "phase 10=/path/to/its/dist" "this build=dist" --out report.json --pairs folder
 *
 * For each build: when the first picture of the opening is there and when the opening is over, then the time of a
 * finished picture at four places, with the detail and the pixels the app chooses by itself. The builds take turns, a few
 * pictures at a time with a rest after them: a laptop gets hot within ten seconds of this, and then a third slower. --pairs
 * puts the last two builds beside each other, with everything that moves standing still. It needs the machine for itself.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { DESKTOP, launch, options, serve } from './browser.mjs'
import { sideBySide } from './sheet.mjs'
import { BENCH_VIEWS } from './views.mjs'

const { out, pairs } = options()
const words = process.argv.slice(2).filter((word, index, all) => !word.startsWith('--') && !all[index - 1]?.startsWith('--'))
const builds = words.map((word) => (word.includes('=') ? word.split('=') : [basename(resolve(word)), word]))
if (!builds.length || (pairs && builds.length < 2)) throw new Error('Usage: node scripts/qa/processor.mjs [<name>=]<dist> ... [--out file] [--pairs folder]')

/** From high up the overview camera sees nothing nearer than a fiftieth of the way to what it looks at. */
const seen = ({ name, title, position, target, fov }) => {
  const away = Math.hypot(...position.map((value, axis) => value - target[axis]))
  return { name, title, pose: { position, target, fov, near: position[1] > 30 ? away * 0.02 : 0.5 } }
}
const MEASURED = BENCH_VIEWS.filter(({ name }) => ['aerial', 'campus', 'street', 'gate'].includes(name)).map(seen)
const SHOWN = [...MEASURED, seen({ name: 'lake', title: 'Lake', position: [1108, 721, -227], target: [200, 0, -200], fov: 38 })]
const ROUNDS = 3
/** Seconds to cool down before an opening. */
const COOL_S = 25
const LONG = { timeout: 240_000 }
const rest = (seconds) => new Promise((done) => setTimeout(done, seconds * 1000))

/** Everything as a visitor finds it, in a browser that has seen nothing yet: from the first request to the end of the opening. */
async function opening(url) {
  await rest(COOL_S)
  const browser = await launch('swiftshader')
  const page = await browser.newPage(DESKTOP)
  const from = Date.now()
  await page.goto(url)
  await page.waitForFunction(() => document.querySelector('.stage canvas') && !document.querySelector('[data-testid="scene-loading"]'), null, LONG)
  const firstPictureMs = Date.now() - from
  await page.waitForFunction(() => !document.querySelector('.app').dataset.flight, null, LONG)
  const overMs = Date.now() - from
  await browser.close()
  return { firstPictureMs, overMs }
}

/** Without the opening, but as for a visitor (`&adapt`) the app may draw fewer pixels. It draws only when it is its turn. */
async function open(browser, url, more = {}) {
  const page = await browser.newPage({ ...DESKTOP, ...more })
  await page.addInitScript(() => {
    const next = window.requestAnimationFrame.bind(window)
    const waiting = []
    let drawing = true
    window.requestAnimationFrame = (callback) => (drawing ? next(callback) : waiting.push(callback))
    window.__TURN__ = (mine) => {
      drawing = mine
      if (mine) for (const callback of waiting.splice(0)) next(callback)
    }
  })
  await page.goto(`${url}/?debug&adapt`)
  await page.waitForFunction(() => window.__JEC_WORLD__?.snapshot().render.triangles > 1000, null, LONG)
  await page.waitForTimeout(3000)
  await page.evaluate(() => window.__TURN__(false))
  return page
}

/** Draws `count` pictures from a place, rests for as long, and returns how long each took. */
async function draw(page, pose, count) {
  const times = await page.evaluate(
    async ({ pose, count }) => {
      const gl = document.querySelector('.stage canvas').getContext('webgl2')
      const times = []
      window.__TURN__(true)
      while (times.length < count) {
        const from = performance.now()
        window.__JEC_WORLD__.view(pose)
        await new Promise((done) => requestAnimationFrame(done))
        // Reading a pixel back waits until the picture is really finished.
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
        times.push(performance.now() - from)
      }
      window.__TURN__(false)
      return times
    },
    { pose, count },
  )
  await rest(Math.max(1, times.reduce((sum, time) => sum + time, 0) / 1000))
  return times
}

async function measure(browser, urls) {
  const pages = await Promise.all(urls.map((url) => open(browser, url)))
  const found = pages.map(() => ({}))
  for (const { name, pose } of MEASURED) {
    const times = pages.map(() => [])
    // Shadows and plants near the camera follow a few pictures later.
    for (const page of pages) await draw(page, pose, 6)
    for (let round = 0; round < ROUNDS; round += 1) for (const [at, page] of pages.entries()) times[at].push(...(await draw(page, pose, 3)).slice(1))
    for (const [at, page] of pages.entries()) {
      const frameMs = Math.round(times[at].sort((a, b) => a - b)[Math.floor(times[at].length / 2)])
      const { calls, triangles } = await page.evaluate(() => window.__JEC_WORLD__.snapshot().render)
      found[at][name] = { frameMs, fps: Number((1000 / frameMs).toFixed(1)), calls, triangles }
    }
  }
  return Promise.all(
    pages.map(async (page, at) => {
      const detail = await page.getByTestId('toggle-quality').getAttribute('data-quality')
      const pixels = await page.evaluate(() => [document.querySelector('.stage canvas').width, document.querySelector('.stage canvas').height])
      await page.close()
      return { detail, pixels, views: found[at] }
    }),
  )
}

/** All places with nothing but the scene in the picture, and everything in it standing still. */
async function shoot(browser, url) {
  const page = await open(browser, url, { reducedMotion: 'reduce' })
  await page.addStyleTag({ content: '.hud, [data-testid="building-label"] { visibility: hidden !important }' })
  const pictures = []
  for (const { pose } of SHOWN) {
    // The clouds are painted bit by bit with the pictures.
    await draw(page, pose, pose.near > 0.5 ? 8 : 24)
    pictures.push(await page.screenshot())
  }
  await page.close()
  return pictures
}

const servers = await Promise.all(builds.map(([, folder]) => serve(folder)))
const urls = servers.map(({ url }) => url)
const report = {}
try {
  for (const [at, [name]] of builds.entries()) report[name] = { opening: await opening(urls[at]) }
  await rest(COOL_S)
  const browser = await launch('swiftshader')
  for (const [at, found] of (await measure(browser, urls)).entries()) Object.assign(report[builds[at][0]], found)

  if (pairs) {
    const both = []
    for (const at of [builds.length - 2, builds.length - 1]) both.push({ name: builds[at][0], ...report[builds[at][0]], pictures: await shoot(browser, urls[at]) })
    const page = await browser.newPage()
    mkdirSync(pairs, { recursive: true })
    const list = []
    for (const [index, { name: view, title }] of SHOWN.entries()) {
      const captions = both.map(({ name, detail, pixels, views }, side) => `${side ? 'After' : 'Before'}: ${name}${views[view] ? `, ${views[view].frameMs} ms a picture` : ''} (${detail} detail, ${pixels.join(' × ')})`)
      const { data, changed } = await sideBySide(page, both.map(({ pictures }) => pictures[index]), captions, 960)
      const file = `${String(index + 1).padStart(2, '0')}-${view}.jpg`
      writeFileSync(join(pairs, file), Buffer.from(data, 'base64'))
      const each = (value) => (view in both[0].views ? { [value]: both.map(({ views }) => views[view][value]) } : {})
      list.push({ file, title, conditions: 'desktop, day, no graphics card', changedPixelsPercent: Number(changed.toFixed(1)), ...each('frameMs'), ...each('calls'), ...each('triangles') })
    }
    writeFileSync(join(pairs, 'index.json'), `${JSON.stringify({ set: 'processor', before: both[0].name, after: both[1].name, gpu: 'swiftshader', pairs: list }, null, 2)}\n`)
  }
  await browser.close()
} finally {
  for (const server of servers) server.close()
}

console.table(
  Object.entries(report).map(([build, { opening, detail, pixels, views }]) => ({
    build, ...opening, detail, pixels: pixels.join(' × '), ...Object.fromEntries(Object.entries(views).map(([view, { frameMs, fps }]) => [view, `${frameMs} ms, ${fps} FPS`])),
  })),
)
if (out) {
  mkdirSync(dirname(out), { recursive: true })
  writeFileSync(out, `${JSON.stringify({ renderer: 'SwiftShader', window: '1440 × 900', builds: report }, null, 2)}\n`)
}
