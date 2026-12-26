/** Headlamps as real lights: each vehicle that drives in the dark throws one wide, flat beam ahead. */
import type * as THREE from 'three'
import { lightUniforms } from './state'

export const MOST_BEAMS = 4
const REACH_M = 48

export const BEAM_GLSL = /* glsl */ `
uniform int beams;
/** where the lamps are, and how bright */
uniform vec4 beamFrom[${MOST_BEAMS}];
/** the way they point, along the ground */
uniform vec3 beamWay[${MOST_BEAMS}];

/** Light of headlamps on a surface that faces n. The beam is cut off just above the lamps, out of the eyes of others. */
vec3 beamsAt(vec3 at, vec3 n) {
  float sum = 0.0;
  for (int k = 0; k < beams; k += 1) {
    vec3 ray = at - beamFrom[k].xyz;
    float d2 = dot(ray, ray);
    if (dot(ray, beamWay[k]) <= 0.0 || d2 > ${(REACH_M * REACH_M).toFixed(1)}) continue;
    float d = sqrt(d2);
    float aside = (ray.x * beamWay[k].z - ray.z * beamWay[k].x) / d;
    float up = ray.y / d;
    float beam = (exp(-14.0 * aside * aside) + 0.22 * exp(-3.5 * aside * aside)) * (smoothstep(0.025, -0.02, up) * exp(5.0 * up) + 0.02) * smoothstep(-0.7, -0.2, up);
    float fade = 1.0 - d2 / ${(REACH_M * REACH_M).toFixed(1)};
    sum += beam * (0.12 + 0.88 * max(-dot(n, ray) / d, 0.0)) * fade * fade * beamFrom[k].w / (d2 + 1.5);
  }
  return vec3(1.0, 0.88, 0.7) * sum;
}`

/** Fills the beams of this picture; those left over stay dark. */
export class Beams {
  private count = 0

  reset() {
    this.count = 0
  }

  /** Lamps at a place, pointing along `heading`; the first ones added come first. */
  add(x: number, y: number, z: number, heading: number, bright: number) {
    if (this.count >= MOST_BEAMS) return
    ;(lightUniforms.beamFrom.value[this.count] as THREE.Vector4).set(x, y, z, bright)
    ;(lightUniforms.beamWay.value[this.count] as THREE.Vector3).set(Math.sin(heading), 0, -Math.cos(heading))
    this.count += 1
  }

  commit() {
    lightUniforms.beams.value = this.count
  }
}
