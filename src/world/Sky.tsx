import { useMemo } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { SKY_PARS } from './light/lightShader'
import { lightUniforms } from './light/state'
import { useDisposable } from './resources'

const CLOUD_PX = 256
/** Seconds of cloud drift one frame may add: views that draw on demand must not make clouds jump. */
const MAX_STEP_S = 0.05

/** Soft tiling noise, summed over a few sizes. One small picture makes every cloud. */
function cloudTexture(): THREE.DataTexture {
  const lattice = (size: number, seed: number) => {
    const values = new Float32Array(size * size)
    let state = seed
    for (let index = 0; index < values.length; index += 1) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0
      values[index] = state / 2 ** 32
    }
    return values
  }
  const sum = new Float32Array(CLOUD_PX * CLOUD_PX)
  const octaves = [4, 8, 16, 32, 64]
  octaves.forEach((size, octave) => {
    const values = lattice(size, 7919 * (octave + 3))
    const weight = 0.5 ** (octave + 1)
    for (let y = 0; y < CLOUD_PX; y += 1) {
      const v = (y / CLOUD_PX) * size
      const row = Math.floor(v)
      const fy = (v - row) ** 2 * (3 - 2 * (v - row))
      const top = row * size
      const bottom = ((row + 1) % size) * size
      for (let x = 0; x < CLOUD_PX; x += 1) {
        const u = (x / CLOUD_PX) * size
        const left = Math.floor(u)
        const right = (left + 1) % size
        const fx = (u - left) ** 2 * (3 - 2 * (u - left))
        const a = values[top + left] + (values[top + right] - values[top + left]) * fx
        const b = values[bottom + left] + (values[bottom + right] - values[bottom + left]) * fx
        sum[y * CLOUD_PX + x] += (a + (b - a) * fy) * weight
      }
    }
  })
  const pixels = new Uint8Array(sum.length)
  for (let index = 0; index < sum.length; index += 1) pixels[index] = Math.round(Math.min(1, sum[index]) * 255)
  const texture = new THREE.DataTexture(pixels, CLOUD_PX, CLOUD_PX, THREE.RedFormat)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}

const VERTEX = /* glsl */ `
varying vec3 vWay;
varying vec3 vPlace;
void main() {
  vWay = position;
  vPlace = vec3(0.0);
  // Turns with the camera, never moves with it, and lies on the far plane behind everything.
  gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0)).xyww;
}`

const FRAGMENT = /* glsl */ `
#include <common>
varying vec3 vPlace;
${SKY_PARS}
uniform vec3 sunLight;
uniform vec3 groundLight;
uniform float clouds;
uniform float stars;
uniform float drift;
uniform sampler2D noise;
varying vec3 vWay;

/** A row of far towers, by compass direction: how much of this pixel they cover. */
float towers(float turn, float up, float columns, float seed) {
  float place = turn * columns;
  float id = floor(place);
  float pick = fract(sin((id + seed) * 12.9898) * 43758.5453);
  float across = abs(fract(place) - 0.5);
  float blur = max(fwidth(place), 0.02);
  // Uneven widths and missing ones, so that they read as buildings and not as a fence.
  float half_ = 0.22 + 0.3 * fract(pick * 13.7);
  float keep = step(0.45, fract(pick * 7.31));
  // They stand in groups with open country between.
  float group = smoothstep(0.5, 0.58, texture2D(noise, vec2(turn * 2.0, seed * 0.013)).r);
  float height = (0.004 + pick * pick * 0.017) * group;
  float rise = max(fwidth(up), 0.0004);
  return (1.0 - smoothstep(half_ - blur, half_ + blur, across)) * (1.0 - smoothstep(height - rise, height + rise, up)) * step(0.0005, height) * keep;
}

/** Light thrown almost straight on by haze: the glare round the sun. */
float glare(float toward, float g) { return (1.0 - g * g) / (4.0 * PI * pow(1.0 + g * g - 2.0 * g * toward, 1.5)); }

void main() {
  vec3 way = normalize(vWay);
  float up = max(way.y, 0.0);
  vec3 color = skyAt(vec3(way.x, up, way.z), 0.0);
  float toward = dot(way, sunWay);
  color += sunLight * (0.05 * glare(toward, 0.86) + 0.012 * glare(toward, 0.975)) * smoothstep(-0.02, 0.02, way.y);

  // Clouds lie on a flat layer overhead and thin out into the haze at the horizon.
  vec2 layer = way.xz / (up + 0.16);
  float shape = texture2D(noise, layer * 0.085 + vec2(drift, drift * 0.4)).r * 0.68
    + texture2D(noise, layer * 0.27 - vec2(drift * 0.7, 0.0)).r * 0.32;
  float edge = 0.76 - 0.5 * clouds;
  float body = smoothstep(edge, edge + 0.2, shape) * smoothstep(0.015, 0.22, up);
  float thick = smoothstep(edge + 0.05, edge + 0.32, shape);
  vec3 lit = sunLight * (0.2 + 0.5 * glare(toward, 0.6)) * mix(1.0, 0.55, thick) + groundLight * 0.16;
  color = mix(color, mix(skyAt(vec3(way.x, 0.004, way.z), 1.5), lit, smoothstep(0.03, 0.35, up)), body * 0.85);

  color += sunLight * 900.0 * smoothstep(0.999984, 0.999991, toward) * (1.0 - 0.96 * body);

  // The feet of the towers dissolve in the haze.
  if (abs(way.y) < 0.035) {
    float turn = atan(way.x, -way.z) / 6.2831853 + 0.5;
    float far = max(towers(turn, up, 520.0, 5.0) * 0.55, towers(turn, up, 290.0, 41.0) * 0.8);
    color = mix(color, groundLight * 0.07, far * exp(-airLoss * 5200.0) * smoothstep(-0.004, 0.004, way.y));
  }
  if (stars > 0.0) {
    vec3 cell = floor(way * 170.0);
    float spark = fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
    vec3 inside = fract(way * 170.0) - 0.5;
    color += stars * 0.5 * step(0.9965, spark) * smoothstep(0.42, 0.1, length(inside)) * smoothstep(0.05, 0.4, up) * (1.0 - body);
  }
  gl_FragColor = vec4(color, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

/** The sky: scattered light with the sun or the moon in it, clouds, far towers, and stars at night. One draw call. */
export function Sky() {
  const resources = useDisposable(
    useMemo(() => {
      const noise = cloudTexture()
      return {
        geometry: new THREE.IcosahedronGeometry(1, 2),
        noise,
        material: new THREE.ShaderMaterial({
          vertexShader: VERTEX,
          fragmentShader: FRAGMENT,
          side: THREE.BackSide,
          depthWrite: false,
          uniforms: { ...lightUniforms, drift: { value: 0 }, noise: { value: noise } },
        }),
      }
    }, []),
  )

  useFrame((_, delta) => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    resources.material.uniforms.drift.value += Math.min(delta, MAX_STEP_S) * 0.0011
  })

  return (
    // Drawn after the solid things, so only the sky that shows costs anything.
    <mesh name="sky" geometry={resources.geometry} material={resources.material} frustumCulled={false} renderOrder={1000} dispose={null} />
  )
}
