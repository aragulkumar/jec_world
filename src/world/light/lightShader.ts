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

/** What haze is lit up by on the way there from the viewer: the sky low above the horizon. */
vec3 airTo(vec3 ray) { return skyAt(vec3(ray.x, 0.004, ray.z), 1.5); }

/** Colour of something after the haze in front of it; \`ray\` goes there from the viewer. */
vec3 hazed(vec3 color, vec3 ray, vec3 air) {
  float far = length(ray);
  // The haze lies low, so less of it is in the way from high up.
  vec3 clear = exp(-airLoss * far * exp(-max(cameraPosition.y, 0.0) / 1200.0));
  // Looking down there is less lit air behind each bit of haze.
  float down = 1.0 - 0.45 * smoothstep(0.05, 0.7, -ray.y / max(far, 0.0001));
  return color * clear + air * down * (1.0 - clear);
}`

/** The shadow maps as they are told in state.ts. */
const SHADE_PARS = /* glsl */ `
uniform sampler2DShadow shadeMap;
uniform vec2 shadeTexel;
uniform mat3 shadeTurn;
uniform vec4 shadeMaps[6];

/** Where a place, turned to the axes of the light, lies on a map: in texels from its middle, and its depth. */
vec3 shadeSpot(int k, vec3 turned) { return turned * shadeMaps[k * 2].xyz + shadeMaps[k * 2 + 1].xyz; }
/** How far that is from the middle: 1 on the rim. */
float shadeRim(int k, vec3 spot) { return max(abs(spot.x), abs(spot.y)) / shadeMaps[k * 2].w; }`

/** For painters that read the shadow maps once at a place. */
export const SHADE_ONCE = /* glsl */ `
${SHADE_PARS}
/** Where such a spot lies in the picture of all maps; beyond the rim of its map it is as on the rim. */
vec3 shadePoint(int k, vec3 spot) {
  float half_ = shadeMaps[k * 2].w;
  return vec3((clamp(spot.xy, 0.5 - half_, half_ - 0.5) + vec2(half_, shadeMaps[k * 2 + 1].w)) * shadeTexel, spot.z);
}`

export const LIGHT_PARS = /* glsl */ `
uniform vec3 sunLight;
uniform vec3 skyLight[9];
uniform vec3 groundLight;
${SHADE_PARS}
uniform sampler3D rimMap;
uniform sampler2D floorMap;
uniform vec3 wallLight[4];
uniform float surroundOn;
/** share of rooms with their lamps on, and how bright those are */
uniform vec2 roomLamps;
uniform float softKept;
uniform sampler2D cloudShade;
uniform vec4 cloudShadeAt;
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
  vec3 from = at + facing * vec3(3.2, 0.0, 3.2);
  vec2 spot = from.xz / ${(SURROUND_M * 2).toFixed(1)} + 0.5;
  float high = max(from.y, 0.0);
  vec4 rim = texture(rimMap, vec3(spot, (log2(1.0 + high / 3.0) + 0.5) / ${RIM_LAYERS.toFixed(1)}));
  // Higher up a wider piece of ground is seen.
  vec4 ground = textureLod(floorMap, spot + facing.xz * (0.4 * high / ${(SURROUND_M * 2).toFixed(1)}), clamp(log2(1.0 + high * 0.7), 0.0, 6.0));
  float inside = surroundOn * smoothstep(0.5, 0.47, max(abs(spot.x - 0.5), abs(spot.y - 0.5)));
  return Around(rim * inside, vec4(groundLight * mix(vec3(0.2, 0.19, 0.14), ground.rgb * 2.0, inside), ground.a * smoothstep(8.0, 3.0, high) * inside));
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

/** Reads the shadow maps, at a texel and a depth, over five by five texels in nine reads (after the filter by Castano), on low detail over three by three in four. Fewer where the first agree would lose flecks of light a texel wide. */
float shadeRead(vec3 at) {
  vec2 base = floor(at.xy + 0.5);
  vec2 st = at.xy + 0.5 - base;
  base -= 0.5;
  // Direct3D compares a shadow at a chosen level of detail only in a pixel program. A vertex program asks without one,
  // which there means the first level too. Chrome and Edge on Windows crash at the first draw with anything else.
  #ifdef FROM_CORNERS
    #define SHADE(i, j) texture(shadeMap, vec3((base + vec2(u[i], v[j])) * shadeTexel, at.z))
  #else
    #define SHADE(i, j) textureLod(shadeMap, vec3((base + vec2(u[i], v[j])) * shadeTexel, at.z), 0.0)
  #endif
  #ifdef FINE_LIGHT
    vec3 uw = vec3(4.0 - 3.0 * st.x, 7.0, 1.0 + 3.0 * st.x);
    vec3 u = vec3((3.0 - 2.0 * st.x) / uw.x - 2.0, (3.0 + st.x) / uw.y, st.x / uw.z + 2.0);
    vec3 vw = vec3(4.0 - 3.0 * st.y, 7.0, 1.0 + 3.0 * st.y);
    vec3 v = vec3((3.0 - 2.0 * st.y) / vw.x - 2.0, (3.0 + st.y) / vw.y, st.y / vw.z + 2.0);
    vec3 a = vec3(SHADE(0, 0), SHADE(1, 0), SHADE(2, 0));
    vec3 b = vec3(SHADE(0, 1), SHADE(1, 1), SHADE(2, 1));
    vec3 c = vec3(SHADE(0, 2), SHADE(1, 2), SHADE(2, 2));
    return dot(vec3(dot(a, uw), dot(b, uw), dot(c, uw)), vw) / 144.0;
  #else
    vec2 uw = vec2(3.0 - 2.0 * st.x, 1.0 + 2.0 * st.x);
    vec2 u = vec2((2.0 - st.x) / uw.x - 1.0, st.x / uw.y + 1.0);
    vec2 vw = vec2(3.0 - 2.0 * st.y, 1.0 + 2.0 * st.y);
    vec2 v = vec2((2.0 - st.y) / vw.x - 1.0, st.y / vw.y + 1.0);
    vec4 all_ = vec4(SHADE(0, 0), SHADE(1, 0), SHADE(0, 1), SHADE(1, 1));
    return dot(vec2(dot(all_.xy, uw), dot(all_.zw, uw)), vw) / 16.0;
  #endif
}

/** What map k tells of a place: the share of the sun that reaches it, all of it beyond the map. \`rim\` is how far out it lies there. */
float shadeIn(int k, vec3 at, vec3 room, out float rim) {
  vec4 scale = shadeMaps[k * 2];
  vec4 shift = shadeMaps[k * 2 + 1];
  vec3 spot = shadeTurn * (at + room / scale.x) * scale.xyz + shift.xyz;
  rim = max(abs(spot.x), abs(spot.y)) / scale.w;
  return rim < 0.98 && spot.z < 1.0 ? shadeRead(spot + vec3(scale.w, shift.w, 0.0)) : 1.0;
}

/** Share of the sun that reaches a point. Map by map: a loop over them makes the programs smaller, but the picture up to 8 % slower. */
float sunShade(vec3 at, vec3 facing) {
  vec2 under = (at.xz - sunWay.xz * (at.y / max(sunWay.y, 0.16))) * cloudShadeAt.z;
  float through = textureLod(cloudShade, under + cloudShadeAt.xy, 0.0).r;
  // Light that skims a surface needs more room to keep the surface from shading itself: this many texels.
  vec3 room = facing * (0.6 + 2.0 * (1.0 - abs(dot(facing, sunWay))));
  float rim;
  float open = shadeIn(0, at, room, rim);
  // Towards the rim of the sharp map the wide one takes over.
  float wide = smoothstep(0.88, 0.98, rim);
  if (wide > 0.0) open = mix(open, shadeIn(1, at, room, rim), wide);
  #if defined(FINE_LIGHT) || defined(FINE_POINTS)
    open = min(open, shadeIn(2, at, room, rim));
  #endif
  // The picture of the clouds repeats, so their shade ends before its rim is reached.
  float inside = smoothstep(0.49, 0.36, max(abs(under.x), abs(under.y)));
  return open * (1.0 - cloudShadeAt.w * inside * (1.0 - through));
}`

/**
 * Reads the shadows before anything else is worked out, for surfaces that know early which way they
 * face: a shadow takes many registers to read, so as little as possible may wait in others meanwhile.
 */
export const sunFirst = ({ facing, edges }: { facing: string; edges?: string }) => /* glsl */ `
{
  vec3 facing = normalize(${facing});
  // Light can only reach a side that faces away from the sun at its rounded edges.
  sunOpen = dot(facing, sunWay) > -0.25${edges ? ` || ${edges}` : ''} ? sunShade(vPlace, facing) : 0.0;
}`

/**
 * Works out the light on a surface, as three's standard material does. Where one program draws several things,
 * `DULL` tells which of them mirror nothing at all and `SOLID` which cannot be seen through.
 *
 * The order counts. What takes many steps comes first, while little else waits for its turn, and all that
 * follows quickly from the colour of the surface comes last: with a few more values waiting, Intel's compiler
 * shades 8 pixels at a time instead of 16. And pictures are read in groups before any of them is used, so that
 * the card waits for them once and not one after the other.
 *
 * Leaves, which let the sun through (`SUN_FROM_BEHIND`), are the exception. Of 16 pixels side by side one nearly
 * always lies on a leaf, so hardly ever is a whole group done early; with 8 it often is. With high detail their
 * shadows are read last: all the rest waits meanwhile, and the compiler leaves it at 8.
 */
export const LIGHT_MAIN = /* glsl */ `
#ifndef DULL
  #define DULL false
#endif
#ifndef SHADE_AT
  #define SHADE_AT vPlace
#endif
#if defined( SUN_FROM_BEHIND )
  #ifdef FINE_LIGHT
    #define SUN_LAST
  #else
    sunOpen = sunShade(SHADE_AT, bodyNormal);
  #endif
#elif ! defined( SUN_KNOWN )
  sunOpen = dot(normal, sunWay) > -0.25 ? sunShade(SHADE_AT, bodyNormal) : 0.0;
#endif
{
  // What bends within one pixel mirrors light to many sides.
  vec3 seen = mat3(viewMatrix) * bodyNormal;
  vec3 bend = max(abs(dFdx(seen)), abs(dFdy(seen)));
  roughnessFactor = min(max(roughnessFactor, 0.045) + max(max(bend.x, bend.y), bend.z), 1.0);
}
vec3 toEye = normalize(-vAway);
around = aroundAt(vPlace, bodyNormal);
vec3 softOn = softLight(normal, around);
vec3 air = airTo(vAway);
vec3 mirrors = DULL ? vec3(0.0) : mirrored(reflect(-toEye, normal), roughnessFactor, around);
softOn += lampsAt(vPlace, normal) + beamsAt(vPlace, normal);
#ifdef SUN_LAST
  sunOpen = sunShade(SHADE_AT, bodyNormal);
#endif
ReflectedLight reflectedLight;
{
  float nv = saturate(dot(normal, toEye));
  /** what is mirrored straight on and at a grazing angle: of glass, stone or paint, or of nothing */
  vec2 gloss = DULL ? vec2(0.0) : vec2(0.04, 1.0);
  vec2 split = texture2D(dfgLUT, vec2(roughnessFactor, nv)).rg;
  // Light thrown back more than once within the roughness, after Fdez-Aguera.
  float once = gloss.x * split.x + gloss.y * split.y;
  float lost = 1.0 - split.x - split.y;
  float mean = gloss.x + (1.0 - gloss.x) * 0.047619;
  float matte = 1.0 - once - once * mean / (1.0 - lost * mean) * lost;
  vec3 own = diffuseColor.rgb * ((1.0 - metalnessFactor) * RECIPROCAL_PI);
  reflectedLight.indirectDiffuse = softOn * own * matte;
  reflectedLight.indirectSpecular = mirrors * mix(vec3(once), diffuseColor.rgb * split.x + gloss.y * split.y, metalnessFactor);

  float nl = saturate(dot(normal, sunWay));
  vec3 sunOn = sunLight * (sunOpen * nl);
  vec3 between = normalize(sunWay + toEye);
  float vh = saturate(dot(toEye, between));
  float graze = exp2((-5.55473 * vh - 6.98316) * vh);
  // The highlight: Smith's shade between the grains and their spread after GGX.
  float a2 = pow4(roughnessFactor);
  float peak = pow2(saturate(dot(normal, between))) * (a2 - 1.0) + 1.0;
  float glint = 0.5 * RECIPROCAL_PI * a2 / (peak * peak * max(nl * sqrt(a2 + (1.0 - a2) * nv * nv) + nv * sqrt(a2 + (1.0 - a2) * nl * nl), EPSILON));
  vec3 straight = DULL ? vec3(0.0) : mix(vec3(gloss.x), diffuseColor.rgb, metalnessFactor);
  reflectedLight.directDiffuse = sunOn * own * (1.0 - mix(gloss.x, gloss.y, graze));
  reflectedLight.directSpecular = sunOn * mix(straight, vec3(gloss.y), graze) * (1.0 + straight * (1.0 / (split.x + split.y) - 1.0)) * glint;
}`

/** Haze and film curve. */
const hazeOut = (air: string) => /* glsl */ `
gl_FragColor.rgb = hazed(gl_FragColor.rgb, vAway, ${air});
#ifdef TONE_MAPPING
  gl_FragColor.rgb = toneMapping(gl_FragColor.rgb);
#endif`

export const HAZE_OUT = hazeOut('airTo(vAway)')

/** For light added on top of the picture, such as the glow round a lamp: the haze only dims it. */
export const GLOW_OUT = /* glsl */ `
gl_FragColor.rgb *= exp(-airLoss * length(vAway));`

/** The same, with the share of soft light kept for the picture stage. */
export const LIGHT_OUT = /* glsl */ `
#ifdef OPAQUE
  #define SOLID true
#endif
#ifdef SOLID
  float softShare = clamp(luminance(reflectedLight.indirectDiffuse + reflectedLight.indirectSpecular) / max(luminance(gl_FragColor.rgb), 0.0001), 0.0, 1.0);
#endif
${hazeOut('air')}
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
