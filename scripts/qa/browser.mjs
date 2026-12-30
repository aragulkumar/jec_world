/** Shared plumbing of the QA tools: a static server for a built folder and a browser on a real GPU. */
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, normalize, resolve } from 'node:path'
import { gzipSync } from 'node:zlib'
import { chromium } from '@playwright/test'

const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
  '.wasm': 'application/wasm',
  '.ktx2': 'image/ktx2',
}

/** Serves a built folder on a free port of this machine only; with `gzip` in the size a web host would send. */
export async function serve(folder, { gzip = false } = {}) {
  const root = resolve(folder)
  const packed = new Map()
  if (!existsSync(join(root, 'index.html'))) throw new Error(`${root} has no index.html; run pnpm build first`)
  const server = createServer((request, response) => {
    const path = normalize(decodeURIComponent(new URL(request.url, 'http://localhost').pathname))
    let file = join(root, path)
    if (!file.startsWith(root)) return void response.writeHead(403).end()
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html')
    if (!existsSync(file)) return void response.writeHead(404).end()
    const headers = { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }
    if (gzip && /\.(js|css|html|svg|json)$/.test(file)) {
      if (!packed.has(file)) packed.set(file, gzipSync(readFileSync(file)))
      return void response.writeHead(200, { ...headers, 'content-encoding': 'gzip' }).end(packed.get(file))
    }
    response.writeHead(200, headers)
    createReadStream(file).pipe(response)
  })
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  return { url: `http://127.0.0.1:${server.address().port}`, close: () => server.close() }
}

/**
 * `vulkan` is the discrete GPU here and `gl` the integrated one, where the machine has both.
 * `swiftshader` needs no GPU: its pictures are right, its timings mean nothing for real devices.
 */
const GPU_FLAGS = {
  vulkan: ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist'],
  gl: ['--use-angle=gl-egl', '--ignore-gpu-blocklist'],
  swiftshader: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
}

export async function launch(gpu = 'gl', extra = []) {
  if (gpu === 'd3d11' && process.env.WINDOWS_BROWSER) return chromium.connect(process.env.WINDOWS_BROWSER)
  if (!GPU_FLAGS[gpu]) throw new Error(`Unknown --gpu ${gpu}: use ${Object.keys(GPU_FLAGS).join(', ')}`)
  const system = process.env.CHROMIUM_PATH ?? (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined)
  return chromium.launch({
    headless: true,
    ...(system ? { executablePath: system } : {}),
    args: ['--no-sandbox', '--disable-dev-shm-usage', ...GPU_FLAGS[gpu], ...extra],
  })
}

export const DESKTOP = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 }
export const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }

/** `--name value` pairs and bare `--flags`. */
export function options(argv = process.argv.slice(2)) {
  const found = {}
  for (let index = 0; index < argv.length; index += 1) {
    if (!argv[index].startsWith('--')) continue
    const next = argv[index + 1]
    found[argv[index].slice(2)] = next === undefined || next.startsWith('--') ? true : argv[(index += 1)]
  }
  return found
}

/** Opens the app with its debug bridge and waits until the campus stands. */
export async function openCampus(page, url) {
  await page.goto(`${url}/?debug`, { waitUntil: 'networkidle' })
  // Pages opened together share one process that compiles their shaders, one after another.
  await page.waitForFunction(() => Boolean(window.__JEC_WORLD__), null, { timeout: 90_000 })
  await page.evaluate(() => document.fonts.ready.then(() => true))
  await page.waitForTimeout(500)
}

/** Resolves after the page has had `count` animation frames. */
export const frames = (page, count) =>
  page.evaluate(
    (total) =>
      new Promise((done) => {
        let left = total
        const tick = () => (--left <= 0 ? done() : requestAnimationFrame(tick))
        requestAnimationFrame(tick)
      }),
    count,
  )

/** Builds from before the light had five times of day show the nearest one they have. */
const NEAREST = { noon: 'day', golden: 'dusk' }

/** A time of day through the interface, as a visitor would choose it; waits until the light and the clouds have settled. */
export async function setLight(page, light) {
  let button = page.locator(`[data-testid="lighting-${light}"]`)
  if ((await button.count()) === 0) button = page.locator(`[data-testid="lighting-${NEAREST[light]}"]`)
  if ((await button.getAttribute('aria-pressed')) !== 'true') await button.evaluate((element) => element.click())
  await page.waitForTimeout(300)
  await page.waitForFunction(() => {
    const { lightSettled, skySettled } = window.__JEC_WORLD__.snapshot()
    return lightSettled !== false && skySettled !== false
  })
}
