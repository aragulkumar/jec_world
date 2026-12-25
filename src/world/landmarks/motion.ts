/** Vertex-shader motion for the flags and jets, all driven by one clock. */
import * as THREE from 'three'

/** Where the wind blows the flags: a little east of north, in the heading convention. */
export const WIND = 0.35

/** Seconds of movement shown so far. Holding it still holds every flag and jet still. */
export const motionClock = { value: 0 }

function animated<T extends THREE.Material>(material: T, key: string, move: string, uniforms: Record<string, THREE.IUniform> = {}): T {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, { uTime: motionClock })
    const declare = Object.entries(uniforms)
      .map(([name, { value }]) => `uniform ${value instanceof THREE.Vector3 ? 'vec3' : 'float'} ${name};`)
      .join('\n')
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec3 motion;\nuniform float uTime;\n${declare}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${move}`)
  }
  material.customProgramCacheKey = () => key
  return material
}

/** motion: how far along the fly, the flag's phase, the ripple's size in metres. */
export function clothMaterial(): THREE.MeshStandardMaterial {
  return animated(
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide, flatShading: true }),
    'landmark-cloth',
    `float wave = sin(motion.x * 8.0 - uTime * 5.0 + motion.y);
    transformed += uAcross * (wave * motion.z * motion.x);
    transformed.y += sin(motion.x * 5.0 - uTime * 3.3 + motion.y) * motion.z * 0.45 * motion.x;`,
    { uAcross: { value: new THREE.Vector3(Math.cos(WIND), 0, Math.sin(WIND)) } },
  )
}

/** motion: the jet's phase and the height of its nozzle. */
export function sprayMaterial(): THREE.MeshStandardMaterial {
  return animated(
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, transparent: true, opacity: 0.8 }),
    'landmark-spray',
    `float lift = 0.72 + 0.28 * sin(uTime * 4.0 + motion.x) + 0.08 * sin(uTime * 11.0 + motion.x * 3.0);
    transformed.y = motion.y + (transformed.y - motion.y) * lift;`,
  )
}
