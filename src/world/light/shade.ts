/**
 * Shadow maps of the sun or the moon: a sharp one around the viewer, a wide one over the whole campus,
 * and on high detail one for people and vehicles. What stands still is drawn once and kept until the
 * light, the viewer's place or the scenery changes; only the last one is drawn with every picture.
 * They lie above each other in one picture, so that a material needs the code that reads them only once.
 */
import * as THREE from 'three'
import type { Quality } from '../../contracts'
import { lightUniforms } from './state'

/** Which shadow map draws an object: things that move and things that stand still. */
const LAYER = { moving: 1, still: 2 }
/** Reaches over the campus and the trees beside its wall. */
const CAMPUS_HALF_M = 470
/** Nothing that throws a shadow stands taller. */
const TALLEST_M = 34
/** The kept map moves with the viewer in steps of this size. */
const STEP_M = 8

/** Half-width of the sharp map by the height of the viewer; above the last one the wide map does it alone. */
const REACH: Record<Quality, { below: number; half: number }[]> = {
  high: [{ below: 14, half: 56 }, { below: 55, half: 110 }, { below: 170, half: 220 }],
  low: [{ below: 14, half: 44 }, { below: 55, half: 90 }, { below: 140, half: 180 }],
}
const MOVING_HALF_M = 42

/** Set `stale` when something near the viewer that throws shadows came, went or changed; `campus` when it changed everywhere. */
export const shadeState = { stale: true, campus: true }

/**
 * In a shadow map everything reaches a little way into the ground. The edge of a shadow is soft, and
 * without this it would let light in right at the foot of a wall or a bin, which then seems to float.
 */
THREE.ShaderLib.depth.vertexShader = THREE.ShaderLib.depth.vertexShader.replace(
  '#include <project_vertex>',
  /* glsl */ `#include <project_vertex>
{
  vec4 rooted = vec4(transformed, 1.0);
  #ifdef USE_BATCHING
    rooted = batchingMatrix * rooted;
  #endif
  #ifdef USE_INSTANCING
    rooted = instanceMatrix * rooted;
  #endif
  rooted = modelMatrix * rooted;
  if (rooted.y < 0.045) gl_Position = projectionMatrix * viewMatrix * (rooted - vec4(0.0, 1.5, 0.0, 0.0));
}`,
)

/**
 * Takes the colour plane off a target of which only the depth is read: it is as big as the depth itself, and
 * without it the card need not run a fragment shader for solid things. three has no such target of its own.
 */
export function depthOnly(gl: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget) {
  const before = gl.getRenderTarget()
  gl.setRenderTarget(target)
  const context = gl.getContext() as WebGL2RenderingContext
  context.framebufferTexture2D(context.FRAMEBUFFER, context.COLOR_ATTACHMENT0, context.TEXTURE_2D, null, 0)
  context.drawBuffers([context.NONE])
  context.deleteTexture((gl.properties.get(target.texture) as { __webglTexture: WebGLTexture }).__webglTexture)
  gl.setRenderTarget(before)
}

/** A depth that is read as the share of light that gets through. */
export function shadeDepth(width: number, height = width) {
  const depth = new THREE.DepthTexture(width, height, THREE.UnsignedShortType)
  depth.compareFunction = THREE.LessEqualCompare
  depth.minFilter = depth.magFilter = THREE.LinearFilter
  return depth
}
export const shadeTarget = (depthTexture: THREE.DepthTexture) =>
  new THREE.WebGLRenderTarget(depthTexture.width, depthTexture.height, { format: THREE.RedFormat, generateMipmaps: false, depthTexture })

class ShadeMap {
  readonly light = new THREE.DirectionalLight()
  private readonly view = new THREE.Matrix4()
  private readonly corner = new THREE.Vector3()
  /** Metres from its middle to its sides; 0 while it is out of use. */
  half = NaN

  /** `from`: the texels of `depth` below this map */
  constructor(
    private readonly index: number,
    readonly size: number,
    private readonly from: number,
    layer: number,
    depth: THREE.DepthTexture,
  ) {
    const { shadow } = this.light
    shadow.map = shadeTarget(depth)
    // Drawing one map leaves the others alone. three counts in sizes of this one.
    shadow.map.scissor.set(0, from, size, size)
    shadow.map.scissorTest = true
    shadow.mapSize.set(size, size)
    shadow.getFrameExtents().set(depth.width / size, depth.height / size)
    shadow.getViewport(0).set(0, from / size, 1, 1)
    shadow.autoUpdate = false
    shadow.camera.layers.set(layer)
    this.light.castShadow = true
    this.light.name = ['shade-near', 'shade-campus', 'shade-moving'][index]
    this.rest()
  }

  /** Looks along the light at a square of ground and everything that can throw a shadow on it. */
  aim(way: THREE.Vector3, x: number, z: number, half: number) {
    const { light } = this
    const level = Math.sqrt(Math.max(0, 1 - way.y * way.y))
    const back = half * level + Math.min(TALLEST_M / way.y, 420) + 5
    light.target.position.set(x, 0, z)
    light.position.copy(light.target.position).addScaledVector(way, back)
    light.updateMatrixWorld()
    light.target.updateMatrixWorld()
    const { camera } = light.shadow
    camera.near = 0
    camera.far = back + half * level + 5
    // A low sun sees the ground at a slant, so the map is squeezed that way and stays as sharp.
    const [low, high] = [-half * way.y - 0.5, half * way.y + TALLEST_M * level + 0.5]
    const [across, along] = [(2 * half) / this.size, (high - low) / this.size]
    // Whole texels only, so that edges do not crawl when the map moves on.
    this.view.lookAt(light.position, light.target.position, camera.up)
    this.corner.set(0, 0, 0).applyMatrix4(this.view.setPosition(light.position).invert())
    const [dx, dy] = [this.corner.x - Math.round(this.corner.x / across) * across, this.corner.y - Math.round(this.corner.y / along) * along]
    camera.left = -half + dx
    camera.right = half + dx
    camera.bottom = low + dy
    camera.top = high + dy
    camera.updateProjectionMatrix()
    light.shadow.updateMatrices(light)
    light.shadow.needsUpdate = true
    this.half = half
    this.tell(light.shadow.matrix.elements)
  }

  /** Tells the shaders how to get from the world into this map: turned like all of them, then sized and moved. */
  private tell(m: ArrayLike<number>) {
    const { size, from } = this
    const long = [0, 1, 2].map((row) => Math.hypot(m[row], m[row + 4], m[row + 8]))
    lightUniforms.shadeTurn.value.set([0, 4, 8].flatMap((column) => long.map((length, row) => m[column + row] / length)))
    lightUniforms.shadeMaps.value.set(
      [long[0] * size, long[1] * size, long[2], size / 2, (m[12] - 0.5) * size, (m[13] - 0.5) * size, m[14], from + size / 2],
      this.index * 8,
    )
  }

  /** Puts the map out of use: the whole world is a speck far beyond its rim. */
  rest() {
    if (this.half === 0) return
    this.half = 0
    const { size, from } = this
    lightUniforms.shadeMaps.value.set([1e-6, 1e-6, 1e-6, size / 2, size * 9, size * 9, 0, from + size / 2], this.index * 8)
  }

  dispose() {
    this.light.shadow.map?.dispose()
    this.light.shadow.map = null
    this.light.dispose()
  }
}

/** How many lights a shadow is drawn for is part of every shader program, so there are always as many, one without a map on low detail. */
export const SHADE_LIGHTS = 3
function restingLight() {
  const light = new THREE.DirectionalLight()
  light.castShadow = true
  light.shadow.autoUpdate = false
  return light
}

export class Shade {
  private readonly depth: THREE.DepthTexture
  private readonly near: ShadeMap
  private readonly campus: ShadeMap
  private readonly moving: ShadeMap | null
  readonly lights: THREE.DirectionalLight[]
  private readonly way = new THREE.Vector3()
  private readonly ahead = new THREE.Vector3()
  private spot = ''
  private level = 0

  constructor(
    private readonly quality: Quality,
    private readonly scene: THREE.Scene,
    gl: THREE.WebGLRenderer,
  ) {
    const high = quality === 'high'
    const size = high && gl.capabilities.maxTextureSize >= 5120 ? 2048 : 1024
    this.depth = shadeDepth(size, high ? size * 2 + 1024 : size * 2)
    this.near = new ShadeMap(0, size, 0, LAYER.still, this.depth)
    this.campus = new ShadeMap(1, size, size, LAYER.still, this.depth)
    this.moving = high ? new ShadeMap(2, 1024, size * 2, LAYER.moving, this.depth) : null
    this.lights = [this.near.light, this.campus.light, this.moving?.light ?? restingLight()]
    lightUniforms.shadeMap.value = this.depth
    lightUniforms.shadeTexel.value.set(1 / this.depth.width, 1 / this.depth.height)
    this.renew(gl)
  }

  /** Makes the maps on the graphics card, empty, and has them drawn again: at the start and after the card has lost them. */
  renew(gl: THREE.WebGLRenderer) {
    // Read by every material from the first picture on, even while a map has not been drawn yet.
    for (const { shadow } of this.lights) if (shadow.map) depthOnly(gl, shadow.map as THREE.WebGLRenderTarget)
    shadeState.stale = shadeState.campus = true
  }

  /** Redraws what has to be redrawn for this picture and tells whether that takes in the wide map. `turned`: the light itself has moved. */
  follow(camera: THREE.Camera, way: ArrayLike<number>, turned: boolean): boolean {
    this.way.fromArray(way as number[])
    const levels = REACH[this.quality]
    const height = camera.position.y
    // Going back to a sharper map takes a little more than leaving it, so that it does not flip.
    let level = levels.findIndex(({ below }, index) => height < below * (index < this.level ? 0.88 : 1))
    if (level < 0) level = levels.length
    this.level = level

    if (turned || shadeState.stale) this.mark()
    const wide = turned || shadeState.campus || this.campus.half === 0
    if (wide) this.campus.aim(this.way, 0, 0, CAMPUS_HALF_M)

    camera.getWorldDirection(this.ahead)
    const flat = Math.hypot(this.ahead.x, this.ahead.z) || 1
    const place = (half: number) => {
      const meets = this.ahead.y < -0.01 ? (height / -this.ahead.y) * flat : Infinity
      const reach = Math.min(meets, half * 0.62) / flat
      return [camera.position.x + this.ahead.x * reach, camera.position.z + this.ahead.z * reach].map((value) => Math.round(value / STEP_M) * STEP_M)
    }
    if (level === levels.length) this.near.rest()
    else {
      const { half } = levels[level]
      const [x, z] = place(half)
      const spot = `${half},${x},${z}`
      if (turned || shadeState.stale || spot !== this.spot || this.near.half === 0) {
        this.spot = spot
        this.near.aim(this.way, x, z, half)
      }
    }
    shadeState.stale = shadeState.campus = false
    if (!this.moving) return wide
    if (level > 1) this.moving.rest()
    else {
      const [x, z] = place(MOVING_HALF_M)
      this.moving.aim(this.way, x, z, MOVING_HALF_M)
    }
    return wide
  }

  /** Sorts everything that throws a shadow by whether it moves, and has the side towards the light drawn too. */
  private mark() {
    this.scene.traverse((object) => {
      if (!object.castShadow || (object as THREE.Light).isLight) return
      object.layers.enable(object.userData.moves ? LAYER.moving : LAYER.still)
      for (const material of [(object as THREE.Mesh).material].flat()) material.shadowSide = THREE.DoubleSide
    })
  }

  dispose() {
    for (const map of [this.near, this.campus, this.moving]) map?.dispose()
    this.depth.dispose()
    // When the detail level changes, the maps of the next one are in use by now.
    if (lightUniforms.shadeMap.value === this.depth) lightUniforms.shadeMap.value = null
  }
}
