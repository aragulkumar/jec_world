/** Vertex-shader motion for the flags and jets, all driven by one clock. */
import * as THREE from 'three'
import { patchMaterial, type MaterialPatch } from '../materials/patch'
import { motionClock, WIND } from '../wind'

const MOTION_PARS = 'attribute vec3 motion;\nuniform float uTime;'

const CLOTH: MaterialPatch = {
  key: 'cloth',
  uniforms: { uTime: motionClock, uAcross: { value: new THREE.Vector3(Math.cos(WIND), 0, Math.sin(WIND)) } },
  vertexPars: `${MOTION_PARS}\nuniform vec3 uAcross;`,
  vertexShape: /* glsl */ `
float wave = sin(motion.x * 8.0 - uTime * 5.0 + motion.y);
transformed += uAcross * (wave * motion.z * motion.x);
transformed.y += sin(motion.x * 5.0 - uTime * 3.3 + motion.y) * motion.z * 0.45 * motion.x;`,
}

/** Half the width of the upright face a jet is drawn on, and its height, in metres. */
const JET_M = [0.17, 0.92]

const SPRAY: MaterialPatch = {
  key: 'spray',
  uniforms: { uTime: motionClock },
  vertexPars: `${MOTION_PARS}\nvarying vec4 vJet;`,
  vertexShape: /* glsl */ `
int corner = int(motion.y + 0.5);
bool foam = corner > 3;
corner -= foam ? 4 : 0;
vJet = vec4(corner == 1 || corner == 2 ? 1.0 : -1.0, corner > 1 ? 1.0 : foam ? -1.0 : 0.0, motion.x, foam ? 1.0 : 0.0);
if (!foam) {
  // Stands on its nozzle and turns to the viewer.
  float lift = 0.78 + 0.2 * sin(uTime * 4.0 + motion.x) + 0.05 * sin(uTime * 11.0 + motion.x * 3.0);
  transformed += normalize(vec3(cameraPosition.z - transformed.z, 0.0, transformed.x - cameraPosition.x)) * (vJet.x * ${JET_M[0].toFixed(2)});
  transformed.y += vJet.y * ${JET_M[1].toFixed(2)} * lift;
}`,
  fragmentPars: 'varying vec4 vJet;\nuniform float uTime;',
  color: /* glsl */ `
{
  /** 1 where single drops can be told apart, 0 where only their mean is left */
  float near = 1.0 - smoothstep(0.08, 0.3, fwidth(vJet.x));
  float thick;
  if (vJet.w > 0.5) {
    float off = length(vJet.xy);
    float ring = 0.5 + 0.5 * sin(off * 24.0 - uTime * 9.0 + vJet.z * 5.0);
    float froth = macroAt(vJet.xy * 0.31 + vec2(vJet.z, uTime * 0.11)).y;
    thick = smoothstep(1.0, 0.12, off) * mix(0.3, smoothstep(0.42, 0.7, froth * 0.75 + ring * 0.25), near) * 0.85;
  } else {
    float off = abs(vJet.x);
    float high = vJet.y / 0.86;
    // It shoots up through the middle and falls back round it in drops.
    float rising = macroAt(vec2(vJet.x * 0.2 + vJet.z, vJet.y * 0.3 - uTime * 0.7)).y - 0.5;
    float falling = macroAt(vec2(vJet.x * 0.42 + vJet.z * 1.7, vJet.y * 0.3 + uTime * 0.45)).y;
    float core = 0.08 + 0.14 * high * high;
    float column = smoothstep(core * 1.7, core * 0.4, off + rising * 0.25 * high) * smoothstep(1.08, 0.9, high + rising * 0.5);
    float reach = 0.14 + 0.66 * sqrt(max(1.0 - high, 0.0));
    float veil = smoothstep(reach, reach * 0.35, off) * smoothstep(1.05, 0.85, high) * mix(0.3, smoothstep(0.5, 0.68, falling), near);
    thick = max(column * 0.9, veil * 0.65);
  }
  diffuseColor.a = thick;
}`,
}

/** motion: how far along the fly, the flag's phase, the ripple's size in metres. */
export const clothMaterial = () =>
  patchMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide, flatShading: true }), CLOTH)

/** What the shadow map draws in its place, waving the same way. */
export const clothShade = () => patchMaterial(new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }), CLOTH)

/** motion: the jet's phase and which corner this is, 0 to 3 of the jet, 4 to 7 of the foam round its foot. */
export const sprayMaterial = () => patchMaterial(new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, depthWrite: false }), SPRAY)
