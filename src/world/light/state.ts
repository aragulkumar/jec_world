/**
 * The light as every material reads it. These objects are shared by all compiled programs: a value
 * written here once reaches everything that is drawn.
 */
import * as THREE from 'three'

/** Half-width of the ground the surround maps cover, around the middle of the campus. */
export const SURROUND_M = 480
/** The skyline is kept for eyes at 0, 3, 9 and 21 m above the ground. */
export const RIM_LAYERS = 4

// Lists are plain rows of numbers: three sends those as they are, but copies lists of vectors anew for every material.
export const lightUniforms = {
  /** towards the sun or the moon, in world axes */
  sunWay: { value: new THREE.Vector3(0, 1, 0) },
  /** its light on a surface that faces it */
  sunLight: { value: new THREE.Vector3() },
  /** light the open sky sheds on a surface, by its normal */
  skyLight: { value: new Float32Array(9 * 3) },
  /** light on open, level ground */
  groundLight: { value: new THREE.Vector3() },
  /** share lost to the haze per metre */
  airLoss: { value: new THREE.Vector3() },
  /** the clear sky, see scattering.ts */
  skyMap: { value: null as THREE.Texture | null },
  /** lift of the deepest shades by the film curve */
  filmOpened: { value: 0 },
  /** how clearly stars show */
  stars: { value: 0 },

  /** sunlight, light of the sky and light from the ground as they reach the clouds */
  cloudLight: { value: new Float32Array(3 * 3) },
  /** a small picture of the clouds in the whole sky, for whatever mirrors them */
  cloudMirror: { value: null as THREE.Texture | null },
  /** share of the sun that comes through the clouds, by place on the ground */
  cloudShade: { value: null as THREE.Texture | null },
  /** where that picture lies now, copies of it to a metre, and how deep the shade goes */
  cloudShadeAt: { value: new THREE.Vector4(0, 0, 0, 0) },

  /** depth seen from the sun, one map above the other: around the viewer, over the whole campus, and of what moves */
  shadeMap: { value: null as THREE.Texture | null },
  /** one texel as a share of the whole picture */
  shadeTexel: { value: new THREE.Vector2(1, 1) },
  /** from the world to the axes of the light, which all of them share */
  shadeTurn: { value: new Float32Array(9) },
  /**
   * What each of them shows of that, in two rows: texels to a metre across and along, depth to a metre, half
   * its texels; then where the world's middle lies, in texels from the middle of the map and in depth, and
   * the row of the picture its own middle is in.
   */
  shadeMaps: { value: new Float32Array(3 * 8) },

  /** see surround.ts */
  rimMap: { value: null as THREE.Texture | null },
  floorMap: { value: null as THREE.Texture | null },
  /** light sent back by walls that stand to the east, south, west and north */
  wallLight: { value: new Float32Array(4 * 3) },
  /** 1 once the surround maps are painted */
  surroundOn: { value: 0 },

  /** street lamps, see lamps.ts */
  lampGrid: { value: null as THREE.Texture | null },
  lampList: { value: null as THREE.Texture | null },
  lampLevel: { value: 0 },
  /** the four of a cell; as a number in the code the driver would write each of them out, in every program */
  lampsMost: { value: 4 },
  /** share of rooms with their lamps on, and how bright those are */
  roomLamps: { value: new THREE.Vector2() },

  /** headlamps that are on, see beams.ts */
  beams: { value: 0 },
  beamFrom: { value: new Float32Array(4 * 4) },
  beamWay: { value: new Float32Array(4 * 3) },

  /** 1 keeps the share of soft light in the picture's alpha, for the picture stage; 0 leaves it opaque */
  softKept: { value: 0 },
}
