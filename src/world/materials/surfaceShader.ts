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
#ifdef USE_PANEL
  attribute vec4 panel;
  varying vec4 vPanel;
#endif
varying vec3 vFacing;`

export const SURFACE_VERTEX_MAIN = /* glsl */ `
#ifdef USE_PANEL
  vPanel = panel;
#endif
vFacing = objectNormal;
#ifdef USE_INSTANCING
  vFacing = mat3(instanceMatrix) * (vFacing / vec3(dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz), dot(instanceMatrix[1].xyz, instanceMatrix[1].xyz), dot(instanceMatrix[2].xyz, instanceMatrix[2].xyz)));
#endif
vFacing = mat3(modelMatrix) * vFacing;`

export const SURFACE_PARS = /* glsl */ `
#ifdef USE_PANEL
  /** distance to the bottom, right, top and left edge: positive to a free edge, negative to an inner corner */
  varying vec4 vPanel;
#endif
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
#ifdef USE_COLOR_ALPHA
  float wallCode = vColor.a * ${KIND_STEPS}.0;
  diffuseColor.a = 1.0;
#else
  float wallCode = SURFACE_PLAIN;
#endif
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
vec4 wallBroad = macroAt(wallAt / 27.0 + wallOut.xz * 1.7);
vec4 wallClose = macroAt(wallAt / 6.1 + 0.37);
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
  float under = 1000.0;
  #ifdef USE_PANEL
    if (vPanel.z < 0.0) under = -vPanel.z;
  #endif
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

#ifdef USE_PANEL
{
  // Free edges are rounded, never knife-sharp; in inner corners less of the sky is seen.
  vec4 dx = dFdx(vPanel);
  vec4 dy = dFdy(vPanel);
  vec4 pixel = abs(dx) + abs(dy);
  float radius = clamp(0.3 * min(vPanel.x + vPanel.z > 0.0 ? vPanel.x + vPanel.z : 1.0, vPanel.y + vPanel.w > 0.0 ? vPanel.y + vPanel.w : 1.0), 0.006, 0.03);
  if (vPanel.x > 0.0 && vPanel.x < radius) wallSlope += growth(wallAt, vPanel.x) * edgeRound(vPanel.x, radius, pixel.x);
  if (vPanel.y > 0.0 && vPanel.y < radius) wallSlope += growth(wallAt, vPanel.y) * edgeRound(vPanel.y, radius, pixel.y);
  if (vPanel.z > 0.0 && vPanel.z < radius) wallSlope += growth(wallAt, vPanel.z) * edgeRound(vPanel.z, radius, pixel.z);
  if (vPanel.w > 0.0 && vPanel.w < radius) wallSlope += growth(wallAt, vPanel.w) * edgeRound(vPanel.w, radius, pixel.w);
  vec4 near = vec4(lessThan(vPanel, vec4(0.0))) * exp(min(vPanel, 0.0) / 0.2);
  wallSky *= 1.0 - 0.4 * max(max(near.x, near.y), max(near.z, near.w)) - 0.12 * min(1.0, dot(near, vec4(0.5)));
  // Edges lose their paint first.
  float free = min(min(vPanel.x > 0.0 ? vPanel.x : 9.0, vPanel.y > 0.0 ? vPanel.y : 9.0), min(vPanel.z > 0.0 ? vPanel.z : 9.0, vPanel.w > 0.0 ? vPanel.w : 9.0));
  float chipped = smoothstep(0.035, 0.0, free) * smoothstep(0.62, 0.8, wallClose.x) * (0.25 + wallWear) * wallTable.z;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.39, 0.35), clamp(chipped, 0.0, 0.7));
}
#endif`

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

interface SurfaceOptions {
  /** the geometry carries the distances to its edges, as Solid and Mesher write them */
  panel?: boolean
  /** kind and wear for a geometry without them in its colours, from kindCode() */
  plain?: number
  /** shines in the colour of its paint when the lamps are on, as signs and lamps do */
  glows?: boolean
}

/** Gives a standard material the grain, wear and edges of what it is made of. */
export function surfaceMaterial(parameters: THREE.MeshStandardMaterialParameters, { panel = false, plain = 0, glows = false }: SurfaceOptions = {}) {
  const material = new THREE.MeshStandardMaterial(parameters)
  material.defines = { ...material.defines, ...(panel && { USE_PANEL: '' }), SURFACE_PLAIN: (plain * KIND_STEPS).toFixed(4) }
  return patchMaterial(material, {
    key: `surface-${panel}-${glows}`,
    uniforms: surfaceUniforms,
    vertexPars: SURFACE_VERTEX_PARS,
    vertexMain: SURFACE_VERTEX_MAIN,
    fragmentPars: SURFACE_PARS,
    color: `${SURFACE_AXES}${SURFACE_COLOR}${SURFACE_LIMIT}${glows ? '\ntotalEmissiveRadiance *= wallPaint * lampLevel;' : ''}`,
    rough: SURFACE_ROUGH,
    metal: SURFACE_METAL,
    normal: SURFACE_NORMAL,
    light: SURFACE_LIGHT,
  })
}
