/**
 * What a picture costs on the graphics card: the time of its main pass, builds beside one another.
 *
 *   node scripts/qa/card.mjs <built folder>… [--gpu gl|vulkan] [--only desktop,sharp,phone] [--views gate,street,aerial]
 *                            [--light night] [--rounds 7] [--out file.json]
 *
 * Every build has a page of its own in one browser, and they draw in quick turns, so whatever slows the machine down
 * hits all of them. The ratio is to the first build, round by round. The screen does not set the pace: a card with
 * nothing to do between two pictures lowers its clock, and then every time means something else. Some cards change it
 * anyway, so name one build twice to see what a difference is worth: within 2 % on an Intel Iris Xe, 15 % on an RTX 4060.
 * Three views of three builds take about a minute and a half.
 */
import { writeFileSync } from 'node:fs'
import { basename } from 'node:path'
import { DESKTOP, launch, openCampus, options, PHONE, serve, setLight } from './browser.mjs'
import { BENCH_VIEWS } from './views.mjs'

const PROFILES = { desktop: DESKTOP, sharp: { ...DESKTOP, deviceScaleFactor: 2 }, phone: PHONE }
/** Pictures drawn before those that count, and those that count, in each turn. */
const [SETTLE, COUNTED] = [12, 30]
/** A pass with more draws than this is the main one: shadows, clouds and the last steps of a picture need fewer. */
const MAIN_DRAWS = 12

const { gpu = 'gl', only = 'desktop', views = 'gate,street,aerial', light, rounds = 7, out } = options()
const folders = process.argv.slice(2, process.argv.findIndex((value) => value.startsWith('--')) + 1 || undefined).filter((value) => !value.startsWith('--'))
if (!folders.length) throw new Error('Name at least one built folder')
const places = views.split(',').map((name) => BENCH_VIEWS.find((view) => view.name === name) ?? raise(`Unknown view ${name}`))
function raise(message) {
  throw new Error(message)
}

/** Runs in the page before the app: times everything that is drawn into one target after another. */
function watchPasses() {
  const watch = (window.__PASSES__ = { on: false, times: [], pending: [] })
  const nextFrame = window.requestAnimationFrame.bind(window)
  const getContext = HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
    const gl = getContext.call(this, type, ...rest)
    // The app tries a canvas first; the last one is the campus.
    if (type !== 'webgl2' || !gl || gl === watch.gl) return gl
    watch.gl = gl
    const { TIME_ELAPSED_EXT } = gl.getExtension('EXT_disjoint_timer_query_webgl2')
    const { bindFramebuffer } = gl
    watch.end = () => {
      if (!watch.query) return
      gl.endQuery(TIME_ELAPSED_EXT)
      watch.pending.push({ query: watch.query, draws: watch.draws })
      watch.query = null
    }
    watch.begin = () => {
      if (!watch.on || !watch.drawing || watch.query) return
      watch.query = gl.createQuery()
      watch.draws = 0
      gl.beginQuery(TIME_ELAPSED_EXT, watch.query)
    }
    gl.bindFramebuffer = (target, framebuffer) => {
      if (target !== gl.READ_FRAMEBUFFER) watch.end()
      bindFramebuffer.call(gl, target, framebuffer)
      if (target !== gl.READ_FRAMEBUFFER) watch.begin()
    }
    for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
      const original = gl[name]
      gl[name] = (...args) => {
        watch.draws += 1
        return original.apply(gl, args)
      }
    }
    return gl
  }
  window.requestAnimationFrame = (callback) =>
    nextFrame((time) => {
      watch.drawing = true
      watch.begin?.()
      try {
        callback(time)
      } finally {
        watch.end?.()
        watch.drawing = false
      }
    })
  /** Takes in what the card has finished. */
  watch.collect = (mainDraws) => {
    const { gl, pending } = watch
    while (pending.length && gl.getQueryParameter(pending[0].query, gl.QUERY_RESULT_AVAILABLE)) {
      const { query, draws } = pending.shift()
      if (draws > mainDraws) watch.times.push(gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6)
      gl.deleteQuery(query)
    }
  }
}

/** One turn of a build at a place: milliseconds of the main pass of each picture. */
const turn = (page, { position, target, fov }) =>
  page.evaluate(
    async ({ pose, settle, counted, mainDraws }) => {
      const watch = window.__PASSES__
      const frame = () => new Promise((done) => requestAnimationFrame(done))
      const draw = async (count) => {
        for (let i = 0; i < count; i += 1) {
          window.__JEC_WORLD__.view(pose)
          await frame()
          watch.collect(mainDraws)
        }
      }
      await draw(settle)
      watch.times = []
      watch.on = true
      await draw(counted)
      watch.on = false
      for (let i = 0; i < 30 && watch.pending.length; i += 1) {
        await frame()
        watch.collect(mainDraws)
      }
      return watch.times
    },
    { pose: { position, target, fov }, settle: SETTLE, counted: COUNTED, mainDraws: MAIN_DRAWS },
  )

const at = (list, share) => [...list].sort((a, b) => a - b)[Math.floor((list.length - 1) * share)]
const round = (value, digits) => Number(value.toFixed(digits))

const report = { gpu, light: light ?? 'day', builds: folders.map((folder) => basename(folder)) }
const browser = await launch(gpu, ['--disable-gpu-vsync', '--disable-frame-rate-limit'])
const sites = await Promise.all(folders.map((folder) => serve(folder)))
try {
  for (const profile of only.split(',')) {
    const context = await browser.newContext(PROFILES[profile] ?? raise(`Unknown profile ${profile}`))
    const pages = []
    for (const { url } of sites) {
      const page = await context.newPage()
      await page.addInitScript(watchPasses)
      await openCampus(page, url)
      if (light) await setLight(page, light)
      pages.push(page)
    }
    report[profile] = {}
    for (const place of places) {
      const times = pages.map(() => [])
      for (let count = 0; count < Number(rounds); count += 1) {
        const order = pages.map((_, index) => index)
        for (const index of count % 2 ? order.reverse() : order) {
          await pages[index].bringToFront()
          times[index].push(await turn(pages[index], place))
        }
      }
      report[profile][place.name] = times.map((turns) => {
        // Where pictures take long, a turn can end before the card has told a single time.
        const ratios = turns.map((turnMs, index) => at(turnMs, 0.5) / at(times[0][index], 0.5)).filter(Number.isFinite)
        return { ms: round(at(turns.flat(), 0.5), 2), ratio: round(at(ratios, 0.5), 3), from: round(at(ratios, 0.25), 3), to: round(at(ratios, 0.75), 3) }
      })
      console.log(`${profile}, ${place.name}`)
      console.table(Object.fromEntries(report[profile][place.name].map((row, index) => [`${index + 1} ${report.builds[index]}`, row])))
    }
    await context.close()
  }
} finally {
  await browser.close()
  for (const site of sites) site.close()
}
if (out) {
  writeFileSync(out, `${JSON.stringify(report, null, 2)}\n`)
  console.log(`written ${out}`)
}
