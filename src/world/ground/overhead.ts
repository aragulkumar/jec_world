/**
 * The ground around the viewer seen straight down: its colour, how tall grass grows on it and how high
 * it lies. The grass reads it to stand in the right places, in the colour of what it grows on, right
 * up to every edge. Taken by the ground's own materials, anew when the viewer has moved on.
 */
import * as THREE from 'three'
import { groundUniforms } from './groundShader'

/** Seen only when the ground is pictured from above, along with the ground itself. */
export const GROUND_LAYER = 3
/** The picture takes in what lies between the lowest and the highest ground. */
const [LOW_M, HIGH_M] = [-0.5, 1.5]
/** Height of the lids that keep grass out of buildings and water; no ground lies as high. */
export const LID_M = 1.2

export const overheadUniforms = {
  groundSeen: { value: null as THREE.Texture | null },
  groundHeight: { value: null as THREE.Texture | null },
  /** middle of the picture and metres across */
  groundFrame: { value: new THREE.Vector3(0, 0, 1) },
}

/** Reads the picture at a place in metres. */
export const OVERHEAD_GLSL = /* glsl */ `
uniform sampler2D groundSeen;
uniform sampler2D groundHeight;
uniform vec3 groundFrame;
vec2 groundSpot(vec2 at) { return (at - groundFrame.xy) / groundFrame.z * vec2(1.0, -1.0) + 0.5; }
float groundLevel(vec2 at) { return ${HIGH_M.toFixed(2)} - textureLod(groundHeight, groundSpot(at), 0.0).r * ${(HIGH_M - LOW_M).toFixed(2)}; }`

export class Overhead {
  private readonly target: THREE.WebGLRenderTarget
  private readonly camera: THREE.OrthographicCamera
  private taken = false

  /** `size` texels for `width` metres; a new picture is due when the viewer is `slack` metres from its middle. */
  constructor(
    size: number,
    private readonly width: number,
    private readonly slack: number,
  ) {
    const depthTexture = new THREE.DepthTexture(size, size, THREE.UnsignedShortType)
    this.target = new THREE.WebGLRenderTarget(size, size, { colorSpace: THREE.SRGBColorSpace, depthTexture })
    // Drawn with the programs that also draw the ground for the screen: the same settings, plain numbers.
    this.target.texture.internalFormat = 'RGBA8'
    Object.assign(this.target, { isXRRenderTarget: true })
    const half = width / 2
    this.camera = new THREE.OrthographicCamera(-half, half, half, -half, 0, HIGH_M - LOW_M)
    this.camera.up.set(0, 0, -1)
    this.camera.layers.set(GROUND_LAYER)
    overheadUniforms.groundSeen.value = this.target.texture
    overheadUniforms.groundHeight.value = depthTexture
    overheadUniforms.groundFrame.value.set(0, 0, width)
  }

  /** The next look takes a new picture: at the start, and when the ground or the graphics context changed. */
  forget() {
    this.taken = false
  }

  /** Takes a new picture if the viewer has left the middle of the last one. */
  follow(gl: THREE.WebGLRenderer, scene: THREE.Scene, x: number, z: number) {
    const frame = overheadUniforms.groundFrame.value
    if (this.taken && Math.hypot(x - frame.x, z - frame.y) < this.slack) return
    this.taken = true
    // Whole texels only, so that blades keep their colour from picture to picture.
    const texel = this.width / this.target.width
    frame.set(Math.round(x / texel) * texel, Math.round(z / texel) * texel, this.width)
    this.camera.position.set(frame.x, HIGH_M, frame.y)
    this.camera.lookAt(frame.x, 0, frame.y)
    scene.traverse((object) => {
      const { material, isLight } = object as THREE.Mesh & THREE.Light
      // The lights come along only because a material without them would be another program.
      if (isLight || [material].flat().some((one) => one?.userData.ground)) object.layers.enable(GROUND_LAYER)
    })
    const before = gl.getRenderTarget()
    const clear = gl.getClearColor(new THREE.Color())
    const clearAlpha = gl.getClearAlpha()
    gl.setClearColor('#000000', 0)
    groundUniforms.fromAbove.value = 1
    gl.setRenderTarget(this.target)
    gl.clear()
    gl.render(scene, this.camera)
    groundUniforms.fromAbove.value = 0
    gl.setRenderTarget(before)
    gl.setClearColor(clear, clearAlpha)
  }

  dispose() {
    this.target.depthTexture?.dispose()
    this.target.dispose()
    // When the detail level changes, the next picture is in use by now.
    if (overheadUniforms.groundSeen.value === this.target.texture) overheadUniforms.groundSeen.value = overheadUniforms.groundHeight.value = null
  }
}
