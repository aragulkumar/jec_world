/**
 * The picture stage: draws the scene into a picture of its own, finds the corners and gaps that soft
 * light has trouble to reach, and puts both on the screen. Sunlight is left alone, since its own
 * shadows are exact; how much of a pixel is soft light travels in the picture's alpha.
 */
import * as THREE from 'three'

const FULL = /* glsl */ `
in vec3 position;
out vec2 spot;
void main() {
  spot = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`

/** How far around a point something still keeps light away, in metres. */
const REACH_M = 1.3
const SAMPLES = 9

/** Distances from the viewer as one byte, evenly spaced in powers of two. */
const FAR_CODE = /* glsl */ `
float farCode(float d) { return clamp(log2(max(d, 0.5)) / 12.0 + 1.0 / 12.0, 0.0, 1.0); }`

/** After "Scalable Ambient Obscurance" by McGuire, Mara and Luebke, with the slope found from depth alone. */
const CORNERS = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler2D;
in vec2 spot;
out vec4 found;
uniform sampler2D depth;
/** near and far, then from the picture to the view: half extents at one metre and the shift of the middle */
uniform vec2 range;
uniform vec4 lens;
uniform vec2 size;
${FAR_CODE}

float farAt(ivec2 p) {
  float d = texelFetch(depth, clamp(p, ivec2(0), ivec2(size) - 1), 0).r;
  return range.x * range.y / (range.y - d * (range.y - range.x));
}
vec3 placeAt(ivec2 p, float d) {
  return vec3(((vec2(p) + 0.5) / size * 2.0 - 1.0 + lens.zw) * lens.xy, -1.0) * d;
}

const float TURN[16] = float[16](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);

void main() {
  ivec2 here = ivec2(gl_FragCoord.xy) * 2;
  float d = farAt(here);
  found = vec4(1.0, farCode(d), 0.0, 1.0);
  float reach = ${REACH_M.toFixed(2)} / (lens.y * d) * size.y * 0.5;
  if (d > range.y * 0.5 || reach < 3.0) return;
  vec3 at = placeAt(here, d);

  // The slope of the surface, taken on whichever side does not run over an edge.
  vec4 beside = vec4(farAt(here + ivec2(1, 0)), farAt(here - ivec2(1, 0)), farAt(here + ivec2(0, 1)), farAt(here - ivec2(0, 1)));
  vec3 along = abs(beside.x - d) < abs(beside.y - d) ? placeAt(here + ivec2(1, 0), beside.x) - at : at - placeAt(here - ivec2(1, 0), beside.y);
  vec3 up = abs(beside.z - d) < abs(beside.w - d) ? placeAt(here + ivec2(0, 1), beside.z) - at : at - placeAt(here - ivec2(0, 1), beside.w);
  vec3 n = normalize(cross(along, up));

  float shown = min(reach, size.y * 0.16);
  ivec2 cell = ivec2(gl_FragCoord.xy) & 3;
  float start = TURN[cell.x + cell.y * 4] / 16.0;
  float sum = 0.0;
  for (int k = 0; k < ${SAMPLES}; k += 1) {
    float far = (float(k) + start + 0.25) / ${SAMPLES.toFixed(1)};
    float turn = (float(k) * 0.381966 + start) * 6.2831853;
    ivec2 p = here + ivec2(vec2(cos(turn), sin(turn)) * far * far * shown + sign(vec2(cos(turn), sin(turn))));
    vec3 v = placeAt(p, farAt(p)) - at;
    float vv = dot(v, v);
    float fade = max(1.0 - vv / ${(REACH_M * REACH_M).toFixed(3)}, 0.0);
    // Depth is exact only to a fraction of a pixel, more so far away.
    sum += fade * fade * max(dot(v, n) - 0.012 - 0.0016 * d, 0.0) / sqrt(vv + 0.0004);
  }
  // Small in the picture it says little and flickers.
  float shade = min(sum * 2.1 / ${SAMPLES.toFixed(1)}, 0.88) * smoothstep(3.0, 9.0, reach);
  found.r = 1.0 - shade;
}`

const COMPOSE = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler2D;
in vec2 spot;
out vec4 color;
uniform sampler2D picture;
uniform sampler2D corners;
uniform sampler2D depth;
uniform vec2 range;
uniform vec2 size;
uniform float fine;
${FAR_CODE}

void main() {
  vec4 seen = texelFetch(picture, ivec2(gl_FragCoord.xy), 0);
  color = vec4(seen.rgb, 1.0);
  if (fine < 0.5) return;
  float d = texelFetch(depth, ivec2(gl_FragCoord.xy), 0).r;
  float here = farCode(range.x * range.y / (range.y - d * (range.y - range.x)));
  // Four reads, each the middle of four values, cover the whole pattern; those beyond an edge hardly count.
  vec2 texel = 2.0 / size;
  vec2 sum = vec2(0.0);
  for (int k = 0; k < 4; k += 1) {
    vec2 near = texture(corners, spot + (vec2(k & 1, k >> 1) * 2.0 - 1.0) * texel).rg;
    float weight = 1.0 / (0.004 + abs(near.g - here));
    sum += vec2(near.r, 1.0) * weight;
  }
  float open = sum.x / sum.y;
  // The picture is already as the screen wants it, so the shade is bent the same way.
  color.rgb *= pow(mix(1.0, open, seen.a), 0.4545);
}`

const passOf = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) =>
  new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: FULL, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false })

export class Stage {
  private readonly picture: THREE.WebGLRenderTarget
  private readonly corners = new THREE.WebGLRenderTarget(1, 1, { format: THREE.RGFormat, depthBuffer: false, minFilter: THREE.LinearFilter })
  private readonly shared = {
    depth: { value: null as THREE.Texture | null },
    range: { value: new THREE.Vector2() },
    lens: { value: new THREE.Vector4() },
    size: { value: new THREE.Vector2() },
  }
  private readonly find = passOf(CORNERS, this.shared)
  private readonly compose = passOf(COMPOSE, {
    ...this.shared,
    picture: { value: null as THREE.Texture | null },
    corners: { value: this.corners.texture },
    fine: { value: 1 },
  })
  private readonly sheet = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(
    new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)),
    this.find,
  )
  private readonly room = new THREE.Scene()
  private readonly eye = new THREE.Camera()
  private readonly size = new THREE.Vector2()

  constructor() {
    const depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType)
    this.picture = new THREE.WebGLRenderTarget(1, 1, { samples: 4, colorSpace: THREE.SRGBColorSpace, depthTexture })
    this.picture.texture.minFilter = this.picture.texture.magFilter = THREE.NearestFilter
    // Every material finishes its colour itself, exactly as it would for the screen.
    this.picture.texture.internalFormat = 'RGBA8'
    Object.assign(this.picture, { isXRRenderTarget: true })
    this.shared.depth.value = depthTexture
    this.compose.uniforms.picture.value = this.picture.texture
    this.sheet.frustumCulled = false
    this.room.add(this.sheet)
  }

  private pass(gl: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget | null, material: THREE.Material) {
    this.sheet.material = material
    gl.setRenderTarget(target)
    gl.render(this.room, this.eye)
  }

  render(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, fine: boolean) {
    const { x, y } = gl.getDrawingBufferSize(this.size)
    if (this.picture.width !== x || this.picture.height !== y) {
      this.picture.setSize(x, y)
      this.corners.setSize(Math.ceil(x / 2), Math.ceil(y / 2))
      this.shared.size.value.set(x, y)
    }
    // Everything drawn for this picture counts together.
    gl.info.reset()
    gl.setRenderTarget(this.picture)
    gl.render(scene, camera)
    const e = camera.projectionMatrix.elements
    this.shared.range.value.set(camera.near, camera.far)
    this.shared.lens.value.set(1 / e[0], 1 / e[5], e[8], e[9])
    this.compose.uniforms.fine.value = fine ? 1 : 0
    if (fine) this.pass(gl, this.corners, this.find)
    this.pass(gl, null, this.compose)
  }

  dispose() {
    this.picture.depthTexture?.dispose()
    for (const part of [this.picture, this.corners, this.find, this.compose, this.sheet.geometry]) part.dispose()
  }
}
