/**
 * The light in every material: sun with its shadows, the sky, light thrown back by ground and walls,
 * street lamps, what glossy things mirror, haze, and the film curve. It replaces three's own loop
 * over its lights, so that all of it agrees with the sky that is drawn.
 */
import { CLOUD_GLSL } from '../sky/cloudShader'
import { BEAM_GLSL } from './beams'
import { LAMP_GLSL } from './lamps'
import { RIM_LAYERS, SURROUND_M } from './state'

/** The sky in a direction and the haze in front of far things; all that a material without light of its own needs. */
export const SKY_PARS = /* glsl */ `
uniform vec3 sunWay;
uniform vec3 airLoss;
uniform sampler2D skyMap;

/** The clear sky in a direction above the horizon; \`blur\` picks a softer copy. */
vec3 skyAt(vec3 way, float blur) {
  float level = max(length(way.xz), 0.0001);
  float half_ = sqrt(clamp(0.5 - 0.5 * dot(way.xz, sunWay.xz) / (level * max(length(sunWay.xz), 0.0001)), 0.0, 1.0));
  return textureLod(skyMap, vec2(half_ * 0.984375 + 0.0078125, sqrt(clamp(way.y, 0.0, 1.0)) * 0.96875 + 0.015625), blur).rgb;
}

/** Colour of something \`at\` a place after the haze in front of it. */
vec3 hazed(vec3 color, vec3 at) {
  vec3 ray = at - cameraPosition;
  float far = length(ray);
  // The haze lies low, so less of it is in the way from high up.
  vec3 clear = exp(-airLoss * far * exp(-max(cameraPosition.y, 0.0) / 1200.0));
  // Looking down there is less lit air behind each bit of haze.
  float down = 1.0 - 0.45 * smoothstep(0.05, 0.7, -ray.y / max(far, 0.0001));
  return color * clear + skyAt(vec3(ray.x, 0.004 * far, ray.z) / max(far, 0.0001), 1.5) * down * (1.0 - clear);
}`

export const LIGHT_PARS = /* glsl */ `
uniform vec3 sunLight;
uniform vec3 skyLight[9];
uniform vec3 groundLight;
uniform sampler2DShadow shadeNear;
uniform sampler2DShadow shadeFar;
uniform mat4 shadeAt[3];
uniform vec2 shadeSize[3];
uniform sampler3D rimMap;
uniform sampler2D floorMap;
uniform vec3 wallLight[4];
uniform float surroundOn;
/** share of rooms with their lamps on, and how bright those are */
uniform vec2 roomLamps;
uniform float softKept;
uniform sampler2D cloudShade;
uniform vec4 cloudShadeAt;
#if defined(FINE_LIGHT) || defined(FINE_POINTS)
  uniform sampler2DShadow shadeLife;
#endif
#ifdef FINE_LIGHT
  uniform sampler2D cloudMirror;
  ${CLOUD_GLSL}
#endif

${LAMP_GLSL}
${BEAM_GLSL}

/** What stands around a point: the sine of the skyline to the east, south, west and north, and the light coming up from the ground with the share of crowns overhead. */
struct Around { vec4 rim; vec4 ground; };
Around around = Around(vec4(0.0), vec4(0.0));
/** share of the sun that reaches this point */
float sunOpen = 1.0;

/** Light of the whole open sky on a surface facing n. */
vec3 skyOn(vec3 n) {
  return max(vec3(0.0), skyLight[0] + skyLight[1] * n.y + skyLight[2] * n.z + skyLight[3] * n.x
    + skyLight[4] * (n.x * n.y) + skyLight[5] * (n.y * n.z) + skyLight[6] * (3.0 * n.z * n.z - 1.0)
    + skyLight[7] * (n.x * n.z) + skyLight[8] * (n.x * n.x - n.y * n.y));
}

/** How much a direction points to the east, south, west and north, squared: the four and the square of its height add up to one. */
vec4 quarters(vec3 way) {
  vec4 toward = max(vec4(way.x, way.z, -way.x, -way.z), 0.0);
  return toward * toward;
}
vec3 wallsTo(vec4 share) {
  return wallLight[0] * share.x + wallLight[1] * share.y + wallLight[2] * share.z + wallLight[3] * share.w;
}

/** Reads what surrounds a point a little in front of the surface it lies on. */
Around aroundAt(vec3 at, vec3 facing) {
  Around found = Around(vec4(0.0), vec4(groundLight * vec3(0.2, 0.19, 0.14), 0.0));
  if (surroundOn < 0.5) return found;
  vec3 from = at + facing * vec3(3.2, 0.0, 3.2);
  vec2 spot = from.xz / ${(SURROUND_M * 2).toFixed(1)} + 0.5;
  float inside = smoothstep(0.5, 0.47, max(abs(spot.x - 0.5), abs(spot.y - 0.5)));
  if (inside <= 0.0) return found;
  float high = max(from.y, 0.0);
  found.rim = texture(rimMap, vec3(spot, (log2(1.0 + high / 3.0) + 0.5) / ${RIM_LAYERS.toFixed(1)})) * inside;
  // Higher up a wider piece of ground is seen.
  vec4 ground = textureLod(floorMap, spot + facing.xz * (0.4 * high / ${(SURROUND_M * 2).toFixed(1)}), clamp(log2(1.0 + high * 0.7), 0.0, 6.0));
  found.ground = mix(found.ground, vec4(ground.rgb * groundLight * 2.0, ground.a * smoothstep(8.0, 3.0, high)), inside);
  return found;
}

/** Light from sky, ground and walls on a surface that faces n. */
vec3 softLight(vec3 n, Around a) {
  // A wall loses the bright low sky first, a level surface only what stands high above it.
  vec4 shut = quarters(n) * (1.0 - pow(1.0 - a.rim, vec4(1.3))) + 0.25 * max(n.y, 0.0) * n.y * a.rim * a.rim;
  float open = 1.0 - dot(shut, vec4(1.0));
  return skyOn(n) * open * (1.0 - a.ground.a * (0.35 + 0.35 * n.y)) + wallsTo(shut) * 0.5 + a.ground.rgb * (0.5 - 0.5 * n.y);
}

/** The sky as it is mirrored, with its clouds where the surface is smooth enough to tell them. */
vec3 skyMirrored(vec3 way, float rough) {
  vec3 sky = skyAt(way, rough * 5.0);
  #ifdef FINE_LIGHT
    if (rough < 0.55 && way.y > 0.0) sky = cloudsOver(sky, way, textureLod(cloudMirror, skySpot(way), rough * 7.0));
  #endif
  return sky;
}

/** What a surface with some roughness mirrors in a direction. */
vec3 mirrored(vec3 way, float rough, Around a) {
  vec4 toward = quarters(way) / max(dot(way.xz, way.xz), 0.0001);
  float rim = dot(toward, a.rim);
  float soft = 0.03 + 0.5 * rough;
  vec3 low = mix(a.ground.rgb, wallsTo(toward) * 0.8 + a.ground.rgb * 0.2, smoothstep(-soft, soft, way.y)) * RECIPROCAL_PI;
  return mix(low, skyMirrored(way, rough), smoothstep(rim - soft, rim + soft, way.y));
}

/** Shade read over five by five texels in nine reads (after the filter by Castano). Fewer where the first agree would lose flecks of light a texel wide. */
float shadeSoft(sampler2DShadow map, vec3 at, float size) {
  vec2 uv = at.xy * size;
  vec2 base = floor(uv + 0.5);
  vec2 st = uv + 0.5 - base;
  base = (base - 0.5) / size;
  vec3 uw = vec3(4.0 - 3.0 * st.x, 7.0, 1.0 + 3.0 * st.x);
  vec3 u = vec3((3.0 - 2.0 * st.x) / uw.x - 2.0, (3.0 + st.x) / uw.y, st.x / uw.z + 2.0) / size;
  vec3 vw = vec3(4.0 - 3.0 * st.y, 7.0, 1.0 + 3.0 * st.y);
  vec3 v = vec3((3.0 - 2.0 * st.y) / vw.x - 2.0, (3.0 + st.y) / vw.y, st.y / vw.z + 2.0) / size;
  #define SHADE(i, j) uw[i] * vw[j] * textureLod(map, vec3(base + vec2(u[i], v[j]), at.z), 0.0)
  return (SHADE(0, 0) + SHADE(1, 0) + SHADE(2, 0) + SHADE(0, 1) + SHADE(1, 1) + SHADE(2, 1) + SHADE(0, 2) + SHADE(1, 2) + SHADE(2, 2)) / 144.0;
}

/** Shade read over three by three texels in four reads. */
float shadeQuick(sampler2DShadow map, vec3 at, float size) {
  vec2 uv = at.xy * size;
  vec2 base = floor(uv + 0.5);
  vec2 st = uv + 0.5 - base;
  base = (base - 0.5) / size;
  vec2 uw = vec2(3.0 - 2.0 * st.x, 1.0 + 2.0 * st.x);
  vec2 u = vec2((2.0 - st.x) / uw.x - 1.0, st.x / uw.y + 1.0) / size;
  vec2 vw = vec2(3.0 - 2.0 * st.y, 1.0 + 2.0 * st.y);
  vec2 v = vec2((2.0 - st.y) / vw.x - 1.0, st.y / vw.y + 1.0) / size;
  return (SHADE(0, 0) + SHADE(1, 0) + SHADE(0, 1) + SHADE(1, 1)) / 16.0;
}

#ifdef FINE_LIGHT
  #define SHADE_READ shadeSoft
#else
  #define SHADE_READ shadeQuick
#endif

/** Share of the sun that comes through the clouds. */
float cloudOpen(vec3 at) {
  vec2 under = (at.xz - sunWay.xz * (at.y / max(sunWay.y, 0.16))) * cloudShadeAt.z;
  // The picture repeats, so the shade ends before its rim is reached.
  float inside = smoothstep(0.49, 0.36, max(abs(under.x), abs(under.y)));
  return 1.0 - cloudShadeAt.w * inside * (1.0 - textureLod(cloudShade, under + cloudShadeAt.xy, 0.0).r);
}

/** Share of the sun that reaches a point. */
float sunShade(vec3 at, vec3 facing) {
  // Light that skims a surface needs more room to keep the surface from shading itself.
  float skim = 0.6 + 2.0 * (1.0 - abs(dot(facing, sunWay)));
  vec3 near = (shadeAt[0] * vec4(at + facing * shadeSize[0].y * skim, 1.0)).xyz;
  float rim = max(abs(near.x - 0.5), abs(near.y - 0.5));
  float open = 1.0;
  if (rim < 0.49) open = SHADE_READ(shadeNear, near, shadeSize[0].x);
  if (rim > 0.44) {
    vec3 far = (shadeAt[1] * vec4(at + facing * shadeSize[1].y * skim, 1.0)).xyz;
    float wide = max(abs(far.x - 0.5), abs(far.y - 0.5)) < 0.495 && far.z < 1.0 ? SHADE_READ(shadeFar, far, shadeSize[1].x) : 1.0;
    open = mix(open, wide, smoothstep(0.44, 0.49, rim));
  }
  #if defined(FINE_LIGHT) || defined(FINE_POINTS)
    if (shadeSize[2].y > 0.0) {
      vec3 life = (shadeAt[2] * vec4(at + facing * shadeSize[2].y * skim, 1.0)).xyz;
      if (max(abs(life.x - 0.5), abs(life.y - 0.5)) < 0.49) open = min(open, SHADE_READ(shadeLife, life, shadeSize[2].x));
    }
  #endif
  return open * cloudOpen(at);
}`

/**
 * Reads the shadows before anything else is worked out, for surfaces that know early which way they
 * face. The order counts: a shadow takes many registers to read, so as little as possible may wait in
 * others meanwhile. With a few more in use, Intel's compiler shades 8 pixels at a time instead of 16.
 */
export const sunFirst = ({ facing, edges }: { facing: string; edges?: string }) => /* glsl */ `
{
  vec3 facing = normalize(${facing});
  // Light can only reach a side that faces away from the sun at its rounded edges.
  sunOpen = dot(facing, sunWay) > -0.25${edges ? ` || ${edges}` : ''} ? sunShade(vPlace, facing) : 0.0;
}`

/**
 * Works out the light of the sun and the surroundings and hands both to the material. Where one program draws
 * several things, `DULL` tells which of them mirror nothing at all and `SOLID` which cannot be seen through.
 */
export const LIGHT_MAIN = /* glsl */ `
#ifndef DULL
  #define DULL false
#endif
vec3 placeNormal = transformNormalByInverseViewMatrix(normal, viewMatrix);
vec3 placeFacing = transformNormalByInverseViewMatrix(nonPerturbedNormal, viewMatrix);
#ifndef SHADE_AT
  #define SHADE_AT vPlace
#endif
#if defined( SUN_FROM_BEHIND )
  sunOpen = sunShade(SHADE_AT, placeFacing);
#elif ! defined( SUN_KNOWN )
  sunOpen = dot(placeNormal, sunWay) > -0.25 ? sunShade(SHADE_AT, placeFacing) : 0.0;
#endif
vec3 geometryPosition = -vViewPosition;
vec3 geometryNormal = normal;
vec3 geometryViewDir = normalize(vViewPosition);
vec3 geometryClearcoatNormal = vec3(0.0);
#ifdef STANDARD
  if (DULL) {
    material.specularColor = material.specularColorBlended = vec3(0.0);
    material.specularF90 = 0.0;
  }
  float dotNVms = saturate(dot(geometryNormal, geometryViewDir));
  material.dfg = texture2D(dfgLUT, vec2(material.roughness, dotNVms)).rg;
  material.multiScatteringCompensation = 1.0 + material.specularColorBlended * (1.0 / (material.dfg.x + material.dfg.y) - 1.0);
#endif
IncidentLight directLight;
directLight.visible = true;
directLight.direction = normalize((viewMatrix * vec4(sunWay, 0.0)).xyz);
directLight.color = sunLight * sunOpen;
RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
around = aroundAt(vPlace, placeFacing);
vec3 iblIrradiance = vec3(0.0);
vec3 irradiance = softLight(placeNormal, around) + lampsAt(vPlace, placeNormal) + beamsAt(vPlace, placeNormal);
#if defined( RE_IndirectSpecular )
  vec3 radiance = DULL ? vec3(0.0) : mirrored(reflect(normalize(vPlace - cameraPosition), placeNormal), material.roughness, around);
  vec3 clearcoatRadiance = vec3(0.0);
#endif`

/** Haze and film curve. */
export const HAZE_OUT = /* glsl */ `
gl_FragColor.rgb = hazed(gl_FragColor.rgb, vPlace);
#ifdef TONE_MAPPING
  gl_FragColor.rgb = toneMapping(gl_FragColor.rgb);
#endif`

/** For light added on top of the picture, such as the glow round a lamp: the haze only dims it. */
export const GLOW_OUT = /* glsl */ `
gl_FragColor.rgb *= exp(-airLoss * distance(vPlace, cameraPosition));`

/** The same, with the share of soft light kept for the picture stage. */
export const LIGHT_OUT = /* glsl */ `
#ifdef OPAQUE
  #define SOLID true
#endif
#ifdef SOLID
  float softShare = clamp(luminance(reflectedLight.indirectDiffuse + reflectedLight.indirectSpecular) / max(luminance(gl_FragColor.rgb), 0.0001), 0.0, 1.0);
#endif
${HAZE_OUT}
#ifdef SOLID
  if (SOLID) gl_FragColor.a = mix(1.0, softShare, softKept);
#endif`

/**
 * The film: bright colours lose their strength as they do on film and in the eye, instead of
 * clipping to pure yellow or cyan. The mixing of the three channels is that of AgX by Troy Sobotka,
 * the curve between is Narkowicz's fit of the ACES film stock, which keeps daylight crisp.
 */
export const FILM = /* glsl */ `
uniform float filmOpened;
vec3 CustomToneMapping(vec3 color) {
  const mat3 inset = mat3(0.842479062253094, 0.0423282422610123, 0.0423756549057051, 0.0784335999999992, 0.878468636469772, 0.0784336, 0.0792237451477643, 0.0791661274605434, 0.879142973793104);
  const mat3 outset = mat3(1.19687900512017, -0.0528968517574562, -0.0529716355144438, -0.0980208811401368, 1.15190312990417, -0.0980434501171241, -0.0990297440797205, -0.0989611768448433, 1.15107367264116);
  vec3 v = max(inset * color * toneMappingExposure * 0.72, 0.0);
  v = (v * (2.51 * v + 0.03 + filmOpened)) / (v * (2.43 * v + 0.59) + 0.14);
  v = pow(min(v, 1.0), vec3(1.0 / 2.2));
  v = mix(vec3(dot(v, vec3(0.2126, 0.7152, 0.0722))), v, 1.12);
  return pow(clamp(outset * v, 0.0, 1.0), vec3(2.2));
}`
