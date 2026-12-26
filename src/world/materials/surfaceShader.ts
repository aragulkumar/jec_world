/**
 * Shader code shared by everything that is built: which material a face is, its grain, how weather
 * and use have marked it, and the rounding of its edges. The building walls add their openings on top
 * (buildings/facadeShader.ts).
 *
 * Locals it leaves behind in main(): wallOut, wallAcross and wallAlong (axes of the face), wallAt
 * (metres along them), wallKind, wallWear, wallTable (roughness, metalness, ageing), wallFoot (pixel
 * size on the face), wallSlope (bends the normal), wallSky and wallSun (share of the open sky and of
 * the sun that reaches the surface), wallGloss (lowers the roughness), wallBroad and wallClose (noise).
 */
import * as THREE from 'three'
import { motionClock } from '../wind'
import { KIND_COUNT, KIND_STEPS, kindIndex, kindTable } from './kinds'
import { patchMaterial } from './patch'

export const surfaceUniforms = { surfaceKinds: { value: kindTable() }, uTime: motionClock }

export const SURFACE_VERTEX_PARS = /* glsl */ `
attribute vec4 panel;
varying vec4 vPanel;
varying float vInner;
varying vec3 vFacing;`

export const SURFACE_VERTEX_MAIN = /* glsl */ `
vPanel = panel;
vInner = dot(vec4(lessThan(panel, vec4(-0.001))), vec4(1.0, 2.0, 4.0, 8.0));
vFacing = objectNormal;
#ifdef USE_INSTANCING
  vFacing = mat3(instanceMatrix) * (vFacing / vec3(dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz), dot(instanceMatrix[1].xyz, instanceMatrix[1].xyz), dot(instanceMatrix[2].xyz, instanceMatrix[2].xyz)));
#endif
vFacing = mat3(modelMatrix) * vFacing;`

/** Shadows first, see materials/patch.ts. */
export const SURFACE_SUN = { facing: 'vFacing', edges: 'any(lessThan(abs(vPanel), vec4(0.031)))' }

export const SURFACE_PARS = /* glsl */ `
/** distance to the bottom, right, top and left edge: positive to a free edge, negative to an inner corner */
varying vec4 vPanel;
/** 1, 2, 4 and 8 for those that are inner corners. A pixel that a face covers only in part may lie just outside of it, where the sign is wrong. */
varying float vInner;
varying vec3 vFacing;
uniform vec4 surfaceKinds[${KIND_COUNT * 2}];
uniform float uTime;

/** Slope at a rounded edge: strongest at the edge, gone one radius away or where it is finer than a pixel. */
float edgeRound(float d, float radius, float pixel) {
  float t = clamp(1.0 - abs(d) / radius, 0.0, 1.0);
  return t * t * smoothstep(0.25, 1.6, radius / max(pixel, 0.0001));
}`

/** Axes of the face. Round and slanted parts are drawn on whichever upright plane faces them best. */
export const SURFACE_AXES = /* glsl */ `
vec3 wallOut = normalize(vFacing);
bool wallUpright = abs(wallOut.y) < 0.7;
bool wallSide = abs(wallOut.x) > abs(wallOut.z);
vec3 wallAcross = wallUpright && wallSide ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0);
vec3 wallAlong = wallUpright ? vec3(0.0, 1.0, 0.0) : vec3(0.0, 0.0, -1.0);
vec2 wallAt = wallUpright ? vec2(wallSide ? vPlace.z : vPlace.x, vPlace.y) : vec2(vPlace.x, -vPlace.z);`

export const SURFACE_COLOR = /* glsl */ `
float wallCode = vColor.a * ${KIND_STEPS}.0;
diffuseColor.a = 1.0;
float wallKind = floor(wallCode);
float wallWear = clamp((wallCode - wallKind - 0.01) / 0.98, 0.0, 1.0);
vec4 wallTable = surfaceKinds[int(wallKind) * 2 + 1];
/** rise of the surface along its two axes, which bends the normal */
vec2 wallSlope = vec2(0.0);
/** share of the open sky, and of the sun, that reaches the surface */
float wallSky = 1.0;
float wallSun = 1.0;
float wallGloss = 0.0;
vec2 wallFoot = max(fwidth(wallAt), vec2(0.0002));
bvec4 wallInner = notEqual(ivec4(int(vInner + 0.5)) & ivec4(1, 2, 4, 8), ivec4(0));
/** metres to the free edges, and to the nearest of them */
vec4 wallRims = mix(abs(vPanel), vec4(9.0), wallInner);
float wallFree = min(min(wallRims.x, wallRims.y), min(wallRims.z, wallRims.w));

{
  // Free edges are rounded, never knife-sharp; in inner corners less of the sky is seen. This comes
  // first, while few other values take up registers.
  float radius = clamp(0.3 * min(vPanel.x + vPanel.z > 0.0 ? vPanel.x + vPanel.z : 1.0, vPanel.y + vPanel.w > 0.0 ? vPanel.y + vPanel.w : 1.0), 0.006, 0.03);
  vec4 dx = dFdx(vPanel);
  vec4 dy = dFdy(vPanel);
  vec2 px = dFdx(wallAt);
  vec2 py = dFdy(wallAt);
  if (wallFree < radius) {
    vec4 pixel = abs(dx) + abs(dy);
    if (wallRims.x < radius) wallSlope += growth(px, py, dx.x, dy.x) * edgeRound(wallRims.x, radius, pixel.x);
    if (wallRims.y < radius) wallSlope += growth(px, py, dx.y, dy.y) * edgeRound(wallRims.y, radius, pixel.y);
    if (wallRims.z < radius) wallSlope += growth(px, py, dx.z, dy.z) * edgeRound(wallRims.z, radius, pixel.z);
    if (wallRims.w < radius) wallSlope += growth(px, py, dx.w, dy.w) * edgeRound(wallRims.w, radius, pixel.w);
  }
  vec4 near = vec4(wallInner) * exp(min(vPanel, 0.0) / 0.2);
  wallSky *= 1.0 - 0.4 * max(max(near.x, near.y), max(near.z, near.w)) - 0.12 * min(1.0, dot(near, vec4(0.5)));
}

{
  vec4 kind = surfaceKinds[int(wallKind) * 2];
  vec2 grainAt = wallAt;
  // Water runs down its channel, faster where that is steeper.
  if (int(wallKind) == ${kindIndex('water')}) grainAt -= vec2(wallOut.x, -wallOut.z) * (uTime * 8.0);
  Detail grain = detailAt(grainAt, kind.x, kind.y);
  wallSlope += grain.slope * kind.z;
  diffuseColor.rgb *= mix(1.0, grain.tone, kind.w);
  wallGloss += (1.0 - grain.rough) * 0.35;
}

/** colour of the face before stains */
vec3 wallPaint = diffuseColor.rgb;
// Roofs are seen whole from above, where a repeat every few metres would show.
vec4 wallBroad = macroAt(wallAt / (wallUpright ? 27.0 : 97.0) + wallOut.xz * 1.7);
vec4 wallClose = macroAt(wallAt / (wallUpright ? 6.1 : 23.0) + 0.37);
if (wallTable.z > 0.0 && !wallUpright && wallOut.y > 0.0) {
  // Level faces: broad blots where water stands, dust that dries paler.
  float pool = smoothstep(0.42, 0.78, wallBroad.x * 0.65 + wallClose.y * 0.35);
  float strength = (0.16 + wallWear * 1.1) * wallTable.z;
  diffuseColor.rgb *= 1.0 - strength * (0.62 * pool + 0.4 * (wallClose.x - 0.5));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.46, 0.42, 0.35) * (0.6 + 0.4 * wallBroad.y), 0.28 * strength * smoothstep(0.5, 0.8, wallBroad.y));
  wallGloss += pool * 0.05;
} else if (wallTable.z > 0.0 && wallUpright) {
  float strength = (0.35 + wallWear * 1.6) * wallTable.z;
  diffuseColor.rgb *= 1.0 + (wallBroad.x - 0.5) * 0.16 * strength + (wallClose.y - 0.5) * 0.1 * strength;
  // Rain washes dirt down from the coping. How far a drip runs differs from streak to streak.
  float under = wallInner.z ? -vPanel.z : 1000.0;
  vec4 run = macroAt(vec2(wallAt.x / 9.0, wallAt.y / 34.0) + wallOut.xz);
  float streak = smoothstep(0.5, 0.82, run.z);
  float drip = streak * exp(-under / (0.5 + 3.2 * run.y * run.y));
  drip = max(drip, 0.45 * exp(-under / 0.22) * smoothstep(0.3, 0.7, wallClose.x));
  // Where a wall is let go, streaks show all over it.
  drip = max(drip, streak * smoothstep(0.45, 0.75, wallBroad.x) * wallWear * 1.3);
  // Rain throws soil against the foot of the wall.
  float splash = exp(-max(vPlace.y, 0.0) / 0.32) * (0.35 + 0.65 * wallClose.x) * wallTable.z;
  diffuseColor.rgb *= mix(vec3(1.0), vec3(0.5, 0.485, 0.45), clamp(drip * strength * 0.62, 0.0, 0.85));
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.66, 0.57, 0.46), clamp(splash * 0.75, 0.0, 0.8));
  wallGloss -= drip * 0.1;
}

// Edges lose their paint first.
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.39, 0.35), clamp(smoothstep(0.035, 0.0, wallFree) * smoothstep(0.62, 0.8, wallClose.x) * (0.25 + wallWear) * wallTable.z, 0.0, 0.7));`

/** Metres from window to window, and from floor to floor. */
const BAY_M = [3.1, 3.2]

/**
 * Windows on the walls of buildings outside the campus, whose real ones are not known. From close by each
 * is a dark pane, some with a lamp behind it after dark; where they get finer than a pixel their mean remains.
 * Leaves behind `wallShine`, the light that comes out of them.
 */
const PLAIN_WINDOWS = /* glsl */ `
vec3 wallShine = vec3(0.0);
if (int(wallKind) == ${kindIndex('windows')} && wallUpright) {
  vec2 bay = vec2(wallAt.x, vPlace.y + 0.6) / vec2(${BAY_M.map((metres) => metres.toFixed(2)).join(', ')});
  vec2 cell = floor(bay);
  vec2 off = abs(bay - cell - vec2(0.5, 0.56)) * vec2(${BAY_M.map((metres) => metres.toFixed(2)).join(', ')});
  vec2 inside = clamp((vec2(0.72, 0.68) - off) / wallFoot + 0.5, 0.0, 1.0);
  float finer = smoothstep(0.3, 0.8, max(wallFoot.x / ${BAY_M[0].toFixed(2)}, wallFoot.y / ${BAY_M[1].toFixed(2)}));
  float pane = mix(inside.x * inside.y, 0.2, finer);
  float pick = hash21(cell + floor(wallOut.xz * 5.0) * 7.0 + 0.5);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.045, 0.05, 0.055) * (0.6 + 0.9 * pick), pane * 0.9);
  // A ledge above each keeps the rain off and throws a shade.
  diffuseColor.rgb *= 1.0 - 0.3 * (1.0 - finer) * inside.x * clamp((0.16 - abs(off.y - 0.76)) / wallFoot.y + 0.5, 0.0, 1.0) * step(0.56, bay.y - cell.y);
  wallGloss += 0.6 * pane;
  float lit = mix(step(pick, roomLamps.x * 0.8), roomLamps.x * 0.8, finer);
  wallShine = vec3(1.0, 0.8, 0.5) * (pane * lit * roomLamps.y * 0.75 * (0.6 + 0.8 * fract(pick * 31.0)));
}`

/** Paint and plaster never send back more than this, however white they look. */
export const SURFACE_LIMIT = /* glsl */ `
diffuseColor.rgb = clamp(diffuseColor.rgb, 0.0, 0.86);`

export const SURFACE_ROUGH = /* glsl */ `
roughnessFactor = clamp(wallTable.x - wallGloss, 0.12, 1.0);`

export const SURFACE_METAL = /* glsl */ `
metalnessFactor = wallTable.y;`

export const SURFACE_NORMAL = /* glsl */ `
normal = normalize((viewMatrix * vec4(normalize(wallOut - wallAcross * wallSlope.x - wallAlong * wallSlope.y), 0.0)).xyz);`

export const SURFACE_LIGHT = /* glsl */ `
reflectedLight.directDiffuse *= wallSun;
reflectedLight.directSpecular *= wallSun;
reflectedLight.indirectDiffuse *= wallSky;
reflectedLight.indirectSpecular *= wallSky;`

/**
 * A standard material with the grain, wear and edges of what each face is made of. Given an emissive
 * colour it shines in the colour of its paint when the lamps are on, as signs and lamps do. All of
 * them are one shader program, as long as they are drawn through `Instances`.
 */
export function surfaceMaterial(light: Pick<THREE.MeshStandardMaterialParameters, 'emissive' | 'emissiveIntensity'> = {}) {
  return patchMaterial(new THREE.MeshStandardMaterial({ ...light, vertexColors: true }), {
    key: 'surface',
    uniforms: surfaceUniforms,
    vertexPars: SURFACE_VERTEX_PARS,
    vertexMain: SURFACE_VERTEX_MAIN,
    fragmentPars: SURFACE_PARS,
    sun: SURFACE_SUN,
    color: `${SURFACE_AXES}${SURFACE_COLOR}${PLAIN_WINDOWS}${SURFACE_LIMIT}\ntotalEmissiveRadiance = totalEmissiveRadiance * wallPaint * lampLevel + wallShine;`,
    rough: SURFACE_ROUGH,
    metal: SURFACE_METAL,
    normal: SURFACE_NORMAL,
    light: SURFACE_LIGHT,
  })
}
