/** The material of all building walls; what it draws is described in facadeShader.ts. */
import * as THREE from 'three'
import type { Lighting } from '../../contracts'
import { patchMaterial } from '../materials/patch'
import { SURFACE_LIGHT, SURFACE_METAL, SURFACE_NORMAL, SURFACE_ROUGH, surfaceUniforms } from '../materials/surfaceShader'
import { FACADE_COLOR, FACADE_OUTPUT, FACADE_PARS, FACADE_VERTEX_MAIN, FACADE_VERTEX_PARS, TABLE } from './facadeShader'

/** Share of rooms with their lamps on, and how bright those are. */
const LAMPS: Record<Lighting, THREE.Vector2> = {
  day: new THREE.Vector2(0, 0),
  dusk: new THREE.Vector2(0.34, 0.5),
  night: new THREE.Vector2(0.4, 0.85),
}

export interface FacadeMaterials {
  wall: THREE.MeshStandardMaterial
  selected: THREE.MeshStandardMaterial
  setLighting: (lighting: Lighting) => void
}

export function facadeMaterials(highlight: string): FacadeMaterials {
  const uniforms = { ...surfaceUniforms, facadeTable: { value: TABLE }, facadeLamp: { value: LAMPS.day.clone() } }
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
  return { wall, selected, setLighting: (lighting) => uniforms.facadeLamp.value.copy(LAMPS[lighting]) }
}
