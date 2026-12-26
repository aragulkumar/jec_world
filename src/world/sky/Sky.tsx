import { useMemo } from 'react'
import * as THREE from 'three'
import { SKY_PARS } from '../light/lightShader'
import { lightUniforms } from '../light/state'
import { useDisposable } from '../resources'
import { CLOUD_GLSL, SHOWN_GLSL } from './cloudShader'
import { shownUniforms } from './clouds'
import { PANORAMA_M } from './weather'

const VERTEX = /* glsl */ `
varying vec3 vWay;
varying vec3 vPlace;
/** share of the sun's disc that the clouds leave open */
varying float vSunOpen;
uniform vec3 sunWay;
uniform vec3 airLoss;
${CLOUD_GLSL}
${SHOWN_GLSL}
void main() {
  vWay = position;
  vPlace = vec3(0.0);
  vSunOpen = cloudsAt(sunWay).a;
  // Turns with the camera, never moves with it, and lies on the far plane behind everything.
  gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0)).xyww;
}`

const FRAGMENT = /* glsl */ `
#include <common>
precision highp sampler3D;
varying vec3 vPlace;
varying float vSunOpen;
${SKY_PARS}
${CLOUD_GLSL}
${SHOWN_GLSL}
uniform vec3 sunLight;
uniform vec3 groundLight;
uniform float stars;
uniform sampler3D cloudNoise;
uniform vec3 cloudsNow;
/** rows of far buildings */
uniform int rows;
varying vec3 vWay;

/**
 * Buildings some kilometres off: how much of this pixel they cover, and how pale they are. They stand in
 * groups, most of them blocks of flats, few of them towers, on lots \`wide\` metres across. \`pixel\` is how
 * much of a turn and of the height one pixel spans.
 */
vec2 skyline(float turn, float up, vec2 pixel, float far, float wide, float seed) {
  float place = turn * 6.2831853 * far / wide;
  float lot = floor(place);
  vec3 pick = fract(sin((lot + seed) * vec3(12.9898, 78.233, 37.719)) * 43758.5453);
  vec4 town = textureLod(cloudNoise, vec3(turn * 5.0, seed * 0.013, 0.31), 0.0);
  float built = smoothstep(0.47, 0.57, town.b);
  float tall = mix(8.0, 26.0, pick.x) + step(0.86, pick.y) * mix(18.0, 70.0, pick.z);
  tall *= step(0.3, fract(pick.y * 7.7)) * built;
  // Trees and low houses fill the gaps.
  float low = 4.0 + 9.0 * town.r;
  float soft = max(pixel.x * 6.2831853 * far / wide, 0.0001);
  float across = abs(place - lot - 0.5 - (pick.z - 0.5) * 0.2);
  float body = clamp((0.2 + 0.2 * pick.x - across) / soft + 0.5, 0.0, 1.0);
  vec2 top = (vec2(tall, low) - cameraPosition.y) / far;
  vec2 cover = clamp((top - up) / max(pixel.y, 0.0003) + 0.5, 0.0, 1.0) * vec2(body, 1.0);
  return vec2(max(cover.x, cover.y), cover.x * (0.55 + 0.45 * pick.y));
}

/** The painted clouds are softer than the screen: a finer noise roughens their rims. Thin ice cloud has none and is left alone. */
vec4 crisp(vec4 cloud, vec3 way) {
  float rim = cloud.a * smoothstep(0.3, 0.75, 1.0 - cloud.a) * 4.0;
  if (rim < 0.02) return cloud;
  vec3 at = way * (${PANORAMA_M.toFixed(1)} / max(way.y, 0.03));
  float blur = log2(max(length(at), 1.0) * 0.0011 / 3.4);
  float fine = textureLod(cloudNoise, vec3(at.xz - cloudsNow.xy, way.y * 900.0) / 330.0, max(blur, 0.0)).g;
  float open = clamp(cloud.a - (fine - 0.5) * rim * 0.75, 0.0, 1.0);
  return vec4(cloud.rgb * (1.0 - open) / max(1.0 - cloud.a, 0.004), open);
}

void main() {
  vec3 way = normalize(vWay);
  float up = max(way.y, 0.0);
  vec3 level = vec3(way.x, up, way.z);
  vec3 color = skyAt(level, 0.0);
  float toward = dot(way, sunWay);
  // Behind a cloud the sun lights less of the haze in front of it.
  color += sunLight * (0.05 * forward(toward, 0.86) + 0.012 * forward(toward, 0.975)) * smoothstep(-0.02, 0.02, way.y) * mix(0.3, 1.0, vSunOpen);
  color += sunLight * 900.0 * smoothstep(0.999984, 0.999991, toward);
  if (stars > 0.0) {
    vec3 cell = floor(way * 170.0);
    float spark = fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
    vec3 inside = fract(way * 170.0) - 0.5;
    color += stars * 0.5 * step(0.9965, spark) * smoothstep(0.42, 0.1, length(inside)) * smoothstep(0.05, 0.4, up);
  }
  if (up > 0.0) color = cloudsOver(color, level, crisp(cloudsAt(level), level));

  float turn = atan(way.x, -way.z) * 0.15915494 + 0.5;
  // Where the turn starts again from 0 it would seem to jump, so there it is taken from the opposite side.
  vec2 pixel = vec2(min(fwidth(turn), fwidth(fract(turn + 0.5))), fwidth(way.y));
  if (abs(way.y) < 0.035) {
    // Walls that face the viewer are lit when the sun stands behind him.
    vec2 flat_ = normalize(way.xz);
    vec3 walls = groundLight * 0.1 + sunLight * 0.13 * max(-dot(flat_, sunWay.xz), 0.0);
    for (int k = 0; k < rows; k += 1) {
      float far = k == 0 ? 7400.0 : 3900.0;
      vec2 row = skyline(turn, way.y, pixel, far, k == 0 ? 46.0 : 34.0, 5.0 + 36.0 * float(k));
      color = mix(color, mix(groundLight * vec3(0.022, 0.026, 0.018), walls, row.y), row.x * exp(-airLoss * far));
    }
  }
  gl_FragColor = vec4(color, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  // The screen knows 256 steps from dark to bright, too few for so even a slope: noise of one step keeps them from showing as rings.
  gl_FragColor.rgb += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
}`

export const skyMaterial = () =>
  new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { ...lightUniforms, ...shownUniforms, rows: { value: 2 } },
  })

/** The sky: scattered light with the sun or the moon in it, clouds, far towers, and stars at night. One draw call. */
export function Sky() {
  const resources = useDisposable(
    useMemo(
      () => ({
        geometry: new THREE.IcosahedronGeometry(1, 2),
        material: skyMaterial(),
      }),
      [],
    ),
  )
  return (
    // Drawn after the solid things, so only the sky that shows costs anything.
    <mesh name="sky" geometry={resources.geometry} material={resources.material} frustumCulled={false} renderOrder={1000} dispose={null} />
  )
}
