/**
 * What surrounds every place on the campus, for the light that does not come straight from the sun:
 * how high the skyline stands to the east, south, west and north, and how much light the ground there
 * sends back up. Two small pictures, painted by the graphics card; the first once, the second whenever
 * the light changes.
 */
import * as THREE from 'three'
import type { Quality } from '../../contracts'
import type { CampusData, Structure } from '../../data/campus'
import { plantsOf } from '../flora/plants'
import { groundPicture, heightPicture, PLAN_TOP_M } from './groundPlan'
import { LAMP_GLSL } from './lamps'
import { lightUniforms, RIM_LAYERS, SURROUND_M } from './state'

const FULL = /* glsl */ `
in vec3 position;
out vec2 spot;
void main() {
  spot = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`

/** Walks away from each place in four directions and keeps the steepest view of a roof or a crown. */
const RIM = /* glsl */ `
precision highp float;
precision highp int;
in vec2 spot;
out vec4 rim;
uniform sampler2D heights;
uniform float eye;
uniform int steps;

vec2 topAt(vec2 at) {
  vec4 found = textureLod(heights, at, 0.0);
  return vec2(found.r, found.g) * ${PLAN_TOP_M.toFixed(1)};
}

float skyline(vec2 way, float within) {
  float steepest = 0.0;
  float d = 1.5;
  // A place under a roof looks out from the wall of its own building.
  bool out_ = within < 1.0;
  float from = 0.0;
  for (int i = 0; i < steps; i += 1) {
    vec2 top = topAt(spot + way * d / ${(SURROUND_M * 2).toFixed(1)});
    if (!out_ && top.x < within * 0.6) { out_ = true; from = d; }
    if (out_) {
      // Leaves let some of the sky through.
      float high = max(top.x - eye, 0.0);
      float crown = max(top.y - eye, 0.0);
      float far = max(d - from, 1.2);
      steepest = max(steepest, max(high / sqrt(high * high + far * far), 0.55 * crown / sqrt(crown * crown + far * far)));
    }
    d *= 1.33;
  }
  return steepest;
}

void main() {
  float within = topAt(spot).x;
  rim = vec4(0.0);
  for (int k = 0; k < 12; k += 1) {
    float turn = (float(k / 3) + (float(k % 3) - 1.0) * 0.3) * 1.5707963;
    vec4 which = vec4(k / 3 == 0, k / 3 == 1, k / 3 == 2, k / 3 == 3);
    rim += which * skyline(vec2(cos(turn), sin(turn)), within) / 3.0;
  }
}`

/** Light the ground sends back: its colour under the sun with all long shadows, the sky and the lamps. */
const FLOOR = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler2DShadow;
in vec2 spot;
out vec4 floor_;
uniform sampler2D ground;
uniform sampler2D heights;
uniform sampler2DShadow shadeFar;
uniform mat4 shadeAt[3];
uniform vec2 shadeSize[3];
uniform vec3 sunWay;
uniform vec3 sunLight;
uniform vec3 groundLight;
${LAMP_GLSL}
void main() {
  vec3 color = texture(ground, spot).rgb;
  color = mix(pow((color + 0.055) / 1.055, vec3(2.4)), color / 12.92, lessThanEqual(color, vec3(0.04045)));
  vec3 at = vec3((spot.x - 0.5) * ${(SURROUND_M * 2).toFixed(1)}, 0.4, (spot.y - 0.5) * ${(SURROUND_M * 2).toFixed(1)});
  vec4 plan = texture(heights, spot);
  // Under a building there is no ground to see; its place is taken by lit ground, not by a dark hole.
  vec3 far = (shadeAt[1] * vec4(at, 1.0)).xyz;
  float open = 0.0;
  for (int k = 0; k < 4; k += 1) open += texture(shadeFar, vec3(far.xy + (vec2(k % 2, k / 2) - 0.5) * 2.0 / shadeSize[1].x, min(far.z, 0.9999))) * 0.25;
  open = max(max(abs(far.x - 0.5), abs(far.y - 0.5)) < 0.495 ? open : 1.0, step(0.02, plan.r) * 0.45);
  vec3 sun = sunLight * max(sunWay.y, 0.0);
  vec3 light = max(groundLight - sun, vec3(0.0)) * (1.0 - 0.6 * plan.b) + sun * open + lampsAt(at, vec3(0.0, 1.0, 0.0));
  floor_ = vec4(color * light / max(groundLight, vec3(0.0001)) * 0.5, plan.b);
}`

const SIZE = { high: { plan: 512, rim: 256, floor: 512 }, low: { plan: 256, rim: 128, floor: 256 } }

export class Surround {
  private readonly heights: THREE.CanvasTexture
  private readonly ground: THREE.CanvasTexture
  private readonly rim: THREE.WebGL3DRenderTarget
  private readonly floor: THREE.WebGLRenderTarget
  private readonly rimPainter: THREE.RawShaderMaterial
  private readonly floorPainter: THREE.RawShaderMaterial
  private readonly scene = new THREE.Scene()
  private readonly camera = new THREE.Camera()
  private readonly sheet: THREE.Mesh<THREE.BufferGeometry, THREE.Material>

  constructor(campus: CampusData, buildings: Structure[], quality: Quality) {
    const size = SIZE[quality]
    const picture = (canvas: HTMLCanvasElement) => {
      const texture = new THREE.CanvasTexture(canvas)
      // Rows run from north to south, as the world's Z does.
      texture.flipY = false
      texture.generateMipmaps = false
      texture.minFilter = THREE.LinearFilter
      return texture
    }
    this.heights = picture(heightPicture(buildings, plantsOf(campus, buildings), size.plan))
    this.ground = picture(groundPicture(campus, size.plan))
    // Unlike flat targets, a solid one is not read smoothly unless it is told to.
    this.rim = new THREE.WebGL3DRenderTarget(size.rim, size.rim, RIM_LAYERS, {
      depthBuffer: false,
      generateMipmaps: false,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
    })
    this.floor = new THREE.WebGLRenderTarget(size.floor, size.floor, {
      depthBuffer: false,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
    })
    const painter = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) =>
      new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: FULL, fragmentShader, uniforms, depthTest: false, depthWrite: false })
    this.rimPainter = painter(RIM, { heights: { value: this.heights }, eye: { value: 0 }, steps: { value: 16 } })
    const { shadeFar, shadeAt, shadeSize, sunWay, sunLight, groundLight, lampGrid, lampList, lampLevel } = lightUniforms
    this.floorPainter = painter(FLOOR, {
      heights: { value: this.heights },
      ground: { value: this.ground },
      ...{ shadeFar, shadeAt, shadeSize, sunWay, sunLight, groundLight, lampGrid, lampList, lampLevel },
    })
    this.sheet = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)), this.rimPainter)
    this.sheet.frustumCulled = false
    this.scene.add(this.sheet)
  }

  private paint(gl: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget, material: THREE.Material, layer = 0) {
    const before = gl.getRenderTarget()
    this.sheet.material = material
    gl.setRenderTarget(target, layer)
    gl.render(this.scene, this.camera)
    gl.setRenderTarget(before)
  }

  /** The skyline; it only depends on what stands where. */
  paintRim(gl: THREE.WebGLRenderer) {
    for (let layer = 0; layer < RIM_LAYERS; layer += 1) {
      this.rimPainter.uniforms.eye.value = 3 * (2 ** layer - 1)
      this.paint(gl, this.rim, this.rimPainter, layer)
    }
    lightUniforms.rimMap.value = this.rim.texture
  }

  /** The light sent back by the ground; reads the shadow map of the campus, so that has to be up to date. */
  paintFloor(gl: THREE.WebGLRenderer) {
    this.paint(gl, this.floor, this.floorPainter)
    lightUniforms.floorMap.value = this.floor.texture
    lightUniforms.surroundOn.value = 1
  }

  dispose() {
    lightUniforms.surroundOn.value = 0
    lightUniforms.rimMap.value = lightUniforms.floorMap.value = null
    for (const part of [this.heights, this.ground, this.rim, this.floor, this.rimPainter, this.floorPainter, this.sheet.geometry]) part.dispose()
  }
}
