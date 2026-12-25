/**
 * Draws any number of vehicles with a fixed handful of instanced meshes: body paint and trim per
 * kind, and shared wheels, lamps, contact shade and a simple far form.
 */
import * as THREE from 'three'
import type { VehicleKind } from '../../contracts'
import { VEHICLE_SPECS } from '../../sim/vehicle'
import { contactShade } from '../textures'
import type { FleetVehicle } from './store'
import { box, merge, VEHICLE_MODELS, wheelGeometry, type VehicleModel } from './vehicleModels'

const KINDS = Object.keys(VEHICLE_SPECS) as VehicleKind[]
/** Road surface height the wheels stand on. */
const ROAD_Y = 0.2

export interface LightState {
  /** headlamps on */
  dark: boolean
}

export class VehicleRenderer {
  readonly group = new THREE.Group()
  private readonly models = new Map<VehicleKind, VehicleModel>()
  private readonly bodies = new Map<VehicleKind, [THREE.InstancedMesh, THREE.InstancedMesh]>()
  private readonly wheels: THREE.InstancedMesh
  private readonly lamps: THREE.InstancedMesh
  private readonly shade: THREE.InstancedMesh
  private readonly far: THREE.InstancedMesh
  private readonly spins = new Map<string, number>()
  private readonly disposables: { dispose: () => void }[] = []
  private readonly root = new THREE.Matrix4()
  private readonly local = new THREE.Matrix4()
  private readonly matrix = new THREE.Matrix4()
  private readonly position = new THREE.Vector3()
  private readonly scale = new THREE.Vector3()
  private readonly quaternion = new THREE.Quaternion()
  private readonly euler = new THREE.Euler(0, 0, 0, 'YXZ')
  private readonly color = new THREE.Color()

  constructor(capacity: number) {
    this.group.name = 'vehicles'
    const keep = <T extends { dispose: () => void }>(item: T) => {
      this.disposables.push(item)
      return item
    }
    const paint = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.15 }))
    const trim = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.2, side: THREE.DoubleSide }))
    const mesh = (name: string, geometry: THREE.BufferGeometry, material: THREE.Material, count: number) => {
      const instanced = new THREE.InstancedMesh(keep(geometry), material, count)
      instanced.name = name
      instanced.frustumCulled = false
      instanced.count = 0
      keep(instanced)
      this.group.add(instanced)
      return instanced
    }
    for (const kind of KINDS) {
      const model = VEHICLE_MODELS[kind]?.()
      if (!model) continue
      this.models.set(kind, model)
      this.bodies.set(kind, [mesh(`${kind}-paint`, model.paint, paint, capacity), mesh(`${kind}-trim`, model.trim, trim, capacity)])
    }
    this.wheels = mesh('wheels', wheelGeometry(), trim, capacity * 6)
    this.lamps = mesh('vehicle-lamps', new THREE.BoxGeometry(1, 1, 0.04), keep(new THREE.MeshBasicMaterial({ toneMapped: false })), capacity * 4)
    const map = keep(contactShade())
    this.shade = mesh(
      'vehicle-shade',
      new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      keep(new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false })),
      capacity,
    )
    // A body and cabin in unit size, for vehicles too far away to show shape.
    this.far = mesh('far-vehicles', merge([box(1, 0.45, 1, 0, 0.42, 0), box(0.9, 0.36, 0.55, 0, 0.82, -0.06)]), paint, capacity)
  }

  private add(mesh: THREE.InstancedMesh, transform: THREE.Matrix4, hex?: string) {
    if (mesh.count >= mesh.instanceMatrix.count) return
    mesh.setMatrixAt(mesh.count, transform)
    if (hex) mesh.setColorAt(mesh.count, this.color.set(hex))
    mesh.count += 1
  }

  /** `detailM` is how far from (x, z) vehicles keep their full shape. */
  update(vehicles: Iterable<FleetVehicle>, x: number, z: number, detailM: number, dark: boolean, dt: number) {
    for (const child of this.group.children) (child as THREE.InstancedMesh).count = 0
    for (const vehicle of vehicles) {
      const spec = VEHICLE_SPECS[vehicle.kind]
      const model = this.models.get(vehicle.kind)
      const spin = (this.spins.get(vehicle.id) ?? 0) + vehicle.speed * dt
      this.spins.set(vehicle.id, spin)
      this.quaternion.setFromEuler(this.euler.set(0, Math.PI - vehicle.heading, 0))
      this.root.compose(this.position.set(vehicle.x, ROAD_Y, vehicle.z), this.quaternion, this.scale.set(1, 1, 1))

      this.local.makeScale(spec.widthM * 1.5, 1, spec.lengthM * 1.2).setPosition(0, 0.12, 0)
      this.add(this.shade, this.matrix.multiplyMatrices(this.root, this.local))

      if (!model || Math.hypot(vehicle.x - x, vehicle.z - z) > detailM) {
        this.local.makeScale(spec.widthM, spec.heightM, spec.lengthM)
        this.add(this.far, this.matrix.multiplyMatrices(this.root, this.local), vehicle.colour)
        continue
      }
      const [paint, trim] = this.bodies.get(vehicle.kind) as [THREE.InstancedMesh, THREE.InstancedMesh]
      this.add(paint, this.root, vehicle.colour)
      this.add(trim, this.root)
      for (const wheel of model.wheels) {
        // Local +Z is forward, so steering right is a negative turn about Y.
        this.euler.set(spin / wheel.radius, wheel.steers ? -vehicle.steer : 0, 0)
        this.quaternion.setFromEuler(this.euler)
        this.local.compose(this.position.set(wheel.x, wheel.y, wheel.z), this.quaternion, this.scale.set(wheel.width, wheel.radius, wheel.radius))
        this.add(this.wheels, this.matrix.multiplyMatrices(this.root, this.local))
      }
      for (const lamp of model.lamps) {
        this.local.makeScale(lamp.w, lamp.h, 1).setPosition(lamp.x, lamp.y, lamp.z)
        const hex = lamp.kind === 'head' ? (dark ? '#fff3c4' : '#d8dde0') : vehicle.braking ? '#ff2a1a' : dark ? '#a3150e' : '#7c1a14'
        this.add(this.lamps, this.matrix.multiplyMatrices(this.root, this.local), hex)
      }
    }
    for (const child of this.group.children) {
      const mesh = child as THREE.InstancedMesh
      mesh.visible = mesh.count > 0
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
  }

  dispose() {
    for (const item of this.disposables) item.dispose()
  }
}
