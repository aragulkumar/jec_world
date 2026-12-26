/** One triangle that covers a whole picture, for painting textures and for the last steps of a picture. */
import * as THREE from 'three'

const FULL = /* glsl */ `
in vec3 position;
out vec2 spot;
void main() {
  spot = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`

export const painterOf = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) =>
  new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: FULL, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false })

export class Sheet {
  private readonly mesh = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(
    new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)),
  )
  private readonly scene = new THREE.Scene()
  private readonly camera = new THREE.Camera()

  constructor() {
    this.mesh.frustumCulled = false
    this.scene.add(this.mesh)
  }

  /** `target`: null for the screen. */
  paint(gl: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget | null, painter: THREE.Material, layer = 0) {
    const before = gl.getRenderTarget()
    this.mesh.material = painter
    gl.setRenderTarget(target, layer)
    gl.render(this.scene, this.camera)
    gl.setRenderTarget(before)
  }

  dispose() {
    this.mesh.geometry.dispose()
  }
}
