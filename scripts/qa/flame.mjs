/**
 * Processor profile of a running build, told by source file and function, with a flame graph.
 *
 *   pnpm exec vite build --minify false --sourcemap --outDir /tmp/prof
 *   node scripts/qa/flame.mjs --dist /tmp/prof --stage start --out reports/performance/flame-start
 *
 * Stages: `start` (until the first picture of the whole campus), or one of the benchmark views, drawn again and again
 * for two seconds (`street`, `gate`, ...), `walk`: walking along the avenue, or `drive`: at the wheel of the car. Writes
 * <out>.cpuprofile, which Chrome and speedscope open, and <out>.svg. Options: --phone, --gpu gl|vulkan, --top 25,
 * --under file:function (only below it), --allocations (bytes taken for new objects in place of time), --full 800 (what
 * the whole width stands for, in ms, KB or MB for each picture, so that two graphs can be laid beside each other).
 *
 * --held card|arrays|heap: what is still held in memory once the campus stands, told by who asked for it: buffers and
 * pictures on the graphics card, arrays of numbers, or everything else that scripts keep. Stages: start, walk, drive.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { SourceMap } from 'node:module'
import { join } from 'node:path'
import { DESKTOP, launch, openCampus, options, PHONE, serve } from './browser.mjs'
import { asNodes, watchHeld } from './held.mjs'
import { BENCH_VIEWS } from './views.mjs'

const { dist = 'dist', stage = 'start', out, phone, opening, gpu = 'gl', top = 25, under, allocations, held, full } = options()

/** Runs in the page before the app: notes the first animation frame in which the whole scene was drawn. */
function watchFirstPicture() {
  let draws = 0
  const getContext = HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
    const gl = getContext.call(this, type, ...rest)
    if (type === 'webgl2' && gl && !gl.watched) {
      gl.watched = true
      for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
        const original = gl[name]
        gl[name] = (...args) => {
          draws += 1
          return original.apply(gl, args)
        }
      }
    }
    return gl
  }
  const nextFrame = window.requestAnimationFrame.bind(window)
  window.requestAnimationFrame = (callback) =>
    nextFrame((time) => {
      draws = 0
      callback(time)
      if (draws > 20) window.__FIRST__ ??= performance.now()
    })
}

const server = await serve(dist)
// At the screen's own pace: any faster, and the calls that wait for the graphics card would look like work.
const browser = await launch(gpu)
let profile
let pictures = 1
try {
  const context = await browser.newContext(phone ? PHONE : DESKTOP)
  const page = await context.newPage()
  const session = await context.newCDPSession(page)
  await page.addInitScript(held && held !== 'heap' ? watchHeld : watchFirstPicture)
  await session.send('Profiler.enable')
  await session.send('Profiler.setSamplingInterval', { interval: 200 })
  /** Turns to the vehicle or the walker, for the stages that have one. */
  const take = async () => {
    if (!['walk', 'drive'].includes(stage)) return
    await page.getByTestId(`mode-${stage}`).click()
    await page.waitForFunction((mode) => window.__JEC_WORLD__.snapshot()[mode], stage)
  }
  const begin = () =>
    allocations
      ? session.send('HeapProfiler.startSampling', { samplingInterval: 512, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true })
      : session.send('Profiler.start')
  /** Both as nodes with what belongs to each: ms, or KB. */
  const finish = async () => ((allocations ?? held) ? taken() : (await session.send('Profiler.stop')).profile)
  const taken = async () => {
    const nodes = []
    const list = (node) => {
      nodes.push({ id: node.id, callFrame: node.callFrame, children: node.children.map(({ id }) => id), kb: node.selfSize / 1024 })
      node.children.forEach(list)
    }
    list((await session.send('HeapProfiler.stopSampling')).profile.head)
    return { nodes }
  }
  if (held) {
    // Of the same site, so that the page stays in the process that is being watched.
    await page.goto(`${server.url}/brand/jec-logo.png`)
    if (held === 'heap') await session.send('HeapProfiler.startSampling', { samplingInterval: 1024 })
    await openCampus(page, server.url)
    await take()
    await page.waitForTimeout(6000)
    for (let turn = 0; turn < 3; turn += 1) await session.send('HeapProfiler.collectGarbage')
    profile = held === 'heap' ? await finish() : { nodes: asNodes((await page.evaluate(() => window.__HELD__()))[held]) }
  } else if (stage === 'start') {
    // As a visitor comes, from another site: within one, the browser first clears away the empty page before, for most of a second.
    await page.goto(`${server.url.replace('127.0.0.1', 'localhost')}/brand/jec-logo.png`)
    await page.waitForTimeout(500)
    await begin()
    await page.goto(`${server.url}/?debug${opening ? '&opening' : ''}`)
    await page.waitForFunction(() => window.__FIRST__ !== undefined, null, { timeout: 60_000 })
    profile = await finish()
    console.log(`first picture after ${Math.round(await page.evaluate(() => window.__FIRST__))} ms`)
  } else {
    await openCampus(page, server.url)
    const view = BENCH_VIEWS.find(({ name }) => name === stage)
    if (!view && !['walk', 'drive'].includes(stage)) throw new Error(`Unknown --stage ${stage}: use start, walk, drive, ${BENCH_VIEWS.map(({ name }) => name).join(', ')}`)
    if (stage === 'drive') {
      await take()
      await page.keyboard.down('w')
      await page.keyboard.down('a')
    }
    const draw = (ms) =>
      stage === 'drive' ? page.evaluate(async (ms) => {
        const from = performance.now()
        let count = 0
        for (; performance.now() - from < ms; count += 1) await new Promise((done) => requestAnimationFrame(done))
        return count
      }, ms) : page.evaluate(
        async ({ view, ms }) => {
          const from = performance.now()
          let count = 0
          while (performance.now() - from < ms) {
            const along = view ? null : ((performance.now() / 1000) * 1.4) % 60
            window.__JEC_WORLD__.view(view ? { position: view.position, target: view.target, fov: view.fov } : { position: [200 + along, 1.7, 17], target: [260 + along, 2.4, 28], fov: 55 })
            await new Promise((done) => requestAnimationFrame(done))
            count += 1
          }
          return count
        },
        { view, ms },
      )
    await draw(1200)
    await begin()
    pictures = await draw(2000)
    profile = await finish()
  }
} finally {
  await browser.close()
  server.close()
}

// Every function told by where it was written.
const maps = new Map()
const mapOf = (url) => {
  if (!maps.has(url)) {
    let map = null
    try {
      map = new SourceMap(JSON.parse(readFileSync(`${join(dist, new URL(url).pathname)}.map`, 'utf8')))
    } catch {
      // Not one of ours, or built without maps.
    }
    maps.set(url, map)
  }
  return maps.get(url)
}
const shorten = (source) => {
  const at = source.lastIndexOf('node_modules/')
  const path = at >= 0 ? source.slice(at + 13).replace(/^\.pnpm\/[^/]+\/node_modules\//, '') : source.replace(/^.*?(?=(src|data)\/)/, '')
  return path.replace(/^three\/src\//, 'three/').replace('@react-three/fiber', 'r3f')
}
const tell = ({ functionName, url, lineNumber, columnNumber }) => {
  const entry = url && mapOf(url)?.findEntry(lineNumber, columnNumber)
  const source = entry?.originalSource ? shorten(entry.originalSource) : url ? new URL(url).pathname.split('/').pop() : ''
  return { name: functionName || '(anonymous)', source, label: source ? `${source.split('/').pop()}:${functionName || `line ${(entry?.originalLine ?? lineNumber) + 1}`}` : functionName }
}

const unit = held ? 'MB' : allocations ? 'KB' : 'ms'
const nodes = new Map(profile.nodes.map((node) => [node.id, { ...node, ...tell(node.callFrame), self: (node.kb ?? 0) / (held ? 1024 : 1), total: 0, below: [] }]))
for (const node of nodes.values()) for (const child of node.children ?? []) node.below.push(nodes.get(child))
profile.samples?.forEach((id, index) => (nodes.get(id).self += (profile.timeDeltas[index + 1] ?? 0) / 1000))
const sum = (node) => (node.total = node.below.reduce((total, child) => total + sum(child), node.self))
const root = nodes.get(profile.nodes[0].id)
sum(root)

/** Calls of the same function from the same place count as one box. */
function merge(list) {
  const found = new Map()
  for (const node of list) {
    const key = node.label || node.name
    const box = found.get(key) ?? { label: key, source: node.source, self: 0, total: 0, below: [] }
    box.self += node.self
    box.total += node.total
    box.below.push(...node.below)
    found.set(key, box)
  }
  return [...found.values()].sort((a, b) => b.total - a.total)
}

let tops = [root]
if (under) {
  tops = []
  const seek = (node) => (node.label === under ? tops.push(node) : node.below.forEach(seek))
  seek(root)
}
const idle = root.below.filter(({ name }) => name === '(idle)').reduce((total, node) => total + node.total, 0)
const busy = tops.reduce((total, node) => total + node.total, 0) - (under ? 0 : idle)

const selfs = new Map()
const totals = new Map()
const walk = (node, seen) => {
  const key = node.label || node.name
  selfs.set(key, (selfs.get(key) ?? 0) + node.self)
  const fresh = !seen.has(key)
  if (fresh) {
    totals.set(key, (totals.get(key) ?? 0) + node.total)
    seen.add(key)
  }
  node.below.forEach((child) => walk(child, seen))
  if (fresh) seen.delete(key)
}
tops.forEach((node) => walk(node, new Set()))
const share = (ms) => `${((ms / busy) * 100).toFixed(1)} %`
const table = (map) =>
  [...map]
    .filter(([name]) => !['(root)', '(idle)'].includes(name))
    .sort((a, b) => b[1] - a[1])
    .slice(0, Number(top))
    .map(([name, ms]) => ({ function: name, [unit]: Number((ms / pictures).toFixed(pictures > 1 ? 4 : held ? 2 : 1)), share: share(ms) }))
const native = ['(program)', '(garbage collector)'].reduce((total, name) => total + (selfs.get(name) ?? 0), 0)
const per = (ms) => (ms / pictures).toFixed(pictures > 1 ? 3 : held ? 1 : 0)
const what = held ? `MB held (${held})` : allocations ? 'KB of new objects' : 'ms of processor work'
console.log(`${stage}${phone ? ' on a phone' : ''}: ${per(busy)} ${what}${pictures > 1 ? ` for each of ${pictures} pictures` : ''}${allocations || held ? '' : `, ${per(busy - native)} ms of it in scripts`}`)
// Whatever a library does is put down to the file of ours that asked for it.
const files = new Map()
const charge = (node, owner) => {
  const mine = node.source.startsWith('src/') ? node.source : owner
  if (node.name !== '(idle)') files.set(mine, (files.get(mine) ?? 0) + node.self)
  node.below.forEach((child) => charge(child, mine))
}
tops.forEach((node) => charge(node, '(no file of ours)'))
console.log('By file, libraries put down to whoever called them')
console.table(table(files))
console.log('Own time')
console.table(table(selfs))
console.log('With everything it calls')
console.table(table(totals))

if (out) {
  const timed = !allocations && !held
  if (timed) writeFileSync(`${out}.cpuprofile`, JSON.stringify(profile))
  const [WIDE, ROW] = [1600, 18]
  const boxes = []
  let deepest = 0
  const isReact = ({ source }) => /react|r3f|scheduler/.test(source)
  const lay = (list, x, depth, scale, inReact = false) => {
    for (const box of merge(list)) {
      if (['(idle)', '(root)'].includes(box.label)) {
        if (box.label === '(root)') lay(box.below, x, depth, scale)
        continue
      }
      const wide = box.total * scale
      if (wide >= 1.2) {
        // React calls itself dozens of times on the way to a component: that is one box.
        const again = inReact && isReact(box)
        if (!again) {
          deepest = Math.max(deepest, depth)
          boxes.push({ ...box, x, depth, wide })
        }
        lay(box.below, x, again ? depth : depth + 1, scale, isReact(box))
      }
      x += wide
    }
  }
  lay(tops, 0, 0, WIDE / (full ? Number(full) * pictures : busy))
  const color = ({ source, label }) => (label.startsWith('(') || (held && !source) ? '#c9ccd1' : source.startsWith('three/') ? '#8fb8de' : isReact({ source }) ? '#b7d7a8' : source.startsWith('src/') ? '#f0a95b' : '#ddd3b8')
  const plain = (text) => text.replace(/[<>&"]/g, (sign) => `&#${sign.charCodeAt(0)};`)
  const high = (deepest + 1) * ROW + 30
  const parts = boxes.map((box) => {
    const text = `${box.label} ${(box.total / pictures).toFixed(box.total / pictures < 10 ? 2 : 0)} ${unit}`
    const fits = Math.floor((box.wide - 6) / 6.1)
    return `<g><title>${plain(`${text}, own ${(box.self / pictures).toFixed(2)} ${unit}, ${share(box.total)} (${box.source})`)}</title><rect x="${box.x.toFixed(1)}" y="${30 + box.depth * ROW}" width="${Math.max(0.6, box.wide - 0.6).toFixed(1)}" height="${ROW - 1}" fill="${color(box)}"/>${fits > 3 ? `<text x="${(box.x + 3).toFixed(1)}" y="${30 + box.depth * ROW + 12.5}">${plain(text.length > fits ? `${text.slice(0, fits - 1)}…` : text)}</text>` : ''}</g>`
  })
  const legend = `${stage}${phone ? ', phone' : ''}: ${per(busy)} ${what}${pictures > 1 ? ' a picture' : ''}. Orange: this project, blue: three.js, green: React, grey: ${held ? 'kinds and sizes' : 'browser'}.`
  writeFileSync(`${out}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDE}" height="${high}" viewBox="0 0 ${WIDE} ${high}" font-family="monospace" font-size="10"><rect width="100%" height="100%" fill="#fff"/><text x="4" y="18" font-size="13">${plain(legend)}</text>${parts.join('')}</svg>\n`)
  console.log(`written ${out}.svg${timed ? ` and ${out}.cpuprofile` : ''}`)
}
