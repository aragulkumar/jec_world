/**
 * Signs, flags, jets of water, nets, the gilding of the gate and the traffic on the main road. Each of them is seen in
 * few pixels, but a shader program of its own, with all of the light in it, takes megabytes in the browser's graphics
 * process and a tenth of a second to compile. So they share one, in which the number `kind` tells them apart.
 */
import * as THREE from 'three'
import { TRAFFIC } from '../ground/highwayShader'
import { FILIGREE } from '../landmarks/gateLeaf'
import { CLOTH, SPRAY } from '../landmarks/motionShaders'
import { patchMaterial, type MaterialPatch } from './patch'

/** Painted boards and letters, lit a little by their own lamp after dark; `emissive` is how much of it falls on them. */
const SIGN: MaterialPatch = {
  key: 'sign',
  color: /* glsl */ `
diffuseColor *= texture2D(picture, vPicture);
// Only free letters are cut out, and seen from behind too.
if (diffuseColor.a < 0.4) discard;
totalEmissiveRadiance = diffuseColor.rgb * emissive * lampLevel * 0.16;`,
}

const NET: MaterialPatch = {
  key: 'net',
  color: /* glsl */ `
diffuseColor.rgb *= vTint;
diffuseColor.a *= texture2D(picture, vPicture).g;`,
}

/** What is drawn over what lies behind it stands last, what mirrors nothing first and last. */
const KINDS = [TRAFFIC, SIGN, CLOTH, FILIGREE, SPRAY, NET]
type Part = Exclude<keyof MaterialPatch, 'key' | 'uniforms' | 'share' | 'sun'>

/** The code of all of them for one place, each only for its own kind. */
const either = (part: Part) => KINDS.map((patch, kind) => (patch[part] ? `if (kind == ${kind}) {\n${patch[part]}\n}` : '')).filter(Boolean).join('\n')
/** Their declarations, a line each; what several of them need is declared once. */
const together = (part: Part) => [...new Set(KINDS.flatMap((patch) => (patch[part] ?? '').split('\n')))].join('\n')

const ODDS: MaterialPatch = {
  key: 'odds',
  uniforms: Object.assign({}, ...KINDS.map(({ uniforms }) => uniforms)),
  vertexPars: /* glsl */ `
uniform int kind;
attribute vec3 color;
varying vec2 vPicture;
varying vec3 vTint;
${together('vertexPars')}`,
  vertexNormal: either('vertexNormal'),
  vertexShape: `vPicture = uv;\nvTint = color;\n${either('vertexShape')}`,
  fragmentPars: /* glsl */ `
#define SOLID (kind < 3)
#define DULL (kind == 0 || kind > 3)
uniform int kind;
uniform sampler2D picture;
varying vec2 vPicture;
varying vec3 vTint;
${together('fragmentPars')}`,
  // Between the threads of a net there is nothing to light. Without this, nets seen close by cost half as much again.
  color: `${either('color')}\nif (!SOLID && diffuseColor.a < 0.002) discard;`,
  rough: either('rough'),
  metal: either('metal'),
  normal: either('normal'),
  output: either('output'),
}

function odd(patch: MaterialPatch, picture: THREE.Texture | null, look: THREE.MeshStandardMaterialParameters = {}) {
  const kind = KINDS.indexOf(patch)
  // Settings that are compiled into a program have to be the same for all. So nothing is left to three: neither the
  // picture nor the colour of a corner, and what is solid says that it is not blended instead of not being transparent.
  const material = new THREE.MeshStandardMaterial({
    ...(kind < 3 ? { blending: THREE.NoBlending } : { transparent: true, depthWrite: false, forceSinglePass: true }),
    side: THREE.DoubleSide,
    ...look,
  })
  return patchMaterial(material, { ...ODDS, uniforms: { ...ODDS.uniforms, kind: { value: kind }, picture: { value: picture } } })
}

export const trafficMaterial = () => odd(TRAFFIC, null)
export const signMaterial = (print: THREE.Texture, lit = 1) => odd(SIGN, print, { color: '#e8e6e0', emissive: new THREE.Color(lit, lit, lit), roughness: 0.55 })
/** motion: how far along the fly, the flag's phase, the ripple's size in metres */
export const clothMaterial = () => odd(CLOTH, null, { roughness: 0.8 })
export const filigreeMaterial = (drawing: THREE.Texture) => odd(FILIGREE, drawing)
/** motion: the jet's phase and which corner this is, 0 to 3 of the jet, 4 to 7 of the foam round its foot */
export const sprayMaterial = () => odd(SPRAY, null)
/** Blended rather than cut out, so a distant net fades to a faint screen instead of shimmering. */
export const netMaterial = (threads: THREE.Texture) => odd(NET, threads)
