/** The material of all building walls; what it draws is described in facadeShader.ts. */
import * as THREE from 'three'
import { patchMaterial } from '../materials/patch'
import { SURFACE_LIGHT, SURFACE_METAL, SURFACE_NORMAL, SURFACE_ROUGH, surfaceUniforms } from '../materials/surfaceShader'
import { FACADE_COLOR, FACADE_OUTPUT, FACADE_PARS, FACADE_VERTEX_MAIN, FACADE_VERTEX_PARS, TABLE } from './facadeShader'

export interface FacadeMaterials {
  wall: THREE.MeshStandardMaterial
  selected: THREE.MeshStandardMaterial
}

export function facadeMaterials(highlight: string): FacadeMaterials {
  const uniforms = { ...surfaceUniforms, facadeTable: { value: TABLE } }
  const make = () =>
    patchMaterial(Object.assign(new THREE.MeshStandardMaterial({ vertexColors: true }), { defines: { STANDARD: '', USE_PANEL: '' } }), {
      key: 'facade',
      uniforms,
      vertexPars: FACADE_VERTEX_PARS,
      vertexMain: FACADE_VERTEX_MAIN,
      fragmentPars: FACADE_PARS,
      color: FACADE_COLOR,
      rough: SURFACE_ROUGH,
      metal: SURFACE_METAL,
      normal: SURFACE_NORMAL,
      light: SURFACE_LIGHT,
      output: FACADE_OUTPUT,
    })
  const wall = make()
  const selected = make()
  selected.emissive.set(highlight)
  // Pale walls need less than the generic buildings to stand out.
  selected.emissiveIntensity = 0.17
  return { wall, selected }
}
