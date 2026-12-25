/**
 * In walk mode, tree crowns that would come between the follow camera and the student are folded
 * away, so the view never ends up inside foliage.
 */
import * as THREE from 'three'

/** Written by the walk controller; `active` is 0 in orbit mode, where every tree stays. */
export const canopyView = {
  active: { value: 0 },
  head: { value: new THREE.Vector3() },
}

/** `spread` scales an instance's width up to the crown it carries, so trunks fold with their leaves. */
export function clearForCamera<T extends THREE.Material>(material: T, spread = 1): T {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.canopyActive = canopyView.active
    shader.uniforms.canopyHead = canopyView.head
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float canopyActive;\nuniform vec3 canopyHead;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
        if (canopyActive > 0.5) {
          vec3 crown = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
          vec3 sight = canopyHead - cameraPosition;
          float along = clamp(dot(crown - cameraPosition, sight) / max(dot(sight, sight), 0.001), 0.0, 1.0);
          // Ground distance to the sight line, against the crown's own radius.
          if (distance(crown.xz, (cameraPosition + sight * along).xz) < length(instanceMatrix[0].xyz) * ${spread.toFixed(1)} + 0.7) transformed *= 0.0;
        }
        #endif`,
      )
  }
  material.customProgramCacheKey = () => `canopy-${spread}`
  return material
}
