/**
 * Wall material that draws the openings of a facade in the fragment shader: every arch and window is
 * a real recess, found by following the view line through the wall, with its own light and shade.
 * It costs no triangles, so whole rows of arcades stay sharp on phones, and it is filtered by pixel
 * size, so distant walls fade to an even tone instead of flickering.
 */
import * as THREE from 'three'
import type { Lighting } from '../../contracts'
import { OPENING_SLOTS, openingTable, PANE_M } from './openings'

const TABLE = openingTable()

/** Lamp light behind lit windows: colour times strength, and the share of lit bays. */
const LAMPS: Record<Lighting, THREE.Vector4> = {
  day: new THREE.Vector4(0, 0, 0, 0),
  dusk: new THREE.Vector4(0.62, 0.36, 0.15, 0.4),
  night: new THREE.Vector4(1.15, 0.68, 0.27, 0.42),
}

const VERTEX_PARS = `
attribute vec4 facade;
varying vec4 vFacade;
varying vec3 vFacadePosition;
varying vec3 vFacadeNormal;`

const VERTEX_MAIN = `
vFacade = facade;
vFacadePosition = (modelMatrix * vec4(transformed, 1.0)).xyz;
vFacadeNormal = mat3(modelMatrix) * objectNormal;`

/**
 * Table layout, OPENING_SLOTS vec4 per opening:
 * size (half width, height, sill, pair offset), wall (level, head radius, reveal, kind),
 * inner (rgb, corridor depth), trim (rgb, ledge height), extra (shade overhang, cladding panel height).
 */
const FRAGMENT_PARS = `
varying vec4 vFacade;
varying vec3 vFacadePosition;
varying vec3 vFacadeNormal;
uniform vec4 facadeTable[${TABLE.length}];
uniform vec4 facadeLamp;

struct FacadeOpening { vec4 size; vec4 wall; vec4 inner; vec4 trim; float headY; float period; };

float facadeHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float facadeNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(facadeHash(i), facadeHash(i + vec2(1.0, 0.0)), f.x), mix(facadeHash(i + vec2(0.0, 1.0)), facadeHash(i + 1.0), f.x), f.y);
}

/** Share of a window of width w around x that lies in strips of the given half width, at both offsets in every period. */
float facadeShare(float x, float period, float offset, float extent, float w) {
  vec2 e = vec2(x - 0.5 * w, x + 0.5 * w) / period + 0.5;
  vec2 n = floor(e);
  vec2 l = (e - n - 0.5) * period;
  vec2 m = n * 4.0 * extent + clamp(l + offset, -extent, extent) + clamp(l - offset, -extent, extent);
  return (m.y - m.x) * (offset > 0.0 ? 1.0 : 0.5) / w;
}

/** 1 inside any opening of the row, 0 outside, with a soft edge. q is measured from the bay centre and the floor. */
float facadeHole(vec2 q, FacadeOpening o, float soft) {
  float x = abs(abs(q.x - o.period * floor(q.x / o.period + 0.5)) - o.size.w);
  float d = max(x - o.size.x, max(o.size.z - q.y, q.y - o.size.z - o.size.y));
  if (q.y > o.headY) d = max(d, length(vec2(x, q.y - o.headY)) - o.wall.y);
  return smoothstep(soft, -soft, d);
}

/** Light on a surface behind the wall face. p is (x from the bay centre, y above the floor, depth); n is in wall axes. */
vec3 facadeLight(vec3 p, vec3 n, float sky, vec3 across, vec3 outward, float sunShade, FacadeOpening o) {
  vec3 light = vec3(0.0);
  #if NUM_HEMI_LIGHTS > 0
    light += mix(hemisphereLights[0].groundColor, hemisphereLights[0].skyColor, 0.5 + 0.5 * n.y) * sky;
  #endif
  #if NUM_DIR_LIGHTS > 0
    for (int i = 0; i < NUM_DIR_LIGHTS; i ++) {
      vec3 dir = (vec4(directionalLights[i].direction, 0.0) * viewMatrix).xyz;
      vec3 l = vec3(dot(dir, across), dir.y, dot(dir, outward));
      float facing = dot(n, l);
      if (l.z < 0.03 || facing <= 0.0) continue;
      if (i > 0) {
        // Fill light stands for bounced daylight: it spreads evenly instead of casting patches.
        light += directionalLights[i].color * facing * 0.3 * sky;
        continue;
      }
      // The jambs and the pilasters beside them keep out light that runs along the wall.
      float entry = 1.0 - abs(l.x) / l.z * (o.wall.z + 0.3) / (2.0 * o.size.x);
      if (entry <= 0.0) continue;
      float open = facadeHole(p.xy + l.xy / l.z * p.z, o, 0.03 + p.z * 0.03);
      light += directionalLights[i].color * facing * open * min(1.0, entry * 1.5) * sunShade;
    }
  #endif
  return light * RECIPROCAL_PI;
}

/** What a flat pane mirrors: the sky above an uneven tree line, the dark ground below it. */
vec3 facadeMirror(vec3 dir) {
  vec3 sky = vec3(0.0);
  vec3 ground = vec3(0.0);
  #if NUM_HEMI_LIGHTS > 0
    sky = hemisphereLights[0].skyColor * RECIPROCAL_PI;
    ground = hemisphereLights[0].groundColor * RECIPROCAL_PI;
  #endif
  float around = atan(dir.z, dir.x);
  float trees = 0.03 + 0.12 * facadeNoise(vec2(around * 8.0, 3.0)) + 0.05 * facadeNoise(vec2(around * 34.0, 9.0));
  vec3 above = sky * mix(1.3, 0.75, smoothstep(0.0, 0.7, dir.y));
  return mix(ground * 0.25, above, smoothstep(trees - 0.025, trees + 0.025, dir.y));
}

/** What is seen through an opening at \`local\` (from its centre and the floor) along the view line. */
vec3 facadeBehind(vec2 local, float side, vec2 cell, vec3 paint, float sunShade, vec2 foot, FacadeOpening o) {
  vec3 outward = normalize(vFacadeNormal);
  vec3 across = normalize(vec3(outward.z, 0.0, -outward.x));
  vec3 ray = normalize(vFacadePosition - cameraPosition);
  vec2 slope = vec2(dot(ray, across), ray.y) / max(-dot(ray, outward), 0.05);
  float shift = side * o.size.w;

  // Depth at which the view line meets a jamb, the ledge or the head of the opening.
  float leave = 1000.0;
  vec3 n = vec3(0.0, 0.0, 1.0);
  if (abs(slope.x) > 0.0001) {
    leave = (sign(slope.x) * o.size.x - local.x) / slope.x;
    n = vec3(-sign(slope.x), 0.0, 0.0);
  }
  if (slope.y < -0.0001) {
    float z = (o.size.z - local.y) / slope.y;
    if (z < leave) { leave = z; n = vec3(0.0, 1.0, 0.0); }
  }
  if (o.wall.y > 50.0) {
    float z = (o.size.z + o.size.y - local.y) / max(slope.y, 0.0001);
    if (slope.y > 0.0001 && z < leave) { leave = z; n = vec3(0.0, -1.0, 0.0); }
  } else {
    vec2 c = vec2(local.x, local.y - o.headY);
    float qa = max(dot(slope, slope), 0.000001);
    float qb = dot(c, slope);
    float disc = qb * qb - qa * (dot(c, c) - o.wall.y * o.wall.y);
    if (disc > 0.0) {
      float z = (sqrt(disc) - qb) / qa;
      vec2 hit = c + slope * z;
      if (z > 0.0 && z < leave && hit.y > 0.0) { leave = z; n = vec3(-hit / o.wall.y, 0.0); }
    }
  }

  float lit = facadeHash(cell + 17.3) < facadeLamp.a ? 1.0 : 0.0;
  vec3 lamp = facadeLamp.rgb * lit;
  if (leave < o.wall.z) {
    vec3 p = vec3(local + slope * leave, leave);
    p.x += shift;
    vec3 albedo = n.y > 0.5 ? o.trim.rgb : paint;
    float sky = mix(0.85, 0.45, leave / o.wall.z) * (n.y < -0.5 ? 0.7 : 1.0);
    return albedo * facadeLight(p, n, sky, across, outward, sunShade, o) + albedo * lamp * 0.35 * leave / o.wall.z;
  }

  if (o.wall.w > 0.5 && o.wall.w < 1.5) {
    // A window: frame, one mullion and tinted glass that mirrors the sky or the ground.
    vec2 h = local + slope * o.wall.z;
    float edge = min(o.size.x - abs(h.x), min(h.y - o.size.z, o.size.z + o.size.y - h.y));
    float bar = min(min(edge, abs(h.x) + 0.02), abs(h.y - o.size.z - o.size.y * 0.7) + 0.03);
    float wood = 1.0 - smoothstep(0.055 - foot.x, 0.055 + foot.x, bar);
    vec3 light = facadeLight(vec3(h.x + shift, h.y, o.wall.z), vec3(0.0, 0.0, 1.0), 0.8, across, outward, sunShade, o);
    float tilt = facadeHash(cell) * 0.12;
    vec3 mirror = vec3(0.0);
    #if NUM_HEMI_LIGHTS > 0
      mirror = mix(hemisphereLights[0].groundColor * 0.35, hemisphereLights[0].skyColor, smoothstep(-0.12, 0.3, ray.y + tilt)) * RECIPROCAL_PI;
    #endif
    float glance = pow(1.0 - clamp(-dot(ray, outward), 0.0, 1.0), 4.0);
    vec3 pane = o.inner.rgb * light + mirror * (0.22 + 0.6 * glance) + lamp * (0.75 + 0.25 * facadeHash(cell + 3.1));
    return mix(pane, o.trim.rgb * light, wood);
  }

  if (o.wall.w > 2.5) {
    // Tinted mirror glass. Every pane hangs at its own slight angle, which breaks up the image.
    vec2 h = local + slope * o.wall.z;
    vec2 pane = cell;
    float line = 0.0;
    if (o.size.y > ${(PANE_M * 2).toFixed(2)}) {
      float wide = o.size.x > 0.6 ? o.size.x : 1000.0;
      pane = vec2(cell.x * 7.0 + floor(h.x / wide), floor(h.y / ${PANE_M.toFixed(2)}));
      line = max(facadeShare(h.x + 0.5 * wide, wide, 0.0, 0.03, foot.x), facadeShare(h.y, ${PANE_M.toFixed(2)}, 0.0, 0.03, foot.y));
    }
    float near = 1.0 - smoothstep(0.2, 0.7, foot.x);
    float pick = facadeHash(pane) - 0.5;
    vec3 face = normalize(outward + near * 0.025 * (across * (facadeHash(pane + 5.0) - 0.5) + vec3(0.0, pick, 0.0)));
    vec3 light = facadeLight(vec3(h.x + shift, h.y, o.wall.z), vec3(0.0, 0.0, 1.0), 0.6, across, outward, sunShade, o);
    vec3 mirror = facadeMirror(reflect(ray, face));
    float glance = pow(1.0 - clamp(-dot(ray, outward), 0.0, 1.0), 4.0);
    vec3 glass = o.inner.rgb * (mirror * 2.4 + light * 0.3) * (1.0 + near * 0.35 * pick) + mirror * (0.03 + 0.5 * glance);
    // Rooms light up a few panes at a time.
    float room = facadeHash(floor(pane / vec2(4.0, 4.0)) + 23.1) < facadeLamp.a ? 1.0 : 0.0;
    glass += facadeLamp.rgb * room * (0.45 + 0.3 * pick) * mix(vec3(1.0), o.inner.rgb * 2.0, 0.35);
    return mix(glass, o.trim.rgb * light, line);
  }

  // Follow the view line across the passage to its floor, ceiling or back wall.
  float reach = o.wall.z + o.inner.w;
  float ceiling = min(o.wall.x, 4.1) - 0.4;
  n = vec3(0.0, 0.0, 1.0);
  if (slope.y < 0.0 && -local.y / slope.y < reach) { reach = -local.y / slope.y; n = vec3(0.0, 1.0, 0.0); }
  if (slope.y > 0.0 && (ceiling - local.y) / slope.y < reach) { reach = (ceiling - local.y) / slope.y; n = vec3(0.0, -1.0, 0.0); }
  vec3 h = vec3(local + slope * reach, reach);
  h.x += shift;
  vec3 albedo = o.inner.rgb;
  float sky = n.z > 0.5 ? mix(0.42, 0.78, smoothstep(0.0, 2.6, h.y)) : n.y > 0.5 ? 0.42 : 0.5;
  if (o.wall.w > 1.5) {
    sky *= 0.55;
  } else if (n.z > 0.5) {
    // The back wall has the colour of the front. Rooms open off it, their doors chosen per bay.
    albedo = mix(albedo, paint, 0.65);
    float run = h.x + cell.x * o.period;
    float room = floor(run / o.period + 0.5);
    float pick = facadeHash(vec2(room, cell.y + 7.0));
    float x = abs(run - (room + (pick - 0.5) * 0.5) * o.period);
    vec2 blur = foot + 0.015;
    float door = (1.0 - smoothstep(-blur.x, blur.x, x - 0.58)) * (1.0 - smoothstep(-blur.y, blur.y, h.y - 2.35)) * step(pick, 0.6);
    float window = (1.0 - smoothstep(-blur.x, blur.x, x - 0.7)) * smoothstep(-blur.y, blur.y, h.y - 1.0) * (1.0 - smoothstep(-blur.y, blur.y, h.y - 2.3)) * step(0.6, pick) * step(pick, 0.86);
    albedo = mix(albedo, vec3(0.2, 0.125, 0.09), door);
    albedo = mix(albedo, vec3(0.17, 0.175, 0.17), window * 0.85);
  }
  vec3 light = facadeLight(h, n, sky, across, outward, sunShade, o);
  float glow = n.z > 0.5 ? 0.8 + 0.2 * smoothstep(0.0, 3.0, h.y) : n.y > 0.5 ? 0.6 : 1.0;
  return albedo * light + (albedo * 0.7 + 0.3) * lamp * glow;
}`

/** Wall finish and the parts of an opening that sit on the wall face. */
const COLOR_FRAGMENT = `
#include <color_fragment>
vec2 facadeFoot = max(fwidth(vFacade.xy), vec2(0.0002));
int facadeName = int(vFacade.w);
float facadeWear = fract(vFacade.w) - 0.05;
float facadeCover = 0.0;
float facadeSide = 1.0;
vec2 facadeCell = vec2(0.0);
vec2 facadeLocal = vec2(0.0);
FacadeOpening facadeOpening;
vec3 facadePaint = diffuseColor.rgb;
if (vFacadeNormal.y > 0.5) {
  // Weathered concrete roof: broad stains and fine grain.
  float stain = facadeNoise(vFacadePosition.xz * 0.14) * 0.55 + facadeNoise(vFacadePosition.xz * 0.9) * 0.45;
  diffuseColor.rgb *= 1.0 + (stain - 0.5) * (0.1 + facadeWear * 1.7);
} else if (abs(vFacadeNormal.y) < 0.5) {
  float along = dot(vFacadePosition.xz, vec2(vFacadeNormal.z, -vFacadeNormal.x));
  float blot = facadeNoise(vec2(along * 0.21, vFacadePosition.y * 0.17)) * 0.6 + facadeNoise(vec2(along * 0.9, vFacadePosition.y * 0.5)) * 0.4;
  float streak = facadeNoise(vec2(along * 2.1, vFacadePosition.y * 0.08));
  diffuseColor.rgb *= 1.0 + (blot - 0.5) * (0.08 + facadeWear * 0.5);
  diffuseColor.rgb *= 1.0 - facadeWear * 0.7 * smoothstep(0.45, 0.9, streak * 0.75 + blot * 0.35);
  diffuseColor.rgb *= mix(0.84, 1.0, smoothstep(0.0, 0.8, vFacadePosition.y));
}
if (facadeName > 0) {
  int slot = (facadeName - 1) * ${OPENING_SLOTS};
  facadeOpening.size = facadeTable[slot];
  facadeOpening.wall = facadeTable[slot + 1];
  facadeOpening.inner = facadeTable[slot + 2];
  facadeOpening.trim = facadeTable[slot + 3];
  facadeOpening.period = vFacade.z;
  vec4 size = facadeOpening.size;
  float level = facadeOpening.wall.x;
  float radius = facadeOpening.wall.y;
  float shade = facadeTable[slot + 4].x;
  facadeOpening.headY = size.z + size.y - radius;
  facadeCell = floor(vFacade.xy / vec2(vFacade.z, level) + vec2(0.5, 0.0));
  vec2 inBay = vFacade.xy - facadeCell * vec2(vFacade.z, level);
  facadeSide = size.w > 0.0 && inBay.x < 0.0 ? -1.0 : 1.0;
  facadeLocal = vec2(inBay.x - facadeSide * size.w, inBay.y);
  facadeCover =
    facadeShare(vFacade.x, vFacade.z, size.w, size.x, facadeFoot.x) *
    facadeShare(vFacade.y - size.z - 0.5 * size.y, level, 0.0, 0.5 * size.y, facadeFoot.y);
  if (radius < 50.0 && facadeLocal.y > facadeOpening.headY) {
    vec2 head = vec2(facadeLocal.x, facadeLocal.y - facadeOpening.headY);
    float reach = length(head);
    float width = max(dot(abs(head), facadeFoot) / max(reach, 0.001), 0.0002);
    float curve = clamp(0.5 - (reach - radius) / width, 0.0, 1.0);
    facadeCover *= mix(curve, 1.0, smoothstep(0.5, 1.4, facadeFoot.x / size.x));
  }
  float ledge = facadeOpening.trim.w;
  if (ledge > 0.0) {
    float row = facadeShare(vFacade.x, vFacade.z, size.w, size.x + 0.1, facadeFoot.x);
    float shadow = facadeShare(vFacade.y - size.z + ledge + 0.08, level, 0.0, 0.08, facadeFoot.y);
    float face = facadeShare(vFacade.y - size.z + 0.5 * ledge, level, 0.0, 0.5 * ledge, facadeFoot.y);
    diffuseColor.rgb *= 1.0 - 0.3 * row * shadow;
    diffuseColor.rgb = mix(diffuseColor.rgb, facadeOpening.trim.rgb, row * face);
  }
  float panel = facadeTable[slot + 4].y;
  if (panel > 0.0) {
    float line = facadeShare(vFacadePosition.y, panel, 0.0, 0.014, max(fwidth(vFacadePosition.y), 0.0002));
    diffuseColor.rgb *= 1.0 - 0.5 * line;
  }
  if (shade > 0.0) {
    float row = facadeShare(vFacade.x, vFacade.z, size.w, size.x + shade, facadeFoot.x);
    float top = size.z + size.y + 0.12;
    float shadow = facadeShare(vFacade.y - top + 0.22, level, 0.0, 0.22, facadeFoot.y);
    float face = facadeShare(vFacade.y - top - 0.05, level, 0.0, 0.05, facadeFoot.y);
    diffuseColor.rgb *= 1.0 - 0.35 * row * shadow;
    diffuseColor.rgb = mix(diffuseColor.rgb, facadeOpening.trim.rgb, row * face);
  }
}`

const OUTPUT_FRAGMENT = `
if (facadeCover > 0.002) {
  float sunShade = 1.0;
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
    if (receiveShadow) {
      DirectionalLightShadow sun = directionalLightShadows[ 0 ];
      sunShade = getShadow( directionalShadowMap[ 0 ], sun.shadowMapSize, sun.shadowIntensity, sun.shadowBias, sun.shadowRadius, vDirectionalShadowCoord[ 0 ] );
    }
  #endif
  float far = facadeOpening.wall.w > 2.5 ? 0.0 : smoothstep(0.7, 2.2, max(facadeFoot.x / facadeOpening.size.x, 2.0 * facadeFoot.y / facadeOpening.size.y));
  vec3 behind = vec3(0.0);
  if (far < 1.0) behind = facadeBehind(facadeLocal, facadeSide, facadeCell, facadePaint, sunShade, facadeFoot, facadeOpening);
  if (far > 0.0) {
    vec3 n = normalize(vFacadeNormal);
    vec3 flatLight = facadeLight(vec3(0.0, -100.0, 1.0), vec3(0.0, 0.0, 1.0), 0.36, vec3(n.z, 0.0, -n.x), n, 0.0, facadeOpening);
    behind = mix(behind, facadeOpening.inner.rgb * flatLight + facadeLamp.rgb * facadeLamp.a, far);
  }
  outgoingLight = mix(outgoingLight, behind + totalEmissiveRadiance, facadeCover);
}
#include <opaque_fragment>`

export interface FacadeMaterials {
  wall: THREE.MeshStandardMaterial
  selected: THREE.MeshStandardMaterial
  setLighting: (lighting: Lighting) => void
}

export function facadeMaterials(highlight: string): FacadeMaterials {
  const uniforms = { facadeTable: { value: TABLE }, facadeLamp: { value: LAMPS.day.clone() } }
  const make = () => {
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 })
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms)
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>${VERTEX_PARS}`)
        .replace('#include <project_vertex>', `#include <project_vertex>${VERTEX_MAIN}`)
      shader.fragmentShader = shader.fragmentShader
        // After the light declarations, which the recess lighting reads.
        .replace('#include <shadowmap_pars_fragment>', `#include <shadowmap_pars_fragment>${FRAGMENT_PARS}`)
        .replace('#include <color_fragment>', COLOR_FRAGMENT)
        .replace('#include <opaque_fragment>', OUTPUT_FRAGMENT)
    }
    material.customProgramCacheKey = () => 'facade'
    return material
  }
  const wall = make()
  const selected = make()
  selected.emissive.set(highlight)
  // Pale walls need less than the generic buildings to stand out.
  selected.emissiveIntensity = 0.17
  return { wall, selected, setLighting: (lighting) => uniforms.facadeLamp.value.copy(LAMPS[lighting]) }
}
