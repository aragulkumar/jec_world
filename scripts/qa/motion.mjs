/**
 * Looks for what pops, jumps or flickers while the viewer moves, which no still picture shows.
 *
 *   node scripts/qa/motion.mjs --dist dist --out test-results/motion
 *   node scripts/qa/motion.mjs --dist dist --only walk,zoom --phone --gpu vulkan
 *
 * The camera goes along fixed paths in small, even steps while everything else stands still. An even movement
 * changes each part of the picture evenly from step to step; where one step changes a tile far more than the steps
 * around it do, something was swapped, came or went. The score of a path is the sum of those jumps, in percent of
 * full brightness of one tile, for every hundred steps. The worst are saved as pairs of pictures.
 * Options: --gpu gl|vulkan (vulkan), --phone, --light day|golden|night, --worst 4, --low.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DESKTOP, frames, launch, openCampus, options, PHONE, serve, setLight } from './browser.mjs'

const { dist = 'dist', out = 'test-results/motion', only, gpu = 'vulkan', phone, light = 'day', worst = 4, low } = options()

const mix = (a, b, t) => a.map((value, index) => value + (b[index] - value) * t)
/** As the overview does it: the near plane follows the distance. */
const around = (position, target) => ({ position, target, fov: 38, near: Math.min(120, Math.max(0.5, 0.02 * Math.hypot(...position.map((value, index) => value - target[index])))) })
/** On foot, straight ahead for some metres, looking at a point that moves along. */
const ahead = (from, to, look, fov = 60) => (t) => {
  const position = mix(from, to, t)
  return { position, target: position.map((value, index) => value + look[index]), fov }
}
/** Each path: a number of steps and the pose at a share of the way. */
const PATHS = {
  orbit: {
    steps: 300,
    at: (t) => {
      const turn = ((20 + 60 * t) * Math.PI) / 180
      return around([430 * Math.sin(turn), 190, 20 + 430 * Math.cos(turn)], [0, 0, 20])
    },
  },
  zoom: {
    steps: 420,
    at: (t) => {
      const far = 1500 * (30 / 1500) ** t
      return around([far * 0.55, 4 + far * 0.52, 20 + far * 0.65], [0, 4, 20])
    },
  },
  avenue: { steps: 260, at: ahead([290, 1.7, 43.75], [274, 1.7, 40.1], [-30, 0.3, -6.8]) },
  plaza: { steps: 260, at: ahead([66, 1.7, 9], [50.5, 1.7, 11.1], [-126, 3.8, 17], 55) },
  sports: { steps: 260, at: ahead([26, 1.7, 230], [22, 1.7, 214.5], [-60, 1, -110], 55) },
}

const server = await serve(dist)
const browser = await launch(gpu)
const problems = new Set()
mkdirSync(out, { recursive: true })

async function run(name) {
  const { steps, at } = PATHS[name]
  const context = await browser.newContext({ ...(phone ? PHONE : DESKTOP), reducedMotion: 'reduce' })
  const page = await context.newPage()
  page.on('pageerror', (error) => problems.add(error.message))
  await openCampus(page, server.url)
  if (low) await page.locator('[data-testid="toggle-quality"]').evaluate((button) => button.dataset.quality === 'high' && button.click())
  await page.addStyleTag({ content: '.hud, [data-testid="building-label"] { visibility: hidden !important }' })
  await setLight(page, light)
  await page.evaluate((pose) => window.__JEC_WORLD__.view(pose), at(0))
  await frames(page, 20)
  await page.waitForTimeout(700)
  const poses = Array.from({ length: steps + 1 }, (_, step) => at(step / steps))

  /** For each step how much every tile changed, in thousandths of full brightness. */
  const { changes, columns, tile, scale } = await page.evaluate(async (poses) => {
    const canvas = document.querySelector('canvas')
    const [tile, wide] = [16, canvas.clientWidth > 800 ? 800 : canvas.clientWidth]
    const scale = canvas.clientWidth / wide
    const high = Math.round(canvas.clientHeight / scale)
    const small = new OffscreenCanvas(wide, high).getContext('2d', { willReadFrequently: true })
    const [columns, rows] = [Math.floor(wide / tile), Math.floor(high / tile)]
    let last = null
    const changes = []
    for (const pose of poses) {
      // What is drawn from close by is chosen with one picture and seen with the next. The canvas can only be read right after it was drawn.
      for (let k = 0; k < 4; k += 1) {
        window.__JEC_WORLD__.view(pose)
        await new Promise((done) => requestAnimationFrame(done))
      }
      small.drawImage(canvas, 0, 0, wide, high)
      const { data } = small.getImageData(0, 0, wide, high)
      const now = new Uint8Array(wide * high)
      for (let i = 0; i < now.length; i += 1) now[i] = (data[i * 4] * 54 + data[i * 4 + 1] * 183 + data[i * 4 + 2] * 19) >> 8
      if (last) {
        const change = new Float64Array(columns * rows)
        for (let y = 0; y < rows * tile; y += 1) for (let x = 0; x < columns * tile; x += 1) change[Math.floor(y / tile) * columns + Math.floor(x / tile)] += Math.abs(now[y * wide + x] - last[y * wide + x])
        changes.push(Array.from(change, (sum) => Math.round((sum / tile / tile / 255) * 1000)))
      }
      last = now
    }
    return { changes, columns, tile, scale }
  }, poses)

  const jumps = []
  changes.forEach((change, step) =>
    change.forEach((value, index) => {
      const around = [-4, -3, -2, -1, 1, 2, 3, 4].map((by) => changes[step + by]?.[index]).filter((other) => other !== undefined).sort((a, b) => a - b)
      const usual = around[Math.floor(around.length * 0.6)]
      if (value > 25 && value > usual * 2.5 + 12) jumps.push({ step, index, jump: (value - usual) / 10 })
    }),
  )
  // Tiles that jump together are one event.
  const events = Object.values(Object.groupBy(jumps, ({ step }) => step)).map((group) => {
    const top = group.reduce((a, b) => (b.jump > a.jump ? b : a))
    return { step: top.step, tiles: group.length, jump: group.reduce((sum, { jump }) => sum + jump, 0), x: Math.round(((top.index % columns) + 0.5) * tile * scale), y: Math.round((Math.floor(top.index / columns) + 0.5) * tile * scale) }
  })
  events.sort((a, b) => b.jump - a.jump)
  for (const [rank, { step, x, y }] of events.slice(0, Number(worst)).entries()) {
    for (const [side, pose] of [['a', poses[step]], ['b', poses[step + 1]]]) {
      await page.evaluate((pose) => window.__JEC_WORLD__.view(pose), pose)
      await frames(page, 4)
      const [width, height] = [360, 300]
      const { width: most, height: tall } = page.viewportSize()
      const clip = { x: Math.min(Math.max(0, x - width / 2), most - width), y: Math.min(Math.max(0, y - height / 2), tall - height), width: Math.min(width, most), height }
      await page.screenshot({ path: join(out, `${name}-${rank + 1}${side}.png`), clip })
    }
  }
  await context.close()
  return { path: name, steps, score: Math.round((events.reduce((sum, { jump }) => sum + jump, 0) / steps) * 100), events: events.length, worst: events.slice(0, Number(worst)).map((event) => ({ ...event, jump: Math.round(event.jump) })) }
}

const names = only ? String(only).split(',') : Object.keys(PATHS)
const results = await Promise.all(names.map(run))
await browser.close()
server.close()
for (const { path, steps, score, events, worst: list } of results) {
  console.log(`${path}: score ${score}, ${events} of ${steps} steps jump`)
  for (const { step, tiles, jump, x, y } of list) console.log(`  step ${step}: ${tiles} tiles, ${jump} %, at ${x}, ${y}`)
}
for (const problem of problems) console.log('PROBLEM', problem)
writeFileSync(join(out, 'motion.json'), JSON.stringify({ gpu, phone: Boolean(phone), light, results }, null, 1))
