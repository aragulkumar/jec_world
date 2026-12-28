/**
 * Draws any number of vehicles: one draw call for everything solid, one for the panes one can look
 * through and one for the soft shade on the ground. How finely a vehicle is drawn depends on how
 * large it is in the picture and on what all of them may cost.
 */
import * as THREE from 'three'
import type { Quality, VehicleKind } from '../../contracts'
import { createRide, ON_STAND, stepRide, TWO_WHEELED, type Ride } from '../../sim/ride'
import { VEHICLE_SPECS } from '../../sim/vehicle'
import { groundLevel } from '../ground/level'
import type { Cast } from '../life/cast'
import type { FleetVehicle } from '../life/store'
import type { SunPatches } from '../life/sunPatches'
import { Beams } from '../light/beams'
import { patchMaterial } from '../materials/patch'
import { contactShade } from '../textures'
import type { Level } from './car'
import { MODELS, type Model } from './models'
import type { Shell } from './shell'
import { letteringTexture } from './signs'
import { FLAG, panePatch, vehiclePatch } from './vehicleShader'

/** Pixels to a metre from which on a vehicle is drawn at level 0 and at level 1: small ones have finer parts. */
const SHARP: Record<VehicleKind, readonly [near: number, middling: number]> = {
  car: [34, 8],
  bus: [24, 6],
  rickshaw: [40, 10],
  motorbike: [52, 14],
  bicycle: [56, 16],
}
/** On low quality only what is this much larger in the picture is drawn at level 0. */
const CLOSE_BY = 1.6
/** Triangles they may use together with whoever sits in them; cast.ts has the budget of those on foot. */
const BUDGET: Record<Quality, number> = { high: 90_000, low: 12_000 }
/** Headlamps that throw a beam, nearest first. */
const LIT: Record<Quality, number> = { high: 4, low: 1 }
/** Patches of shade: a few for every vehicle and up to three for everybody on foot. */
const SHADES = 480
/** Shapes drawn at once: a vehicle has a body and up to seven parts that turn. */
const INSTANCES = 320
const PANES = 40
/** Seconds in which someone on two wheels puts a foot down, or takes it up. */
const REST_S = 0.25
/** Springs of a vehicle out of view for longer than this start afresh, seconds. */
const FORGET_S = 0.6
/** Springs come to rest within this time after the last move. */
const SETTLE_S = 4
const BLINK_S = 0.7
/** Height about which a body on four wheels tilts. */
const TILT_M = 0.35

interface Shape {
  id: number
  triangles: number
}
type Pair = readonly [near: Shape, middling: Shape]

interface Kind {
  model: Model
  bodies: readonly Shape[]
  panes?: Shape
  front?: Pair
  crank?: Pair
  stand?: Shape
  wheels: readonly Pair[]
}

/** What goes on for each vehicle between pictures. */
interface Track {
  rolled: number
  rest: number
  ride: Ride
  /** seconds since it last moved, and when it was last drawn */
  still: number
  at: number
  color: THREE.Color
  seed: number
}

/** Height of the ground under the wheels: front left, front right, rear left, rear right. */
function under({ kind, x, z, heading }: FleetVehicle): [number, number, number, number] {
  const { wheelbaseM, rearM, widthM } = VEHICLE_SPECS[kind]
  const [fx, fz] = [Math.sin(heading), -Math.cos(heading)]
  const front = wheelbaseM - rearM
  const half = TWO_WHEELED[kind] ? 0 : widthM * 0.42
  // Left of the way ahead is (fz, -fx).
  const at = (ahead: number, left: number) => groundLevel(x + fx * ahead + fz * left, z + fz * ahead - fx * left)
  return [at(front, half), at(front, -half), at(-rearM, half), at(-rearM, -half)]
}

export interface VehicleScene {
  camera: THREE.PerspectiveCamera
  /** height of the picture in CSS pixels */
  heightPx: number
  quality: Quality
  /** headlamps on */
  dark: boolean
  /** seconds on any clock, and since the last picture */
  now: number
  dt: number
  /** draws whoever sits in a vehicle; nobody sits in one that is parked */
  cast: Cast
  sunPatches: SunPatches
  ridden: (vehicle: FleetVehicle) => boolean
  /** whether a sphere on the ground can be seen; the rest are not drawn */
  inView: (x: number, z: number, radius: number) => boolean
  /** the player's own vehicle, which is always drawn in full */
  lead: FleetVehicle | null
}

/** Shapes of one kind of vehicle in a batch, which grows as more kinds are wanted. */
class Batch {
  readonly mesh: THREE.BatchedMesh
  triangles = 0
  private count = 0
  private shown = 0
  private vertices = 0
  private indices = 0

  constructor(name: string, private readonly capacity: number, material: THREE.Material) {
    this.mesh = new THREE.BatchedMesh(capacity, 1, 1, material)
    this.mesh.name = name
    this.mesh.sortObjects = false
    this.mesh.frustumCulled = false
    this.mesh.visible = false
    this.mesh.userData.moves = true
  }

  load(shells: readonly Shell[]): Shape[] {
    const geometries = shells.map((shell) => shell.geometry())
    for (const shell of shells) shell.clear()
    const first = this.vertices === 0
    for (const geometry of geometries) {
      this.vertices += geometry.getAttribute('position').count
      this.indices += (geometry.index as THREE.BufferAttribute).count
    }
    this.mesh.setGeometrySize(this.vertices, this.indices)
    const shapes = geometries.map((geometry) => {
      const id = this.mesh.addGeometry(geometry)
      geometry.dispose()
      return { id, triangles: (geometry.index as THREE.BufferAttribute).count / 3 }
    })
    if (first) for (let i = 0; i < this.capacity; i += 1) this.mesh.setVisibleAt(this.mesh.addInstance(0), false)
    return shapes
  }

  reset() {
    this.count = 0
    this.triangles = 0
  }

  put({ id, triangles }: Shape, at: THREE.Matrix4, color: THREE.Vector4) {
    if (this.count >= this.capacity) return
    const { mesh, count } = this
    mesh.setVisibleAt(count, true)
    mesh.setGeometryIdAt(count, id)
    mesh.setMatrixAt(count, at)
    mesh.setColorAt(count, color as unknown as THREE.Color)
    this.triangles += triangles
    this.count += 1
  }

  commit() {
    for (let i = this.count; i < this.shown; i += 1) this.mesh.setVisibleAt(i, false)
    this.shown = this.count
    this.mesh.visible = this.count > 0
  }
}

/** Shade under a vehicle has the shape of its outline, that of a person is round. */
const SHADE_PATCH = {
  key: 'life-shade',
  vertexPars: /* glsl */ `
varying vec2 vFlat;
flat varying vec3 vOutline;`,
  vertexShape: /* glsl */ `
{
  vec2 size = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[2].xyz));
  vFlat = position.xz * size;
  vOutline = vec3(size * 0.5, instanceColor.r);
}`,
  fragmentPars: /* glsl */ `
varying vec2 vFlat;
flat varying vec3 vOutline;`,
  alpha: /* glsl */ `
diffuseColor.rgb = vec3(0.0);
if (vOutline.z > 0.0) {
  float soft = vOutline.z;
  vec2 off = abs(vFlat) - vOutline.xy + 1.6 * soft;
  float far = length(max(off, 0.0)) + min(max(off.x, off.y), 0.0);
  diffuseColor.a = 0.8 * (1.0 - smoothstep(-0.8 * soft, 1.6 * soft, far));
}`,
}

export function vehicleMaterials(signs: THREE.Texture, spot: THREE.Texture) {
  // What a pane mirrors is added to the picture, what lies behind it is dimmed; the share of soft light in alpha stays as it is.
  const glass = new THREE.MeshStandardMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
  })
  const flat = new THREE.MeshBasicMaterial({ map: spot, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })
  return {
    solid: patchMaterial(new THREE.MeshStandardMaterial(), vehiclePatch({ value: signs })),
    panes: patchMaterial(glass, panePatch),
    shade: patchMaterial(flat, SHADE_PATCH),
  }
}

const SOFT = new THREE.Color()
const X = new THREE.Vector3(1, 0, 0)

export class Vehicles {
  readonly group = new THREE.Group()
  private readonly solid: Batch
  private readonly panes: Batch
  private readonly shade: THREE.InstancedMesh
  private readonly kinds = new Map<VehicleKind, Kind>()
  private readonly tracks = new Map<string, Track>()
  private readonly disposables: { dispose: () => void }[] = []
  private readonly beams = new Beams()
  private readonly root = new THREE.Matrix4()
  private readonly body = new THREE.Matrix4()
  private readonly matrix = new THREE.Matrix4()
  private readonly local = new THREE.Matrix4()
  private readonly place = new THREE.Vector3()
  private readonly scale = new THREE.Vector3(1, 1, 1)
  private readonly axis = new THREE.Vector3()
  private readonly turn = new THREE.Quaternion()
  private readonly spin = new THREE.Quaternion()
  private readonly euler = new THREE.Euler(0, 0, 0, 'YXZ')
  private readonly look = new THREE.Vector4()

  constructor() {
    this.group.name = 'vehicles'
    const keep = <T extends { dispose: () => void }>(item: T) => {
      this.disposables.push(item)
      return item
    }
    const materials = vehicleMaterials(keep(letteringTexture()), keep(contactShade()))
    for (const material of Object.values(materials)) keep(material)
    this.solid = new Batch('vehicle-bodies', INSTANCES, materials.solid)
    this.solid.mesh.castShadow = this.solid.mesh.receiveShadow = true
    this.panes = new Batch('vehicle-panes', PANES, materials.panes)
    this.panes.mesh.renderOrder = 1
    for (const { mesh } of [this.solid, this.panes]) {
      keep(mesh)
      this.group.add(mesh)
    }
    this.shade = keep(new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), materials.shade, SHADES))
    this.shade.setColorAt(0, SOFT.setRGB(0, 0, 0))
    this.shade.name = 'life-shade'
    this.shade.frustumCulled = false
    this.shade.userData.moves = true
    this.group.add(this.shade)
  }

  /** Draw calls and triangles of the last picture, shadows not counted. */
  get drawn() {
    const { solid, panes, shade } = this
    return {
      calls: [solid.mesh, panes.mesh, shade].filter((mesh) => mesh.visible).length,
      triangles: solid.triangles + panes.triangles + shade.count * 2,
    }
  }

  /** The shapes of a kind, made when the first of them comes into view. */
  private kind(kind: VehicleKind): Kind {
    const known = this.kinds.get(kind)
    if (known) return known
    const model = MODELS[kind]()
    // Wheels on both sides share their shapes.
    const shells = [...new Set([...model.bodies, ...(model.front?.shapes ?? []), ...(model.crank?.shapes ?? []), ...(model.stand ? [model.stand] : []), ...model.wheels.flatMap((wheel) => wheel.shapes)])]
    const shapes = this.solid.load(shells)
    const of = (shell: Shell) => shapes[shells.indexOf(shell)]
    const pair = ([near, middling]: readonly [Shell, Shell]): Pair => [of(near), of(middling)]
    const made: Kind = {
      model,
      bodies: model.bodies.map(of),
      panes: model.panes && this.panes.load([model.panes])[0],
      front: model.front && pair(model.front.shapes),
      crank: model.crank && pair(model.crank.shapes),
      stand: model.stand && of(model.stand),
      wheels: model.wheels.map((wheel) => pair(wheel.shapes)),
    }
    this.kinds.set(kind, made)
    return made
  }

  private cost({ bodies, panes, front, crank, wheels }: Kind, level: Level, plain: boolean): number {
    if (level === 2) return bodies[2].triangles
    const part = level === 1 || plain ? 1 : 0
    const parts = [...wheels, ...(front ? [front] : []), ...(crank ? [crank] : [])]
    return bodies[level].triangles + (level === 0 ? (panes?.triangles ?? 0) : 0) + parts.reduce((sum, pair) => sum + pair[part].triangles, 0)
  }

  /** A soft patch on the ground; also used under people, between `update` and `commit`. `soft` in metres gives it the outline of a vehicle. */
  shadow(x: number, y: number, z: number, width: number, length: number, heading = 0, soft = 0) {
    const { shade } = this
    if (shade.count >= SHADES) return
    this.turn.setFromEuler(this.euler.set(0, Math.PI - heading, 0))
    shade.setMatrixAt(shade.count, this.matrix.compose(this.place.set(x, y + 0.02, z), this.turn, this.scale.set(width, 1, length)))
    shade.setColorAt(shade.count, SOFT.setRGB(soft, 0, 0))
    this.scale.set(1, 1, 1)
    shade.count += 1
  }

  commit() {
    this.solid.commit()
    this.panes.commit()
    this.beams.commit()
    const { shade } = this
    shade.visible = shade.count > 0
    shade.instanceMatrix.needsUpdate = true
    if (shade.instanceColor) shade.instanceColor.needsUpdate = true
  }

  /** Wheels, springs and balance of a vehicle as time goes on. */
  private follow(vehicle: FleetVehicle, ridden: boolean, now: number, dt: number): Track {
    const spec = VEHICLE_SPECS[vehicle.kind]
    let track = this.tracks.get(vehicle.id)
    if (!track) {
      let seed = 0
      for (let i = 0; i < vehicle.id.length; i += 1) seed = (seed * 31 + vehicle.id.charCodeAt(i)) % 997
      track = { rolled: seed, rest: 1, ride: createRide(under(vehicle), vehicle.kind, ridden), still: SETTLE_S, at: now, color: new THREE.Color(vehicle.colour), seed: seed % 32 }
      this.tracks.set(vehicle.id, track)
    }
    if (now - track.at > FORGET_S) track.ride = createRide(under(vehicle), vehicle.kind, ridden)
    track.at = now
    track.still = Math.abs(vehicle.speed) > 0.01 ? 0 : track.still + dt
    track.rolled += vehicle.speed * dt
    track.rest += ((Math.abs(vehicle.speed) < 0.4 ? 1 : 0) - track.rest) * (1 - Math.exp(-dt / REST_S))
    // Most stand parked, and need no more than this.
    const settled = track.still > SETTLE_S && (!TWO_WHEELED[vehicle.kind] || (!ridden && Math.abs(track.ride.roll - ON_STAND) < 0.002))
    if (settled) return track
    const { speed, along, aside } = vehicle
    stepRide(track.ride, vehicle.kind, { speed, along, aside, ground: under(vehicle), wheelbaseM: spec.wheelbaseM, trackM: spec.widthM * 0.84, rest: track.rest, ridden }, dt)
    return track
  }

  private part(shape: Shape, frame: THREE.Matrix4, x: number, y: number, z: number, turn: THREE.Quaternion) {
    this.solid.put(shape, this.matrix.multiplyMatrices(frame, this.local.compose(this.place.set(x, y, z), turn, this.scale)), this.look)
  }

  update(vehicles: Iterable<FleetVehicle>, scene: VehicleScene) {
    const { camera, heightPx, quality, dark, now, dt, cast, sunPatches, ridden, inView, lead } = scene
    const viewer = camera.position
    const perMetre = heightPx / (2 * Math.tan((camera.fov * Math.PI) / 360))
    this.solid.reset()
    this.panes.reset()
    this.beams.reset()
    this.shade.count = 0
    const seen: { vehicle: FleetVehicle; kind: Kind; distance: number }[] = []
    for (const vehicle of vehicles) {
      if (vehicle !== lead && !inView(vehicle.x, vehicle.z, VEHICLE_SPECS[vehicle.kind].lengthM / 2 + 1)) continue
      seen.push({ vehicle, kind: this.kind(vehicle.kind), distance: vehicle === lead ? 0 : Math.hypot(vehicle.x - viewer.x, viewer.y - 1, vehicle.z - viewer.z) })
    }
    seen.sort((a, b) => a.distance - b.distance)
    // Enough is kept back for everything further off to show at least its plainest form.
    let kept = seen.reduce((sum, { kind }) => sum + kind.bodies[2].triangles, 0)
    let left = BUDGET[quality]
    let beams = 0
    const plain = quality === 'low'
    for (const { vehicle, kind, distance } of seen) {
      const driven = vehicle === lead
      const manned = ridden(vehicle)
      const { model } = kind
      const track = this.follow(vehicle, manned, now, dt)
      const sharp = perMetre / Math.max(distance, 1)
      const [near, middling] = SHARP[vehicle.kind]
      const rider = (level: Level) => (manned && (level === 0 || (level === 1 && model.openAir)) ? cast.riderCost(vehicle, driven, distance) : 0)
      const cost = (level: Level) => this.cost(kind, level, plain) + rider(level)
      kept -= kind.bodies[2].triangles
      let level: Level = driven || sharp >= (plain ? near * CLOSE_BY : near) ? 0 : sharp >= middling ? 1 : 2
      while (level < 2 && !driven && cost(level) > left - kept) level = (level + 1) as Level
      left -= cost(level)
      this.draw(vehicle, kind, track, level, plain, manned && dark, now)
      if (rider(level)) cast.rider(vehicle, driven, model.rider(vehicle.steer, track.rolled, track.rest), this.body, distance)
      this.shades(vehicle, model, track.ride, level, sunPatches)
      if (dark && manned && beams < LIT[quality] && (driven || distance < 160)) {
        beams += 1
        const { lengthM, widthM } = VEHICLE_SPECS[vehicle.kind]
        const ahead = lengthM / 2 - 0.1
        const bright = widthM < 1 ? 260 : 520
        this.beams.add(vehicle.x + Math.sin(vehicle.heading) * ahead, track.ride.y + (vehicle.kind === 'bus' ? 0.95 : 0.75), vehicle.z - Math.cos(vehicle.heading) * ahead, vehicle.heading, bright)
      }
    }
  }

  private draw(vehicle: FleetVehicle, { model, bodies, panes, front, crank, stand, wheels }: Kind, track: Track, level: Level, plain: boolean, lamps: boolean, now: number) {
    const { ride, rolled, rest, color } = track
    const { euler, turn, spin, place, scale } = this
    const blinks = now % BLINK_S < BLINK_S * 0.53
    const flags =
      (lamps ? FLAG.lamps : 0) +
      (vehicle.braking ? FLAG.brake : 0) +
      (vehicle.signal < 0 && blinks ? FLAG.left : 0) +
      (vehicle.signal > 0 && blinks ? FLAG.right : 0) +
      (vehicle.speed < -0.05 ? FLAG.reverse : 0)
    this.look.set(color.r, color.g, color.b, flags + track.seed * FLAG.seed)

    // The frame stands on the ground; a two-wheeler leans as a whole, others tilt on their springs.
    const leans = TWO_WHEELED[vehicle.kind]
    turn.setFromEuler(euler.set(0, Math.PI - vehicle.heading, leans ? ride.roll : 0))
    this.root.compose(place.set(vehicle.x, leans ? ride.y : 0, vehicle.z), turn, scale)
    turn.setFromEuler(euler.set(ride.pitch, 0, leans ? 0 : ride.roll))
    this.local.compose(place.set(0, leans ? 0 : ride.y + TILT_M, 0), turn, scale)
    this.body.multiplyMatrices(this.root, this.local)
    if (!leans) this.body.multiply(this.local.makeTranslation(0, -TILT_M, 0))

    this.solid.put(bodies[level], this.body, this.look)
    if (level === 0 && panes) this.panes.put(panes, this.body, this.look)
    if (level === 2) return
    const part = level === 1 || plain ? 1 : 0
    model.wheels.forEach(({ x, z, radius, steers }, i) => {
      // One in the middle, as in front of an auto-rickshaw, rests on what lies between left and right.
      const at = z > 0 ? 0 : 2
      const ground = leans ? 0 : x === 0 ? (ride.wheels[at] + ride.wheels[at + 1]) / 2 : ride.wheels[at + (x > 0 ? 0 : 1)]
      const roll = rolled / radius
      // Those on the right are turned round to show their outer side.
      spin.setFromAxisAngle(X, x < 0 ? -roll : roll)
      if (steers && model.front) {
        const { x: ax, y: ay, z: az, rake } = model.front.axis
        turn.setFromAxisAngle(this.axis.set(0, Math.cos(rake), -Math.sin(rake)), -vehicle.steer)
        const from = this.axis.set(x - ax, radius - ay, z - az).applyQuaternion(turn)
        this.part(wheels[i][part], this.root, ax + from.x, ay + from.y + ground, az + from.z, turn.multiply(spin))
        return
      }
      turn.setFromEuler(euler.set(0, (steers ? -vehicle.steer : 0) + (x < 0 ? Math.PI : 0), 0))
      this.part(wheels[i][part], this.root, x, ground + radius, z, turn.multiply(spin))
    })
    if (front && model.front) {
      const { x, y, z, rake } = model.front.axis
      turn.setFromAxisAngle(this.axis.set(0, Math.cos(rake), -Math.sin(rake)), -vehicle.steer)
      const from = this.axis.set(-x, -y, -z).applyQuaternion(turn)
      this.part(front[part], this.body, x + from.x, y + from.y, z + from.z, turn)
    }
    if (crank && model.crank) this.part(crank[part], this.body, 0, model.crank.y, model.crank.z, spin.setFromAxisAngle(X, rolled * model.crank.gear))
    if (stand && rest > 0.9 && ride.roll < -0.12) this.solid.put(stand, this.body, this.look)
  }

  /** Little light gets in under a vehicle, and least where the wheels stand. */
  private shades(vehicle: FleetVehicle, model: Model, { y, wheels }: Ride, level: Level, sunPatches: SunPatches) {
    const { kind, x, z, heading } = vehicle
    const spec = VEHICLE_SPECS[kind]
    const thin = TWO_WHEELED[kind]
    if (thin) this.shadow(x, y, z, 0.55, spec.lengthM * 1.05, heading, 0.16)
    else this.shadow(x, y, z, spec.widthM + 0.7, spec.lengthM + 0.7, heading, kind === 'bus' ? 0.42 : 0.3)
    // Handlebars and cabins are narrower than the vehicle is wide, or lower than it is tall.
    sunPatches.add(x, y, z, heading, thin ? 0.3 : spec.widthM, spec.lengthM * 0.97, spec.heightM * (kind === 'bus' ? 0.98 : kind === 'car' ? 0.86 : 0.7))
    if (level > 0) return
    const [fx, fz] = [Math.sin(heading), -Math.cos(heading)]
    for (const wheel of model.wheels) {
      const under = thin ? y : wheels[(wheel.z > 0 ? 0 : 2) + (wheel.x >= 0 ? 0 : 1)]
      this.shadow(x + fx * wheel.z + fz * wheel.x, under, z + fz * wheel.z - fx * wheel.x, thin ? 0.2 : 0.42, thin ? 0.42 : kind === 'bus' ? 0.95 : 0.62, heading)
    }
  }

  dispose() {
    for (const item of this.disposables) item.dispose()
  }
}
