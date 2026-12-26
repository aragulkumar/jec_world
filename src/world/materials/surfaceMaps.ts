/**
 * Fine surface structure for every material, painted by the GPU at start. One tileable array texture
 * holds it all, so a material can use several surfaces for the price of one texture unit, and no
 * image files are shipped or copied.
 */
import * as THREE from 'three'

/** Layers of the array, in the order in which they are painted. */
export const SURFACE = {
  /** four independent noises for stains and wear: broad, middle, upright streaks, patches */
  macro: 0,
  /** sand-faced cement plaster under paint */
  plaster: 1,
  /** cast concrete: cloudy, with a few pores and the grit in it showing */
  concrete: 2,
  asphalt: 3,
  /** mown turf seen from above */
  turf: 4,
  /** dusty earth with grit and small stones */
  soil: 5,
  /** flamed granite */
  stone: 6,
  /** roof screed: blotched, with fine cracks */
  roof: 7,
} as const

const LAYERS = Object.keys(SURFACE).length

const VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`

interface Recipe {
  /** soft noises summed over octaves: cells across, cells up, octaves */
  clouds: [across: number, up: number, octaves: number][]
  /** single fine noises: cells across, cells up */
  ripples?: [across: number, up: number][]
  /** scattered grains: cells each way, one grain to a cell */
  grains?: number[]
  /** layers of grass blades: cells each way */
  blades?: number[]
  /** how far the second and third cloud push the first grains about */
  bend?: number
}

/**
 * What the painter works out for each layer before mixing it. The numbers are cells per tile, so every
 * picture repeats without a seam.
 */
const RECIPES: Record<keyof typeof SURFACE, Recipe> = {
  macro: { clouds: [[4, 4, 5], [9, 9, 4], [12, 4, 2]], ripples: [[46, 3], [110, 5]], grains: [6], bend: 0.05 },
  plaster: { clouds: [[5, 7, 3]], ripples: [[110, 110], [200, 200]], grains: [26] },
  concrete: { clouds: [[4, 4, 5]], ripples: [[150, 150], [230, 230]], grains: [31, 118] },
  asphalt: { clouds: [[5, 5, 3]], grains: [62, 128] },
  turf: { clouds: [[5, 5, 3]], blades: [30, 38, 26] },
  soil: { clouds: [[4, 4, 5]], ripples: [[170, 170]], grains: [90, 24] },
  stone: { clouds: [[3, 3, 4]], ripples: [[120, 120]], grains: [70, 130] },
  roof: { clouds: [[4, 4, 5], [9, 9, 3], [9, 9, 3]], ripples: [[140, 140], [3, 3]], grains: [5], bend: 0.06 },
}

/**
 * Colour of a surface layer: slope along x and y (0.5 is level), tone (0.5 leaves the colour alone)
 * and roughness (0.5 leaves it alone). Each layer averages 0.5 in all four, so that a surface seen
 * from afar has exactly the colour it was given.
 *
 * Each noise is called in one place only and the loops run to a number the compiler does not know:
 * some drivers otherwise unroll all of it and need seconds to compile the program.
 */
const FRAGMENT = /* glsl */ `
precision highp int;
varying vec2 vUv;
uniform int layer;
uniform float texel;
/** 256 by 256 texels of random numbers */
uniform sampler2D dice;
uniform ivec3 clouds[3];
uniform ivec2 ripples[3];
uniform ivec3 grains;
uniform ivec3 blades;
/** how many clouds, ripples, grains and blades this layer has */
uniform ivec4 counts;
uniform float bend;
uniform int nine;

vec4 roll(ivec2 cell, ivec2 period, int seed) {
  return texelFetch(dice, ((cell + period) % period + ivec2(seed * 37, seed * 101)) & 255, 0);
}
vec2 lean(ivec2 cell, ivec2 period, int seed) { return roll(cell, period, seed).xy * 2.4 - 1.2; }

/** Gradient noise, about -0.7 to 0.7. */
float ripple(vec2 uv, ivec2 period, int seed) {
  vec2 p = uv * vec2(period);
  ivec2 i = ivec2(floor(p));
  vec2 f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = dot(lean(i, period, seed), f);
  float b = dot(lean(i + ivec2(1, 0), period, seed), f - vec2(1.0, 0.0));
  float c = dot(lean(i + ivec2(0, 1), period, seed), f - vec2(0.0, 1.0));
  float d = dot(lean(i + ivec2(1, 1), period, seed), f - vec2(1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

/** Distance to the nearest and second nearest grain in cells, and two random numbers of the nearest. */
vec4 grainsAt(vec2 uv, int count, int seed) {
  ivec2 period = ivec2(count);
  vec2 p = uv * float(count);
  ivec2 i = ivec2(floor(p));
  vec2 f = fract(p);
  vec4 near = vec4(9.0);
  for (int n = 0; n < nine; n += 1) {
    ivec2 o = ivec2(n % 3 - 1, n / 3 - 1);
    vec4 one = roll(i + o, period, seed);
    float d = length(vec2(o) + one.xy - f);
    near = d < near.x ? vec4(d, near.x, one.zw) : vec4(near.x, min(near.y, d), near.zw);
  }
  return near;
}

/** One layer of grass blades lying every way: height of the blade on top here, and its shade. */
vec2 bladesAt(vec2 uv, int count, int seed) {
  ivec2 period = ivec2(count);
  vec2 p = uv * float(count);
  ivec2 i = ivec2(floor(p));
  vec2 f = fract(p);
  vec2 best = vec2(0.0);
  for (int n = 0; n < nine; n += 1) {
    ivec2 o = ivec2(n % 3 - 1, n / 3 - 1);
    vec4 one = roll(i + o, period, seed);
    vec2 pick = roll(i + o, period, seed + 41).xy;
    float turn = pick.x * 6.2831853;
    vec2 along = vec2(cos(turn), sin(turn)) * (0.55 + 0.5 * one.z);
    vec2 from = f - vec2(o) - one.xy;
    float t = clamp(dot(from, along) / dot(along, along), 0.0, 1.0);
    float off = length(from - along * t) / (0.15 * (1.0 - 0.75 * t));
    float height = (0.35 + 0.65 * one.w) * (0.45 + 0.55 * t) * smoothstep(1.0, 0.35, off);
    if (height > best.x) best = vec2(height, one.z);
  }
  return best;
}

/** Height of the surface in hundredths of the tile, with its tone and roughness; for the first layer its noises. */
vec4 surface(vec2 uv) {
  vec3 wide = vec3(0.0);
  for (int k = 0; k < counts.x; k += 1) {
    float weight = 0.5;
    for (int octave = 0; octave < clouds[k].z; octave += 1) {
      wide[k] += ripple(uv, clouds[k].xy << octave, 11 + layer * 29 + k * 7 + octave) * weight;
      weight *= 0.5;
    }
  }
  vec3 fine = vec3(0.0);
  for (int k = 0; k < counts.y; k += 1) fine[k] = ripple(uv, ripples[k], 71 + layer * 13 + k);
  vec4 grain[2] = vec4[2](vec4(9.0), vec4(9.0));
  for (int k = 0; k < counts.z; k += 1) grain[k] = grainsAt(uv + (k == 0 ? wide.yz * bend : vec2(0.0)), grains[k], 131 + layer * 17 + k);
  vec2 blade = vec2(0.0);
  for (int k = 0; k < counts.w; k += 1) {
    vec2 one = bladesAt(uv, blades[k], 211 + k);
    one.x *= 1.0 + 0.15 * float(k);
    if (one.x > blade.x) blade = one;
  }
  vec4 big = grain[0];
  vec4 small = grain[1];

  if (layer == ${SURFACE.macro}) {
    return 0.5 + vec4(wide.x * 1.15, wide.y * 1.15, (fine.x * 0.6 + fine.y * 0.45 + wide.z * 0.5) * 0.85, big.z - 0.5);
  }
  if (layer == ${SURFACE.plaster}) {
    float sand = fine.x * 0.5 + fine.y * 0.6;
    float hole = smoothstep(0.1, 0.03, big.x) * step(0.82, big.z);
    return vec4(wide.x * 0.9 + sand * 0.1 - hole * 0.14, 0.5 + wide.x * 0.05 + sand * 0.05 - hole * 0.14, 0.5 + sand * 0.12 - wide.x * 0.2, 0.0);
  }
  if (layer == ${SURFACE.concrete}) {
    float sand = fine.x * 0.6 + fine.y * 0.5;
    float hole = smoothstep(0.05 + 0.11 * big.w, 0.03, big.x) * step(0.9, big.z);
    float grit = smoothstep(0.55, 0.3, small.x) * (small.w - 0.5);
    return vec4(wide.x * 0.45 + sand * 0.05 + grit * 0.05 - hole * 0.14, 0.5 + wide.x * 0.2 + sand * 0.09 + grit * 0.2 * step(0.35, small.z) - hole * 0.16, 0.5 - wide.x * 0.3 + hole * 0.2, 0.0);
  }
  if (layer == ${SURFACE.asphalt}) {
    float dome = smoothstep(0.62, 0.1, big.x) * step(0.24, big.z);
    float grit = smoothstep(0.6, 0.1, small.x);
    return vec4(dome * 0.2 + grit * 0.07 + wide.x * 0.1, 0.41 + dome * (0.1 + 0.3 * big.w) + grit * 0.1 * small.w + wide.x * 0.14, 0.546 - dome * 0.16, 0.0);
  }
  if (layer == ${SURFACE.turf}) {
    return vec4(blade.x * 0.3 + wide.x * 0.2, 0.486 + blade.x * 0.36 + (blade.y - 0.5) * 0.16 + wide.x * 0.18, 0.53 - blade.x * 0.2, 0.0);
  }
  if (layer == ${SURFACE.soil}) {
    float grit = smoothstep(0.4, 0.1, big.x) * step(0.6, big.z);
    float pebble = smoothstep(0.26, 0.1, small.x) * step(0.8, small.z);
    return vec4(wide.x * 0.7 + fine.x * 0.04 + grit * 0.08 + pebble * 0.22, 0.5 + wide.x * 0.2 + fine.x * 0.07 + (big.w - 0.5) * 0.18 * grit + (small.w - 0.42) * 0.4 * pebble, 0.503 - pebble * 0.14, 0.0);
  }
  if (layer == ${SURFACE.stone}) {
    float speck = step(0.83, big.z);
    return vec4(fine.x * 0.1 + wide.x * 0.12 - speck * 0.03, 0.514 + (big.w - 0.5) * 0.1 - speck * 0.17 + step(0.7, small.z) * 0.06 + wide.x * 0.1, 0.523 - speck * 0.12 + fine.x * 0.2, 0.0);
  }
  float crack = smoothstep(0.022, 0.004, big.y - big.x) * smoothstep(0.0, 0.16, fine.y * 0.6 + 0.04);
  return vec4(wide.x * 0.5 + fine.x * 0.05 - crack * 0.2, 0.5 + wide.x * 0.32 + fine.x * 0.06 - crack * 0.2, 0.5 - wide.x * 0.24, 0.0);
}

void main() {
  vec4 at[3];
  // Here, a texel to the right and a texel up: the differences in height are the slope.
  for (int k = 0; k < nine / 3; k += 1) at[k] = surface(vUv + texel * vec2(k == 1, k == 2));
  if (layer == ${SURFACE.macro}) {
    gl_FragColor = at[0];
    return;
  }
  vec2 slope = (vec2(at[1].x, at[2].x) - at[0].x) / (texel * 100.0);
  gl_FragColor = vec4(0.5 + 0.5 * clamp(slope, -1.0, 1.0), clamp(at[0].yz, 0.0, 1.0));
}`

/** Random numbers that are the same at every start. */
export function diceTexture(): THREE.DataTexture {
  const words = new Uint32Array(256 * 256)
  let state = 0x9e3779b9
  for (let index = 0; index < words.length; index += 1) {
    state ^= state << 13
    state ^= state >>> 17
    state ^= state << 5
    words[index] = Math.imul(state, 0x5bd1e995) ^ (state >>> 9)
  }
  const texture = new THREE.DataTexture(new Uint8Array(words.buffer), 256, 256)
  texture.needsUpdate = true
  return texture
}

/** The array texture, empty until `paintSurfaces` has run on the graphics card that will use it. */
export function surfaceTarget(size: number, anisotropy: number): THREE.WebGLArrayRenderTarget {
  const target = new THREE.WebGLArrayRenderTarget(size, size, LAYERS, {
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.RepeatWrapping,
    anisotropy,
    colorSpace: THREE.NoColorSpace,
  })
  target.texture.name = 'surface-maps'
  return target
}

const filled = (list: number[][], size: number, width: number) =>
  Array.from({ length: size }, (_, index) => list[index] ?? new Array<number>(width).fill(1)).flat()

/** Paints every layer. Runs once at start and again when the browser has lost and restored the context. */
export function paintSurfaces(renderer: THREE.WebGLRenderer, target: THREE.WebGLArrayRenderTarget) {
  const dice = diceTexture()
  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: {
      layer: { value: 0 },
      texel: { value: 1 / target.width },
      dice: { value: dice },
      clouds: { value: [] as number[] },
      ripples: { value: [] as number[] },
      grains: { value: [] as number[] },
      blades: { value: [] as number[] },
      counts: { value: [] as number[] },
      bend: { value: 0 },
      nine: { value: 9 },
    },
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  })
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material)
  quad.frustumCulled = false
  const camera = new THREE.Camera()
  const before = renderer.getRenderTarget()
  for (const [name, layer] of Object.entries(SURFACE)) {
    const { clouds, ripples = [], grains = [], blades = [], bend = 0 } = RECIPES[name as keyof typeof SURFACE]
    const { uniforms } = material
    uniforms.layer.value = layer
    uniforms.clouds.value = filled(clouds, 3, 3)
    uniforms.ripples.value = filled(ripples, 3, 2)
    uniforms.grains.value = filled(grains.map((count) => [count]), 3, 1)
    uniforms.blades.value = filled(blades.map((count) => [count]), 3, 1)
    uniforms.counts.value = [clouds.length, ripples.length, grains.length, blades.length]
    uniforms.bend.value = bend
    renderer.setRenderTarget(target, layer)
    renderer.render(quad, camera)
  }
  renderer.setRenderTarget(before)
  quad.geometry.dispose()
  material.dispose()
  dice.dispose()
}
