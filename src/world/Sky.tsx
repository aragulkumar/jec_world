import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import type { Lighting } from '../contracts'
import { useDisposable } from './resources'
import { SKY } from './skyPresets'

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
varying vec3 vDirection;
void main() {
  vDirection = position;
  // Turns with the camera, never moves with it, and lies on the far plane behind everything.
  gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0)).xyww;
}`

const FRAGMENT = /* glsl */ `
uniform vec3 horizon;
uniform vec3 zenith;
uniform vec3 cloud;
uniform vec3 glow;
uniform vec3 sunDirection;
uniform float cover;
uniform float stars;
uniform float drift;
uniform sampler2D noise;
varying vec3 vDirection;

void main() {
  vec3 direction = normalize(vDirection);
  float up = max(direction.y, 0.0);
  vec3 color = mix(horizon, zenith, 1.0 - exp(-up * 3.2));
  color += glow * pow(max(dot(direction, sunDirection), 0.0), 10.0) * smoothstep(0.0, 0.12, up);
  // Clouds lie on a flat layer overhead and thin out into the haze at the horizon.
  vec2 layer = direction.xz / (up + 0.16);
  float shape = texture2D(noise, layer * 0.085 + vec2(drift, drift * 0.4)).r * 0.68
    + texture2D(noise, layer * 0.27 - vec2(drift * 0.7, 0.0)).r * 0.32;
  float body = smoothstep(cover, cover + 0.2, shape) * smoothstep(0.015, 0.22, up);
  color = mix(color, cloud, body * 0.82);
  if (stars > 0.0) {
    vec3 cell = floor(direction * 170.0);
    float spark = fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
    vec3 inside = fract(direction * 170.0) - 0.5;
    color += stars * step(0.9965, spark) * smoothstep(0.42, 0.1, length(inside)) * smoothstep(0.05, 0.4, up) * (1.0 - body);
  }
  gl_FragColor = vec4(color, 1.0);
  #include <colorspace_fragment>
}`

/** The sky: haze at the horizon, blue above, soft clouds, and stars at night. One draw call. */
export function Sky({ lighting }: { lighting: Lighting }) {
  const invalidate = useThree((state) => state.invalidate)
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
          toneMapped: false,
          uniforms: {
            horizon: { value: new THREE.Color() },
            zenith: { value: new THREE.Color() },
            cloud: { value: new THREE.Color() },
            glow: { value: new THREE.Color() },
            sunDirection: { value: new THREE.Vector3(0, 1, 0) },
            cover: { value: 0.5 },
            stars: { value: 0 },
            drift: { value: 0 },
            noise: { value: noise },
          },
        }),
      }
    }, []),
  )

  useEffect(() => {
    const { uniforms } = resources.material
    const sky = SKY[lighting]
    uniforms.horizon.value.set(sky.horizon)
    uniforms.zenith.value.set(sky.zenith)
    uniforms.cloud.value.set(sky.cloud)
    uniforms.glow.value.set(sky.glow)
    uniforms.sunDirection.value.set(...sky.sunPosition).normalize()
    uniforms.cover.value = sky.cover
    uniforms.stars.value = sky.stars
    invalidate()
  }, [invalidate, lighting, resources])

  useFrame((_, delta) => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    resources.material.uniforms.drift.value += Math.min(delta, MAX_STEP_S) * 0.0011
  })

  return (
    // Drawn after the solid things, so only the sky that shows costs anything.
    <mesh name="sky" geometry={resources.geometry} material={resources.material} frustumCulled={false} renderOrder={1000} dispose={null} />
  )
}
