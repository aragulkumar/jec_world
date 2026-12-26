/**
 * The campus from above as distances, for the wear of the ground: how far each place is from the edge
 * of made ground, from the edge of sandy ground, from the nearest wall, and from the line that wheels
 * run along. A distance changes evenly from texel to texel, so a small picture gives sharp edges.
 * Painted once by the graphics card, and again when the browser has lost what was painted.
 */
import * as THREE from 'three'
import type { Quality } from '../../contracts'
import type { CampusData, Structure, Vec2 } from '../../data/campus'
import { landmarks } from '../../data/landmarks'
import { life } from '../../data/life'
import { laneLines } from '../../sim/traffic'
import { wallRuns } from '../furniture'
import { kerbRuns } from '../landmarks/plaza'
import { boxOf } from './outline'
import { groundOf } from './pads'

/** Distances beyond this are all the same. */
const FAR_M = 4
/** Ground shown beyond the campus on every side, and metres to a texel. */
const MARGIN_M = 8
const TEXEL_M: Record<Quality, number> = { high: 0.6, low: 1.1 }

export const groundMapUniforms = {
  groundPlan: { value: null as THREE.Texture | null },
  /** middle of the picture and metres across, east and south */
  planFrame: { value: new THREE.Vector4(0, 0, 1, 1) },
}

export const GROUND_MAP_GLSL = /* glsl */ `
uniform sampler2D groundPlan;
uniform vec4 planFrame;

/** Metres to the edge of made ground and to the edge of sandy ground, both negative inside; to the nearest wall; to the middle of the nearest lane. */
vec4 planAt(vec2 at) {
  vec2 spot = (at - planFrame.xy) / planFrame.zw + 0.5;
  vec4 found = texture(groundPlan, spot);
  found.xy = found.xy * 2.0 - 1.0;
  return max(abs(spot.x - 0.5), abs(spot.y - 0.5)) < 0.5 ? found * ${FAR_M.toFixed(1)} : vec4(${FAR_M.toFixed(1)});
}`

const SPAN_VERTEX = /* glsl */ `
in vec2 position;
in vec4 span;
in float which;
uniform vec4 frame;
out vec2 at;
flat out vec4 ends;
flat out int channel;
void main() {
  at = position;
  ends = span;
  channel = int(which);
  gl_Position = vec4((position - frame.xy) / frame.zw * 2.0, 0.0, 1.0);
}`

/** Distance to one line; the least of all that are drawn is kept. */
const SPAN_FRAGMENT = /* glsl */ `
precision highp float;
precision highp int;
in vec2 at;
flat in vec4 ends;
flat in int channel;
out vec4 least;
void main() {
  vec2 along = ends.zw - ends.xy;
  vec2 from = at - ends.xy;
  float off = length(from - along * clamp(dot(from, along) / max(dot(along, along), 0.0001), 0.0, 1.0));
  vec4 found = vec4(1.0);
  found[channel] = off / ${FAR_M.toFixed(1)};
  least = found;
}`

const INSIDE_FRAGMENT = /* glsl */ `
precision highp float;
precision highp int;
in vec2 at;
flat in vec4 ends;
flat in int channel;
out vec4 inside;
void main() { inside = vec4(channel == 0, channel == 1, 0.0, 0.0); }`

const FULL_VERTEX = /* glsl */ `
in vec2 position;
void main() { gl_Position = vec4(position, 0.0, 1.0); }`

const FINISH_FRAGMENT = /* glsl */ `
precision highp float;
uniform sampler2D lines;
uniform sampler2D inside;
out vec4 plan;
void main() {
  ivec2 spot = ivec2(gl_FragCoord.xy);
  vec4 off = texelFetch(lines, spot, 0);
  vec4 within = texelFetch(inside, spot, 0);
  plan = vec4(0.5 + 0.5 * off.xy * (1.0 - 2.0 * step(0.5, within.xy)), off.zw);
}`

type Line = readonly [Vec2, Vec2]
const around = (ring: Vec2[]): Line[] => ring.map((point, i) => [point, ring[(i + 1) % ring.length]])
const along = (points: Vec2[]): Line[] => points.slice(1).map((point, i) => [points[i], point])

/** A rectangle round each line, as wide as distances count. */
function spanGeometry(groups: readonly Line[][]): THREE.BufferGeometry {
  const [positions, spans, which]: number[][] = [[], [], []]
  const index: number[] = []
  groups.forEach((lines, channel) => {
    for (const [[ax, az], [bx, bz]] of lines) {
      const length = Math.hypot(bx - ax, bz - az) || 1
      const [ux, uz] = [((bx - ax) / length) * FAR_M, ((bz - az) / length) * FAR_M]
      const first = positions.length / 2
      positions.push(ax - ux - uz, az - uz + ux, bx + ux - uz, bz + uz + ux, bx + ux + uz, bz + uz - ux, ax - ux + uz, az - uz - ux)
      for (let corner = 0; corner < 4; corner += 1) {
        spans.push(ax, az, bx, bz)
        which.push(channel)
      }
      index.push(first, first + 1, first + 2, first, first + 2, first + 3)
    }
  })
  return pack(positions, spans, which, index)
}

function areaGeometry(groups: readonly Vec2[][][]): THREE.BufferGeometry {
  const [positions, spans, which]: number[][] = [[], [], []]
  const index: number[] = []
  groups.forEach((rings, channel) => {
    for (const ring of rings) {
      const first = positions.length / 2
      for (const [x, z] of ring) {
        positions.push(x, z)
        spans.push(0, 0, 0, 0)
        which.push(channel)
      }
      for (const corners of THREE.ShapeUtils.triangulateShape(ring.map(([x, z]) => new THREE.Vector2(x, z)), [])) index.push(...corners.map((corner) => first + corner))
    }
  })
  return pack(positions, spans, which, index)
}

function pack(positions: number[], spans: number[], which: number[], index: number[]) {
  return new THREE.BufferGeometry()
    .setAttribute('position', new THREE.Float32BufferAttribute(positions, 2))
    .setAttribute('span', new THREE.Float32BufferAttribute(spans, 4))
    .setAttribute('which', new THREE.Float32BufferAttribute(which, 1))
    .setIndex(index)
}

/** Everything upright that rain runs down and dust gathers against. */
function walls(campus: CampusData, buildings: Structure[]): Line[] {
  const built = buildings.flatMap(({ geometry }) => geometry.polygons.flatMap((polygon) => polygon.flatMap(around)))
  const compound = wallRuns(campus).filter(({ gate }) => !gate).map(({ a, b }): Line => [a, b])
  const kerbs = [...kerbRuns(campus), ...kerbRuns(campus, true)]
  const lines = landmarks.lines.flatMap(({ kind, points, widthM = 0 }) => {
    if (kind === 'post-wall' || kind === 'white-wall') return along(points)
    if (kind !== 'palm-median') return []
    const [[ax, az], [bx, bz]] = points
    const length = Math.hypot(bx - ax, bz - az) || 1
    const [nx, nz] = [(-(bz - az) / length) * (widthM / 2 + 0.26), ((bx - ax) / length) * (widthM / 2 + 0.26)]
    return around([[ax + nx, az + nz], [bx + nx, bz + nz], [bx - nx, bz - nz], [ax - nx, az - nz]])
  })
  return [...built, ...compound, ...kerbs, ...lines]
}

/** Paints the picture and hands it to the ground; the result frees it again. */
export function groundMap(campus: CampusData, buildings: Structure[], quality: Quality) {
  const { pads, sandy, edges, sandyEdges } = groundOf(campus, buildings)
  const [minX, maxX, minZ, maxZ] = boxOf(campus.boundary, MARGIN_M)
  const frame = new THREE.Vector4((minX + maxX) / 2, (minZ + maxZ) / 2, maxX - minX, maxZ - minZ)
  const [width, height] = [frame.z, frame.w].map((metres) => Math.ceil(metres / TEXEL_M[quality]))
  const target = new THREE.WebGLRenderTarget(width, height, {
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
    colorSpace: THREE.NoColorSpace,
  })
  target.texture.name = 'ground-plan'

  const paint = (gl: THREE.WebGLRenderer) => {
    const scratch = [0, 1].map(() => new THREE.WebGLRenderTarget(width, height, { depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }))
    const lines = spanGeometry([
      edges.filter(({ foot }) => foot === null).map(({ a, b }): Line => [a, b]),
      sandyEdges.map(({ a, b }): Line => [a, b]),
      walls(campus, buildings),
      laneLines(life).flatMap(along),
    ])
    const areas = areaGeometry([pads.map(({ ring }) => ring), sandy])
    const sheet = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 3, -1, -1, 3], 2))
    const painter = (vertexShader: string, fragmentShader: string, uniforms: Record<string, THREE.IUniform>, least = false) =>
      new THREE.RawShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader,
        fragmentShader,
        uniforms,
        depthTest: false,
        depthWrite: false,
        side: THREE.DoubleSide,
        ...(least && { transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MinEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }),
      })
    const materials = [
      painter(SPAN_VERTEX, SPAN_FRAGMENT, { frame: { value: frame } }, true),
      // Areas of the two kinds may overlap; each keeps its own channel.
      new THREE.RawShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader: SPAN_VERTEX,
        fragmentShader: INSIDE_FRAGMENT,
        uniforms: { frame: { value: frame } },
        depthTest: false,
        depthWrite: false,
        side: THREE.DoubleSide,
        transparent: true,
        blending: THREE.CustomBlending,
        blendEquation: THREE.MaxEquation,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneFactor,
      }),
      painter(FULL_VERTEX, FINISH_FRAGMENT, { lines: { value: scratch[0].texture }, inside: { value: scratch[1].texture } }),
    ]
    const camera = new THREE.Camera()
    const before = gl.getRenderTarget()
    const clear = gl.getClearColor(new THREE.Color())
    const clearAlpha = gl.getClearAlpha()
    ;[lines, areas, sheet].forEach((geometry, step) => {
      // Places here are pairs of numbers, which three cannot measure.
      geometry.boundingSphere = new THREE.Sphere()
      const mesh = new THREE.Mesh(geometry, materials[step])
      mesh.frustumCulled = false
      gl.setClearColor(step === 0 ? '#ffffff' : '#000000', step === 0 ? 1 : 0)
      gl.setRenderTarget(scratch[step] ?? target)
      gl.clear()
      gl.render(mesh, camera)
    })
    gl.setRenderTarget(before)
    gl.setClearColor(clear, clearAlpha)
    for (const part of [...scratch, ...materials, lines, areas, sheet]) part.dispose()
  }
  groundMapUniforms.planFrame.value.copy(frame)
  groundMapUniforms.groundPlan.value = target.texture
  return {
    paint,
    dispose() {
      if (groundMapUniforms.groundPlan.value === target.texture) groundMapUniforms.groundPlan.value = null
      target.dispose()
    },
  }
}
