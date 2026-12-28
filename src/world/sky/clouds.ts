/**
 * Paints the clouds, a small piece with every picture. What is shown is the crossing from one finished
 * picture of the whole sky to the next, both carried on by the wind, so nothing ever jumps. A coarse
 * picture stands in at the start and right after a change of light, until the fine one is ready.
 */
import * as THREE from 'three'
import type { Quality } from '../../contracts'
import type { Light } from '../light/light'
import { painterOf, Sheet } from '../light/sheet'
import { lightUniforms } from '../light/state'
import { noiseBlock, paintNoise } from './cloudNoise'
import { CLOUD_GLSL, MARCH, SHADE, SHOWN_GLSL } from './cloudShader'
import { carried, SHADE_SPAN_M } from './weather'

interface Detail {
  /** texels round the horizon and from there to straight overhead */
  fine: [number, number]
  coarse: [number, number]
  /** pieces a fine picture is painted in, across and up */
  pieces: [number, number]
  /** most steps along a line of sight, looks towards the sun, and metres to a step close by */
  steps: [number, number]
  stride: number
  noise: number
  shade: number
  mirror: [number, number] | null
  /** milliseconds between two pictures asked for only so that the clouds move on; null lets them rest until something else is drawn */
  drift: number | null
}
const DETAIL: Record<Quality, Detail> = {
  high: { fine: [2048, 512], coarse: [512, 128], pieces: [16, 16], steps: [320, 5], stride: 11, noise: 96, shade: 256, mirror: [512, 128], drift: 160 },
  low: { fine: [1024, 256], coarse: [384, 96], pieces: [8, 16], steps: [200, 4], stride: 18, noise: 64, shade: 128, mirror: null, drift: null },
}
/** Metres to a step close by in a coarse picture. */
const COARSE_M = 60

/** Seconds a picture takes to be painted and to be faded in: in the ordinary course of things, and when a coarse one is waiting to be replaced. */
const CALM = { paint: 9, fade: 5 }
const HASTE = { paint: 0.7, fade: 0.9 }
/** Seconds in which a change of light is faded in: as long as the light itself takes. */
const TURN_S = 1.8
/** Seconds between two paintings of the shade on the ground and of what glass mirrors. */
const SHADE_EVERY_S = 0.6
/** A device that takes longer than this for a picture is slow: it gets no haste and nothing to do at rest. */
const SLOW_S = 0.045
/** Seconds of drawing without a break after which a fine picture that is not ready yet waits for what is drawn anyway. */
const PATIENCE_S = 4
/** After a rest the clouds go on from where they were, they do not jump. */
const LONGEST_S = 0.25
/** Share of the sun that the middle of a cloud takes away. The eye gets used to the rest. */
const DEEPEST = 0.62
/** Where the wind has the clouds at the start: the campus lies in the sun, and shade passes over the land around it. */
const START: [number, number] = [24825, -25142]

/** Read by the sky, which shows the pictures. */
export const shownUniforms = {
  cloudsWas: { value: null as THREE.Texture | null },
  cloudsNext: { value: null as THREE.Texture | null },
  cloudsFade: { value: 1 },
  cloudsGone: { value: new THREE.Vector4() },
  /** where the wind has the clouds now */
  cloudsNow: { value: new THREE.Vector3() },
  cloudNoise: { value: null as THREE.Texture | null },
}

interface Painted {
  target: THREE.WebGLRenderTarget
  /** where the wind had the clouds then */
  gone: [number, number]
  coarse: boolean
}

export const MIRROR = /* glsl */ `
precision highp float;
in vec2 spot;
out vec4 seen;
uniform vec3 sunWay;
uniform vec3 airLoss;
${CLOUD_GLSL}
${SHOWN_GLSL}
void main() {
  float up = spot.y * spot.y;
  float turn = (spot.x - 0.5) * 6.2831853;
  float level = sqrt(max(1.0 - up * up, 0.0));
  seen = cloudsAt(vec3(sin(turn) * level, up, -cos(turn) * level));
}`

export class Clouds {
  private readonly detail: Detail
  private readonly sheet = new Sheet()
  private readonly noise: THREE.WebGL3DRenderTarget
  private readonly fine: Painted[]
  private readonly coarse: Painted[]
  private readonly shade: THREE.WebGLRenderTarget
  private readonly mirror: THREE.WebGLRenderTarget | null
  private readonly march: THREE.RawShaderMaterial
  private readonly shadow: THREE.RawShaderMaterial
  private readonly reflect: THREE.RawShaderMaterial
  private readonly shape = { noise: { value: null as THREE.Texture | null }, gone: { value: new THREE.Vector3() }, cover: { value: 0 }, sunWay: { value: new THREE.Vector3(0, 1, 0) } }

  /** seconds of wind so far */
  private clock = 0
  private light: Light | null = null
  private was: Painted | null = null
  private next: Painted | null = null
  /** the crossing from one picture to the next; a calm one waits for pictures that are drawn anyway */
  private fade = { t: 1, seconds: 1, calm: true }
  /** the picture being painted: the moment it shows, pieces done, pieces due, and seconds for all of them */
  private work: { on: Painted; moment: THREE.Vector3; done: number; due: number; seconds: number } | null = null
  private sinceShade = Infinity
  /** pictures asked for without a break since the light changed, and the time they took */
  private rush = { on: false, seconds: 0, pictures: 0 }
  private slow = false

  constructor(quality: Quality) {
    const detail = (this.detail = DETAIL[quality])
    this.noise = noiseBlock(detail.noise)
    this.shape.noise.value = this.noise.texture
    const picture = ([width, height]: [number, number], coarse: boolean): Painted => {
      const target = new THREE.WebGLRenderTarget(width, height, { depthBuffer: false, wrapS: THREE.RepeatWrapping, colorSpace: THREE.NoColorSpace })
      target.texture.name = 'clouds'
      return { target, gone: [0, 0], coarse }
    }
    this.fine = [picture(detail.fine, false), picture(detail.fine, false)]
    this.coarse = [picture(detail.coarse, true), picture(detail.coarse, true)]
    this.shade = new THREE.WebGLRenderTarget(detail.shade, detail.shade, {
      depthBuffer: false,
      format: THREE.RedFormat,
      wrapS: THREE.RepeatWrapping,
      wrapT: THREE.RepeatWrapping,
      colorSpace: THREE.NoColorSpace,
    })
    this.mirror = detail.mirror
      ? new THREE.WebGLRenderTarget(...detail.mirror, {
          depthBuffer: false,
          generateMipmaps: true,
          minFilter: THREE.LinearMipmapLinearFilter,
          wrapS: THREE.RepeatWrapping,
          colorSpace: THREE.NoColorSpace,
        })
      : null
    this.march = painterOf(MARCH, { ...this.shape, steps: { value: detail.steps }, stride: { value: detail.stride } })
    this.shadow = painterOf(SHADE, { ...this.shape, looks: { value: 14 } })
    const { sunWay, airLoss, cloudLight } = lightUniforms
    this.reflect = painterOf(MIRROR, { ...shownUniforms, sunWay, airLoss, cloudLight })
  }

  /** Paints the noise; at the start and after the graphics card has lost it. */
  renew(gl: THREE.WebGLRenderer) {
    paintNoise(gl, this.noise, this.sheet)
    // Pictures painted before are gone as well.
    this.light = this.was = this.next = this.work = null
    this.fade.t = 1
  }

  /**
   * Moves the clouds on by the seconds that have gone by and paints what is due. Returns in how many milliseconds
   * another picture is wanted: 0 for at once, null when the clouds can wait for others to ask.
   */
  step(gl: THREE.WebGLRenderer, light: Light, passed: number, windy: boolean, turning: boolean): number | null {
    const seconds = Math.min(LONGEST_S, passed)
    if (this.rush.on) {
      this.rush.seconds += passed
      this.rush.pictures += 1
    }
    if (windy) this.clock += seconds
    const [x, z, change] = carried(this.clock, START)
    this.shape.gone.value.set(x, z, change)

    if (light !== this.light) {
      this.start(gl, light)
      this.sinceShade = Infinity
    }
    this.fade.t = Math.min(1, this.fade.t + seconds / this.fade.seconds)
    this.go(gl, seconds, windy)

    this.sinceShade += seconds
    if (turning || this.sinceShade > SHADE_EVERY_S) {
      this.sinceShade = 0
      this.face(lightUniforms.sunWay.value.toArray())
      this.sheet.paint(gl, this.shade, this.shadow)
      this.show(x, z)
      if (this.mirror) this.sheet.paint(gl, this.mirror, this.reflect)
    }
    this.show(x, z)

    const waiting = Boolean(this.next?.coarse) && this.rush.seconds < PATIENCE_S
    if (this.rush.on && !waiting) this.slow = this.rush.seconds / this.rush.pictures > SLOW_S
    this.rush.on = waiting
    if (waiting || (this.fade.t < 1 && !this.fade.calm)) return 0
    return windy && !this.slow ? this.detail.drift : null
  }

  /** A new light: a coarse picture at once, the fine one follows. */
  private start(gl: THREE.WebGLRenderer, light: Light) {
    const first = !this.next
    const shown = this.fade.t < 0.5 ? this.was : this.next
    this.light = light
    this.work = null
    const on = this.coarse.find((picture) => picture !== shown) as Painted
    this.aim(on, COARSE_M)
    this.sheet.paint(gl, on.target, this.march)
    this.was = shown ?? on
    this.next = on
    this.fade = { t: first ? 1 : 0, seconds: TURN_S, calm: false }
    this.rush = { on: false, seconds: 0, pictures: 0 }
  }

  /** Has the painter work on a picture, for the clouds as they stand now. */
  private aim(on: Painted, stride: number) {
    if (!this.light) return
    on.gone = [this.shape.gone.value.x, this.shape.gone.value.y]
    this.march.uniforms.stride.value = stride
    this.shape.cover.value = this.light.clouds
    this.face(this.light.way)
  }

  /** Where the light comes from. Along the horizon it would pass through clouds without end. */
  private face([x, y, z]: readonly number[]) {
    this.shape.sunWay.value.set(x, Math.max(y, 0.07), z).normalize()
  }

  /** Paints some pieces of the next picture, or begins it. */
  private go(gl: THREE.WebGLRenderer, seconds: number, windy: boolean) {
    const waiting = Boolean(this.next?.coarse)
    if (!this.work) {
      // While one picture fades into the other both are needed.
      if (this.fade.t < 1 || (!waiting && !windy)) return
      const on = this.fine.find((picture) => picture !== this.next) as Painted
      this.aim(on, this.detail.stride)
      this.work = { on, moment: this.shape.gone.value.clone(), done: 0, due: 0, seconds: (waiting ? HASTE : CALM).paint }
    }
    const { work, detail } = this
    const [across, up] = detail.pieces
    const all = across * up
    work.due += seconds > SLOW_S && waiting ? 2 : (all * seconds) / work.seconds
    const { target } = work.on
    const [width, height] = [target.width / across, target.height / up]
    // The whole picture shows one moment, however long it takes.
    const now = this.shape.gone.value.clone()
    this.shape.gone.value.copy(work.moment)
    this.face(this.light?.way ?? [0, 1, 0])
    target.scissorTest = true
    for (; work.due >= 1 && work.done < all; work.due -= 1, work.done += 1) {
      target.scissor.set((work.done % across) * width, Math.floor(work.done / across) * height, width, height)
      this.sheet.paint(gl, target, this.march)
    }
    target.scissorTest = false
    this.shape.gone.value.copy(now)
    if (work.done < all) return
    this.work = null
    this.was = this.next
    this.next = work.on
    this.fade = { t: 0, seconds: (waiting ? HASTE : CALM).fade, calm: !waiting }
  }

  /** Tells the sky, the ground and everything that mirrors where the clouds are now. */
  private show(x: number, z: number) {
    const { was, next } = this
    if (!was || !next) return
    shownUniforms.cloudsWas.value = was.target.texture
    shownUniforms.cloudsNext.value = next.target.texture
    const { t } = this.fade
    shownUniforms.cloudsFade.value = t * t * (3 - 2 * t)
    shownUniforms.cloudsGone.value.set(x - was.gone[0], z - was.gone[1], x - next.gone[0], z - next.gone[1])
    shownUniforms.cloudsNow.value.copy(this.shape.gone.value)
    shownUniforms.cloudNoise.value = this.noise.texture
    const turn = (value: number) => ((-value / SHADE_SPAN_M) % 1 + 1) % 1
    lightUniforms.cloudShade.value = this.shade.texture
    lightUniforms.cloudShadeAt.value.set(turn(x), turn(z), 1 / SHADE_SPAN_M, DEEPEST)
    lightUniforms.cloudMirror.value = this.mirror?.texture ?? null
  }

  dispose() {
    // When the detail level changes, the next clouds may be shown by now.
    if (lightUniforms.cloudShade.value === this.shade.texture) {
      lightUniforms.cloudShade.value = lightUniforms.cloudMirror.value = null
      lightUniforms.cloudShadeAt.value.w = 0
      shownUniforms.cloudsWas.value = shownUniforms.cloudsNext.value = shownUniforms.cloudNoise.value = null
    }
    for (const { target } of [...this.fine, ...this.coarse]) target.dispose()
    for (const part of [this.noise, this.shade, this.mirror, this.march, this.shadow, this.reflect, this.sheet]) part?.dispose()
  }
}
