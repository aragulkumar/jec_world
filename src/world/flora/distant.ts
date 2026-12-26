/**
 * Plants further away: each is one flat picture of the grown plant, taken from the side it is seen
 * from. The pictures are painted by the graphics card at the start from the same shapes that stand
 * near the viewer, as data: direction of the surface, shade and what it is, so that the light of the
 * hour falls on them as on everything else.
 */
import * as THREE from 'three'
import { FILL, floraUniforms, VIEWS } from './floraShader'
import type { Plant } from './plants'
import { SHAPES, SPECIES } from './species'

/** Small plants share a layer, four to one. */
const small = (index: number) => ['bush', 'tuft'].includes(SPECIES[SHAPES[index].name].form)
/** Drawn at this many times the size, then averaged. */
const OVER = 2

const PAINT_VERTEX = /* glsl */ `
precision highp float;
in vec3 position;
in vec3 normal;
in vec2 uv;
in vec4 part;
out vec2 spray;
out vec3 facing;
out vec4 look;
/** half width and height of the plant; where its pictures lie in the layer and how large */
uniform vec2 size;
uniform vec3 tile;
void main() {
  const float RISES[3] = float[3](${VIEWS.rises.map((rise) => ((rise * Math.PI) / 180).toFixed(5)).join(', ')});
  int turn = gl_InstanceID % ${VIEWS.turns};
  int row = gl_InstanceID / ${VIEWS.turns};
  float a = float(turn) / ${VIEWS.turns.toFixed(1)} * 6.2831853;
  float e = RISES[row];
  vec3 to = vec3(cos(a) * cos(e), sin(e), sin(a) * cos(e));
  vec3 right = vec3(sin(a), 0.0, -cos(a));
  vec3 up = cross(to, right);
  vec3 at = position - vec3(0.0, size.y * 0.5, 0.0);
  vec2 half_ = vec2(size.x, size.x * sin(e) + size.y * 0.5 * cos(e)) / ${FILL.toFixed(3)};
  vec2 cell = vec2(float(turn), float(row)) + 0.5 + 0.5 * clamp(vec2(dot(at, right), dot(at, up)) / half_, -1.0, 1.0);
  vec2 spot = tile.xy + cell / vec2(${VIEWS.turns.toFixed(1)}, ${VIEWS.rises.length.toFixed(1)}) * tile.z;
  gl_Position = vec4(spot * 2.0 - 1.0, -dot(at, to) / (size.x + size.y) * 0.9, 1.0);
  spray = uv;
  facing = normal;
  look = vec4(floor(part.x * 3.0 + 0.5), part.y, 0.0, 0.0);
}`

const PAINT_FRAGMENT = /* glsl */ `
precision highp float;
precision highp sampler2D;
in vec2 spray;
in vec3 facing;
in vec4 look;
out vec4 color;
uniform sampler2D leaves;
void main() {
  vec4 seen = texture(leaves, spray);
  bool leafy = look.x > 0.5 && look.x < 2.5;
  if (leafy && seen.a < 0.42) discard;
  vec3 told = seen.rgb / max(seen.a, 0.02);
  // The inside of a crown is dark; seen from afar that is part of its colour.
  float shade = (leafy ? told.r * 2.0 : 1.0) * mix(0.28, 1.0, look.y);
  float code = min(shade / 1.6, 1.0);
  color.b = look.x < 0.5 ? 0.22 * code : look.x > 1.5 && look.x < 2.5 && told.b > 0.88 ? 0.76 + 0.24 * code : 0.3 + 0.42 * code;
  vec3 n = normalize(facing);
  n = n.y < 0.0 ? normalize(vec3(n.x, 0.0, n.z) + vec3(0.0001, 0.0, 0.0)) : n;
  color.rg = n.xz * 0.5 + 0.5;
  color.a = 1.0;
}`

const SHRINK_VERTEX = /* glsl */ `
precision highp float;
in vec3 position;
void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`

/** Averages what was drawn larger; all values stay weighted by the cover. */
const SHRINK_FRAGMENT = /* glsl */ `
precision highp float;
precision highp sampler2D;
out vec4 color;
uniform sampler2D large;
void main() {
  color = vec4(0.0);
  ivec2 at = ivec2(gl_FragCoord.xy) * ${OVER};
  for (int k = 0; k < ${OVER * OVER}; k += 1) color += texelFetch(large, at + ivec2(k % ${OVER}, k / ${OVER}), 0);
  color /= ${(OVER * OVER).toFixed(1)};
}`

/** Lays out the layers and tells the shader; the pictures themselves come from \`paint\`. */
export class FarPictures {
  readonly target: THREE.WebGLArrayRenderTarget
  private readonly layers: number

  constructor(
    private readonly shapes: THREE.BufferGeometry[],
    view: number,
  ) {
    let layer = -1
    let shared = 4
    SHAPES.forEach((_, index) => {
      if (small(index)) {
        if (shared === 4) [layer, shared] = [layer + 1, 0]
        floraUniforms.shapeTile.value[index].set(layer, 0.5, (shared % 2) * 0.5, Math.floor(shared / 2) * 0.5)
        shared += 1
      } else {
        layer += 1
        floraUniforms.shapeTile.value[index].set(layer, 1, 0, 0)
      }
    })
    this.layers = layer + 1
    this.target = new THREE.WebGLArrayRenderTarget(view * VIEWS.turns, view * VIEWS.rises.length, this.layers, {
      depthBuffer: false,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
      colorSpace: THREE.NoColorSpace,
    })
    this.target.texture.name = 'far-plants'
    // Made once, after the last layer.
    this.target.texture.mipmapsAutoUpdate = false
    floraUniforms.farPictures.value = this.target.texture
    floraUniforms.farView.value = view
  }

  /** Paints all pictures: at the start, and again after a lost graphics context has come back. */
  paint(gl: THREE.WebGLRenderer) {
    const { width, height, texture } = this.target
    const large = new THREE.WebGLRenderTarget(width * OVER, height * OVER, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })
    const brush = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: PAINT_VERTEX,
      fragmentShader: PAINT_FRAGMENT,
      side: THREE.DoubleSide,
      uniforms: { leaves: floraUniforms.leaves, size: { value: new THREE.Vector2() }, tile: { value: new THREE.Vector3() } },
    })
    const shrink = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: SHRINK_VERTEX,
      fragmentShader: SHRINK_FRAGMENT,
      depthTest: false,
      depthWrite: false,
      uniforms: { large: { value: large.texture } },
    })
    const sheet = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)), shrink)
    sheet.frustumCulled = false
    const camera = new THREE.Camera()
    const before = gl.getRenderTarget()
    const { autoClear } = gl
    const clear = gl.getClearColor(new THREE.Color())
    const clearAlpha = gl.getClearAlpha()
    gl.autoClear = false
    gl.setClearColor('#000000', 0)
    for (let layer = 0; layer < this.layers; layer += 1) {
      gl.setRenderTarget(large)
      gl.clear()
      SHAPES.forEach((_, index) => {
        const tile = floraUniforms.shapeTile.value[index]
        if (tile.x !== layer) return
        const { x, y } = floraUniforms.shapeSize.value[index]
        brush.uniforms.size.value.set(x, y)
        brush.uniforms.tile.value.set(tile.z, tile.w, tile.y)
        // One copy for every direction.
        const all = new THREE.InstancedBufferGeometry()
        all.index = this.shapes[index].index
        for (const name of ['position', 'normal', 'uv', 'part']) all.setAttribute(name, this.shapes[index].getAttribute(name))
        all.instanceCount = VIEWS.turns * VIEWS.rises.length
        const plant = new THREE.Mesh(all, brush)
        plant.frustumCulled = false
        gl.render(plant, camera)
      })
      texture.mipmapsAutoUpdate = layer === this.layers - 1
      gl.setRenderTarget(this.target, layer)
      gl.render(sheet, camera)
    }
    texture.mipmapsAutoUpdate = false
    gl.setRenderTarget(before)
    gl.setClearColor(clear, clearAlpha)
    gl.autoClear = autoClear
    large.dispose()
    brush.dispose()
    shrink.dispose()
    sheet.geometry.dispose()
  }

  dispose() {
    this.target.dispose()
    if (floraUniforms.farPictures.value === this.target.texture) floraUniforms.farPictures.value = null
  }
}

/** Every plant of the campus as two pictures that share its place; the shader folds away those not needed. */
export function farGeometry(plants: Plant[]): THREE.InstancedBufferGeometry {
  const geometry = new THREE.InstancedBufferGeometry()
  const corners = [0, 1].flatMap((which) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([x, y]) => [x, y, which]))
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(corners.map((_, index) => (index % 3 === 1 ? 1 : 0)), 3))
  geometry.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7])
  geometry.setAttribute('stand', new THREE.InstancedBufferAttribute(Float32Array.from(plants.flatMap(({ x, base, z, yaw }) => [x, base, z, yaw])), 4))
  geometry.setAttribute('look', new THREE.InstancedBufferAttribute(Float32Array.from(plants.flatMap(({ x, z, sx, sy, shape }) => [sx, sy, shape, Math.abs(Math.sin(x * 12.9 + z * 78.2))])), 4))
  geometry.setAttribute(
    'tint',
    new THREE.InstancedBufferAttribute(Uint8Array.from(plants.flatMap(({ color, bloom }) => [...color.toArray().map((value) => Math.round(Math.sqrt(value) * 255)), bloom])), 4, true),
  )
  geometry.instanceCount = plants.length
  return geometry
}
