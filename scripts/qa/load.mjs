/**
 * Loading time of one or more built folders, as on a first visit: a new browser each time, with no compiled shaders kept.
 *
 *   node scripts/qa/load.mjs dist /path/to/old/dist --out reports/performance/load.json
 *
 * Reports the median of --runs (3) for a desktop and a phone profile (processor slowed four times): when the interface
 * is there, when the first picture of the whole campus is finished, when it is drawn with everything in place, script
 * time, and bytes sent (uncompressed and with gzip). Files come from this machine, so the network counts for nothing;
 * --net 10 sends them as over a mobile connection of 10 Mbit/s with 60 ms to the server.
 *
 * --visitor comes from another site and gets the opening: then the first picture is the plan of the campus, and it is
 * complete when the buildings begin to rise. Without it the page is the one the tests use, which has no opening.
 */
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { gzipSync } from 'node:zlib'
import { DESKTOP, launch, options, PHONE, serve } from './browser.mjs'

const { out, gpu = 'gl', runs = 3, net, visitor } = options()
const folders = process.argv.slice(2).filter((word, index, all) => !word.startsWith('--') && !all[index - 1]?.startsWith('--'))
if (!folders.length) throw new Error('Usage: node scripts/qa/load.mjs <dist> [<dist> ...] [--out file]')
// The driver of Intel and AMD cards keeps compiled shaders of its own.
process.env.MESA_SHADER_CACHE_DISABLE = 'true'

/**
 * Runs in the page before the app: notes when a picture with many draw calls was finished by the graphics card. In the
 * opening the plan takes fewer calls than the campus on it, so there the loading message and a leap in calls count.
 */
function watch(opening) {
  const seen = { interface: null, first: null, last: null }
  window.__LOAD__ = seen
  let plan = 0
  new MutationObserver((_changes, observer) => {
    // React replaces the message that comes with the page.
    if (!document.getElementById('root')?.childElementCount || document.querySelector('.boot')) return
    seen.interface = performance.now()
    observer.disconnect()
  }).observe(document, { childList: true, subtree: true })
  const nextFrame = window.requestAnimationFrame.bind(window)
  const getContext = HTMLCanvasElement.prototype.getContext
  let gl = null
  let draws = 0
  HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
    const found = getContext.call(this, type, ...rest)
    if (type === 'webgl2' && found && !found.counted) {
      // The app first tries on a small canvas whether there is WebGL at all; the one that draws counts.
      found.counted = true
      for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
        const original = found[name]
        found[name] = (...args) => {
          gl = found
          draws += 1
          return original.apply(found, args)
        }
      }
    }
    return found
  }
  window.requestAnimationFrame = (callback) =>
    nextFrame((time) => {
      draws = 0
      callback(time)
      if (!gl || draws < (opening ? 5 : 20)) return
      if (opening && (seen.last !== null || !document.querySelector('.stage canvas') || document.querySelector('[data-testid="scene-loading"]'))) return
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
      if (opening) {
        seen.first ??= performance.now()
        plan ||= draws
        if (draws > plan * 2.5) seen.last = performance.now()
        return
      }
      seen.last = performance.now()
      seen.first ??= seen.last
    })
}

async function visit(url, device, slowdown) {
  const browser = await launch(gpu, ['--disable-gpu-shader-disk-cache', '--disable-gpu-program-cache'])
  try {
    const context = await browser.newContext(device)
    const page = await context.newPage()
    const session = await context.newCDPSession(page)
    await page.addInitScript(watch, Boolean(visitor))
    await session.send('Performance.enable')
    if (slowdown > 1) await session.send('Emulation.setCPUThrottlingRate', { rate: slowdown })
    if (net) await session.send('Network.emulateNetworkConditions', { offline: false, latency: 60, downloadThroughput: (Number(net) * 1e6) / 8, uploadThroughput: 4e5 })
    if (visitor) {
      // Within one site the browser first clears away the empty page before, for most of a second.
      await page.goto(`${url.replace('127.0.0.1', 'localhost')}/brand/jec-logo.png`)
      await page.waitForTimeout(300)
      await page.goto(url)
      await page.waitForFunction(() => window.__LOAD__.last !== null, null, { timeout: 60_000 })
    } else await page.goto(`${url}/?debug`)
    await page.waitForFunction(() => window.__LOAD__.first !== null, null, { timeout: 60_000 })
    // In place once the clouds, where a build has them, are painted in full.
    await page.waitForFunction(() => window.__JEC_WORLD__?.snapshot().skySettled !== false, null, { timeout: 60_000 })
    const seen = await page.evaluate(() => window.__LOAD__)
    const { metrics } = await session.send('Performance.getMetrics')
    return { interfaceMs: seen.interface, firstPictureMs: seen.first, completeMs: seen.last, scriptMs: metrics.find(({ name }) => name === 'ScriptDuration').value * 1000 }
  } finally {
    await browser.close()
  }
}

const files = (folder) => readdirSync(folder).flatMap((name) => (statSync(join(folder, name)).isDirectory() ? files(join(folder, name)) : [join(folder, name)]))
const middle = (values) => Math.round([...values].sort((a, b) => a - b)[Math.floor(values.length / 2)])

const found = {}
for (const folder of folders) found[basename(resolve(folder))] = { folder, desktop: [], phone: [] }
const servers = Object.fromEntries(await Promise.all(Object.entries(found).map(async ([name, { folder }]) => [name, await serve(folder, { gzip: Boolean(net) })])))
// The first browser finds the graphics card asleep: that visit does not count.
await visit(Object.values(servers)[0].url, DESKTOP, 1)
// Builds take turns, so that a change in the machine's clock hits all of them.
for (let run = 0; run < Number(runs); run += 1) {
  for (const [name, record] of Object.entries(found)) {
    record.desktop.push(await visit(servers[name].url, DESKTOP, 1))
    record.phone.push(await visit(servers[name].url, PHONE, 4))
  }
}
for (const server of Object.values(servers)) server.close()

const report = Object.fromEntries(
  Object.entries(found).map(([name, { folder, desktop, phone }]) => {
    const scripts = files(resolve(folder)).filter((file) => /\.(js|css|html|woff2)$/.test(file)).map((file) => readFileSync(file))
    const sum = (list) => Math.round(list.reduce((total, { length }) => total + length, 0) / 1024)
    const median = (list) => Object.fromEntries(Object.keys(list[0]).map((key) => [key, middle(list.map((one) => one[key]))]))
    return [name, { desktop: median(desktop), phone: median(phone), kilobytes: { plain: sum(scripts), gzip: sum(scripts.map((data) => gzipSync(data))) } }]
  }),
)
console.table(Object.entries(report).flatMap(([name, { desktop, phone, kilobytes }]) => [{ build: name, profile: 'desktop', ...desktop, gzipKB: kilobytes.gzip }, { build: name, profile: 'phone', ...phone, gzipKB: kilobytes.gzip }]))
if (out) {
  mkdirSync(dirname(out), { recursive: true })
  writeFileSync(out, `${JSON.stringify({ gpu, runs: Number(runs), mbits: net ? Number(net) : null, opening: Boolean(visitor), builds: report }, null, 2)}\n`)
}
