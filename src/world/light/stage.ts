/**
 * The picture stage: draws the scene into a picture of its own, finds the corners and gaps that soft
 * light has trouble to reach and the dusty air that a low sun shines through, and puts all of it on
 * the screen. Sunlight on surfaces is left alone, since its own shadows are exact; how much of a pixel
 * is soft light travels in the picture's alpha.
 */
import * as THREE from 'three'
import { SHADE_ONCE } from './lightShader'
import { painterOf, Sheet } from './sheet'
import { lightUniforms } from './state'

/** How far around a point something still keeps light away, in metres. */
const REACH_M = 1.3
const SAMPLES = 9

/** Dust over the campus: how far it is looked through, how high it reaches, and the share of light it throws aside per metre. */
const DUST = { reachM: 150, highM: 22, perM: 7e-4 }
/** How much of the light goes on in about the same direction. */
const DUST_FORWARD = 0.62
const phase = (toward: string) => `(${(1 - DUST_FORWARD ** 2).toFixed(4)} / (12.5663706 * pow(${(1 + DUST_FORWARD ** 2).toFixed(4)} - ${(2 * DUST_FORWARD).toFixed(4)} * ${toward}, 1.5)))`
/** The same looking straight at the sun, where it is strongest. */
const PHASE_TOP = (1 - DUST_FORWARD ** 2) / (4 * Math.PI * (1 - DUST_FORWARD) ** 3)

/** Distances from the viewer as one byte, evenly spaced in powers of two. */
const FAR_CODE = /* glsl */ `
float farCode(float d) { return clamp(log2(max(d, 0.5)) / 12.0 + 1.0 / 12.0, 0.0, 1.0); }`

/** After "Scalable Ambient Obscurance" by McGuire, Mara and Luebke, with the slope found from depth alone. */
export const CORNERS = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler2D;
precision highp sampler2DShadow;
in vec2 spot;
/** r how open the place is to soft light, g its distance, b sunlit dust in front of it (its root) */
out vec4 found;
uniform sampler2D depth;
/** near and far, then from the picture to the view: half extents at one metre and the shift of the middle */
uniform vec2 range;
uniform vec4 lens;
uniform vec2 size;
/** 0 while the sun stands high, and steps through the dust */
uniform float shafts;
uniform int looks;
uniform mat4 toWorld;
uniform vec3 sunWay;
${SHADE_ONCE}
${FAR_CODE}

float farAt(ivec2 p) {
  float d = texelFetch(depth, clamp(p, ivec2(0), ivec2(size) - 1), 0).r;
  return range.x * range.y / (range.y - d * (range.y - range.x));
}
vec3 placeAt(ivec2 p, float d) {
  return vec3(((vec2(p) + 0.5) / size * 2.0 - 1.0 + lens.zw) * lens.xy, -1.0) * d;
}

const float TURN[16] = float[16](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);

/** Sunlight that the dust along the line of sight throws towards the viewer, against the most there can be. */
float dustAt(ivec2 here, float d, float start) {
  vec3 ray = (toWorld * vec4(placeAt(here, 1.0), 0.0)).xyz;
  float reach = min(length(ray) * d, ${DUST.reachM.toFixed(1)});
  vec3 way = normalize(ray);
  float toward = dot(way, sunWay);
  if (toward < 0.05) return 0.0;
  float sum = 0.0;
  vec3 from = shadeTurn * toWorld[3].xyz;
  vec3 turned = shadeTurn * way * reach;
  for (int k = 0; k < looks; k += 1) {
    // Short steps close by, where shafts are seen best.
    float along = (float(k) + start) / float(looks);
    vec3 at = from + turned * along * along;
    vec3 near = shadeSpot(0, at);
    vec3 wide = shadeSpot(1, at);
    vec3 point = shadeRim(0, near) < 0.99 ? shadePoint(0, near) : shadePoint(1, vec3(wide.xy, min(wide.z, 0.9999)));
    sum += textureLod(shadeMap, point, 0.0) * along * exp(-max(toWorld[3].y + way.y * reach * along * along, 0.0) / ${DUST.highM.toFixed(1)});
  }
  return 2.0 * sum / float(looks) * reach / ${DUST.reachM.toFixed(1)} * ${phase('toward')} / ${PHASE_TOP.toFixed(4)};
}

void main() {
  ivec2 here = ivec2(gl_FragCoord.xy) * 2;
  float d = farAt(here);
  ivec2 cell = ivec2(gl_FragCoord.xy) & 3;
  float start = TURN[cell.x + cell.y * 4] / 16.0;
  found = vec4(1.0, farCode(d), shafts > 0.0 ? sqrt(clamp(dustAt(here, d, start), 0.0, 1.0)) : 0.0, 1.0);
  float reach = ${REACH_M.toFixed(2)} / (lens.y * d) * size.y * 0.5;
  if (d > range.y * 0.5 || reach < 3.0) return;
  vec3 at = placeAt(here, d);

  // The slope of the surface, taken on whichever side does not run over an edge.
  vec4 beside = vec4(farAt(here + ivec2(1, 0)), farAt(here - ivec2(1, 0)), farAt(here + ivec2(0, 1)), farAt(here - ivec2(0, 1)));
  vec3 along = abs(beside.x - d) < abs(beside.y - d) ? placeAt(here + ivec2(1, 0), beside.x) - at : at - placeAt(here - ivec2(1, 0), beside.y);
  vec3 up = abs(beside.z - d) < abs(beside.w - d) ? placeAt(here + ivec2(0, 1), beside.z) - at : at - placeAt(here - ivec2(0, 1), beside.w);
  vec3 n = normalize(cross(along, up));

  float shown = min(reach, size.y * 0.16);
  float sum = 0.0;
  for (int k = 0; k < ${SAMPLES}; k += 1) {
    float far = (float(k) + start + 0.25) / ${SAMPLES.toFixed(1)};
    float turn = (float(k) * 0.381966 + start) * 6.2831853;
    ivec2 p = here + ivec2(vec2(cos(turn), sin(turn)) * far * far * shown + sign(vec2(cos(turn), sin(turn))));
    vec3 v = placeAt(p, farAt(p)) - at;
    float vv = dot(v, v);
    float fade = max(1.0 - vv / ${(REACH_M * REACH_M).toFixed(3)}, 0.0);
    // Depth is exact only to a fraction of a pixel, more so far away.
    sum += fade * fade * max(dot(v, n) - 0.012 - 0.0016 * d, 0.0) / sqrt(vv + 0.0004);
  }
  // Small in the picture it says little and flickers.
  float shade = min(sum * 2.1 / ${SAMPLES.toFixed(1)}, 0.88) * smoothstep(3.0, 9.0, reach);
  found.r = 1.0 - shade;
}`

export const COMPOSE = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler2D;
in vec2 spot;
out vec4 color;
uniform sampler2D picture;
uniform sampler2D corners;
uniform sampler2D depth;
uniform vec2 range;
uniform vec2 size;
uniform float fine;
/** the light of the brightest dust, ready for the film curve */
uniform vec3 dust;
${FAR_CODE}

/** The film curve of lightShader.ts, there and back. */
vec3 film(vec3 x) { return clamp(x * (2.51 * x + 0.03) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
vec3 unfilm(vec3 y) {
  vec3 a = 2.43 * y - 2.51;
  vec3 b = 0.59 * y - 0.03;
  return (-b - sqrt(max(b * b - 0.56 * a * y, 0.0))) / (2.0 * a);
}

float codeAt(ivec2 p) {
  float d = texelFetch(depth, clamp(p, ivec2(0), ivec2(size) - 1), 0).r;
  return farCode(range.x * range.y / (range.y - d * (range.y - range.x)));
}

void main() {
  ivec2 at = ivec2(gl_FragCoord.xy);
  vec4 seen = texelFetch(picture, at, 0);
  color = vec4(seen.rgb, 1.0);
  if (fine < 0.5) return;
  float d = texelFetch(depth, at, 0).r;
  float here = codeAt(at);
  // Four reads, each the middle of four values, cover the whole pattern; those beyond an edge hardly count.
  vec2 texel = 2.0 / size;
  vec3 found[4];
  vec3 sum = vec3(0.0);
  float jump = 0.0;
  for (int k = 0; k < 4; k += 1) {
    found[k] = texture(corners, spot + (vec2(k & 1, k >> 1) * 2.0 - 1.0) * texel).rgb;
    float off = abs(found[k].g - here);
    jump = max(jump, off);
    sum += vec3(found[k].r, 1.0, found[k].b) / (0.004 + off);
  }
  sum /= sum.y;
  if (jump > 0.004) {
    // A pixel on an outline holds the colours of both sides, but the distance of only one of them. How much of the
    // other side is in it shows in its colour, and it gets that much of the shade over there.
    vec4 around = abs(vec4(codeAt(at - ivec2(1, 0)), codeAt(at + ivec2(1, 0)), codeAt(at - ivec2(0, 1)), codeAt(at + ivec2(0, 1))) - here);
    ivec2 way = max(around.x, around.y) > max(around.z, around.w) ? ivec2(around.x > around.y ? -1 : 1, 0) : ivec2(0, around.z > around.w ? -1 : 1);
    float there = codeAt(at + way);
    if (abs(there - here) > 0.004) {
      vec3 own = texelFetch(picture, clamp(at - way, ivec2(0), ivec2(size) - 1), 0).rgb;
      vec3 step_ = texelFetch(picture, clamp(at + way, ivec2(0), ivec2(size) - 1), 0).rgb - own;
      float apart = dot(step_, step_);
      float share = apart > 0.0006 ? clamp(dot(seen.rgb - own, step_) / apart, 0.0, 1.0) : 0.5;
      vec3 other = vec3(0.0);
      for (int k = 0; k < 4; k += 1) other += vec3(found[k].r, 1.0, found[k].b) / (0.004 + abs(found[k].g - there));
      sum = mix(sum, other / other.y, share);
    }
  }
  // The picture is already as the screen wants it, so the shade is bent the same way.
  color.rgb *= pow(mix(1.0, sum.x, seen.a), 0.4545);
  if (sum.z > 0.004) {
    // Light in the air adds to what lies behind it before the film sees either. The sky has most of its own already.
    float share = sum.z * sum.z * (d < 1.0 ? 1.0 : 0.4);
    color.rgb = pow(film(unfilm(pow(color.rgb, vec3(2.2))) + dust * share), vec3(0.4545));
  }
}`

/** Samples to a pixel: where pixels are this small, two of them say more about an edge than four in a large one, for half the memory. */
export const samplesAt = (pixelRatio: number) => (pixelRatio >= 1.5 ? 2 : 4)

export class Stage {
  private readonly picture: THREE.WebGLRenderTarget
  private readonly corners = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false, minFilter: THREE.LinearFilter })
  private readonly shared = {
    depth: { value: null as THREE.Texture | null },
    range: { value: new THREE.Vector2() },
    lens: { value: new THREE.Vector4() },
    size: { value: new THREE.Vector2() },
  }
  private readonly find = painterOf(CORNERS, {
    ...this.shared,
    shafts: { value: 0 },
    looks: { value: 12 },
    toWorld: { value: new THREE.Matrix4() },
    sunWay: lightUniforms.sunWay,
    shadeMap: lightUniforms.shadeMap,
    shadeTexel: lightUniforms.shadeTexel,
    shadeTurn: lightUniforms.shadeTurn,
    shadeMaps: lightUniforms.shadeMaps,
  })
  private readonly compose = painterOf(COMPOSE, {
    ...this.shared,
    picture: { value: null as THREE.Texture | null },
    corners: { value: this.corners.texture },
    fine: { value: 1 },
    dust: { value: new THREE.Vector3() },
  })
  private readonly sheet = new Sheet()
  private readonly size = new THREE.Vector2()

  constructor() {
    const depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType)
    this.picture = new THREE.WebGLRenderTarget(1, 1, { samples: 4, colorSpace: THREE.SRGBColorSpace, depthTexture })
    this.picture.texture.minFilter = this.picture.texture.magFilter = THREE.NearestFilter
    // Every material finishes its colour itself, exactly as it would for the screen.
    this.picture.texture.internalFormat = 'RGBA8'
    Object.assign(this.picture, { isXRRenderTarget: true })
    this.shared.depth.value = depthTexture
    this.compose.uniforms.picture.value = this.picture.texture
  }

  render(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, fine: boolean) {
    const { x, y } = gl.getDrawingBufferSize(this.size)
    if (this.picture.width !== x || this.picture.height !== y) {
      this.picture.samples = samplesAt(gl.getPixelRatio())
      this.picture.setSize(x, y)
      this.corners.setSize(Math.ceil(x / 2), Math.ceil(y / 2))
      this.shared.size.value.set(x, y)
    }
    // Everything drawn for this picture counts together.
    gl.info.reset()
    gl.setRenderTarget(this.picture)
    gl.render(scene, camera)
    const e = camera.projectionMatrix.elements
    this.shared.range.value.set(camera.near, camera.far)
    this.shared.lens.value.set(1 / e[0], 1 / e[5], e[8], e[9])
    this.compose.uniforms.fine.value = fine ? 1 : 0
    // By day the sun stands too high to shine along the ground, and dust in moonlight is not seen.
    const low = Math.min(1, Math.max(0, (0.5 - lightUniforms.sunWay.value.y) / 0.25))
    this.find.uniforms.shafts.value = low
    this.find.uniforms.toWorld.value.copy(camera.matrixWorld)
    this.compose.uniforms.dust.value.copy(lightUniforms.sunLight.value).multiplyScalar(low * DUST.perM * DUST.reachM * PHASE_TOP * gl.toneMappingExposure * 0.72)
    gl.setRenderTarget(null)
    if (fine) this.sheet.paint(gl, this.corners, this.find)
    this.sheet.paint(gl, null, this.compose)
  }

  dispose() {
    this.picture.depthTexture?.dispose()
    for (const part of [this.picture, this.corners, this.find, this.compose, this.sheet]) part.dispose()
  }
}
