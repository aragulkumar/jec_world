/** Traffic and lamps on the main road outside, see ground/highway.ts: one draw call, moved by its shader alone. */
import { useMemo } from 'react'
import * as THREE from 'three'
import type { Quality } from '../contracts'
import { boxesAndLamps, carriageways, highway, HIGHWAY_Y, LAMP_EVERY_M, lengthOf, STOPS } from './ground/highway'
import { patchMaterial } from './materials/patch'
import { useDisposable } from './resources'
import { motionClock } from './wind'

/** Metres from one vehicle to the next on a lane, and from lamp to lamp. */
const APART_M: Record<Quality, [number, number]> = { high: [118, LAMP_EVERY_M], low: [340, LAMP_EVERY_M * 2] }

const roadUniforms = {
  /** both carriageways, a place of each in every entry */
  course: { value: [] as THREE.Vector4[] },
  courseM: { value: new THREE.Vector2(1, 1) },
  uTime: motionClock,
}

const VERTEX_PARS = /* glsl */ `
/** 0 and 1 for the two boxes, 2 and 3 for the lamps at the front and at the rear, 4 for the shade on the road */
attribute float part;
/** metres along the road, metres a second, metres aside, which carriageway */
attribute vec4 drive;
/** from, to, bottom and top of the boxes */
attribute vec4 lower;
attribute vec4 upper;
/** colours, with the width and by how much the upper box is wider */
attribute vec4 coat;
attribute vec4 coatUpper;
uniform vec4 course[${STOPS}];
uniform vec2 courseM;
uniform float uTime;
uniform float lampLevel;
uniform vec3 sunWay;
varying vec4 vCoat;
vec3 roadAt;
vec3 roadAhead;
vec3 roadRight;`

const VERTEX_NORMAL = /* glsl */ `
{
  bool other = drive.w > 0.5;
  float whole = other ? courseM.y : courseM.x;
  float at = mod(drive.x + uTime * drive.y, whole) / whole * ${(STOPS - 1).toFixed(1)};
  int stop = min(int(at), ${STOPS - 2});
  vec2 from = other ? course[stop].zw : course[stop].xy;
  vec2 to = other ? course[stop + 1].zw : course[stop + 1].xy;
  vec2 way = normalize(to - from);
  vec2 place = mix(from, to, at - float(stop));
  roadAhead = vec3(way.x, 0.0, way.y);
  roadRight = vec3(-way.y, 0.0, way.x);
  roadAt = vec3(place.x, ${HIGHWAY_Y.toFixed(2)}, place.y) + roadRight * drive.z;
  objectNormal = roadRight * normal.x + vec3(0.0, normal.y, 0.0) + roadAhead * normal.z;
}`

const VERTEX_SHAPE = /* glsl */ `
if (part < 1.5) {
  bool top = part > 0.5;
  vec4 box = top ? upper : lower;
  transformed = roadAt + roadRight * (position.x * (coat.w + (top ? coatUpper.w : 0.0))) + vec3(0.0, mix(box.z, box.w, position.y), 0.0) + roadAhead * mix(box.x, box.y, position.z);
  // Roofs have the colour of the body, not that of the windows below them.
  vCoat = vec4(top && normal.y < 0.5 ? coatUpper.rgb : coat.rgb, 0.0);
} else if (part > 3.5) {
  // Falls to the side away from the sun. That of a post is too thin to be seen.
  vec2 fall = sunWay.xz / max(sunWay.y, 0.4) * (0.3 * upper.w);
  float there = drive.y == 0.0 ? 0.0 : 1.0;
  transformed = roadAt + (roadRight * (position.x * (coat.w + 0.3)) + roadAhead * mix(lower.x - 0.1, max(lower.y, upper.y) + 0.1, position.z) - vec3(fall.x, 0.0, fall.y)) * there + vec3(0.0, 0.03, 0.0);
  vCoat = vec4(0.022, 0.023, 0.026, 0.0);
} else {
  bool post = drive.y == 0.0;
  bool front = part < 2.5;
  vec3 lamp = roadAt + roadRight * (position.x * (post ? coatUpper.w : coat.w * 0.8)) + vec3(0.0, post ? 8.85 : lower.z + 0.45, 0.0) + roadAhead * (front ? max(lower.y, upper.y) : lower.x);
  vec3 eye = cameraPosition - lamp;
  float away = length(eye);
  // Headlamps are seen from in front of a car only, those of the street from everywhere.
  float seen = post ? (front ? 1.0 : 0.0) : smoothstep(0.02, 0.3, dot(eye / away, roadAhead) * (front ? 1.0 : -1.0));
  // Never smaller than two pixels, or they would flicker.
  float reach = max(post ? 0.24 : 0.11, away * 0.0011) * seen * step(0.01, lampLevel);
  transformed = lamp + (vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]) * position.y + vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]) * position.z) * reach;
  vCoat = post ? vec4(1.0, 0.66, 0.3, 2.4) : front ? vec4(1.0, 0.94, 0.82, 4.5) : vec4(1.0, 0.05, 0.03, 1.8);
  vCoat.a *= lampLevel;
}`

export const highwayMaterial = () =>
  patchMaterial(new THREE.MeshLambertMaterial(), {
    key: 'highway',
    uniforms: roadUniforms,
    vertexPars: VERTEX_PARS,
    vertexNormal: VERTEX_NORMAL,
    vertexShape: VERTEX_SHAPE,
    fragmentPars: 'varying vec4 vCoat;',
    color: 'diffuseColor.rgb = vCoat.rgb;',
    output: 'if (vCoat.a > 0.0) outgoingLight = vCoat.rgb * vCoat.a;',
  })

function shape(): THREE.InstancedBufferGeometry {
  const { position, normal, part, index } = boxesAndLamps()
  const geometry = new THREE.InstancedBufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
  geometry.setAttribute('part', new THREE.Float32BufferAttribute(part, 1))
  geometry.setIndex(index)
  return geometry
}

function build(quality: Quality) {
  const lines = carriageways()
  const items = highway(lines, ...APART_M[quality])
  roadUniforms.course.value = Array.from({ length: STOPS }, (_, stop) => new THREE.Vector4(...(lines[0]?.[stop] ?? [0, 0]), ...(lines[1]?.[stop] ?? [0, 0])))
  roadUniforms.courseM.value.set(...([0, 1].map((line) => (lines[line] ? lengthOf(lines[line]) : 1)) as [number, number]))
  const geometry = shape()
  const each = (name: string, values: number[][]) => geometry.setAttribute(name, new THREE.InstancedBufferAttribute(Float32Array.from(values.flat()), 4))
  each('drive', items.map(({ start, speed, aside, course }) => [start, speed, aside, course]))
  each('lower', items.map(({ lower }) => [...lower]))
  each('upper', items.map(({ upper }) => [...upper]))
  each('coat', items.map(({ coat, wide }) => [...coat, wide]))
  each('coatUpper', items.map(({ coatUpper, over }) => [...coatUpper, over]))
  geometry.instanceCount = items.length
  return { geometry, material: highwayMaterial() }
}

export function Highway({ quality }: { quality: Quality }) {
  const { geometry, material } = useDisposable(useMemo(() => build(quality), [quality]))
  // Its place is only known to the shader, so it cannot be told whether it is in view.
  return <mesh name="highway" geometry={geometry} material={material} frustumCulled={false} dispose={null} />
}
