/**
 * Draws any number of vehicles with a fixed handful of instanced meshes: one body per kind (plus
 * glass and lettering where it has them), and shared wheels, lamps, contact shade and a far form.
 */
import * as THREE from 'three'
import type { VehicleKind } from '../../contracts'
import { VEHICLE_SPECS } from '../../sim/vehicle'
import type { People, PersonLook } from '../people'
import { contactShade } from '../textures'
import { box, merge, vehicleMaterial } from './shapes'
import { letteringTexture } from './signs'
import type { FleetVehicle } from './store'
import { surfaceY } from './surface'
import { VEHICLE_MODELS, wheelGeometry, type VehicleModel } from './vehicleModels'

const KINDS = Object.keys(VEHICLE_SPECS) as VehicleKind[]

interface Kind {
  model: VehicleModel
  body: THREE.InstancedMesh
  glass?: THREE.InstancedMesh
  signs?: THREE.InstancedMesh
}

export interface VehicleScene {
  /** where the camera is */
  viewer: THREE.Vector3
  /** how close a vehicle must be to the camera to keep its full shape */
  detailM: number
  /** headlamps on */
  dark: boolean
  dt: number
  /** who shows in this vehicle's seat, if anyone, and which crowd draws them */
  riderOf: (vehicle: FleetVehicle) => { look: PersonLook; crowd: People } | null
}

export class VehicleRenderer {
  readonly group = new THREE.Group()
  private readonly kinds = new Map<VehicleKind, Kind>()
  private readonly wheels: THREE.InstancedMesh
  private readonly lamps: THREE.InstancedMesh
  private readonly shade: THREE.InstancedMesh
  private readonly far: THREE.InstancedMesh
  /** how far each vehicle's wheels have rolled, and the height it is drawn at */
  private readonly tracks = new Map<string, { rolled: number; y: number }>()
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
    const mesh = (name: string, geometry: THREE.BufferGeometry, material: THREE.Material, count: number) => {
      const instanced = new THREE.InstancedMesh(keep(geometry), material, count)
      instanced.name = name
      instanced.frustumCulled = false
      instanced.count = 0
      keep(instanced)
      this.group.add(instanced)
      return instanced
    }
    const painted = keep(vehicleMaterial())
    const glass = keep(
      new THREE.MeshStandardMaterial({ color: '#22313d', roughness: 0.1, metalness: 0.6, transparent: true, opacity: 0.55, depthWrite: false }),
    )
    const lettering = keep(new THREE.MeshStandardMaterial({ map: keep(letteringTexture()), alphaTest: 0.4, roughness: 0.5 }))
    for (const kind of KINDS) {
      const model = VEHICLE_MODELS[kind]()
      this.kinds.set(kind, {
        model,
        body: mesh(`${kind}-body`, model.body, painted, capacity),
        glass: model.glass && mesh(`${kind}-glass`, model.glass, glass, capacity),
        signs: model.signs && mesh(`${kind}-signs`, model.signs, lettering, capacity),
      })
    }
    this.wheels = mesh('wheels', wheelGeometry(), painted, capacity * 4)
    this.lamps = mesh('vehicle-lamps', new THREE.BoxGeometry(1, 1, 0.04), keep(new THREE.MeshBasicMaterial({ toneMapped: false })), capacity * 4)
    this.shade = mesh(
      'vehicle-shade',
      new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      keep(
        new THREE.MeshBasicMaterial({
          map: keep(contactShade()),
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -4,
          polygonOffsetUnits: -4,
        }),
      ),
      capacity,
    )
    // Body, window band and roof in unit size, for vehicles too far away to show shape.
    this.far = mesh(
      'far-vehicles',
      merge([box(1, 0.4, 1, 0, 0.34, 0), box(0.94, 0.28, 0.84, 0, 0.68, -0.04, '#1c2730'), box(0.96, 0.16, 0.86, 0, 0.9, -0.04)]),
      painted,
      capacity,
    )
  }

  private add(mesh: THREE.InstancedMesh, transform: THREE.Matrix4, hex?: string) {
    if (mesh.count >= mesh.instanceMatrix.count) return
    mesh.setMatrixAt(mesh.count, transform)
    if (hex) mesh.setColorAt(mesh.count, this.color.set(hex))
    mesh.count += 1
  }

  update(vehicles: Iterable<FleetVehicle>, { viewer, detailM, dark, dt, riderOf }: VehicleScene) {
    for (const child of this.group.children) (child as THREE.InstancedMesh).count = 0
    for (const vehicle of vehicles) {
      const spec = VEHICLE_SPECS[vehicle.kind]
      const kind = this.kinds.get(vehicle.kind) as Kind
      const ground = surfaceY(vehicle.x, vehicle.z)
      const track = this.tracks.get(vehicle.id) ?? { rolled: 0, y: ground }
      this.tracks.set(vehicle.id, track)
      track.rolled += vehicle.speed * dt
      track.y += (ground - track.y) * Math.min(1, dt * 10)
      this.quaternion.setFromEuler(this.euler.set(0, Math.PI - vehicle.heading, 0))
      this.root.compose(this.position.set(vehicle.x, track.y, vehicle.z), this.quaternion, this.scale.set(1, 1, 1))

      this.local.makeScale(spec.widthM * 1.5, 1, spec.lengthM * 1.2).setPosition(0, 0.02, 0)
      this.add(this.shade, this.matrix.multiplyMatrices(this.root, this.local))

      if (viewer.distanceTo(this.position.set(vehicle.x, track.y, vehicle.z)) > detailM) {
        // Two-wheelers are mostly air, so their far form is much thinner than the space they need.
        const thin = spec.widthM < 1 ? 0.35 : 1
        this.local.makeScale(spec.widthM * thin, spec.heightM * (thin < 1 ? 0.75 : 1), spec.lengthM)
        this.add(this.far, this.matrix.multiplyMatrices(this.root, this.local), vehicle.colour)
        continue
      }
      const { model } = kind
      this.add(kind.body, this.root, vehicle.colour)
      if (kind.glass) this.add(kind.glass, this.root)
      if (kind.signs) this.add(kind.signs, this.root)
      for (const wheel of model.wheels) {
        // Local +Z is forward, so steering right is a negative turn about Y.
        this.euler.set(track.rolled / wheel.radius, wheel.steers ? -vehicle.steer : 0, 0)
        this.quaternion.setFromEuler(this.euler)
        this.local.compose(this.position.set(wheel.x, wheel.y, wheel.z), this.quaternion, this.scale.set(wheel.width, wheel.radius, wheel.radius))
        this.add(this.wheels, this.matrix.multiplyMatrices(this.root, this.local))
      }
      for (const lamp of model.lamps) {
        this.local.makeScale(lamp.w, lamp.h, 1).setPosition(lamp.x, lamp.y, lamp.z)
        const hex = lamp.kind === 'head' ? (dark ? '#fff3c4' : '#d8dde0') : vehicle.braking ? '#ff2a1a' : dark ? '#a3150e' : '#7c1a14'
        this.add(this.lamps, this.matrix.multiplyMatrices(this.root, this.local), hex)
      }
      const rider = model.seat && riderOf(vehicle)
      if (model.seat && rider) {
        const seat = this.position.set(model.seat.x, model.seat.y, model.seat.z).applyMatrix4(this.root)
        const pose = { x: seat.x, y: seat.y, z: seat.z, heading: vehicle.heading, phase: track.rolled * 2.4, amount: 0, kind: model.seat.pose }
        rider.crowd.add(rider.look, pose)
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
