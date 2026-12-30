/** The start: the first picture waits for the shaders, no shader is compiled later, and the resolution follows the device. */
import { expect, test, type Page } from '@playwright/test'
import type { HeldView } from '../../src/world/DebugBridge'
import { collectProblems, DESKTOP, frames, openCampus, PHONE, snapshot, withContext } from './helpers'
import { startDrive } from './drive'
import { enterWalk } from './walk'
import { patience } from './renderer'

declare global {
  interface Window {
    /** the shaders linked since the last look, by type, defines and length */
    __LINKED__: string[]
    /** what the card says about every program so far: the names of those that do not work */
    __BROKEN__: () => string[]
    /** draw calls made when the loading message went away */
    __DRAWN__: number | null
    /** in how many goes shaders had been sent off by then */
    __GOES__: number | null
  }
}

/** Places where materials are seen that others do not show. */
const VIEWS: Record<string, HeldView> = {
  overview: { position: [530, 520, 730], target: [40, 0, 60], fov: 38 },
  street: { position: [246, 1.7, 30], target: [200, 1.7, 22] },
  courts: { position: [-60, 6, 160], target: [-90, 1, 140] },
  shore: { position: [330, 2.5, -262], target: [300, 0, -300] },
  gate: { position: [352, 3, 60], target: [326, 4, 43] },
}

/** Runs before the app and watches the context that draws. */
function watch() {
  window.__LINKED__ = []
  window.__DRAWN__ = window.__GOES__ = null
  let drawn = 0
  let goes = 0
  let going = false
  const names = new WeakMap<WebGLProgram, string>()
  const all: [WebGL2RenderingContext, WebGLProgram][] = []
  // On Windows a program counts as linked even if Direct3D has refused a part of it. Its log tells.
  const works = (gl: WebGL2RenderingContext, program: WebGLProgram) => gl.getProgramParameter(program, gl.LINK_STATUS) && !/\berror X\d+/.test(gl.getProgramInfoLog(program) ?? '')
  window.__BROKEN__ = () => all.filter(([gl, program]) => gl.isProgram(program) && !works(gl, program)).map(([, program]) => names.get(program) ?? '?')
  const { attachShader, linkProgram, drawElements, drawElementsInstanced } = WebGL2RenderingContext.prototype
  const sources = new WeakMap<WebGLShader, string>()
  const { shaderSource } = WebGL2RenderingContext.prototype
  Object.assign(WebGL2RenderingContext.prototype, {
    shaderSource(this: WebGL2RenderingContext, shader: WebGLShader, source: string) {
      sources.set(shader, source)
      shaderSource.call(this, shader, source)
    },
    attachShader(this: WebGL2RenderingContext, program: WebGLProgram, shader: WebGLShader) {
      const source = sources.get(shader) ?? ''
      const defines = [...source.matchAll(/^#define (?:SHADER_TYPE (\w+)|((?:USE|FINE|DOUBLE|FLAT)_\w+))/gm)].map(([, type, define]) => type ?? define)
      names.set(program, `${names.get(program) ?? ''}[${defines.join(' ')} ${source.length}]`)
      attachShader.call(this, program, shader)
    },
    linkProgram(this: WebGL2RenderingContext, program: WebGLProgram) {
      window.__LINKED__.push(names.get(program) ?? '?')
      all.push([this, program])
      if (!going) {
        going = true
        goes += 1
        setTimeout(() => (going = false))
      }
      linkProgram.call(this, program)
    },
    drawElements(this: WebGL2RenderingContext, ...args: Parameters<typeof drawElements>) {
      drawn += 1
      drawElements.apply(this, args)
    },
    drawElementsInstanced(this: WebGL2RenderingContext, ...args: Parameters<typeof drawElementsInstanced>) {
      drawn += 1
      drawElementsInstanced.apply(this, args)
    },
  })
  let waiting = false
  new MutationObserver(() => {
    const message = document.querySelector('[data-testid="scene-loading"]')
    if (waiting && !message && window.__DRAWN__ === null) {
      window.__DRAWN__ = drawn
      window.__GOES__ = goes
    }
    waiting = Boolean(message)
  }).observe(document, { childList: true, subtree: true })
}

const linked = (page: Page) => page.evaluate(() => window.__LINKED__.splice(0))

/** What is seen from close by is compiled in pieces after the first picture, or before a new detail level is shown; waits until the page says that all is there. */
async function compiled(page: Page) {
  // A click takes a picture or two to get to the scene.
  await frames(page, 4)
  await expect.poll(async () => (await snapshot(page)).shadersSettled, { message: 'shaders keep being compiled', timeout: patience(90_000) }).toBe(true)
  await linked(page)
}

async function light(page: Page, name: 'day' | 'night') {
  await page.getByTestId(`lighting-${name}`).click()
  await expect.poll(async () => (await snapshot(page)).lightSettled, { timeout: patience(30_000) }).toBe(true)
}

async function look(page: Page, names = Object.keys(VIEWS)) {
  for (const name of names) {
    await page.evaluate((view) => window.__JEC_WORLD__!.view(view), VIEWS[name])
    await frames(page, 4)
    expect(await linked(page), `compiled late, at ${name}`).toEqual([])
  }
  await page.evaluate(() => window.__JEC_WORLD__!.view(null))
}

test('the loading message goes with the first picture, and no shader is compiled after the start', async ({ browser }) => {
  test.setTimeout(patience(240_000))
  await withContext(browser, { viewport: DESKTOP }, async (page) => {
    const problems = collectProblems(page)
    await page.addInitScript(watch)
    await openCampus(page)
    expect(await page.evaluate(() => window.__DRAWN__)).toBeGreaterThan(20)
    await compiled(page)
    await look(page)
    await light(page, 'night')
    await look(page, ['street', 'gate'])

    // The other detail level has shaders of its own; all of them come before it is shown.
    await page.getByTestId('toggle-quality').click()
    await compiled(page)
    await look(page, ['overview', 'street'])
    await light(page, 'day')
    await page.getByTestId('toggle-quality').click()
    await compiled(page)

    await enterWalk(page)
    expect(await linked(page), 'compiled late, on foot').toEqual([])
    await page.getByTestId('walk-exit').click()
    await startDrive(page, 'bus')
    expect(await linked(page), 'compiled late, in a vehicle').toEqual([])
    expect(await page.evaluate(() => window.__BROKEN__()), 'shaders with mistakes').toEqual([])
    expect(problems).toEqual([])
  })
})

test('the first picture of the opening waits for the shaders of the plan and no others', async ({ browser }) => {
  for (const device of [{ viewport: DESKTOP }, PHONE]) {
    await withContext(browser, device, async (page) => {
      await page.addInitScript(watch)
      await page.goto('/')
      await expect.poll(() => page.evaluate(() => window.__GOES__), { timeout: patience(60_000) }).not.toBeNull()
      expect(await page.evaluate(() => window.__GOES__), 'something in the plan has no stand-in, or the campus is compiled too soon').toBe(1)
    })
  }
})

test('on a phone, too, no shader is compiled after the start', async ({ browser }) => {
  test.setTimeout(patience(180_000))
  await withContext(browser, PHONE, async (page) => {
    const problems = collectProblems(page)
    await page.addInitScript(watch)
    await openCampus(page)
    await compiled(page)
    await look(page)
    await light(page, 'night')
    await look(page, ['street', 'gate'])
    await enterWalk(page)
    expect(await linked(page), 'compiled late, on foot').toEqual([])
    expect(await page.evaluate(() => window.__BROKEN__()), 'shaders with mistakes').toEqual([])
    expect(problems).toEqual([])
  })
})

test('a card that is too slow for all pixels gets fewer', async ({ browser }) => {
  await withContext(browser, { viewport: { width: 960, height: 600 }, deviceScaleFactor: 2 }, async (page) => {
    // Every picture takes time for its pixels: 60 ms with all of them.
    await page.addInitScript(() => {
      const next = window.requestAnimationFrame.bind(window)
      window.requestAnimationFrame = (callback) =>
        next((time) => {
          const canvas = document.querySelector('canvas')
          const until = performance.now() + (canvas ? (canvas.width * canvas.height * 60) / (960 * 600 * 1.75 ** 2) : 0)
          while (performance.now() < until);
          callback(time)
        })
    })
    await page.goto('/?debug&adapt', { waitUntil: 'networkidle' })
    await page.waitForFunction(() => Boolean(window.__JEC_WORLD__))
    await enterWalk(page)
    await page.keyboard.down('ArrowLeft')
    await expect.poll(async () => (await snapshot(page)).dpr, { timeout: patience(60_000) }).toBeLessThan(1.5)
    await page.keyboard.up('ArrowLeft')
    // The canvas still fills its place.
    const box = await page.locator('canvas').first().boundingBox()
    expect(box).toMatchObject({ width: 960, height: 600 })
  })
})
