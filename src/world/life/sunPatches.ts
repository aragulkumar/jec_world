/**
 * The shade of people and vehicles where no shadow map shows it: everywhere on phones, and far from
 * the viewer elsewhere. Each is one patch on the ground, the shape that a box or an upright person
 * sweeps out away from the sun. The patch keeps the light of sky and lamps and takes the sun's, and
 * only where the sun gets to at all.
 */
import * as THREE from 'three'
import { LIGHT_PARS } from '../light/lightShader'
import { patchMaterial } from '../materials/patch'

const FORM = /* glsl */ `
varying vec2 vFlat;
/** half width and half length, and the way its top throws its shade, in its own frame */
flat varying vec4 vForm;
flat varying float vPerson;`

const VERTEX = /* glsl */ `
{
  vec3 size = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
  // A sun on the horizon throws shade without end.
  vec2 away = -sunWay.xz / max(sunWay.y, 0.11) * size.y;
  vec2 sweep = vec2(dot(away, instanceMatrix[0].xz) / size.x, dot(away, instanceMatrix[2].xz) / size.z);
  vForm = vec4(size.xz, sweep);
  vPerson = size.x < 0.3 && size.y > 1.0 ? 1.0 : 0.0;
  vFlat = mix(min(-size.xz, sweep - size.xz) - 0.25, max(size.xz, sweep + size.xz) + 0.25, position.xz * 0.5 + 0.5);
  transformed = vec3(vFlat.x / size.x, 0.0, vFlat.y / size.z);
}`

const SHARE = /* glsl */ `
{
  vec2 sweep = vForm.zw;
  float long_ = max(length(sweep), 0.001);
  vec2 way = sweep / long_;
  float along = dot(vFlat, way);
  float side = abs(vFlat.x * way.y - vFlat.y * way.x);
  float high = clamp(along / long_, 0.0, 1.0);
  float off;
  if (vPerson > 0.5) {
    // Legs, trunk with arms, neck and head.
    float half_ = mix(0.13, 0.225, smoothstep(0.4, 0.52, high));
    half_ = mix(half_, 0.055, smoothstep(0.8, 0.85, high));
    half_ = mix(half_, 0.1, smoothstep(0.87, 0.9, high));
    off = max(side - half_, max(along - long_, -along - 0.12));
  } else {
    vec2 body = vForm.xy;
    off = max(side - body.x * abs(way.y) - body.y * abs(way.x), max(abs(vFlat.x - sweep.x * 0.5) - body.x - abs(sweep.x) * 0.5, abs(vFlat.y - sweep.y * 0.5) - body.y - abs(sweep.y) * 0.5));
  }
  float soft = 0.05 + 0.02 * high * long_ + 0.7 * fwidth(off);
  float share = 1.0 - smoothstep(-soft, soft, off);
  #ifdef FINE_LIGHT
    // The map of moving things draws them where it reaches.
    if (shadeSize[2].y > 0.0) {
      vec3 life = (shadeAt[2] * vec4(vPlace, 1.0)).xyz;
      share *= smoothstep(0.47, 0.49, max(abs(life.x - 0.5), abs(life.y - 0.5)));
    }
  #endif
  if (share < 0.004) discard;
  const vec3 up = vec3(0.0, 1.0, 0.0);
  vec3 kept = skyOn(up) * 0.92 + lampsAt(vPlace, up);
  kept /= kept + sunLight * max(sunWay.y, 0.0) * sunShade(vPlace, up);
  share *= exp(-airLoss.g * distance(vPlace, cameraPosition));
  outgoingLight = mix(vec3(1.0), kept, share);
}`

export const sunPatchMaterial = () =>
  patchMaterial(
    new THREE.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.ZeroFactor,
      blendDst: THREE.SrcColorFactor,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    }),
    { key: 'sun-patch', share: true, vertexPars: `uniform vec3 sunWay;${FORM}`, vertexShape: VERTEX, fragmentPars: `${LIGHT_PARS}${FORM}`, output: SHARE },
  )

export class SunPatches {
  readonly mesh: THREE.InstancedMesh
  private readonly matrix = new THREE.Matrix4()
  private readonly place = new THREE.Vector3()
  private readonly turn = new THREE.Quaternion()
  private readonly size = new THREE.Vector3()

  constructor(capacity: number) {
    const quad = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2)
    this.mesh = new THREE.InstancedMesh(quad, sunPatchMaterial(), capacity)
    this.mesh.name = 'sun-patches'
    this.mesh.frustumCulled = false
    this.mesh.count = 0
  }

  reset() {
    this.mesh.count = 0
  }

  /** Something this wide, long and tall that stands at a place and faces `heading`. */
  add(x: number, y: number, z: number, heading: number, width: number, length: number, tall: number) {
    const { mesh } = this
    if (mesh.count >= mesh.instanceMatrix.count) return
    this.turn.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, Math.PI - heading)
    mesh.setMatrixAt(mesh.count, this.matrix.compose(this.place.set(x, y + 0.015, z), this.turn, this.size.set(width / 2, tall, length / 2)))
    mesh.count += 1
  }

  commit() {
    this.mesh.visible = this.mesh.count > 0
    this.mesh.instanceMatrix.needsUpdate = true
  }

  dispose() {
    this.mesh.geometry.dispose()
    ;(this.mesh.material as THREE.Material).dispose()
    this.mesh.dispose()
  }
}
