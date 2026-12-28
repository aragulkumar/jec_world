/** Adds our own code to three's built-in materials at a few named places and gives all of them the same light. */
import * as THREE from 'three'
import { FILM, GLOW_OUT, HAZE_OUT, LIGHT_MAIN, LIGHT_OUT, LIGHT_PARS, SKY_PARS, sunFirst } from '../light/lightShader'
import { lightUniforms } from '../light/state'

// Every material passes through the same film curve, ours or not.
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', FILM)

/**
 * Read by every patched material. The objects themselves are shared, so writing a value here once
 * reaches all of them.
 */
export const shared = {
  ...lightUniforms,
  /** see surfaceMaps.ts */
  surfaceMaps: { value: null as THREE.Texture | null },
  /** 1 for the maps of high detail, 0 for those of low detail, which are half as wide */
  surfaceFine: { value: 1 },
}

export interface MaterialPatch {
  /** programs with the same key must have the same code */
  key: string
  uniforms?: Record<string, THREE.IUniform>
  vertexPars?: string
  /** may change `objectNormal`, still in the shape's own space */
  vertexNormal?: string
  /** may change `transformed` in the same space */
  vertexShape?: string
  /** after the position is projected */
  vertexMain?: string
  fragmentPars?: string
  /**
   * code for the way a lit surface faces in the world, if that is known before its colour: its shadows
   * are read first then, which is cheaper. `edges` is where light may reach a side turned away from the sun.
   */
  sun?: { facing: string; edges?: string }
  /** after the base colour is known; may change `diffuseColor` */
  color?: string
  /** may drop the pixel; also runs in materials that only draw shadows */
  alpha?: string
  /** may change `roughnessFactor` */
  rough?: string
  /** may change `metalnessFactor` */
  metal?: string
  /** may change `normal`, a direction in the world */
  normal?: string
  /** after all light has been summed in `reflectedLight` */
  light?: string
  /** last change to `outgoingLight` */
  output?: string
  /** the colour is the share kept of what is already drawn there, so neither haze nor film touch it */
  share?: boolean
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

/**
 * The same where one pixel covers \`share\` of a repeat, the long way: read once, not several times along
 * the slant of the surface. Broad noise looks no different for it.
 */
vec4 macroOnce(vec2 p, float share) { return textureLod(surfaceMaps, vec3(p, 0.0), log2(share * (128.0 + 128.0 * surfaceFine))); }

struct Detail { vec2 slope; float tone; float rough; };

/** Fine structure at p metres. On high detail a second, larger and turned copy hides that the picture repeats. */
Detail detailAt(vec2 p, float layer, float tileM) {
  vec4 near = texture(surfaceMaps, vec3(p / tileM, layer));
  #ifdef FINE_LIGHT
    vec4 wide = texture(surfaceMaps, vec3(vec2(0.8 * p.x - 0.6 * p.y, 0.6 * p.x + 0.8 * p.y) / (tileM * 3.7) + 0.37, layer));
    vec2 tilt = wide.xy * 2.0 - 1.0;
    return Detail(near.xy * 1.5 - 0.75 + vec2(0.4 * tilt.x + 0.3 * tilt.y, -0.3 * tilt.x + 0.4 * tilt.y), near.z * 2.0 + wide.z * 1.6 - 0.8, near.w * 2.0 + wide.w * 1.2 - 0.6);
  #else
    return Detail(near.xy * 2.0 - 1.0, near.z * 2.0, near.w * 2.0);
  #endif
}

/** Way in which a value that changes evenly over a flat face grows, along the face's own axes. */
vec2 growth(vec2 px, vec2 py, float dx, float dy) {
  float turn = px.x * py.y - px.y * py.x < 0.0 ? -1.0 : 1.0;
  vec2 way = vec2(dx * py.y - dy * px.y, dy * px.x - dx * py.x) * turn;
  return way / max(length(way), 1e-9);
}`

const place = (source: string, include: string, code: string | undefined, before = false) =>
  code ? source.replace(`#include <${include}>`, before ? `${code}\n#include <${include}>` : `#include <${include}>\n${code}`) : source
const swap = (source: string, include: string, code = '') => source.replace(`#include <${include}>`, code)

/** The place, and the way there from the viewer. */
const PLACE_PARS = 'varying vec3 vPlace;\n#define vAway (vPlace - cameraPosition)'

/** Where the point stands in the world, for shade, haze and everything laid out in metres. */
const PLACE_MAIN = /* glsl */ `
{
  vec4 placed = vec4(transformed, 1.0);
  #ifdef USE_BATCHING
    placed = batchingMatrix * placed;
  #endif
  #ifdef USE_INSTANCING
    placed = instanceMatrix * placed;
  #endif
  vPlace = (modelMatrix * placed).xyz;
}`

/**
 * The pixels of what is lit: three's standard material as far as this site uses it, with every direction in the
 * world and nothing worked out twice. A value that waits for its turn takes up registers, and so does one that is
 * handed on from the corners; a card that runs out of them shades half as many pixels at a time.
 */
const litPixels = (sun: MaterialPatch['sun'], pars: string, code: Record<'color' | 'alpha' | 'rough' | 'metal' | 'normal' | 'light' | 'output' | 'finish', string>) => /* glsl */ `
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float roughness;
uniform float metalness;
uniform float opacity;
uniform sampler2D dfgLUT;
#include <common>
#include <color_pars_fragment>
${sun ? '#define SUN_KNOWN' : 'varying vec3 vNormal;'}
${pars}
void main() {
  vec4 diffuseColor = vec4(diffuse, opacity);
  vec3 totalEmissiveRadiance = emissive;
  #include <color_fragment>
  ${sun ? sunFirst(sun) : ''}
  ${code.color}
  ${code.alpha}
  float roughnessFactor = roughness;
  ${code.rough}
  float metalnessFactor = metalness;
  ${code.metal}
  vec3 normal = normalize(${sun?.facing ?? 'vNormal'});
  #ifdef DOUBLE_SIDED
    if (!gl_FrontFacing) normal = -normal;
  #endif
  /** the way the body faces, before anything finer bends it */
  vec3 bodyNormal = normal;
  ${code.normal}
  ${LIGHT_MAIN}
  ${code.light}
  vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + reflectedLight.directSpecular + reflectedLight.indirectSpecular + totalEmissiveRadiance;
  ${code.output}
  #include <opaque_fragment>
  ${code.finish}
  #include <colorspace_fragment>
  #include <premultiplied_alpha_fragment>
}`

/** Settings of the detail level, compiled into every material: 1 when shade, water and glass are drawn finely. */
export const detailDefines = { fine: true }
/** What follows the detail level that is shown. */
const known = new Set<THREE.Material>()
let standIns = false

/** Changes the detail level of all patched materials. */
export function setFineLight(fine: boolean) {
  if (detailDefines.fine === fine) return
  detailDefines.fine = fine
  // A material holds on to every program it was ever drawn with, until it is disposed of. It can be drawn again after that.
  for (const material of [...known]) {
    material.dispose()
    known.add(material)
  }
}

/** Makes or compiles materials for a detail level that is not shown yet, and which keep to it; those in use stay as they are. */
export function atDetail<T>(fine: boolean, work: () => T): T {
  const now = detailDefines.fine
  detailDefines.fine = fine
  standIns = true
  try {
    return work()
  } finally {
    detailDefines.fine = now
    standIns = false
  }
}

/**
 * Installs patches, in the order given. Materials that share keys share one compiled program. Solid and
 * soft materials get the light of lightShader.ts; those that only show a colour get the haze.
 */
export function patchMaterial<T extends THREE.Material>(material: T, ...patches: MaterialPatch[]): T {
  const all = (part: Exclude<keyof MaterialPatch, 'key' | 'uniforms' | 'share' | 'sun'>) =>
    patches.map((patch) => patch[part]).filter(Boolean).join('\n')
  const lit = 'isMeshStandardMaterial' in material
  const sun = lit ? patches.find((patch) => patch.sun)?.sun : undefined
  const glow = material.blending === THREE.AdditiveBlending
  const finish = patches.some((patch) => patch.share) ? '' : lit ? LIGHT_OUT : glow ? GLOW_OUT : HAZE_OUT
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared, ...patches.map((patch) => patch.uniforms))
    let { vertexShader, fragmentShader } = shader
    // What is lit point by point, as grass is, needs the shade of moving things too.
    vertexShader = place(vertexShader, 'common', `${detailDefines.fine ? '#define FINE_POINTS\n' : ''}varying vec3 vPlace;\n${all('vertexPars')}`)
    vertexShader = place(vertexShader, 'beginnormal_vertex', all('vertexNormal'))
    vertexShader = place(vertexShader, 'begin_vertex', all('vertexShape'))
    vertexShader = place(vertexShader, 'project_vertex', `${PLACE_MAIN}\n${all('vertexMain')}`)
    if (lit) vertexShader = place(vertexShader, 'normal_vertex', 'vNormal = transformNormalByInverseViewMatrix(vNormal, viewMatrix);')
    for (const unused of ['shadowmap_pars_vertex', 'shadowmap_vertex']) vertexShader = swap(vertexShader, unused)

    const pars = `${detailDefines.fine ? '#define FINE_LIGHT\n' : ''}${SHARED_GLSL}\n${PLACE_PARS}${SKY_PARS}${lit ? LIGHT_PARS : ''}\n${all('fragmentPars')}`
    if (lit) {
      const code = { color: all('color'), alpha: all('alpha'), rough: all('rough'), metal: all('metal'), normal: all('normal'), light: all('light'), output: all('output'), finish }
      fragmentShader = litPixels(sun, pars, code)
    } else {
      fragmentShader = place(fragmentShader, 'common', pars)
      fragmentShader = place(fragmentShader, 'color_fragment', all('color'))
      fragmentShader = place(fragmentShader, 'alphatest_fragment', all('alpha'))
      fragmentShader = place(fragmentShader, 'opaque_fragment', all('output'), true)
      fragmentShader = swap(fragmentShader, 'tonemapping_fragment', finish)
    }
    shader.vertexShader = vertexShader
    shader.fragmentShader = fragmentShader
  }
  material.customProgramCacheKey = () => `${patches.map((patch) => patch.key).join('+')}|${glow}|${detailDefines.fine}`
  if (!standIns) {
    known.add(material)
    material.addEventListener('dispose', () => known.delete(material))
  }
  return material
}
