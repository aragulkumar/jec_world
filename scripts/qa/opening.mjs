/**
 * What a visitor sees in the first seconds: the screen of two builds at the same moments after the address was
 * opened from another site, in a new browser that has compiled nothing yet.
 *
 *   node scripts/qa/opening.mjs --before /path/to/old/dist --after dist --out opening.jpg
 *
 * Options: --phone (processor slowed four times)  --at 1,2,3,4,5,6 (seconds)  --gpu gl|vulkan|swiftshader (gl)
 *          --before-label, --after-label (caption text).
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { DESKTOP, launch, options, PHONE, serve } from './browser.mjs'

const { before, after = 'dist', out = 'test-results/opening.jpg', phone = false, at = '1,2,3,4,5,6', gpu = 'gl', 'before-label': was = 'before', 'after-label': now = 'after' } = options()
if (!before) throw new Error('Usage: node scripts/qa/opening.mjs --before <dist> [--after <dist>] [--out file.jpg]')
// The driver of Intel and AMD cards keeps compiled shaders of its own.
process.env.MESA_SHADER_CACHE_DISABLE = 'true'
const moments = String(at).split(',').map(Number)

/** Pictures of the screen as the browser showed them, with their time in seconds. */
async function record(folder) {
  const server = await serve(folder)
  const browser = await launch(gpu, ['--disable-gpu-shader-disk-cache', '--disable-gpu-program-cache'])
  try {
    const context = await browser.newContext(phone ? PHONE : DESKTOP)
    const page = await context.newPage()
    const session = await context.newCDPSession(page)
    // Within one site the browser first clears away the empty page before, for most of a second.
    await page.goto(`${server.url.replace('127.0.0.1', 'localhost')}/brand/jec-logo.png`)
    await page.waitForTimeout(300)
    const seen = []
    session.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
      seen.push({ data, time: metadata.timestamp })
      session.send('Page.screencastFrameAck', { sessionId }).catch(() => {})
    })
    await session.send('Page.startScreencast', { format: 'jpeg', quality: 88, maxWidth: phone ? 390 : 960, maxHeight: phone ? 844 : 600 })
    await page.goto(server.url, { waitUntil: 'commit' })
    if (phone) await session.send('Emulation.setCPUThrottlingRate', { rate: 4 })
    await page.waitForTimeout((moments.at(-1) + 0.7) * 1000)
    const start = (await page.evaluate(() => performance.timeOrigin)) / 1000
    return moments.map((moment) => seen.filter(({ time }) => time >= start && time - start <= moment).at(-1)?.data ?? null)
  } finally {
    await browser.close()
    server.close()
  }
}

// The first browser finds the graphics card asleep: that visit does not count.
await record(before)
const strips = [await record(before), await record(after)]

const browser = await launch('swiftshader')
const page = await browser.newPage({ viewport: { width: phone ? 1200 : 1000, height: 800 } })
const picture = (data) => (data ? `<img src="data:image/jpeg;base64,${data}">` : '<i></i>')
const cell = (strip, index) => `<figure>${picture(strips[strip][index])}</figure>`
await page.setContent(`<style>
  body { margin: 0; font: 600 15px sans-serif; color: #111; background: #fff }
  main { display: grid; gap: 4px; grid-template-columns: ${phone ? `90px repeat(${moments.length}, 1fr)` : '46px 1fr 1fr'}; align-items: center }
  figure { margin: 0 } img { display: block; width: 100% } p { margin: 6px; text-align: center }
</style><main>${
  phone
    ? `<p></p>${moments.map((moment) => `<p>${moment} s</p>`).join('')}${[was, now].map((label, strip) => `<p>${label}</p>${moments.map((_, index) => cell(strip, index)).join('')}`).join('')}`
    : `<p></p><p>${was}</p><p>${now}</p>${moments.map((moment, index) => `<p>${moment} s</p>${cell(0, index)}${cell(1, index)}`).join('')}`
}</main>`)
mkdirSync(dirname(out), { recursive: true })
writeFileSync(out, await page.locator('main').screenshot({ type: 'jpeg', quality: 84 }))
await browser.close()
