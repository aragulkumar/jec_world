/**
 * How plants look: grown ones near the viewer and pictures of the same plants further away. Both know
 * how near the viewer is and hand over to each other over a few metres, so nothing pops.
 */
import * as THREE from 'three'
import { canopyView } from '../canopy'
import { patchMaterial, type MaterialPatch } from '../materials/patch'
import { SURFACE } from '../materials/surfaceMaps'
import { motionClock, WIND } from '../wind'
import { BARK_RANGE_M } from './grow'
import { BLOOMS, SHAPES, SPECIES } from './species'

/** Directions from which every plant is pictured: turns round it, and heights of the viewer in degrees. */
export const VIEWS = { turns: 8, rises: [4, 36, 72] }
/** Between these heights one row of pictures takes over from the next. */
const RISE_EDGES = [20, 54]
/** Share of a picture that the plant fills; the rest keeps neighbours from mixing in. */
export const FILL = 0.94

const count = SHAPES.length
const list = <T,>(make: (index: number) => T) => Array.from({ length: count }, (_, index) => make(index))

export const floraUniforms = {
  leaves: { value: null as THREE.Texture | null },
  farPictures: { value: null as THREE.Texture | null },
  /** texels of one picture */
  farView: { value: 128 },
  /** half width, height, radius of the crown, and how near it is still drawn as a picture, as a share of `floraReach` */
  shapeSize: { value: list(() => new THREE.Vector4(1, 1, 1, 1)) },
  /** middle of the crown above the ground, and half its height */
  shapeCrown: { value: list(() => new THREE.Vector2(1, 1)) },
  /** layer of the pictures, their size as a share of a layer, and where in it they lie */
  shapeTile: { value: list(() => new THREE.Vector4(0, 1, 0, 0)) },
  shapeBark: { value: list((index) => new THREE.Color(SPECIES[SHAPES[index].name].bark)) },
  bloomColor: { value: BLOOMS.map((hex) => new THREE.Color(hex)) },
  /** the viewer, also while shadows are drawn */
  viewerAt: { value: new THREE.Vector3() },
  /** metres from the viewer over which grown plants turn into pictures */
  floraReach: { value: new THREE.Vector2(50, 60) },
}

const PARS = /* glsl */ `
uniform vec4 shapeSize[${count}];
uniform vec4 shapeTile[${count}];
uniform vec3 viewerAt;
uniform vec2 floraReach;
/** 1 where the grown plant is drawn, 0 where its picture is */
float grownAt(vec3 foot, float tall, float share) {
  vec2 reach = floraReach * share;
  return 1.0 - smoothstep(reach.x, reach.y, distance(viewerAt, foot + vec3(0.0, tall * 0.5, 0.0)));
}`

export const WIND_PARS = /* glsl */ `
uniform float uTime;
/** Movement of a point in metres: gusts travel over the campus, branches swing, leaves tremble. */
vec3 windAt(vec3 foot, vec3 at, float sway, float phase, float leaf) {
  const vec2 way = vec2(${Math.sin(WIND).toFixed(4)}, ${(-Math.cos(WIND)).toFixed(4)});
  float gust = 0.5 + 0.5 * sin(dot(foot.xz, way) * 0.07 - uTime * 0.8 + sin(dot(foot.xz, vec2(-way.y, way.x)) * 0.05) * 1.7);
  float lean = (0.25 + 0.75 * gust) * (0.055 + 0.03 * sin(uTime * 1.6 + foot.x * 1.3 + foot.z * 2.1));
  float swing = sin(uTime * 2.3 + phase * 6.2831853 + dot(at, vec3(0.9, 0.6, 0.8))) * (0.012 + 0.03 * gust);
  vec3 move = vec3(way.x, 0.0, way.y) * (lean * 1.6 * sway + swing * sway) + vec3(-way.y, 0.35, way.x) * swing * sway * 0.6;
  float tremble = sin(uTime * 7.0 + phase * 40.0 + dot(at, vec3(3.1, 4.3, 2.7))) * (0.006 + 0.014 * gust);
  return move + vec3(0.4, 0.8, -0.5) * tremble * leaf;
}`

/**
 * How much of a pixel something half faded in covers: a share of its samples, scattered a little from
 * pixel to pixel, or on simple screens all or nothing. Whatever takes over from it stays whole
 * meanwhile, so nothing shines through.
 */
const FADE = /* glsl */ `
float fadeCover(float share, float fine) {
  float chance = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  if (share >= 1.0) return 1.0;
  return fine > 0.5 ? clamp(share * 1.5 - 0.25 + (0.5 - chance) * 0.5, 0.0, 1.0) : step(chance, share - 0.001);
}`

/** Turns the data of the leaf pictures into cover and colour. */
const LEAF = /* glsl */ `
uniform sampler2D leaves;
varying vec4 vPart;
varying vec2 vSpray;
varying float vGrown;
${FADE}
/** Share of the pixel that leaves cover. Seen small, sprays would thin out; that is made up for. */
float leafCover(float cover, vec2 uv, float fine) {
  vec2 across = dFdx(uv) * float(textureSize(leaves, 0).x);
  vec2 up = dFdy(uv) * float(textureSize(leaves, 0).x);
  float level = max(0.0, 0.5 * log2(max(dot(across, across), dot(up, up))));
  cover *= 1.0 + level * 0.24;
  return fine > 0.5 ? clamp((cover - 0.42) / max(fwidth(cover), 0.0001) + 0.5, 0.0, 1.0) : step(0.42, cover);
}
vec3 leafColor(vec3 green, vec3 told) {
  float aged = max(told.g - 0.5, 0.0) * 2.0;
  float young = max(0.5 - told.g, 0.0) * 2.0;
  return green * told.r * 2.0 * vec3(1.0 + aged * 1.1 - young * 0.3, 1.0 + aged * 0.25, 1.0 + aged * 0.2 + young * 0.3);
}`

/**
 * Light on leaves: they pass on some of what falls on their backs, and the inside of a crown is dark.
 * Leaves point every way, so a crown never shines like the smooth body its light is worked out for:
 * gloss stays a small part of the light on the leaf itself.
 */
const leafLight = (open: string, thin: string, direct: string) => /* glsl */ `
{
  float open_ = ${open};
  reflectedLight.indirectDiffuse *= open_;
  reflectedLight.indirectSpecular = min(reflectedLight.indirectSpecular * open_ * 0.5, reflectedLight.indirectDiffuse * 0.35);
  reflectedLight.directDiffuse *= ${direct};
  reflectedLight.directSpecular = min(reflectedLight.directSpecular * 0.5, reflectedLight.directDiffuse * 0.4);
  float behind = max(-dot(placeNormal, sunWay), 0.0);
  reflectedLight.directDiffuse += sunLight * sunOpen * RECIPROCAL_PI * diffuseColor.rgb * vec3(1.3, 1.15, 0.5) * (behind * 0.6 + 0.12) * ${thin} * ${direct};
}`

const NEAR_VERTEX = /* glsl */ `
attribute vec4 part;
varying vec4 vPart;
varying vec2 vSpray;
varying float vGrown;
uniform float canopyActive;
uniform vec3 canopyHead;
uniform vec2 shapeCrown[${count}];
${PARS}
${WIND_PARS}`

/** `moving` leaves the wind out for shadows, which are kept from picture to picture. */
const nearShape = (moving: boolean) => /* glsl */ `
{
  float kind = floor(part.x * 3.0 + 0.5);
  vPart = vec4(kind, part.yzw);
  vSpray = uv;
  mat3 turned = mat3(batchingMatrix);
  vec3 foot = batchingMatrix[3].xyz;
  vec4 look_ = getBatchingColor(getIndirectIndex(gl_DrawID));
  int shape = int(mod(look_.a, 32.0) + 0.5);
  vec4 size = shapeSize[shape];
  float tall = length(turned[1]);
  vGrown = grownAt(foot, size.y * tall, size.w);
  ${moving
    ? `if (canopyActive > 0.5 && kind > 0.5) {
    // A crown makes way when the line from the camera to the student runs through it.
    vec2 crown = shapeCrown[shape] * tall;
    float wide = size.z * length(turned[0]);
    vec3 heart = foot + vec3(0.0, crown.x, 0.0);
    vec3 from = (viewerAt - heart) / vec3(wide, crown.y, wide);
    vec3 sight = (canopyHead - viewerAt) / vec3(wide, crown.y, wide);
    float along = clamp(-dot(from, sight) / max(dot(sight, sight), 0.001), 0.0, 1.0);
    vGrown *= smoothstep(1.05, 1.35, length(from + sight * along));
  }
  vec3 at = turned * position + foot;
  vec3 move = windAt(foot, at, part.z, part.w, kind > 0.5 ? 1.0 : 0.0);
  transformed += (transpose(turned) * move) / vec3(dot(turned[0], turned[0]), dot(turned[1], turned[1]), dot(turned[2], turned[2]));`
    : ''}
}`

/** Bark needs no picture of its own: it takes the grain of plaster, drawn out along the limb. */
const NEAR_COLOR = /* glsl */ `
vec4 sprayed = texture(leaves, vSpray);
float barkPixel = fwidth(vSpray.y) * ${BARK_RANGE_M.toFixed(1)};
vec3 told = sprayed.rgb / max(sprayed.a, 0.02);
Detail grain = detailAt(vSpray * ${BARK_RANGE_M.toFixed(1)} * vec2(2.4, 0.42), ${SURFACE.concrete.toFixed(1)}, 0.5);
bool leafy = vPart.x > 0.5 && vPart.x < 2.5;
diffuseColor.a = (leafy ? leafCover(sprayed.a, vSpray, FINE) : 1.0) * fadeCover(min(1.0, vGrown * 2.0), FINE);
if (leafy) {
  // A flat spray seen from its edge would only be a smear; it goes quickly, as half of it would be a ghost.
  vec3 flat_ = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
  diffuseColor.a *= smoothstep(0.1, 0.16, abs(dot(flat_, normalize(vViewPosition))));
}
if (diffuseColor.a <= 0.0) discard;
if (vPart.x < 0.5) {
  // Fissures run along the limb, between blotches of dry and of mossy bark.
  vec2 bark_ = vSpray * ${BARK_RANGE_M.toFixed(1)};
  vec4 blotch = macroAt(bark_ / vec2(2.3, 2.9) + vShape.x * 0.31);
  // Two sets, each broken off by the other: one alone would look like the grain of a board.
  float cracks = 0.5 * (macroAt(bark_ / vec2(0.55, 0.9) + blotch.yx * 0.1).z + macroAt(bark_ / vec2(0.37, 0.52) + 0.43).y);
  diffuseColor.rgb = shapeBark[int(vShape.x + 0.5)] * clamp(0.3 + 0.7 * grain.tone, 0.2, 1.7) * mix(0.66, 1.08, smoothstep(0.32, 0.56, cracks)) * (0.68 + 0.64 * blotch.x);
  diffuseColor.rgb = mix(diffuseColor.rgb, dot(diffuseColor.rgb, vec3(0.4, 0.5, 0.1)) * vec3(1.08, 1.1, 0.92), 0.5 * smoothstep(0.45, 0.8, blotch.y));
  if (vPart.y > 0.87) {
    // Palms have no such bark: every frond that fell has left a ring.
    float ring = abs(fract(bark_.y * 6.5 + (blotch.x - 0.5) * 0.5) - 0.5) * 2.0;
    float scar = mix(smoothstep(0.98, 0.72, ring), 0.82, smoothstep(0.03, 0.08, barkPixel));
    diffuseColor.rgb = shapeBark[int(vShape.x + 0.5)] * clamp(0.4 + 0.6 * grain.tone, 0.2, 1.6) * mix(0.58, 1.06, scar) * (0.7 + 0.6 * blotch.y);
  }
  // The foot of the trunk lies in shade, and rain throws soil against it.
  if (vPart.y > 0.77) diffuseColor.rgb *= mix(0.42, 1.0, smoothstep(0.0, 0.38, bark_.y));
} else if (vPart.x > 2.5) {
  diffuseColor.rgb = vTint * 1.15 * (0.6 + 0.4 * grain.tone);
} else {
  diffuseColor.rgb = leafColor(vTint, told);
  // Where a petal ends on a leaf the picture holds a mean of both.
  if (vPart.x > 1.5 && vShape.y < ${(BLOOMS.length - 0.5).toFixed(1)}) diffuseColor.rgb = mix(diffuseColor.rgb, bloomColor[int(vShape.y + 0.5)] * told.r * 2.0, smoothstep(0.8, 0.96, told.b));
}`

const NEAR_NORMAL = /* glsl */ `
{
  // Leaves are lit as part of the clump they belong to, whichever side is seen.
  normal = normalize(vNormal);
  vec3 up_ = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  vec3 side_ = normalize(cross(up_, normal) + vec3(0.0001, 0.0, 0.0));
  if (leafy) normal = normalize(normal + side_ * (told.r - 0.5) * 0.9 + up_ * (told.g - 0.5) * 0.7);
  else normal = normalize(normal - side_ * grain.slope.x * 0.55 - up_ * grain.slope.y * 0.25);
  nonPerturbedNormal = normalize(vNormal);
}`

/** The colour's fourth value holds the shape and the blossom of a plant in one number. */
export const packLook = (shape: number, bloom: number) => shape + bloom * 32

function nearPatch(fine: boolean): MaterialPatch {
  return {
    key: `grown-${fine}`,
    uniforms: { ...floraUniforms, uTime: motionClock, canopyActive: canopyView.active, canopyHead: canopyView.head },
    vertexPars: `${NEAR_VERTEX}\nvarying vec3 vTint;\nvarying vec2 vShape;`,
    vertexShape: `${nearShape(true)}
{
  vec4 look_ = getBatchingColor(getIndirectIndex(gl_DrawID));
  vTint = look_.rgb;
  vShape = vec2(mod(look_.a, 32.0), floor(look_.a / 32.0));
}`,
    fragmentPars: /* glsl */ `
#define SUN_FROM_BEHIND
#define SHADE_AT (vPlace + sunWay * 0.18)
#define FINE ${fine ? '1.0' : '0.0'}
uniform vec3 shapeBark[${count}];
uniform vec3 bloomColor[${BLOOMS.length}];
varying vec3 vTint;
varying vec2 vShape;
${LEAF}`,
    color: NEAR_COLOR,
    rough: 'roughnessFactor = leafy ? 0.62 : 0.94;',
    normal: NEAR_NORMAL,
    light: `if (leafy) ${leafLight('0.2 + 0.9 * vPart.y', 'told.b', 'mix(0.5, 1.0, vPart.y)')} else { reflectedLight.indirectDiffuse *= vPart.y; reflectedLight.indirectSpecular *= vPart.y; }`,
  }
}

/** The shadow of grown plants: the same leaves, cut out hard. */
const nearShadePatch: MaterialPatch = {
  key: 'grown-shade',
  uniforms: { ...floraUniforms, uTime: motionClock, canopyActive: canopyView.active, canopyHead: canopyView.head },
  vertexPars: NEAR_VERTEX,
  vertexShape: nearShape(false),
  fragmentPars: LEAF,
  alpha: /* glsl */ `
if (fadeCover(min(1.0, vGrown * 2.0), 0.0) < 0.5) discard;
if (vPart.x > 0.5 && vPart.x < 2.5 && leafCover(texture(leaves, vSpray).a, vSpray, 0.0) < 0.5) discard;`,
}

/**
 * Stands a picture up at its plant, turned to the direction it was taken from. Two pictures share
 * every plant: the best one, and shortly before the viewer comes to where another is better, that one
 * fading in.
 */
const FAR_VERTEX = /* glsl */ `
attribute vec4 stand;
attribute vec4 look;
attribute vec4 tint;
varying vec3 vPicture;
varying vec4 vTint;
varying vec4 vHeart;
varying vec3 vSize;
varying float vShare;
${PARS}
${WIND_PARS}`

const farShape = (moving: boolean) => /* glsl */ `
{
  const float RISES[3] = float[3](${VIEWS.rises.map((rise) => ((rise * Math.PI) / 180).toFixed(5)).join(', ')});
  int shape = int(look.z + 0.5);
  vec4 size = shapeSize[shape];
  vec4 tile = shapeTile[shape];
  vec3 grow_ = look.xyx;
  vec2 facing = vec2(cos(stand.w), sin(stand.w));
  float tall = size.y;
  vec3 heart = stand.xyz + vec3(0.0, tall * 0.5 * look.y, 0.0);
  // The sun looks along parallel lines, the viewer from one point.
  vec3 toEye = projectionMatrix[2][3] == 0.0 ? vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]) : normalize(cameraPosition - heart);
  vec3 own = vec3(facing.x * toEye.x - facing.y * toEye.z, toEye.y, facing.y * toEye.x + facing.x * toEye.z);
  float turn = atan(own.z, own.x) / 6.2831853 * ${VIEWS.turns.toFixed(1)};
  float best = floor(turn + 0.5);
  float off = turn - best;
  float rise = degrees(asin(clamp(own.y, -1.0, 1.0)));
  float row = rise < ${RISE_EDGES[0].toFixed(1)} ? 0.0 : rise < ${RISE_EDGES[1].toFixed(1)} ? 1.0 : 2.0;
  float besideTurn = smoothstep(0.4, 0.5, abs(off));
  vec2 edges = abs(rise - vec2(${RISE_EDGES.map((edge) => edge.toFixed(1)).join(', ')}));
  float besideRise = 1.0 - smoothstep(0.0, 3.0, min(edges.x, edges.y));
  float share = max(besideTurn, besideRise);
  bool second = position.z > 0.5;
  if (second) {
    if (besideRise > besideTurn) row = edges.x < edges.y ? 1.0 - row : 3.0 - row;
    else best += sign(off);
  }
  float grown = grownAt(stand.xyz, tall * look.y, size.w);
  if (grown >= 1.0 || (second && share <= 0.0)) {
    transformed = stand.xyz;
  } else {
    float a = best / ${VIEWS.turns.toFixed(1)} * 6.2831853;
    float e = RISES[int(row)];
    vec3 to = vec3(cos(a) * cos(e), sin(e), sin(a) * cos(e));
    vec3 right = vec3(sin(a), 0.0, -cos(a));
    vec3 up = cross(to, right);
    vec2 half_ = vec2(size.x, size.x * sin(e) + tall * 0.5 * cos(e)) / ${FILL.toFixed(3)};
    vec3 at = (vec3(0.0, tall * 0.5, 0.0) + right * position.x * half_.x + up * position.y * half_.y) * grow_;
    transformed = vec3(facing.x * at.x + facing.y * at.z, at.y, -facing.y * at.x + facing.x * at.z) + stand.xyz;
    ${moving ? 'transformed += windAt(stand.xyz, transformed, clamp(at.y / (tall * look.y), 0.0, 1.0), look.w, 0.0);' : ''}
  }
  vec2 cell = vec2(mod(best, ${VIEWS.turns.toFixed(1)}), row) + 0.5 + position.xy * 0.5;
  vPicture = vec3(tile.zw + cell / vec2(${VIEWS.turns.toFixed(1)}, ${VIEWS.rises.length.toFixed(1)}) * tile.y, tile.x);
  // Whole until the grown plant is, then it goes.
  vShare = min(1.0, 2.0 - 2.0 * grown) * (second ? share : 1.0);
  vHeart = vec4(heart, stand.w);
  vSize = vec3(size.x * look.x, tall * 0.5 * look.y, look.z);
  // Kept as its root, so that dark greens stay exact in a byte.
  vTint = vec4(tint.rgb * tint.rgb, tint.a);
}`

const FAR_PARS = /* glsl */ `
uniform sampler2DArray farPictures;
uniform float farView;
varying vec3 vPicture;
varying vec4 vTint;
varying vec4 vHeart;
varying vec3 vSize;
varying float vShare;
${FADE}
vec4 pictureAt(float fine) {
  vec2 texels = vec2(farView * ${VIEWS.turns.toFixed(1)}, farView * ${VIEWS.rises.length.toFixed(1)});
  vec2 across = dFdx(vPicture.xy) * texels;
  vec2 up = dFdy(vPicture.xy) * texels;
  float level = clamp(0.5 * log2(max(dot(across, across), dot(up, up))), 0.0, 4.0);
  vec4 seen = textureLod(farPictures, vPicture, level);
  float cover = min(1.0, seen.a * (1.0 + level * 0.13));
  // Close by the outline is cut sharply, far away the cover itself is what is seen.
  float sharp = clamp((cover - 0.4) / max(fwidth(cover), 0.0001) + 0.5, 0.0, 1.0);
  seen = vec4(seen.rgb / max(seen.a, 0.02), fine > 0.5 ? mix(sharp, cover, clamp(level - 0.6, 0.0, 1.0)) : step(0.4, cover));
  return seen;
}`

function farPatch(fine: boolean): MaterialPatch {
  return {
    key: `pictured-${fine}`,
    uniforms: { ...floraUniforms, uTime: motionClock },
    vertexPars: FAR_VERTEX,
    vertexShape: farShape(true),
    fragmentPars: /* glsl */ `
#define SUN_FROM_BEHIND
vec3 crownAt;
#define SHADE_AT crownAt
uniform vec3 shapeBark[${count}];
uniform vec3 bloomColor[${BLOOMS.length}];
${FAR_PARS}`,
    color: /* glsl */ `
vec4 seen = pictureAt(${fine ? '1.0' : '0.0'});
seen.a *= fadeCover(vShare, ${fine ? '1.0' : '0.0'});
if (seen.a <= 0.0) discard;
bool leafy = seen.b > 0.26;
bool petal = seen.b > 0.74;
// Between two kinds of surface the picture holds values that mean neither.
float shade_ = petal ? max(0.55, (seen.b - 0.76) / 0.24 * 1.6) : leafy ? max(0.3, (seen.b - 0.3) / 0.42 * 1.6) : min(1.0, seen.b / 0.22 * 1.45);
int bloom_ = int(vTint.a * 255.0 + 0.5);
diffuseColor = vec4((leafy ? (petal && bloom_ < ${BLOOMS.length} ? bloomColor[bloom_] : vTint.rgb) : shapeBark[int(vSize.z + 0.5)]) * shade_, seen.a);`,
    rough: 'roughnessFactor = leafy ? 0.7 : 0.95;',
    normal: /* glsl */ `
vec3 told = vec3(seen.r * 2.0 - 1.0, 0.0, seen.g * 2.0 - 1.0);
told.y = sqrt(max(0.0, 1.0 - dot(told, told)));
{
  vec2 facing = vec2(cos(vHeart.w), sin(vHeart.w));
  vec3 out_ = normalize(vec3(facing.x * told.x + facing.y * told.z, told.y, -facing.y * told.x + facing.x * told.z));
  normal = normalize((viewMatrix * vec4(out_, 0.0)).xyz);
  nonPerturbedNormal = normal;
  // The picture is flat; shade falls on the round crown it stands for, and on the trunk below that.
  crownAt = leafy ? vHeart.xyz + out_ * vec3(vSize.x, vSize.y * 0.7, vSize.x) + vec3(0.0, vSize.y * 0.25, 0.0) : vPlace + sunWay * 0.5;
}`,
    // The far side of a crown lies in the shade of the near one, which a flat picture cannot cast.
    light: `if (leafy) ${leafLight('1.05', '0.62', '0.85 * smoothstep(-0.3, 0.45, dot(placeNormal, sunWay))')}`,
  }
}

const farShadePatch: MaterialPatch = {
  key: 'pictured-shade',
  uniforms: { ...floraUniforms, uTime: motionClock },
  vertexPars: FAR_VERTEX,
  vertexShape: farShape(false),
  fragmentPars: FAR_PARS,
  alpha: 'if (pictureAt(0.0).a * fadeCover(vShare, 0.0) < 0.5) discard;',
}

/** Materials of grown plants and of pictures, each with the one that draws its shadow. */
export function floraMaterials(fine: boolean) {
  const lit = (patch: MaterialPatch) =>
    patchMaterial(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, alphaToCoverage: fine }), patch)
  const shade = (patch: MaterialPatch) => patchMaterial(new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }), patch)
  return { near: lit(nearPatch(fine)), nearShade: shade(nearShadePatch), far: lit(farPatch(fine)), farShade: shade(farShadePatch) }
}
