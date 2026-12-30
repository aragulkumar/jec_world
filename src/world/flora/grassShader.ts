/**
 * Single blades of grass round the viewer. Each stands on the ground as it is seen from above
 * (ground/overhead.ts) and takes its colour and height from there. Blades are lit where they stand,
 * point by point, since they are too fine for light of their own in every pixel.
 */
import * as THREE from 'three'
import { canopyView } from '../canopy'
import { GRASS_TOP_M } from '../ground/groundShader'
import { LID_M, OVERHEAD_GLSL, overheadUniforms } from '../ground/overhead'
import { LIGHT_PARS, SKY_PARS } from '../light/lightShader'
import { patchMaterial } from '../materials/patch'
import { motionClock } from '../wind'
import { floraUniforms, WIND_PARS } from './floraShader'

/** Blades come in square pieces of this many metres. */
export const PIECE_M = 1.6

const VERTEX_PARS = /* glsl */ `
/** turn, lean, length and shade, each 0 to 1 */
attribute vec4 habit;
/** corner of the piece in metres, quarter turns, and the distance at which its blades end */
attribute vec4 piece;
uniform vec3 viewerAt;
/** 1, or less where fewer blades stand: single tall ones would look like shards */
uniform float grassLength;
/** height below which no blade stands, in metres: a few on short turf would look like litter */
uniform float grassLeast;
uniform float canopyActive;
uniform vec3 canopyHead;
varying vec3 vLit;
${OVERHEAD_GLSL}
${WIND_PARS}
${SKY_PARS}
#define FROM_CORNERS
${LIGHT_PARS}`

/** `position` holds the foot in the piece, and as one number how far up the blade the point is and on which side. */
const VERTEX_SHAPE = /* glsl */ `
{
  float quarter = piece.z * 1.5707963;
  vec2 inside = position.xy - 0.5;
  float point = floor(position.z * 5.0 + 0.5);
  float up = floor(point * 0.5) * 0.5;
  float side = mod(point, 2.0) * 2.0 - 1.0;
  vec2 foot = piece.xy + (mat2(cos(quarter), sin(quarter), -sin(quarter), cos(quarter)) * inside + 0.5) * ${PIECE_M.toFixed(2)};
  vec4 seen = textureLod(groundSeen, groundSpot(foot), 0.0);
  float away = distance(viewerAt, vec3(foot.x, 0.0, foot.y));
  float tall = seen.a * ${GRASS_TOP_M.toFixed(2)};
  float grows = tall * grassLength * (0.55 + 0.9 * habit.z) * (1.0 - smoothstep(piece.w * 0.72, piece.w, away));
  float level = groundLevel(foot);
  // The height is that of one texel, the colour a mean of four: at the rim of a lid grass still shows in one, but not in the other.
  if (tall < grassLeast || grows < 0.004 || level > ${(LID_M - 0.1).toFixed(2)}) {
    transformed = vec3(0.0, -50.0, 0.0);
    vLit = vec3(0.0);
  } else {
    float turn = habit.x * 6.2831853 + quarter;
    vec2 way = vec2(cos(turn), sin(turn));
    // Wider with distance, so that a blade never gets finer than a pixel.
    float wide = max(0.0032 + 0.03 * grows, away * 0.0011) * (0.7 + 0.6 * habit.w);
    // Turned a little towards the viewer, so that few are seen from their edge.
    vec2 right = vec2(viewMatrix[0][0], viewMatrix[2][0]);
    vec2 across = normalize(vec2(-way.y, way.x) * sign(dot(vec2(-way.y, way.x), right) + 0.0001) + right * 0.8);
    float bend = (0.15 + 0.75 * habit.y) * up * up;
    vec2 at = foot + way * bend * grows;
    if (canopyActive > 0.5) {
      // Trodden down round the feet of the walker.
      vec2 from = foot - canopyHead.xz;
      float near = 1.0 - smoothstep(0.12, 0.42, length(from));
      grows *= 1.0 - 0.8 * near;
      at += normalize(from + 0.001) * near * up * tall * 0.8;
    }
    vec3 stand = vec3(foot.x, level, foot.y);
    vec3 wind = windAt(stand, stand, up * up, habit.w, 0.0) * (grows * 5.0);
    transformed = vec3(at.x, stand.y + grows * up * (1.0 - 0.35 * bend) - 0.004, at.y) + vec3(across.x, 0.0, across.y) * side * wide * (1.0 - up) + wind;

    vec3 facing = normalize(vec3(way.x * 0.45 * (0.3 + up), 1.0, way.y * 0.45 * (0.3 + up)));
    around = aroundAt(stand, vec3(0.0, 1.0, 0.0));
    float open = sunShade(stand + vec3(0.0, 0.05, 0.0), vec3(0.0, 1.0, 0.0));
    vec3 eye = normalize(viewerAt - stand);
    float glow = max(-dot(normalize(eye.xz), normalize(sunWay.xz + 0.0001)), 0.0) * (1.0 - eye.y) * up;
    // Standing up they catch more light than the ground on average, whose gaps are dark. Short ones melt into it.
    vec3 tone = mix(vec3(0.8), vec3(1.75, 1.7, 1.4), up) * (0.75 + 0.5 * habit.w);
    vec3 color = seen.rgb * seen.rgb * mix(vec3(1.0), tone, smoothstep(0.0, 0.03, grows));
    vec3 light = softLight(facing, around) + lampsAt(stand, facing) + beamsAt(stand, facing);
    vLit = color * RECIPROCAL_PI * (light + sunLight * open * (max(dot(facing, sunWay), 0.0) + vec3(1.3, 1.2, 0.4) * glow * 0.45));
  }
}`

/** A piece of lawn: `count` blades, bent in two steps when `fine`, else plain triangles. */
export function bladeGeometry(count: number, fine: boolean, seed: number): THREE.InstancedBufferGeometry {
  const geometry = new THREE.InstancedBufferGeometry()
  const points = fine ? [0, 1, 2, 3, 4] : [0, 1, 4]
  const faces = fine ? [0, 1, 2, 2, 1, 3, 2, 3, 4] : [0, 1, 2]
  const foot: number[] = []
  const habit: number[] = []
  const index: number[] = []
  let state = seed
  const random = () => {
    state = (state * 16807) % 2147483647
    return state / 2147483647
  }
  // Two numbers that spread evenly give a lawn without bald spots or rows.
  for (let k = 0; k < count; k += 1) {
    const [x, z] = [(0.5 + k * 0.7548776662 + random() * 0.02) % 1, (0.5 + k * 0.5698402909 + random() * 0.02) % 1]
    const own = [random(), random(), random(), random()]
    for (const face of faces) index.push(k * points.length + face)
    for (const point of points) {
      foot.push(x * 65535, z * 65535, (point / 5) * 65535, 0)
      habit.push(...own.map((value) => value * 255))
    }
  }
  geometry.setAttribute('position', new THREE.BufferAttribute(Uint16Array.from(foot), 4, true))
  geometry.setAttribute('habit', new THREE.BufferAttribute(Uint8Array.from(habit), 4, true))
  geometry.setIndex(index)
  return geometry
}

/** `sparse`: for phones, which draw a quarter of the blades. */
export function grassMaterial(sparse = false) {
  return patchMaterial(new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), {
    key: 'grass',
    uniforms: { ...overheadUniforms, grassLength: { value: sparse ? 0.7 : 1 }, grassLeast: { value: sparse ? 0.07 : 0.012 }, viewerAt: floraUniforms.viewerAt, uTime: motionClock, canopyActive: canopyView.active, canopyHead: canopyView.head },
    vertexPars: VERTEX_PARS,
    vertexShape: VERTEX_SHAPE,
    fragmentPars: 'varying vec3 vLit;',
    color: 'diffuseColor.rgb = vLit;',
  })
}
