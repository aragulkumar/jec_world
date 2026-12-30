/**
 * Has the graphics card compile the shader programs of the scene while the scene itself is still being
 * built. A program depends on the kind of object and on its material, not on what is drawn, so one empty
 * object of each kind is enough. `tests/e2e/loading.spec.ts` fails when something is drawn that has none here.
 */
import * as THREE from 'three'
import type { Quality } from '../contracts'
import { facadeMaterials } from './buildings/facadeMaterial'
import { plantBrush, SHRINK } from './flora/distant'
import { floraMaterials } from './flora/floraShader'
import { footMaterial } from './flora/footShade'
import { grassMaterial } from './flora/grassShader'
import { groundMaterial } from './ground/groundShader'
import { PLAN, planBrushes } from './ground/groundMap'
import { clothShade } from './landmarks/motionShaders'
import { sunPatchMaterial } from './life/sunPatches'
import { depthOnly, shadeDepth, SHADE_LIGHTS, shadeTarget } from './light/shade'
import { painterOf } from './light/sheet'
import { COMPOSE, CORNERS, samplesAt } from './light/stage'
import { FLOOR, RIM } from './light/surround'
import { signMaterial } from './materials/odds'
import { atDetail } from './materials/patch'
import { SURFACES } from './materials/surfaceMaps'
import { surfaceMaterial } from './materials/surfaceShader'
import { peopleMaterials } from './people/people'
import { haloMaterial } from './Scenery'
import { NOISE } from './sky/cloudNoise'
import { MIRROR } from './sky/clouds'
import { MARCH, SHADE } from './sky/cloudShader'
import { skyMaterial } from './sky/Sky'
import { drawingSheet } from './textures'
import { vehicleMaterials } from './vehicles/vehicles'

/** One triangle with everything a material may ask for, and one with only its corners. Neither covers a pixel. */
const corners = () => new THREE.Float32BufferAttribute(new Float32Array(9), 3)
const full = new THREE.BufferGeometry()
  .setAttribute('position', corners())
  .setAttribute('normal', corners())
  .setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(12), 4))
const bare = new THREE.BufferGeometry().setAttribute('position', corners())

const one = (material: THREE.Material, geometry = full) => new THREE.Mesh(geometry, material)
function many(material: THREE.Material, tinted = true) {
  const mesh = new THREE.InstancedMesh(full, material, 1)
  if (tinted) mesh.setColorAt(0, new THREE.Color())
  return mesh
}
function batch(material: THREE.Material, tinted: boolean) {
  const mesh = new THREE.BatchedMesh(1, 3, 0, material)
  const instance = mesh.addInstance(mesh.addGeometry(full))
  if (tinted) mesh.setColorAt(instance, new THREE.Color())
  mesh.perObjectFrustumCulled = mesh.sortObjects = false
  return mesh
}
/** A material as three sets it up to draw the shadow of something made of `of`. */
function shadow(of: THREE.Material, own: THREE.Material = new THREE.MeshDepthMaterial()) {
  own.side = THREE.DoubleSide
  own.alphaTest = of.alphaToCoverage ? 0.5 : of.alphaTest
  return own
}

interface Kit {
  /** what paints textures and does the last steps of a picture */
  painters?: THREE.Object3D[]
  seen?: THREE.Object3D[]
  shadows?: THREE.Object3D[]
}

/** What paints a texture at the start of a detail level and is not needed again until there is another. */
const brushes = () => [...[SURFACES, SHRINK, PLAN, RIM, NOISE].map((fragment) => painterOf(fragment, {})), plantBrush(), ...planBrushes(new THREE.Vector4())]

interface Kits {
  /** the land with its trees and the buildings around, on which the opening starts */
  plan: Kit
  /** what stands on the campus */
  campus: Kit
  /** people, plants and vehicles close by, and the night */
  rest: Kit[]
}

function kits(quality: Quality): Kits {
  const blank = new THREE.Texture()
  const surface = surfaceMaterial()
  const plants = floraMaterials(quality === 'high')
  const vehicles = vehicleMaterials(blank, blank)
  const people = peopleMaterials({ value: null })
  const painters = [MARCH, SHADE, FLOOR]
  // Phones draw straight to the screen, and their glass mirrors a plain sky.
  if (quality === 'high') painters.push(MIRROR, CORNERS, COMPOSE)
  return {
    plan: {
      painters: painters.map((fragment) => one(painterOf(fragment, {}))),
      seen: [...[groundMaterial(), skyMaterial(), plants.far].map((material) => one(material)), one(footMaterial(blank), bare), many(surface)],
      shadows: [many(shadow(surface)), one(shadow(plants.far, plants.farShade))],
    },
    campus: {
      seen: [
        one(facadeMaterials('#fff').wall),
        many(signMaterial(blank), false),
        batch(vehicles.solid, true),
        many(vehicles.shade),
        many(sunPatchMaterial(), false),
      ],
      shadows: [one(shadow(surface))],
    },
    rest: [
      { seen: [batch(plants.near, true)], shadows: [batch(shadow(plants.near, plants.nearShade), true)] },
      { seen: [batch(people.seen, false)], shadows: [batch(shadow(people.seen, people.shade), false)] },
      { seen: [batch(vehicles.panes, true)], shadows: [batch(shadow(vehicles.solid), true), many(shadow(surface, clothShade()), false)] },
      { seen: [one(grassMaterial(), bare), new THREE.Points(bare, haloMaterial(blank))] },
    ],
  }
}

/** The parts of three's programs that its types leave out. */
interface Program {
  name: string
  program: WebGLProgram
  isReady: () => boolean
  getUniforms: () => unknown
  getAttributes: () => unknown
}

/**
 * Why the driver refuses a program, or null. Browsers on Windows call a program linked although Direct3D has refused
 * a part of it, which only its log tells. Chrome and Edge then crash at the first draw with it.
 */
function refusal(gl: WebGL2RenderingContext, program: WebGLProgram): string | null {
  // Nothing written there: it is fine, or the context is just being lost and says no to everything.
  const log = gl.getProgramInfoLog(program)
  return log && (/\berror X\d+/.test(log) || !gl.getProgramParameter(program, gl.LINK_STATUS)) ? log : null
}

/** Draws nothing and asks for nothing. */
function emptyProgram(gl: WebGL2RenderingContext): Omit<Program, 'name' | 'isReady'> {
  const program = gl.createProgram()
  for (const [type, text] of [[gl.VERTEX_SHADER, 'gl_Position = vec4(2.0, 2.0, 2.0, 1.0);'], [gl.FRAGMENT_SHADER, '']] as const) {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, `#version 300 es\nvoid main() { ${text} }`)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  const uniforms = { seq: [], map: {}, setValue() {}, setOptional() {} }
  return { program, getUniforms: () => uniforms, getAttributes: () => ({}) }
}

const camera = new THREE.PerspectiveCamera()

function lights() {
  return Array.from({ length: SHADE_LIGHTS }, () => {
    const light = new THREE.DirectionalLight()
    light.castShadow = true
    light.shadow.autoUpdate = false
    return light
  })
}

export class Shaders {
  /** kept, because a program goes when the last material that uses it goes */
  private readonly made = new Map<Quality, Kits>()
  /** the detail level whose textures are painted or about to be, and what paints them */
  private brushes: { quality: Quality; materials: THREE.Material[] } | null = null
  private readonly waiting: (() => void)[] = []
  /** compiled, but not drawn with yet */
  private readonly fresh: { quality: Quality; kit: Kit }[] = []
  private readonly approved = new WeakSet<Program>()
  private fence: WebGLSync | null = null

  constructor(
    private readonly gl: THREE.WebGLRenderer,
    private readonly scene: THREE.Scene,
  ) {
    // three asks for the log of every shader, even of those that work, and each answer keeps the page waiting for the card.
    gl.debug.checkShaderErrors = import.meta.env.DEV
  }

  /** Starts what the first picture needs: with `flat` only the plan, else the campus too. What is left waits for `next`. */
  start(quality: Quality, flat: boolean) {
    // Without a context there is nobody to compile; it all starts again when that is back.
    if (this.brushes?.quality === quality || this.gl.getContext().isContextLost()) return
    // Once the card is compiling, questions like these are answered only when it is done, and the first canvas has to wait too.
    drawingSheet(1).fillRect(0, 0, 1, 1)
    this.gl.extensions.has('WEBGL_multi_draw')
    this.gl.extensions.has('WEBGL_clip_cull_distance')
    this.gl.capabilities.getMaxAnisotropy()
    const last = this.brushes
    this.brushes = { quality, materials: brushes() }
    this.compile(quality, { painters: this.brushes.materials.map((material) => one(material)) })
    for (const brush of last?.materials ?? []) brush.dispose()
    if (!this.made.has(quality)) {
      const made = atDetail(quality === 'high', () => kits(quality))
      this.made.set(quality, made)
      this.compile(quality, made.plan)
      if (!flat) this.compile(quality, made.campus)
      for (const kit of [...(flat ? [made.campus] : []), ...made.rest]) this.waiting.push(() => this.compile(quality, kit))
    }
    // Sent off now: the page is busy for a while from here on.
    this.gl.getContext().flush()
  }

  /**
   * Lets go of the programs that have painted their textures, and of all that belong to another detail level than
   * the one shown now: the graphics process keeps up to seven megabytes for each.
   */
  putAway() {
    for (const brush of this.brushes?.materials.splice(0) ?? []) brush.dispose()
    for (const [quality, { plan, campus, rest }] of this.made) {
      if (quality === this.brushes?.quality) continue
      this.made.delete(quality)
      for (const { painters = [], seen = [], shadows = [] } of [plan, campus, ...rest]) {
        for (const object of [...painters, ...seen, ...shadows] as THREE.InstancedMesh[]) {
          ;(object.material as THREE.Material).dispose()
          object.dispose?.()
        }
      }
    }
  }

  /** Starts another piece of the rest and tells whether there was one. */
  next(): boolean {
    const work = this.waiting.shift()
    work?.()
    return work !== undefined
  }

  /** Forgets everything, after the graphics context has been lost. */
  forget() {
    this.made.clear()
    this.brushes = null
    this.waiting.length = this.fresh.length = 0
    this.fence = null
  }

  /** Looks after what has been started, without ever waiting for the card, and tells whether all of it can be drawn with. */
  settle(): boolean {
    const context = this.gl.getContext() as WebGL2RenderingContext
    // The page hears of a lost context a little later than the context itself.
    if (!this.brushes || context.isContextLost()) return false
    const programs = (this.gl.info.programs ?? []) as unknown as Program[]
    if (!programs.every((program) => program.isReady())) return false
    if (this.fresh.length) {
      const parts = programs.map(({ program }) => ({ program, shaders: context.getAttachedShaders(program) ?? [] }))
      // three holds on to its shaders for good, and each of them to its text, 2 MB in all. Only a report of errors reads it.
      if (!this.gl.debug.checkShaderErrors) for (const { shaders } of parts) for (const shader of shaders) context.shaderSource(shader, '')
      // All questions first: each is answered only after everything before it is done.
      for (const program of programs) {
        if (!this.approved.has(program)) this.approve(context, program)
        program.getUniforms()
        program.getAttributes()
      }
      // three deletes its compiled shaders but leaves them attached, and then the driver keeps them as long as
      // the program lives. Mesa keeps over a megabyte for each program that way, a third of the graphics process.
      for (const { program, shaders } of parts) for (const shader of shaders) context.detachShader(program, shader)
      for (const { quality, kit } of this.fresh.splice(0)) this.rehearse(quality, kit)
      this.fence = context.fenceSync(context.SYNC_GPU_COMMANDS_COMPLETE, 0)
      context.flush()
      return false
    }
    if (!this.fence) return true
    if (context.getSyncParameter(this.fence, context.SYNC_STATUS) !== context.SIGNALED) return false
    context.deleteSync(this.fence)
    this.fence = null
    return true
  }

  /** Has a program that the driver refuses draw nothing: then only what it is for is missing, and not the whole scene. */
  private approve(context: WebGL2RenderingContext, program: Program) {
    this.approved.add(program)
    const why = refusal(context, program.program)
    if (why === null) return
    console.error(`The graphics driver refuses the shader ${program.name}. What it draws is left out.\n${why.slice(0, 2000)}`)
    Object.assign(program, emptyProgram(context))
  }

  private compile(quality: Quality, kit: Kit) {
    const { painters = [], seen = [], shadows = [] } = kit
    const { gl, scene } = this
    const group = (objects: THREE.Object3D[]) => Object.assign(new THREE.Group(), { children: objects })
    // The scene remembers its lights, so its first shadows already find the right programs.
    const missing = scene.children.some((child) => (child as THREE.Light).isLight) ? [] : lights()
    // Whatever is painted or drawn as a shadow keeps plain numbers, unlike a picture for the screen.
    this.draw(quality, new THREE.WebGLRenderTarget(1, 1), () => {
      gl.compile(group(painters), camera)
      gl.compile(group([...shadows, ...missing]), camera, scene)
    })
    this.draw(quality, null, () => gl.compile(group([...seen, ...missing]), camera, scene))
    this.fresh.push({ quality, kit })
  }

  /**
   * Draws everything once, too small to see. Many drivers finish a program only when it is first drawn
   * with, for the kind of picture it is drawn into, and that would hold up the first real picture.
   */
  private rehearse(quality: Quality, { seen = [], shadows = [] }: Kit) {
    const stage = (objects: THREE.Object3D[]) => {
      const scene = new THREE.Scene()
      for (const object of objects) object.frustumCulled = false
      scene.children = [...objects, ...lights()]
      return scene
    }
    const picture = new THREE.WebGLRenderTarget(4, 4, { samples: samplesAt(this.gl.getPixelRatio()), colorSpace: THREE.SRGBColorSpace })
    picture.texture.internalFormat = 'RGBA8'
    this.draw(quality, Object.assign(picture, { isXRRenderTarget: true }), () => this.gl.render(stage(seen), camera))
    const shade = shadeTarget(shadeDepth(4))
    depthOnly(this.gl, shade)
    this.draw(quality, shade, () => this.gl.render(stage(shadows), camera))
  }

  private draw(quality: Quality, target: THREE.WebGLRenderTarget | null, work: () => void) {
    const { gl } = this
    const before = gl.getRenderTarget()
    // Only what is drawn for a picture counts.
    const { calls, triangles, points, lines } = gl.info.render
    gl.setRenderTarget(target)
    atDetail(quality === 'high', work)
    gl.setRenderTarget(before)
    Object.assign(gl.info.render, { calls, triangles, points, lines })
    target?.dispose()
  }
}
