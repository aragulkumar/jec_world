/**
 * Measures frame time, draw work and memory of a built folder at the fixed benchmark viewpoints.
 *
 *   node scripts/qa/bench.mjs --out reports/performance/after.json
 *   node scripts/qa/bench.mjs --against /path/to/old/dist --out reports/performance/both.json
 *   node scripts/qa/bench.mjs --against /one/dist,/another/dist --out reports/performance/all.json
 *
 * Desktop is 1440 × 900; the phone profile is a 390 × 844 touch screen at 2× with a processor slowed
 * four times. Both use this machine's GPU without a frame limit, so the numbers compare builds; they
 * do not predict a given phone. A laptop's clock changes from minute to minute, so only builds measured
 * in one run (--against) can be compared. `fps` counts pictures that the graphics card has finished, one after the
 * other: 1000 / frameMs, processor and graphics card together. Options: --dist, --gpu gl|vulkan, --only desktop|phone,
 * --frames 90, --views street,aerial, and for many builds --alone: each is opened by itself, for what waits still moves its clouds.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { basename, dirname, resolve } from 'node:path'
import { DESKTOP, launch, openCampus, options, PHONE, serve } from './browser.mjs'
import { BENCH_VIEWS } from './views.mjs'

const { dist = 'dist', against, out, gpu = 'gl', only, frames: wanted = 90, views: names, alone } = options()
const VIEWS = BENCH_VIEWS.filter(({ name }) => !names || String(names).split(',').includes(name))
const FRAMES = Number(wanted)
/** How often the builds take turns at each view. */
const ROUNDS = against ? 2 : 1

/** Runs in the page before the app: times every animation frame and keeps a ledger of GPU memory. */
function instrument() {
  const probe = { cpu: [], gpu: [], on: false, bytes: new Map(), context: null, pending: [], lost: 0, firstPicture: null }
  window.__BENCH__ = probe
  const nextFrame = window.requestAnimationFrame.bind(window)
  window.requestAnimationFrame = (callback) =>
    nextFrame((time) => {
      if (!probe.on) {
        const from = performance.now()
        probe.draws = 0
        callback(time)
        if (probe.seen) probe.seen()
        if (probe.whole) {
          const { gl } = probe.context
          gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
          // Only callbacks that drew the scene count.
          if (probe.draws > 8) probe.whole.push(performance.now() - from)
        }
        return
      }
      const { gl, timer } = probe.context ?? {}
      const query = timer && gl.createQuery()
      if (query) gl.beginQuery(timer.TIME_ELAPSED_EXT, query)
      const before = performance.now()
      callback(time)
      probe.cpu.push(performance.now() - before)
      if (query) {
        gl.endQuery(timer.TIME_ELAPSED_EXT)
        probe.pending.push(query)
      }
    })
  probe.collect = () => {
    const { gl, timer } = probe.context ?? {}
    if (!timer) return
    const disjoint = gl.getParameter(timer.GPU_DISJOINT_EXT)
    probe.pending = probe.pending.filter((query) => {
      if (!gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) return true
      if (disjoint) probe.lost += 1
      else probe.gpu.push(gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6)
      gl.deleteQuery(query)
      return false
    })
  }
  probe.start = () => {
    Object.assign(probe, { cpu: [], gpu: [], on: true, lost: 0 })
  }
  probe.stop = () => (probe.on = false)

  const getContext = HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
    const gl = getContext.call(this, type, ...rest)
    if (type !== 'webgl2' || !gl || gl.__counted) return gl
    gl.__counted = true
    probe.context = { gl, timer: gl.getExtension('EXT_disjoint_timer_query_webgl2') }
    ledger(gl, probe.bytes)
    watch(gl)
    return gl
  }

  /** Notes when the first picture of the whole scene was finished by the graphics card, then gets out of the way. */
  function watch(gl) {
    let draws = 0
    const names = ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']
    for (const name of names) {
      const original = gl[name]
      gl[name] = function (...args) {
        draws += 1
        return original.apply(gl, args)
      }
    }
    probe.seen = () => {
      if (draws > 20) {
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
        probe.firstPicture = performance.now()
        for (const name of names) delete gl[name]
        probe.seen = null
      }
      draws = 0
    }
  }

  function ledger(gl, bytes) {
    const perPixel = new Map(
      Object.entries({
        R8: 1, R16F: 2, R32F: 4, RG8: 2, RG16F: 4, RG32F: 8, RGB8: 3, SRGB8: 3, RGBA4: 2, RGB5_A1: 2, RGB565: 2, RGBA8: 4, SRGB8_ALPHA8: 4, RGB10_A2: 4,
        R11F_G11F_B10F: 4, RGB9_E5: 4, RGBA16F: 8, RGBA32F: 16, DEPTH_COMPONENT16: 2, DEPTH_COMPONENT24: 4, DEPTH_COMPONENT32F: 4, DEPTH24_STENCIL8: 4,
        DEPTH32F_STENCIL8: 8, RGBA: 4, RGB: 3, RED: 1, RG: 2, LUMINANCE: 1, ALPHA: 1, DEPTH_COMPONENT: 4, R8UI: 1, R16UI: 2, R32UI: 4, RGBA8UI: 4, RGBA32UI: 16, RGBA16UI: 8,
      }).map(([name, size]) => [gl[name], size]),
    )
    const pixel = (format) => perPixel.get(format) ?? 4
    const bindings = new Map([
      [gl.TEXTURE_2D, gl.TEXTURE_BINDING_2D],
      [gl.TEXTURE_CUBE_MAP, gl.TEXTURE_BINDING_CUBE_MAP],
      [gl.TEXTURE_3D, gl.TEXTURE_BINDING_3D],
      [gl.TEXTURE_2D_ARRAY, gl.TEXTURE_BINDING_2D_ARRAY],
    ])
    const face = (target) => (target >= gl.TEXTURE_CUBE_MAP_POSITIVE_X && target <= gl.TEXTURE_CUBE_MAP_NEGATIVE_Z ? gl.TEXTURE_CUBE_MAP : target)
    const bound = (target) => gl.getParameter(bindings.get(face(target)) ?? gl.TEXTURE_BINDING_2D)
    const set = (item, kind, size, part = 'all') => {
      if (!item) return
      const entry = bytes.get(item) ?? { kind, parts: new Map() }
      entry.parts.set(part, size)
      bytes.set(item, entry)
    }
    const wrap = (name, after) => {
      const original = gl[name].bind(gl)
      gl[name] = (...args) => {
        const result = original(...args)
        after(...args)
        return result
      }
    }
    const chain = (w, h, d, levels) => {
      let total = 0
      for (let level = 0; level < levels; level += 1) total += Math.max(1, w >> level) * Math.max(1, h >> level) * d
      return total
    }
    wrap('bufferData', (target, data) => {
      const size = typeof data === 'number' ? data : (data?.byteLength ?? 0)
      const key = target === gl.ELEMENT_ARRAY_BUFFER ? gl.ELEMENT_ARRAY_BUFFER_BINDING : target === gl.UNIFORM_BUFFER ? gl.UNIFORM_BUFFER_BINDING : gl.ARRAY_BUFFER_BINDING
      set(gl.getParameter(key), 'buffers', size)
    })
    wrap('texStorage2D', (target, levels, format, w, h) => set(bound(target), 'textures', chain(w, h, target === gl.TEXTURE_CUBE_MAP ? 6 : 1, levels) * pixel(format)))
    wrap('texStorage3D', (target, levels, format, w, h, d) => set(bound(target), 'textures', chain(w, h, d, levels) * pixel(format)))
    wrap('texImage2D', (target, level, format, ...rest) => {
      const source = rest.at(-1)
      const [w, h] = rest.length >= 6 ? rest : [source?.width ?? 0, source?.height ?? 0]
      set(bound(target), 'textures', w * h * pixel(format), `${target}/${level}`)
    })
    wrap('texImage3D', (target, level, format, w, h, d) => set(bound(target), 'textures', w * h * d * pixel(format), `${target}/${level}`))
    wrap('generateMipmap', (target) => {
      const entry = bytes.get(bound(target))
      if (entry && !entry.parts.has('all')) entry.parts.set('mips', [...entry.parts].filter(([part]) => part !== 'mips').reduce((sum, [, size]) => sum + size, 0) / 3)
    })
    wrap('renderbufferStorage', (target, format, w, h) => set(gl.getParameter(gl.RENDERBUFFER_BINDING), 'targets', w * h * pixel(format)))
    wrap('renderbufferStorageMultisample', (target, samples, format, w, h) =>
      set(gl.getParameter(gl.RENDERBUFFER_BINDING), 'targets', w * h * pixel(format) * Math.max(1, samples)),
    )
    for (const name of ['deleteBuffer', 'deleteTexture', 'deleteRenderbuffer']) wrap(name, (item) => bytes.delete(item))
  }

  probe.memory = () => {
    const total = { buffers: 0, textures: 0, targets: 0 }
    for (const { kind, parts } of probe.bytes.values()) for (const size of parts.values()) total[kind] += size
    const canvas = probe.context?.gl
    // The browser's own canvas: four samples of colour and depth, and the picture it hands over.
    const screen = canvas ? canvas.drawingBufferWidth * canvas.drawingBufferHeight * (canvas.getContextAttributes().antialias ? 36 : 8) : 0
    return { ...total, screen }
  }
}

const sorted = (values) => [...values].sort((a, b) => a - b)
const at = (values, share) => (values.length ? sorted(values)[Math.min(values.length - 1, Math.floor(values.length * share))] : null)
const round = (value, digits = 2) => (value === null ? null : Number(value.toFixed(digits)))
const mb = (value) => round(value / 1048576, 1)

/** Opens a build and waits until it has settled. */
async function open(browser, url, device, slowdown) {
  const context = await browser.newContext(device)
  const page = await context.newPage()
  const session = await context.newCDPSession(page)
  await page.addInitScript(instrument)
  await session.send('Performance.enable')
  if (slowdown > 1) await session.send('Emulation.setCPUThrottlingRate', { rate: slowdown })
  const metrics = async () => Object.fromEntries((await session.send('Performance.getMetrics')).metrics.map(({ name, value }) => [name, value]))
  await openCampus(page, url)
  await page.waitForTimeout(800)
  const firstPicture = await page.evaluate(() => window.__BENCH__.firstPicture)
  return { context, page, session, metrics, started: { ...(await metrics()), firstPicture }, views: new Map() }
}

/** Draws one viewpoint again and again and adds the times to what earlier rounds found. */
async function time({ page, views }, view) {
  const pose = { position: view.position, target: view.target, fov: view.fov }
  const result = await page.evaluate(
    async ({ pose, frames }) => {
      const probe = window.__BENCH__
      const frame = () => new Promise((done) => requestAnimationFrame(done))
      const draw = async (count) => {
        for (let index = 0; index < count; index += 1) {
          window.__JEC_WORLD__.view(pose)
          await frame()
          probe.collect()
        }
      }
      // Shadows, planting and shaders settle first.
      await draw(20)
      await new Promise((done) => setTimeout(done, 250))
      await draw(20)
      probe.start()
      const from = performance.now()
      let drawn = 0
      while (drawn < frames && performance.now() - from < 4000) {
        await draw(5)
        drawn += 5
      }
      probe.stop()
      for (let wait = 0; wait < 40 && probe.pending.length; wait += 1) {
        await frame()
        probe.collect()
      }
      // Once more, each picture waited for until the graphics card is done with it.
      const whole = []
      const { gl } = probe.context
      const names = ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']
      const originals = names.map((name) => gl[name])
      names.forEach((name, index) => {
        gl[name] = (...args) => {
          probe.draws += 1
          return originals[index].apply(gl, args)
        }
      })
      probe.whole = whole
      for (let index = 0; index < 30; index += 1) {
        window.__JEC_WORLD__.view(pose)
        await frame()
      }
      probe.whole = null
      names.forEach((name, index) => (gl[name] = originals[index]))
      const { render, memory, dpr } = window.__JEC_WORLD__.snapshot()
      return { cpu: probe.cpu, gpu: probe.gpu, whole: whole.slice(4), render, memory, dpr }
    },
    { pose, frames: Math.ceil(FRAMES / ROUNDS) },
  )
  const before = views.get(view.name) ?? { cpu: [], gpu: [], whole: [] }
  views.set(view.name, {
    ...result,
    cpu: [...before.cpu, ...result.cpu],
    gpu: [...before.gpu, ...result.gpu],
    whole: [...before.whole, ...result.whole],
  })
}

/** The last measurements, then everything as one record. */
async function finish({ context, page, session, metrics, started, views }, name) {
  // Work done while nothing happens: let the camera go and count what still draws.
  const idle = await page.evaluate(async () => {
    window.__JEC_WORLD__.view(null)
    const gl = window.__BENCH__.context.gl
    await new Promise((done) => setTimeout(done, 1200))
    let draws = 0
    const names = ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']
    const originals = names.map((name) => gl[name])
    names.forEach((name, index) => {
      gl[name] = (...args) => {
        draws += 1
        return originals[index].apply(gl, args)
      }
    })
    await new Promise((done) => setTimeout(done, 1500))
    names.forEach((name, index) => (gl[name] = originals[index]))
    return Math.round(draws / 1.5)
  })
  await session.send('HeapProfiler.collectGarbage')
  const after = await metrics()
  const memory = await page.evaluate(() => window.__BENCH__.memory())
  const info = await page.evaluate(() => window.__JEC_WORLD__.snapshot().memory)
  await context.close()
  return {
    profile: name,
    views: [...views].map(([view, result]) => ({
      view,
      calls: result.render.calls,
      triangles: result.render.triangles,
      cpuMs: round(at(result.cpu, 0.5)),
      cpuP95: round(at(result.cpu, 0.95)),
      gpuMs: round(at(result.gpu, 0.5)),
      gpuP95: round(at(result.gpu, 0.95)),
      frameMs: round(at(result.whole, 0.5)),
      fps: round(1000 / at(result.whole, 0.5), 0),
      dpr: result.dpr,
    })),
    idleDrawsPerSecond: idle,
    start: { firstPictureMs: round(started.firstPicture, 0), scriptMs: round(started.ScriptDuration * 1000, 0), taskMs: round(started.TaskDuration * 1000, 0) },
    memoryMB: {
      jsHeap: mb(after.JSHeapUsedSize),
      gpuBuffers: mb(memory.buffers),
      gpuTextures: mb(memory.textures),
      gpuTargets: mb(memory.targets),
      canvas: mb(memory.screen),
      gpuTotal: mb(memory.buffers + memory.textures + memory.targets + memory.screen),
    },
    objects: info,
  }
}

/** Builds are measured in turn, view by view: a laptop changes its clock from minute to minute. */
async function compare(browser, urls, name, device, slowdown) {
  const builds = []
  const records = []
  if (alone) {
    for (const url of urls) {
      const build = await open(browser, url, device, slowdown)
      for (let round_ = 0; round_ < ROUNDS; round_ += 1) for (const view of VIEWS) await time(build, view)
      records.push(await finish(build, name))
    }
    return records
  }
  for (const url of urls) builds.push(await open(browser, url, device, slowdown))
  for (const view of VIEWS) for (let round_ = 0; round_ < ROUNDS; round_ += 1) for (const build of builds) await time(build, view)
  for (const build of builds) records.push(await finish(build, name))
  return records
}

const folders = [dist, ...(against ? String(against).split(',') : [])]
const servers = await Promise.all(folders.map(serve))
const browser = await launch(gpu, ['--disable-gpu-vsync', '--disable-frame-rate-limit', '--enable-precise-memory-info'])
try {
  const urls = servers.map((server) => server.url)
  const profiles = []
  // One after the other, so neither disturbs the other's timings.
  if (only !== 'phone') profiles.push(await compare(browser, urls, 'desktop', DESKTOP, 1))
  if (only !== 'desktop') profiles.push(await compare(browser, urls, 'phone', PHONE, 4))
  const [results, ...older] = folders.map((_, index) => profiles.map((records) => records[index]))
  folders.forEach((folder, index) => {
    for (const records of profiles) {
      const result = records[index]
      console.log(`\n${result.profile}, ${folder}`)
      console.table(result.views)
      console.log(`memory MB ${JSON.stringify(result.memoryMB)}  objects ${JSON.stringify(result.objects)}  idle draws/s ${result.idleDrawsPerSecond}  start ${JSON.stringify(result.start)}`)
    }
  })
  if (out) {
    mkdirSync(dirname(out), { recursive: true })
    // One older build is `against`; several are kept under the names of their folders.
    const rest = older.length > 1 ? { builds: Object.fromEntries(older.map((records, index) => [basename(resolve(folders[index + 1])), records])) } : older.length ? { against: older[0] } : {}
    writeFileSync(out, `${JSON.stringify({ gpu, results, ...rest }, null, 2)}\n`)
  }
} finally {
  await browser.close()
  for (const server of servers) server.close()
}
