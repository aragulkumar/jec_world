/**
 * What every shader program weighs. The browser's graphics process keeps each one in the form its driver works with,
 * and all of them together take more memory than the scripts, shapes and lists of the page.
 *
 *   node scripts/qa/programs.mjs <built folder>… [--phone] [--gpu gl|vulkan] [--all] [--out file.json]
 *
 * Opens each build, takes down the programs it still holds once the campus stands (`--all`: also those it has let go),
 * and links them again one after another in an empty page, reading after each how much that process has grown.
 * One program alone is only told to about 0.3 MB; the sum is what counts. Linux only: it reads /proc.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { basename } from 'node:path'
import { DESKTOP, launch, openCampus, options, PHONE, serve } from './browser.mjs'

const { phone, gpu = 'gl', all, out } = options()
const folders = process.argv.slice(2, process.argv.findIndex((value) => value.startsWith('--')) + 1 || undefined).filter((value) => !value.startsWith('--'))
if (!folders.length) throw new Error('Name at least one built folder')
const profile = phone ? PHONE : DESKTOP

/** Runs in the page before the app and keeps the text of every program. */
function watchPrograms() {
  const gl = WebGL2RenderingContext.prototype
  const [texts, programs] = [new Map(), new Map()]
  const after = (name, note) => {
    const original = gl[name]
    gl[name] = function (...args) {
      const result = original.apply(this, args)
      note(args, result)
      return result
    }
  }
  // The first text counts: an empty one may be put in its place later on.
  after('shaderSource', ([shader, text]) => texts.has(shader) || texts.set(shader, text))
  after('createProgram', (_, program) => programs.set(program, { texts: [], gone: false }))
  after('attachShader', ([program, shader]) => programs.get(program).texts.push(texts.get(shader)))
  after('deleteProgram', ([program]) => programs.has(program) && (programs.get(program).gone = true))
  window.__PROGRAMS__ = () => [...programs.values()]
}

/** Links one program and tells how it went. */
function link([vertex, fragment]) {
  const gl = (window.context ??= Object.assign(document.createElement('canvas'), { width: 64, height: 64 }).getContext('webgl2'))
  for (const name of window.linked ? [] : gl.getSupportedExtensions()) gl.getExtension(name)
  const program = gl.createProgram()
  const shaders = [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]].map(([type, text]) => {
    const shader = gl.createShader(type)
    gl.shaderSource(shader, text)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    return shader
  })
  gl.linkProgram(program)
  const works = gl.getProgramParameter(program, gl.LINK_STATUS)
  for (const shader of shaders) {
    gl.detachShader(program, shader)
    gl.deleteShader(shader)
  }
  gl.finish()
  ;(window.linked ??= []).push(program)
  return works
}

const nameOf = ([vertex, fragment]) => {
  const [type, name] = ['TYPE', 'NAME'].map((what) => vertex.match(new RegExp(`#define SHADER_${what} (\\S+)`))?.[1])
  if (type === undefined || type === 'RawShaderMaterial') return `paints ${fragment.match(/\bout vec4 (\w+)/)?.[1] ?? '?'}`
  const ways = ['USE_BATCHING', 'USE_INSTANCING'].filter((define) => vertex.includes(`#define ${define}\n`)).map((define) => define.slice(4).toLowerCase())
  return [name ?? '', type.replace(/^Mesh|Material$/g, '').toLowerCase(), ...ways].filter(Boolean).join(' ')
}

/** The texts of the programs a build holds once the campus stands. */
async function programsOf(folder) {
  const server = await serve(folder)
  const browser = await launch(gpu)
  try {
    const page = await (await browser.newContext(profile)).newPage()
    await page.addInitScript(watchPrograms)
    await openCampus(page, server.url)
    await page.waitForTimeout(4000)
    return (await page.evaluate(() => window.__PROGRAMS__())).filter(({ gone }) => all || !gone).map(({ texts }) => texts)
  } finally {
    await browser.close()
    server.close()
  }
}

/** Links them one after another. In a browser of its own: one that has seen a program before takes it from its cache, where it is small. */
async function weigh(folder, programs) {
  const server = await serve(folder)
  const browser = await launch(gpu)
  try {
    const page = await (await browser.newContext(profile)).newPage()
    await page.goto(`${server.url}/brand/jec-logo.png`)
    const { processInfo } = await (await browser.newBrowserCDPSession()).send('SystemInfo.getProcessInfo')
    const { id } = processInfo.find(({ type }) => type === 'GPU')
    const held = () => Number(readFileSync(`/proc/${id}/smaps_rollup`, 'utf8').match(/^Anonymous:\s+(\d+)/m)[1]) / 1024
    await page.evaluate(link, ['#version 300 es\nvoid main() { gl_Position = vec4(0.0); }', '#version 300 es\nprecision highp float; out vec4 color; void main() { color = vec4(1.0); }'])
    await page.waitForTimeout(500)
    const first = held()
    let before = first
    const list = []
    for (const texts of programs) {
      const from = performance.now()
      const works = await page.evaluate(link, texts)
      const ms = performance.now() - from
      await page.waitForTimeout(60)
      const now = held()
      list.push({ name: `${nameOf(texts)}${works ? '' : ' (does not link)'}`, mb: Number((now - before).toFixed(2)), ms: Math.round(ms), textKb: Math.round(texts.join('').length / 1024) })
      before = now
    }
    return { programs: list.length, mb: Number((before - first).toFixed(1)), ms: list.reduce((sum, { ms }) => sum + ms, 0), list }
  } finally {
    await browser.close()
    server.close()
  }
}

const found = await Promise.all(folders.map(programsOf))
const results = {}
for (const [index, folder] of folders.entries()) results[basename(folder)] = await weigh(folder, found[index])
for (const [name, { programs, mb, ms, list }] of Object.entries(results)) {
  console.log(`\n${name}${phone ? ', phone' : ''} (${gpu}): ${programs} programs, ${mb} MB, ${(ms / 1000).toFixed(1)} s to compile one after another`)
  console.table(list.sort((a, b) => b.mb - a.mb))
}
if (out) writeFileSync(out, `${JSON.stringify({ gpu, profile: phone ? 'phone' : 'desktop', results }, null, 1)}\n`)
