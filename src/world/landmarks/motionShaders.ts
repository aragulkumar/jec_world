/** Vertex-shader motion for the flags and jets, all driven by one clock. */
import * as THREE from 'three'
import { patchMaterial, type MaterialPatch } from '../materials/patch'

/** Where the wind blows the flags: a little east of north, in the heading convention. */
export const WIND = 0.35

/** Seconds of movement shown so far. Holding it still holds every flag and jet still. */
export const motionClock = { value: 0 }

/** Whether plants stand near enough to the viewer to be seen moving; told by flora/Flora.tsx. */
export const breeze = { near: false }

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

const SPRAY: MaterialPatch = {
  key: 'spray',
  uniforms: { uTime: motionClock },
  vertexPars: MOTION_PARS,
  vertexShape: /* glsl */ `
float lift = 0.72 + 0.28 * sin(uTime * 4.0 + motion.x) + 0.08 * sin(uTime * 11.0 + motion.x * 3.0);
transformed.y = motion.y + (transformed.y - motion.y) * lift;`,
}

/** motion: how far along the fly, the flag's phase, the ripple's size in metres. */
export const clothMaterial = () =>
  patchMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide, flatShading: true }), CLOTH)

/** What the shadow map draws in its place, waving the same way. */
export const clothShade = () => patchMaterial(new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }), CLOTH)

/** motion: the jet's phase and the height of its nozzle. */
export const sprayMaterial = () =>
  patchMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, transparent: true, opacity: 0.8 }), SPRAY)
