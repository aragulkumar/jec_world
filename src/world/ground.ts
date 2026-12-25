/** Procedural ground colour: a patchwork texture for the land and a fine grain for close views. */
import * as THREE from 'three'
import type { Vec2 } from '../data/campus'
import { surroundings } from '../data/surroundings'
import { clump, noise } from './foliage'

/** Muted field colours: greens, dry grass and bare earth. */
const FIELDS = ['#7f8a5c', '#8b9163', '#97946a', '#a49a72', '#a08a6c', '#75855a', '#89875f']
const LAWNS = ['#9aa872', '#a3ae78', '#93a26d', '#adb07f', '#b4ac85']

/** Reeds and floating weed, palest last, and the open water between them. */
const MARSH = ['#4d6638', '#5a733c', '#657f41', '#758e49', '#8ba053']
const POOL = '#6d8a8c'

/** Wetland as the video shows it south of the University: reeds, weed and a little open water. */
function drawMarsh(context: CanvasRenderingContext2D) {
  const areas = surroundings.water.filter((area) => area.kind === 'wetland')
  const { minX, maxX, minZ, maxZ } = surroundings.meta.extent
  context.save()
  context.beginPath()
  for (const ring of areas.flatMap((area) => area.rings)) {
    ring.forEach(([x, z], index) => (index ? context.lineTo(x, z) : context.moveTo(x, z)))
    context.closePath()
  }
  context.clip('evenodd')
  context.fillStyle = MARSH[1]
  context.fillRect(minX, minZ, maxX - minX, maxZ - minZ)
  const step = 9
  for (let x = minX; x < maxX; x += step) {
    for (let z = minZ; z < maxZ; z += step) {
      const wet = clump(x, z, 120)
      const tone = clump(x + 700, z, 34) * 0.75 + noise(x, z, 13) * 0.25
      context.globalAlpha = 0.8
      context.fillStyle = wet > 0.66 ? POOL : MARSH[Math.min(MARSH.length - 1, Math.floor(tone * MARSH.length))]
      context.beginPath()
      context.arc(x + noise(x, z, 14) * 6, z + noise(x, z, 15) * 6, step * (0.6 + noise(x, z, 16) * 0.5), 0, Math.PI * 2)
      context.fill()
    }
  }
  context.restore()
}

/** Draws the whole extract once: fields outside the boundary, mottled lawn and earth inside. */
export function landTexture(boundary: Vec2[], width: number): THREE.CanvasTexture {
  const { minX, maxX, minZ, maxZ } = surroundings.meta.extent
  const scale = width / (maxX - minX)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = Math.round((maxZ - minZ) * scale)
  const context = canvas.getContext('2d') as CanvasRenderingContext2D
  context.setTransform(scale, 0, 0, scale, -minX * scale, -minZ * scale)
  context.fillStyle = FIELDS[0]
  context.fillRect(minX, minZ, maxX - minX, maxZ - minZ)

  // Field plots on a tilted, uneven grid.
  context.save()
  context.rotate(0.21)
  const [plotW, plotH] = [92, 68]
  for (let column = -14; column < 14; column += 1) {
    for (let row = -14; row < 14; row += 1) {
      const x = column * plotW + (noise(0, row, 7) - 0.5) * 50
      const z = row * plotH + (noise(column, 0, 8) - 0.5) * 30
      context.fillStyle = FIELDS[Math.floor(noise(column, row, 9) * FIELDS.length)]
      context.fillRect(x + 1.5, z + 1.5, plotW - 3, plotH - 3)
    }
  }
  context.restore()
  drawMarsh(context)

  context.save()
  context.beginPath()
  boundary.forEach(([x, z], index) => (index ? context.lineTo(x, z) : context.moveTo(x, z)))
  context.closePath()
  context.clip()
  context.fillStyle = LAWNS[0]
  context.fillRect(minX, minZ, maxX - minX, maxZ - minZ)
  for (let x = -450; x < 450; x += 7) {
    for (let z = -450; z < 450; z += 7) {
      context.globalAlpha = 0.75
      context.fillStyle = LAWNS[Math.min(LAWNS.length - 1, Math.floor(clump(x, z, 38) * 1.25 * LAWNS.length))]
      context.fillRect(x + noise(x, z, 10) * 5, z + noise(x, z, 11) * 5, 9, 9)
    }
  }
  context.restore()

  // Speckle so no plot reads as a flat fill.
  for (let index = 0; index < width * 14; index += 1) {
    context.globalAlpha = 0.13
    context.fillStyle = noise(index, 1) > 0.5 ? '#3f4a2c' : '#d8ceA4'
    const x = minX + noise(index, 2) * (maxX - minX)
    const z = minZ + noise(index, 3) * (maxZ - minZ)
    const size = 1.5 + noise(index, 4) * 4
    context.fillRect(x, z, size, size)
  }

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

/** Maps a horizontal geometry onto the land texture by world position. */
export function landUv(geometry: THREE.BufferGeometry) {
  const { minX, maxX, minZ, maxZ } = surroundings.meta.extent
  const position = geometry.getAttribute('position')
  const uv = new Float32Array(position.count * 2)
  for (let index = 0; index < position.count; index += 1) {
    uv[index * 2] = (position.getX(index) - minX) / (maxX - minX)
    // Canvas textures are flipped vertically, so v runs from north (1) to south (0).
    uv[index * 2 + 1] = 1 - (position.getZ(index) - minZ) / (maxZ - minZ)
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
}

const GRAIN = `
varying vec3 vGrainPosition;
varying float vGrainUp;
float grainHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float grainNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(grainHash(i), grainHash(i + vec2(1.0, 0.0)), f.x), mix(grainHash(i + vec2(0.0, 1.0)), grainHash(i + 1.0), f.x), f.y);
}`

/**
 * Mottles the upward faces of a material (ground, roofs, roads). `detail` adds a tiling multiplier
 * texture mapped by world position, which gives blades and grit up close and mips away with distance.
 */
export function addGrain<T extends THREE.Material>(
  material: T,
  strength: number,
  detail?: { map: THREE.Texture; tileM: number },
): T {
  material.onBeforeCompile = (shader) => {
    if (detail) shader.uniforms.detailMap = { value: detail.map }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGrainPosition;\nvarying float vGrainUp;')
      .replace(
        '#include <project_vertex>',
        '#include <project_vertex>\nvGrainPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvGrainUp = objectNormal.y;',
      )
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${detail ? 'uniform sampler2D detailMap;\n' : ''}${GRAIN}`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        if (vGrainUp > 0.5) {
          float grain = grainNoise(vGrainPosition.xz * 0.16) * 0.6 + grainNoise(vGrainPosition.xz * 1.3) * 0.4;
          diffuseColor.rgb *= 1.0 + (grain - 0.5) * ${strength.toFixed(3)};
        ${detail ? `  diffuseColor.rgb *= texture2D(detailMap, vGrainPosition.xz / ${detail.tileM.toFixed(2)}).rgb * 2.0;` : ''}
        }`,
      )
  }
  material.customProgramCacheKey = () => `grain-${strength}-${detail ? detail.tileM : 0}`
  return material
}
