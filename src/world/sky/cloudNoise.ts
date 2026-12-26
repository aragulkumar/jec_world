/** A block of tiling noise that all clouds are cut from. Painted once by the graphics card, slice by slice. */
import * as THREE from 'three'
import { diceTexture } from '../materials/surfaceMaps'
import { painterOf, type Sheet } from '../light/sheet'

export const NOISE = /* glsl */ `
precision highp float;
precision highp int;
in vec2 spot;
out vec4 made;
/** 256 by 256 texels of random numbers */
uniform highp sampler2D dice;
uniform float deep;
/** cells per side of the block and weight, for up to four sizes of lumps; the seed starts each row anew */
uniform vec2 sizes[4];
/** neighbours of a cell with itself, and corners of a cell */
uniform ivec2 around;

vec3 roll(ivec3 cell, int period, int seed) {
  ivec3 c = (cell + period) % period;
  return texelFetch(dice, (c.xy + ivec2(c.z * 37 + seed * 59, c.z * 101 + seed * 23)) & 255, 0).xyz;
}

/** Round lumps packed side by side: 1 in the middle of each, 0 in the creases between them. */
float lumps(vec3 at, int period, int seed) {
  vec3 p = at * float(period);
  ivec3 cell = ivec3(floor(p));
  vec3 f = fract(p);
  float near = 9.0;
  for (int n = 0; n < around.x; n += 1) {
    ivec3 o = ivec3(n % 3, (n / 3) % 3, n / 9) - 1;
    vec3 v = vec3(o) + roll(cell + o, period, seed) - f;
    near = min(near, dot(v, v));
  }
  return clamp(1.0 - sqrt(near), 0.0, 1.0);
}

/** Soft hills and hollows, 0 to 1. */
float rolling(vec3 at, int period, int seed) {
  vec3 p = at * float(period);
  ivec3 cell = ivec3(floor(p));
  vec3 f = fract(p);
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float sum = 0.0;
  for (int k = 0; k < around.y; k += 1) {
    ivec3 o = ivec3(k & 1, (k >> 1) & 1, k >> 2);
    vec3 w = mix(1.0 - f, f, vec3(o));
    sum += roll(cell + o, period, seed).x * w.x * w.y * w.z;
  }
  return sum;
}

void main() {
  vec3 at = vec3(spot, deep);
  vec4 lump = vec4(0.0);
  vec3 soft = vec3(0.0);
  for (int k = 0; k < 4; k += 1) lump[k] = lumps(at, int(sizes[k].x), k + 1);
  for (int k = 0; k < 3; k += 1) soft[k] = rolling(at, int(sizes[k].y), k + 11);
  made = vec4(
    dot(lump.xyz, vec3(0.6, 0.28, 0.12)) * 1.12,
    dot(lump.yzw, vec3(0.5, 0.3, 0.2)) * 1.12,
    dot(soft, vec3(0.57, 0.29, 0.14)),
    lump.x);
}`

/** Lumps of three sizes in red, finer ones in green, soft hills in blue. */
export function noiseBlock(size: number): THREE.WebGL3DRenderTarget {
  const block = new THREE.WebGL3DRenderTarget(size, size, size, {
    depthBuffer: false,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.RepeatWrapping,
    colorSpace: THREE.NoColorSpace,
  })
  block.texture.wrapR = THREE.RepeatWrapping
  block.texture.name = 'cloud-noise'
  return block
}

export function paintNoise(gl: THREE.WebGLRenderer, block: THREE.WebGL3DRenderTarget, sheet: Sheet) {
  const dice = diceTexture()
  const finest = block.width >= 96 ? 32 : 16
  const painter = painterOf(NOISE, {
    dice: { value: dice },
    deep: { value: 0 },
    sizes: { value: [[4, 3], [8, 6], [16, 12], [finest, 1]].map(([lump, soft]) => new THREE.Vector2(lump, soft)) },
    around: { value: [27, 8] },
  })
  const { texture } = block
  for (let slice = 0; slice < block.depth; slice += 1) {
    painter.uniforms.deep.value = (slice + 0.5) / block.depth
    // Softer copies are made once, from the finished block.
    texture.generateMipmaps = slice === block.depth - 1
    sheet.paint(gl, block, painter, slice)
  }
  painter.dispose()
  dice.dispose()
}
