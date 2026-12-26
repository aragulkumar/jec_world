/**
 * Everything level that people walk and drive on: open ground, lawns, artificial grass, roads and
 * paving. What a place is made of comes from the same table as the walls (materials/kinds.ts). All
 * patterns are laid out in metres of the world, so neighbouring pieces meet without a seam and
 * nothing swims when the viewer moves.
 *
 * Asked to, the same materials picture themselves from above instead: their colour, and how tall
 * grass grows on them (ground/overhead.ts).
 */
import * as THREE from 'three'
import { KIND_COUNT, KIND_STEPS, kindCode, kindIndex, type KindName } from '../materials/kinds'
import { patchMaterial } from '../materials/patch'
import { SURFACE } from '../materials/surfaceMaps'
import { surfaceUniforms } from '../materials/surfaceShader'

/** Height of grass that the picture from above can tell at most. */
export const GRASS_TOP_M = 0.5

export const groundUniforms = {
  ...surfaceUniforms,
  /** 1 while the picture from above is taken */
  fromAbove: { value: 0 },
}

const is = (name: KindName) => `groundKind == ${kindIndex(name)}`

const PARS = /* glsl */ `
uniform vec4 surfaceKinds[${KIND_COUNT * 2}];
uniform float fromAbove;`

/**
 * Leaves behind in main(): groundSlope (bends the normal), groundRough, groundGrass (share under
 * grass) and groundTall (its height in metres).
 */
const COLOR = /* glsl */ `
#ifdef USE_COLOR_ALPHA
  float groundCode = vColor.a * ${KIND_STEPS}.0;
  diffuseColor.a = 1.0;
#else
  float groundCode = GROUND_PLAIN;
#endif
int groundKind = int(groundCode);
float groundWear = clamp((groundCode - float(groundKind) - 0.01) / 0.98, 0.0, 1.0);
vec4 groundFine = surfaceKinds[groundKind * 2];
vec4 groundTable = surfaceKinds[groundKind * 2 + 1];
vec2 groundAt = vPlace.xz;
vec4 groundWide = macroAt(groundAt / 47.0 + 0.13);
vec4 groundMid = macroAt(groundAt / 8.3 + 0.37);
vec2 groundSlope = vec2(0.0);
float groundRough = groundTable.x;
float groundGrass = 0.0;
float groundTall = 0.0;

if (${is('land')} || ${is('lawn')}) {
  vec3 told = diffuseColor.rgb;
  float green = clamp((told.g - told.r) * 14.0 + 0.5, 0.0, 1.0);
  Detail blades = detailAt(groundAt, ${SURFACE.turf.toFixed(1)}, 1.3);
  Detail earth = detailAt(groundAt + 3.1, groundFine.x, groundFine.y);
  // Grass thrives in patches and thins out towards bare ground; its blades stand above the soil.
  float thrive = green * 1.15 - 0.55 + (groundMid.x - 0.5) * 1.7 + (groundWide.y - 0.5) * 1.1 + (${is('lawn')} ? 0.8 : 0.0);
  groundGrass = smoothstep(-0.3, 0.32, thrive + (blades.tone - 1.0) * 0.6);
  float fresh = smoothstep(0.2, 0.85, green * 0.75 + (groundMid.y - 0.5) * 1.3 + (groundWide.x - 0.5) * 0.8);
  vec3 soil = mix(vec3(0.265, 0.2, 0.132), told, 0.35) * (0.78 + 0.44 * groundWide.w) * mix(1.0, earth.tone, groundFine.w);
  vec3 grass = mix(mix(vec3(0.21, 0.185, 0.08), vec3(0.1, 0.135, 0.04), fresh), told, 0.3) * mix(1.0, blades.tone, 0.9);
  diffuseColor.rgb = mix(soil, grass, groundGrass);
  groundSlope = mix(earth.slope, blades.slope, groundGrass) * groundFine.z;
  // Taller where it is left alone, short where it is thin.
  groundTall = groundTable.w * groundGrass * groundGrass * mix(0.3, 1.0, smoothstep(0.35, 0.7, groundMid.y * 0.6 + groundWide.w * 0.4));
} else if (${is('turf')}) {
  Detail pile = detailAt(groundAt, groundFine.x, groundFine.y);
  groundGrass = 1.0;
  groundTall = groundTable.w;
  groundSlope = pile.slope * groundFine.z;
  vec3 tint = vec3(1.0) + (groundMid.x - 0.5) * vec3(0.26, 0.2, 0.14) + (groundWide.x - 0.5) * vec3(0.3, 0.2, 0.22);
  diffuseColor.rgb *= tint * mix(1.0, pile.tone, groundFine.w);
  // Trodden places lie flat and look paler.
  float trodden = smoothstep(0.56, 0.78, groundMid.y * 0.6 + groundWide.y * 0.4) * groundWear;
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.3 + 0.012, trodden * 0.7);
  groundTall *= 1.0 - 0.6 * trodden;
} else {
  Detail fine = detailAt(groundAt, groundFine.x, groundFine.y);
  diffuseColor.rgb *= mix(1.0, fine.tone, groundFine.w) * (1.0 + (groundMid.x - 0.5) * 0.22 + (groundWide.x - 0.5) * 0.18);
  groundSlope = fine.slope * groundFine.z;
  groundRough += (fine.rough - 1.0) * 0.3;
}

if (fromAbove > 0.5) {
  gl_FragColor = vec4(sqrt(clamp(diffuseColor.rgb, 0.0, 1.0)), groundTall / ${GRASS_TOP_M.toFixed(2)});
  return;
}`

const LIGHT = /* glsl */ `
if (groundGrass > 0.0) {
  vec3 eye = normalize(cameraPosition - vPlace);
  float toward = dot(normalize(eye.xz + 0.0001), normalize(sunWay.xz + 0.0001)) * (1.0 - abs(eye.y));
  // With the sun behind the viewer no shade shows between the blades. Against the light it does, and their tips glow.
  reflectedLight.directDiffuse *= 1.0 + 0.3 * groundGrass * toward;
  reflectedLight.directDiffuse += directLight.color * RECIPROCAL_PI * diffuseColor.rgb * vec3(1.3, 1.2, 0.4) * (groundGrass * max(-toward, 0.0) * 0.3);
  reflectedLight.directSpecular *= 1.0 - 0.85 * groundGrass;
  reflectedLight.indirectSpecular *= 1.0 - 0.7 * groundGrass;
}`

interface GroundOptions {
  /** what it is made of, for a geometry that does not carry it in its colours */
  kind?: KindName
  wear?: number
}

export function groundMaterial(parameters: THREE.MeshStandardMaterialParameters, { kind = 'land', wear = 0 }: GroundOptions = {}) {
  const material = new THREE.MeshStandardMaterial(parameters)
  material.defines = { ...material.defines, GROUND_PLAIN: (kindCode(kind, wear) * KIND_STEPS).toFixed(4) }
  material.userData.ground = true
  return patchMaterial(material, {
    key: 'ground',
    uniforms: groundUniforms,
    fragmentPars: PARS,
    color: COLOR,
    rough: 'roughnessFactor = clamp(groundRough, 0.1, 1.0);',
    normal: 'normal = normalize((viewMatrix * vec4(normalize(vec3(-groundSlope.x, 1.0, -groundSlope.y)), 0.0)).xyz);',
    light: LIGHT,
  })
}
