/** Poses people on the graphics card and gives cloth, skin and hair their look. */
import type * as THREE from 'three'
import type { MaterialPatch } from '../materials/patch'
import { SLOT } from './body'
import { BONE, BONE_COUNT } from './skeleton'

/** Meshes that make up one person: body, hair, bag, what hangs round the neck, what is in the hand. */
export const PARTS = 5
/** Texels of a person in the pose texture, turn and joint of every bone, and how many people share a row. */
export const POSE_WIDTH = BONE_COUNT * 2
export const PER_ROW = 16

/**
 * Each point turns about one joint, by a mix of the turns of the two bones that meet there, so knees
 * and elbows stay round however far they bend. Colours travel in the fourth value of the joints.
 */
const POSE = /* glsl */ `
attribute vec4 aBone;
attribute vec3 aCloth;
uniform sampler2D peoplePose;
vec4 bodyTurn;
vec4 bodyJoint;
ivec2 person;
vec4 ofPerson(int column) {
  return texelFetch(peoplePose, ivec2(person.x + column, person.y), 0);
}
vec3 turnedBy(vec4 q, vec3 v) {
  return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v);
}
void readPose() {
  vec4 from = ofPerson(int(aBone.x) * 2);
  vec4 to = ofPerson(int(aBone.y) * 2);
  float turned = dot(from, to);
  float share = aBone.z / 255.0;
  // The front of a shirt lies over the thighs of someone who sits.
  if (int(aBone.x) == ${BONE.hips} && int(aBone.y) >= ${BONE.thighL} && position.z > 0.0)
    share = mix(share, smoothstep(0.12, -0.05, position.y) * 0.85, smoothstep(0.93, 0.78, abs(turned)));
  bodyTurn = normalize(mix(from, turned < 0.0 ? -to : to, share));
  bodyJoint = ofPerson(int(aBone.y) * 2 + 1);
}`

const PLACE = 'transformed = bodyJoint.xyz + turnedBy(bodyTurn, position);'
const READ = /* glsl */ `
int number = int(getIndirectIndex(gl_DrawID)) / ${PARTS};
person = ivec2((number % ${PER_ROW}) * ${POSE_WIDTH}, number / ${PER_ROW});
readPose();`

const LOOK_PARS = /* glsl */ `
varying vec3 vTint;
varying vec3 vCloth;
flat varying vec4 vWear;
flat varying vec3 vTrim;`

const PATTERN = /* glsl */ `
${LOOK_PARS}
/** 1 on the line of a pattern that repeats every 1; blurs to its mean where it is finer than the picture. */
float lineAt(float at, float wide) {
  float pixel = fwidth(at);
  float edge = abs(fract(at) - 0.5);
  return mix(smoothstep(wide * 0.5 + pixel, wide * 0.5 - pixel, edge), wide, smoothstep(0.25, 0.6, pixel));
}
/** Soft spot on both sides of a face, in metres round and up from its middle. */
float spotAt(vec2 middle, vec2 size) {
  vec2 off = (vec2(abs(vCloth.x), vCloth.y) - middle) / size;
  float far = length(off);
  return 1.0 - smoothstep(1.0 - fwidth(far), 1.0 + fwidth(far), far);
}`

const COLOR = /* glsl */ `
int slot = int(vWear.x + 0.5);
diffuseColor.rgb *= vTint;
/** 1 on the crest of a fold in the cloth, 0 at its foot; strands of hair likewise */
float crest = 0.5;
if (slot == ${SLOT.hair}) {
  crest = macroAt(vec2(vCloth.x * 4.0, vCloth.y * 0.9)).z;
  diffuseColor.rgb *= 0.45 + 1.1 * crest;
}
if (slot == ${SLOT.top} && vWear.y > 3.5) {
  // A small white emblem on the left breast; sleeves have the same places on their cloth.
  float off = length((vCloth.xy - vec2(0.088, 1.312)) / vec2(0.017, 0.014));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78), (0.85 - vWear.w) * (1.0 - smoothstep(0.8, 1.15, off)));
} else if (slot == ${SLOT.top} && vWear.y > 0.5) {
  vec2 at = vCloth.xy;
  float line = vWear.y < 1.5 ? lineAt(at.x / 0.034, 0.22)
    : vWear.y < 2.5 ? max(lineAt(at.x / 0.042, 0.28), lineAt(at.y / 0.042, 0.28)) * 0.55 + 0.45 * lineAt(at.x / 0.042, 0.28) * lineAt(at.y / 0.042, 0.28)
    : (1.0 - smoothstep(0.1, 0.16, length(fract(vec2(at.x / 0.06 + 0.5 * floor(at.y / 0.045), at.y / 0.045)) - 0.5))) * (1.0 - smoothstep(0.012, 0.05, fwidth(at.y)));
  diffuseColor.rgb = mix(diffuseColor.rgb, vTrim, line * 0.72);
}
if (slot == ${SLOT.face}) {
  // The same plain face for everybody.
  float eye = spotAt(vec2(0.0345, 1.6185), vec2(0.0118, 0.0052));
  float iris = spotAt(vec2(0.0345, 1.619), vec2(0.0052, 0.0056));
  float lid = spotAt(vec2(0.0345, 1.624), vec2(0.0138, 0.0034));
  float brow = spotAt(vec2(0.037, 1.6385), vec2(0.0178, 0.0032));
  float lips = spotAt(vec2(0.0, 1.5405), vec2(0.0235, 0.0068));
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.78, 0.5, 0.5), lips * 0.75);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.5, 0.47, 0.44), eye * 0.8);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.018, 0.012, 0.01), max(iris * eye, max(lid * 0.8, brow * 0.75)));
}`

/** Cloth lies in soft folds: slantwise round the body, nearly level round a leg. */
const FOLDS = /* glsl */ `
if (slot <= ${SLOT.trousers}) {
  vec2 way = slot == ${SLOT.top} ? vec2(0.78, 0.62) : vec2(0.5, 0.2);
  vec2 at = vec2(abs(vCloth.x), vCloth.y);
  crest = macroAt(vec2(dot(at, way) / 1.9, dot(at, vec2(-way.y, way.x)) / 0.55) + vWear.z * 7.0).y;
  // Tilts the surface by how fast the folds rise from one pixel to the next.
  vec3 px = dFdx(-vViewPosition);
  vec3 py = dFdy(-vViewPosition);
  vec3 a = cross(py, normal);
  vec3 b = cross(normal, px);
  float area = dot(px, a);
  normal = normalize(abs(area) * normal - sign(area) * 0.02 * (dFdx(crest) * a + dFdy(crest) * b));
}`

/** Skin lets light through a little; cloth has a soft sheen at its edge; folds and undersides are dark. */
const LIGHT = /* glsl */ `
{
  float open_ = vCloth.z * mix(1.0, 0.55 + 0.9 * crest, slot <= ${SLOT.trousers} ? 0.7 : 0.0);
  reflectedLight.indirectDiffuse *= open_;
  reflectedLight.indirectSpecular *= open_ * open_;
  reflectedLight.directDiffuse *= mix(0.7, 1.0, open_);
  float facing = dot(placeNormal, sunWay);
  if (slot == ${SLOT.skin} || slot == ${SLOT.face}) {
    float under = smoothstep(-0.35, 0.25, facing) - clamp(facing, 0.0, 1.0);
    reflectedLight.directDiffuse += sunLight * sunOpen * RECIPROCAL_PI * diffuseColor.rgb * vec3(0.3, 0.12, 0.08) * max(under, 0.0);
  } else if (slot <= ${SLOT.trousers}) {
    float rim = pow(1.0 - saturate(dot(normal, geometryViewDir)), 4.0);
    reflectedLight.indirectDiffuse *= 1.0 + 0.5 * rim;
  }
  if (slot == ${SLOT.screen}) totalEmissiveRadiance += vec3(0.32, 0.4, 0.5);
}`

export const peoplePatch = (pose: THREE.IUniform): MaterialPatch => ({
  key: 'people',
  uniforms: { peoplePose: pose },
  vertexPars: `${POSE}${LOOK_PARS}
vec3 unpackTint(float packed) {
  float r = floor(packed / 65536.0);
  float g = floor((packed - r * 65536.0) / 256.0);
  float b = packed - r * 65536.0 - g * 256.0;
  return pow(vec3(r, g, b) / 255.0, vec3(2.2));
}`,
  vertexNormal: `${READ}\nobjectNormal = turnedBy(bodyTurn, objectNormal);`,
  vertexShape: /* glsl */ `
${PLACE}
{
  int slot = int(aBone.w + 0.5);
  vTint = unpackTint(ofPerson((slot == ${SLOT.face} ? ${SLOT.skin} : slot) * 2 + 1).w);
  vTrim = unpackTint(ofPerson(${SLOT.trim} * 2 + 1).w);
  vCloth = aCloth;
  vWear = vec4(aBone.w, ofPerson(${2 * 11 + 1}).w, fract(ofPerson(1).w * 0.0137), aBone.x >= ${BONE.armL.toFixed(1)} && aBone.x <= ${BONE.handR.toFixed(1)} ? 0.85 : 0.0);
}`,
  fragmentPars: PATTERN,
  color: COLOR,
  rough: `roughnessFactor = slot <= ${SLOT.trousers} ? 0.92 : slot == ${SLOT.skin} || slot == ${SLOT.face} ? 0.52 : slot == ${SLOT.hair} ? 0.52 : slot == ${SLOT.shoes} ? 0.5 : slot == ${SLOT.screen} ? 0.12 : 0.75;`,
  normal: FOLDS,
  light: LIGHT,
})

/** The same movement for the shadow map. */
export const peopleShade = (pose: THREE.IUniform): MaterialPatch => ({
  key: 'people-shade',
  uniforms: { peoplePose: pose },
  vertexPars: POSE,
  vertexShape: `${READ}\n${PLACE}`,
})
