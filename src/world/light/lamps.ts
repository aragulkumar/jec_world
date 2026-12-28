/**
 * Street lamps, and the lamp of the main gate, as real lights. A small picture tells for every spot on the campus which lamps reach
 * it, so that each surface adds up at most four of them, however many there are.
 */
import * as THREE from 'three'
import { landmarks } from '../../data/landmarks'
import { siteDetails } from '../../data/siteDetails'
import { gateLamp, toWorld } from '../landmarks/layout'
import { lightUniforms, SURROUND_M } from './state'

export const LAMP_HEIGHT_M = 5
const REACH_M = 17
const CELLS = 128
const CELL_M = (SURROUND_M * 2) / CELLS

export const LAMP_GLSL = /* glsl */ `
uniform sampler2D lampGrid;
uniform sampler2D lampList;
uniform float lampLevel;
uniform int lampsMost;

/** Light of the street lamps nearby on a surface that faces n. */
vec3 lampsAt(vec3 at, vec3 n) {
  vec2 cell = (at.xz + ${SURROUND_M.toFixed(1)}) / ${CELL_M.toFixed(4)};
  if (lampLevel <= 0.0 || min(cell.x, cell.y) < 0.0 || max(cell.x, cell.y) >= ${CELLS.toFixed(1)}) return vec3(0.0);
  vec4 near = texelFetch(lampGrid, ivec2(cell), 0) * 255.0 + 0.5;
  float sum = 0.0;
  for (int k = 0; k < lampsMost; k += 1) {
    int which = int(near[k]);
    if (which == 0) break;
    vec3 way = texelFetch(lampList, ivec2(which - 1, 0), 0).xyz - at;
    float d2 = dot(way, way);
    float d = sqrt(d2);
    float fade = max(1.0 - d2 / ${(REACH_M * REACH_M).toFixed(1)}, 0.0);
    // The hood throws the light down and out, hardly up.
    sum += (0.12 + 0.88 * max(dot(n, way) / d, 0.0)) * fade * fade * smoothstep(-0.3, 0.35, way.y / d) / (d2 + 1.5);
  }
  return vec3(1.0, 0.72, 0.42) * (sum * lampLevel * 110.0);
}`

/** Which lamps reach each cell of the ground, and where they stand, as the numbers of two pictures. */
function lampPictures() {
  const lamps = [
    ...siteDetails.lamps.map(({ x, z }) => ({ x, y: LAMP_HEIGHT_M - 0.1, z })),
    ...landmarks.structures.filter(({ kind }) => kind === 'gate').map((gate) => {
      const [across, y, ahead] = gateLamp(gate)
      const [x, z] = toWorld(gate, across, ahead)
      return { x, y: y - 0.05, z }
    }),
  ]
  const list = new Float32Array(lamps.length * 4)
  lamps.forEach(({ x, y, z }, index) => list.set([x, y, z, 1], index * 4))
  /** For each cell that any lamp reaches: which, and how far off. */
  const reached = new Map<number, { index: number; d: number }[]>()
  const cellOf = (metres: number) => Math.max(0, Math.min(CELLS - 1, Math.floor((metres + SURROUND_M) / CELL_M)))
  lamps.forEach((lamp, index) => {
    for (let row = cellOf(lamp.z - REACH_M); row <= cellOf(lamp.z + REACH_M); row += 1) {
      for (let column = cellOf(lamp.x - REACH_M); column <= cellOf(lamp.x + REACH_M); column += 1) {
        const [x0, z0] = [column * CELL_M - SURROUND_M, row * CELL_M - SURROUND_M]
        const d = Math.hypot(Math.max(x0 - lamp.x, 0, lamp.x - x0 - CELL_M), Math.max(z0 - lamp.z, 0, lamp.z - z0 - CELL_M))
        if (d >= REACH_M) continue
        const cell = row * CELLS + column
        const near = reached.get(cell)
        if (near) near.push({ index, d })
        else reached.set(cell, [{ index, d }])
      }
    }
  })
  const grid = new Uint8Array(CELLS * CELLS * 4)
  for (const [cell, near] of reached) {
    near.sort((a, b) => a.d - b.d)
    for (let k = 0; k < Math.min(4, near.length); k += 1) grid[cell * 4 + k] = near[k].index + 1
  }
  return { grid, list }
}

/** Tells every material where the lamps stand. Returns what frees the two pictures. */
export function placeLamps(): () => void {
  const { grid, list } = lampPictures()
  const gridMap = new THREE.DataTexture(grid, CELLS, CELLS)
  const listMap = new THREE.DataTexture(list, list.length / 4, 1, THREE.RGBAFormat, THREE.FloatType)
  gridMap.needsUpdate = listMap.needsUpdate = true
  lightUniforms.lampGrid.value = gridMap
  lightUniforms.lampList.value = listMap
  return () => {
    lightUniforms.lampGrid.value = lightUniforms.lampList.value = null
    gridMap.dispose()
    listMap.dispose()
  }
}
