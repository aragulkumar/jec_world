/** Adds our own code to three's built-in materials at a few named places, and the uniforms they share. */
import * as THREE from 'three'

/**
 * Read by every patched material. The objects themselves are shared, so writing a value here once
 * reaches all of them.
 */
export const shared = {
  /** see surfaceMaps.ts */
  surfaceMaps: { value: null as THREE.Texture | null },
  /** 1 samples surfaces twice to hide the repeat, 0 once, for phones */
  surfaceFine: { value: 1 },
}

export interface MaterialPatch {
  /** programs with the same key must have the same code */
  key: string
  uniforms?: Record<string, THREE.IUniform>
  vertexPars?: string
  /** after the position is projected */
  vertexMain?: string
  /** before the vertex is moved into the world; may change `transformed` and `objectNormal` */
  vertexShape?: string
  fragmentPars?: string
  /** after the base colour is known; may change `diffuseColor` */
  color?: string
  /** may change `roughnessFactor` */
  rough?: string
  /** may change `metalnessFactor` */
  metal?: string
  /** may change `normal`, in view space */
  normal?: string
  /** after all light has been summed in `reflectedLight` */
  light?: string
  /** last change to `outgoingLight` */
  output?: string
}

/** Everything a patched shader can use: the surface maps and small helpers. */
export const SHARED_GLSL = /* glsl */ `
precision highp sampler2DArray;
uniform sampler2DArray surfaceMaps;
uniform float surfaceFine;

float hash21(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

/** Broad noise for stains and wear: x broad, y middle, z upright streaks, w patches. */
vec4 macroAt(vec2 p) { return texture(surfaceMaps, vec3(p, 0.0)); }

struct Detail { vec2 slope; float tone; float rough; };

/** Fine structure at p metres. A second, larger and turned copy hides that the picture repeats. */
Detail detailAt(vec2 p, float layer, float tileM) {
  vec4 near = texture(surfaceMaps, vec3(p / tileM, layer));
  Detail found = Detail(near.xy * 2.0 - 1.0, near.z * 2.0, near.w * 2.0);
  if (surfaceFine > 0.5) {
    vec4 wide = texture(surfaceMaps, vec3(vec2(0.8 * p.x - 0.6 * p.y, 0.6 * p.x + 0.8 * p.y) / (tileM * 3.7) + 0.37, layer));
    vec2 tilt = wide.xy * 2.0 - 1.0;
    found.slope = found.slope * 0.75 + vec2(0.8 * tilt.x + 0.6 * tilt.y, -0.6 * tilt.x + 0.8 * tilt.y) * 0.5;
    found.tone += (wide.z * 2.0 - 1.0) * 0.8;
    found.rough += (wide.w * 2.0 - 1.0) * 0.6;
  }
  return found;
}

/** Way in which a value that changes evenly over a flat face grows, along the face's own axes. */
vec2 growth(vec2 at, float value) {
  vec2 px = dFdx(at);
  vec2 py = dFdy(at);
  float turn = px.x * py.y - px.y * py.x < 0.0 ? -1.0 : 1.0;
  vec2 way = vec2(dFdx(value) * py.y - dFdy(value) * px.y, dFdy(value) * px.x - dFdx(value) * py.x) * turn;
  return way / max(length(way), 1e-9);
}`

const place = (source: string, include: string, code: string | undefined, before = false) =>
  code ? source.replace(`#include <${include}>`, before ? `${code}\n#include <${include}>` : `#include <${include}>\n${code}`) : source

/** Installs the patch. Materials that share a key share one compiled program. */
export function patchMaterial<T extends THREE.Material>(material: T, patch: MaterialPatch): T {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared, patch.uniforms)
    let { vertexShader, fragmentShader } = shader
    vertexShader = place(vertexShader, 'common', patch.vertexPars)
    vertexShader = place(vertexShader, 'begin_vertex', patch.vertexShape)
    vertexShader = place(vertexShader, 'project_vertex', patch.vertexMain)
    fragmentShader = place(fragmentShader, 'common', SHARED_GLSL)
    // After the declarations of the lights, which our own lighting reads.
    fragmentShader = place(fragmentShader, 'shadowmap_pars_fragment', patch.fragmentPars)
    fragmentShader = place(fragmentShader, 'color_fragment', patch.color)
    fragmentShader = place(fragmentShader, 'roughnessmap_fragment', patch.rough)
    fragmentShader = place(fragmentShader, 'metalnessmap_fragment', patch.metal)
    fragmentShader = place(fragmentShader, 'normal_fragment_maps', patch.normal)
    fragmentShader = place(fragmentShader, 'aomap_fragment', patch.light)
    fragmentShader = place(fragmentShader, 'opaque_fragment', patch.output, true)
    shader.vertexShader = vertexShader
    shader.fragmentShader = fragmentShader
  }
  material.customProgramCacheKey = () => patch.key
  return material
}
