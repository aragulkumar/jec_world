/**
 * The moving campus: which vehicles stand where, the traffic and crowd simulations, and the
 * collision worlds built from them. One store per campus, shared by walking and driving.
 */
import type { CollisionWorld, VehicleKind } from '../../contracts'
import type { Structure, CampusData, Vec2 } from '../../data/campus'
import { life } from '../../data/life'
import { gateLeaves, landmarks, landmarkSolids } from '../../data/landmarks'
import { siteDetails } from '../../data/siteDetails'
import { createCrowd, type CrowdPerson, type Seat } from '../../sim/crowd'
import type { Actors } from '../../sim/actors'
import { createGate, type Gate } from '../../sim/gate'
import { createNearby, REACH_M } from '../../sim/nearby'
import { createObstacles } from '../../sim/obstacles'
import { createTraffic, type TrafficVehicle } from '../../sim/traffic'
import { nearestRoadPose, vehicleCircles, vehicleFits, VEHICLE_SPECS, type VehicleBody, type VehiclePose } from '../../sim/vehicle'
import { facadeFor, type FacadeDetail } from '../facade'
import type { Wall } from '../walkCamera'
import { campusTrees } from '../foliage'
import { furnitureObstacles, roadFurniture } from '../furniture'
import { onRoad } from '../ground/level'

/** The student the visitor walks as. */
export interface Walking {
  position: Vec2
  /** height of the ground under them */
  y: number
  heading: number
  /** where the visitor looks, same convention as heading */
  gaze: number
}

export interface FleetVehicle extends VehicleBody {
  id: string
  colour: string
  /** front wheel angle, right positive */
  steer: number
  braking: boolean
  /** indicators: -1 left, 1 right */
  signal: -1 | 0 | 1
  /** m/s² forwards and to the right, for the springs */
  along: number
  aside: number
  /** m/s that the visitor at the wheel would like to go, for people to make way */
  intent?: number
}

/** What a vehicle that stands still has in common with every other. */
export const STANDING = { speed: 0, steer: 0, braking: false, signal: 0, along: 0, aside: 0, intent: undefined } as const

export const PAINTS: Record<VehicleKind, string[]> = {
  car: ['#a52a26', '#2a4a73', '#e3e1d9', '#92979b', '#3b474e', '#8c5a2b'],
  bicycle: ['#23577f', '#8f2f29', '#2f6a4c'],
  motorbike: ['#9c231d', '#1c1c20', '#1f4678', '#6b6f75'],
  rickshaw: ['#f4aa12'],
  bus: ['#f7a816'],
}

/** What drives round by itself besides the convoy (invented): only one car moves inside the gate at a time. */
const TRAFFIC: VehicleKind[] = ['car']
/** College buses that come in from the gate one behind the other (invented). */
const CONVOY_BUSES = 3

/** Copies a simulated vehicle onto the one that is drawn, `share` of the way from its last place to the present one. */
function follow(shown: FleetVehicle, body: TrafficVehicle, share: number) {
  const { last } = body
  shown.x = last.x + (body.x - last.x) * share
  shown.z = last.z + (body.z - last.z) * share
  shown.heading = last.heading + Math.atan2(Math.sin(body.heading - last.heading), Math.cos(body.heading - last.heading)) * share
  shown.speed = body.speed
  shown.steer = body.steer
  shown.braking = body.braking
  shown.signal = body.signal
  shown.along = body.along
  shown.aside = body.aside
}

/** Static obstacles: walls, landmarks, trunks, posts, furniture. */
function staticWorld(campus: CampusData, buildings: Structure[], drawn: FacadeDetail): CollisionWorld {
  const solids = landmarkSolids()
  return {
    boundary: campus.boundary,
    polygons: [...buildings.flatMap((building) => building.geometry.polygons), ...solids.polygons],
    circles: [
      ...solids.circles,
      ...siteDetails.trees.map((tree) => ({ x: tree.x, z: tree.z, r: 0.3 * tree.scale })),
      ...campusTrees(campus, buildings).map((tree) => ({ x: tree.x, z: tree.z, r: 0.28 * tree.scale })),
      ...siteDetails.lamps.map((lamp) => ({ x: lamp.x, z: lamp.z, r: 0.15 })),
      ...furnitureObstacles(campus, buildings),
      ...buildings.flatMap((building) => facadeFor(building, drawn).obstacles),
    ],
  }
}

const NOBODY: readonly CrowdPerson[] = []

/** The four sides of a bus. */
function addSides(bus: VehicleBody, walls: Wall[]) {
  const { lengthM, widthM, heightM } = VEHICLE_SPECS.bus
  const [fx, fz] = [Math.sin(bus.heading) * (lengthM / 2), -Math.cos(bus.heading) * (lengthM / 2)]
  const [sx, sz] = [Math.cos(bus.heading) * (widthM / 2), Math.sin(bus.heading) * (widthM / 2)]
  const corners = [
    [bus.x + fx + sx, bus.z + fz + sz],
    [bus.x + fx - sx, bus.z + fz - sz],
    [bus.x - fx - sx, bus.z - fz - sz],
    [bus.x - fx + sx, bus.z - fz + sz],
  ]
  corners.forEach(([ax, az], index) => {
    const [bx, bz] = corners[(index + 1) % 4]
    walls.push({ ax, az, bx, bz, height: heightM })
  })
}

/** Whether any part of a vehicle can be within reach of somebody at `point`. */
const within = ({ x, z }: VehicleBody, point: Vec2) => Math.abs(x - point[0]) < REACH_M + 6 && Math.abs(z - point[1]) < REACH_M + 6

/** Height of a bench's boards. */
const BENCH_M = 0.485

/** Two people on every other bench, one at each end of it. */
function benchSeats(campus: CampusData, buildings: Structure[]): Seat[] {
  return roadFurniture(campus, buildings).benches.flatMap(({ x, z, yaw }, bench) =>
    [-0.4, 0.42].map((side) => ({
      // A bench faces local +Z, people face the way their heading says: the same way.
      x: x + Math.cos(yaw) * side - Math.sin(yaw) * 0.04,
      z: z - Math.sin(yaw) * side - Math.cos(yaw) * 0.04,
      heading: Math.PI - yaw,
      heightM: BENCH_M,
      bench,
    })),
  )
}

export interface LifeStore {
  /** every vehicle that is not traffic: parked, and whatever the player has brought or left */
  readonly fleet: FleetVehicle[]
  /** vehicles driving by themselves */
  readonly traffic: readonly FleetVehicle[]
  /** set by the renderer: whether a place is on screen, where stuck traffic must not jump */
  onScreen: (x: number, z: number) => boolean
  /** static obstacles plus every vehicle but `except`; the same object, refilled on each call */
  worldWithVehicles: (except?: string) => CollisionWorld
  /** the same as far as somebody or something at `point` can get before the next picture; also refilled */
  worldAround: (point: Vec2, except?: string) => CollisionWorld
  /** a vehicle of this kind on the road nearest to `point`, reusing the one brought before */
  summon: (kind: VehicleKind, point: Vec2) => FleetVehicle
  /** puts a vehicle on the road nearest to `point`, with room to pull away where there is any */
  place: (vehicle: FleetVehicle, point: Vec2) => FleetVehicle
  find: (id: string) => FleetVehicle | undefined
  /** the vehicle within getting-in reach of a walker */
  near: (point: Vec2) => FleetVehicle | null
  /** where the walker stands after getting out; set when driving ends */
  exit: { position: Vec2; heading: number } | null
  driving: FleetVehicle | null
  /** the student on foot, so that people step round them; null in the overview and while driving */
  player: Walking | null
  /** students on foot (invented), who vehicles must not drive into; none once a test has taken them away */
  readonly people: readonly CrowdPerson[]
  /** the leaves of the main gate, as gateLeaves() lists them */
  gate: Gate
  /** moves everyone who moves by themselves */
  step: (dt: number) => void
  /** the sides of the buses around `point`, which the cameras must see over or stay in front of */
  busWalls: (point: Vec2) => readonly Wall[]
  /** true once a test has taken traffic and people away */
  quiet: boolean
}

/** `drawn`: the detail in which the buildings are drawn anyway, so that none is built twice; it makes no other difference. */
export function createLifeStore(campus: CampusData, buildings: Structure[], drawn: FacadeDetail = 'coarse'): LifeStore {
  const base = staticWorld(campus, buildings, drawn)
  // The parking spots are invented (estimated); every vehicle on one can be driven.
  const fleet: FleetVehicle[] = life.parking.map((spot, index) => ({
    id: spot.id,
    kind: spot.kind,
    colour: PAINTS[spot.kind][index % PAINTS[spot.kind].length],
    x: spot.x,
    z: spot.z,
    heading: spot.heading,
    ...STANDING,
  }))
  const world: CollisionWorld = { boundary: base.boundary, polygons: base.polygons, circles: base.circles.slice() }
  const nearby = createNearby(base)
  // Vehicles move, so the crowd learns of them as it goes and is only walled in by what stands still.
  const obstacles = createObstacles(base)
  const crowd = createCrowd(life, obstacles, { seed: 7, seats: benchSeats(campus, buildings) })
  const [gate, obelisk] = ['main-gate', 'globe-obelisk'].map((id) => landmarks.structures.find((item) => item.id === id))
  const leaves = createGate(gate ? gateLeaves(gate) : [])
  const sim = createTraffic(life, {
    seed: 11,
    kinds: TRAFFIC,
    convoy: gate && { count: CONVOY_BUSES, from: [gate.x, gate.z], via: obelisk && [obelisk.x, obelisk.z] },
    clear: obstacles.clear,
    canRelocate: (from, to) => !store.onScreen(from.x, from.z) && !store.onScreen(to.x, to.z),
  })
  const traffic: FleetVehicle[] = sim.vehicles.map(({ id, kind, x, z, heading }, index) => ({
    id,
    kind,
    colour: PAINTS[kind][(index + 1) % PAINTS[kind].length],
    x,
    z,
    heading,
    ...STANDING,
  }))

  // Filled anew at every step, so that nothing is made that would only be thrown away.
  /** everything on wheels, and what of it traffic has to heed: the visitor's vehicle, and any that is left on a road */
  const wheels: FleetVehicle[] = []
  const heeded: FleetVehicle[] = []
  /** Where each of the fleet was when it was last found to be on a road or not: most never move. */
  const spots: { x: number; z: number; road: boolean }[] = []
  const standsOnRoad = ({ x, z }: FleetVehicle, index: number) => {
    const spot = (spots[index] ??= { x: NaN, z: NaN, road: false })
    if (spot.x !== x || spot.z !== z) Object.assign(spot, { x, z, road: onRoad(x, z) })
    return spot.road
  }
  const forTraffic: Actors = { vehicles: heeded, people: crowd.people }
  const forPeople: Actors = { vehicles: wheels }
  /** The gate opens for whoever drives or walks, and for any vehicle left standing in it. */
  const show = (vehicle: FleetVehicle) => {
    wheels.push(vehicle)
    leaves.see(vehicle.x, vehicle.z, vehicle === store.driving || Math.abs(vehicle.speed) > 0.3)
  }

  const store: LifeStore = {
    fleet,
    traffic,
    onScreen: () => false,
    exit: null,
    driving: null,
    player: null,
    get people() {
      return store.quiet ? NOBODY : crowd.people
    },
    gate: leaves,
    quiet: false,
    busWalls(point) {
      const walls: Wall[] = []
      for (const vehicle of fleet) if (vehicle.kind === 'bus' && vehicle !== store.driving && within(vehicle, point)) addSides(vehicle, walls)
      if (!store.quiet) for (const vehicle of traffic) if (vehicle.kind === 'bus' && within(vehicle, point)) addSides(vehicle, walls)
      return walls
    },
    step(dt) {
      const player = store.player?.position
      wheels.length = heeded.length = 0
      for (const vehicle of fleet) show(vehicle)
      if (!store.quiet) for (const vehicle of traffic) show(vehicle)
      if (player) leaves.see(player[0], player[1], false)
      if (!store.quiet) for (let i = 0; i < crowd.people.length; i += 1) if (crowd.people[i].speed > 0.3) leaves.see(crowd.people[i].x, crowd.people[i].z, false)
      leaves.step(dt)
      if (store.quiet) return
      for (let i = 0; i < fleet.length; i += 1) if (fleet[i] === store.driving || standsOnRoad(fleet[i], i)) heeded.push(fleet[i])
      forTraffic.player = forPeople.player = player
      sim.step(dt, forTraffic)
      for (let i = 0; i < traffic.length; i += 1) follow(traffic[i], sim.vehicles[i], sim.share)
      crowd.step(dt, forPeople)
    },
    find: (id) => fleet.find((vehicle) => vehicle.id === id),
    worldWithVehicles(except) {
      world.circles.length = base.circles.length
      for (const vehicle of fleet) if (vehicle.id !== except) world.circles.push(...vehicleCircles(vehicle))
      if (!store.quiet) for (const vehicle of traffic) world.circles.push(...vehicleCircles(vehicle))
      return world
    },
    worldAround(point, except) {
      const found = nearby.at(point[0], point[1])
      for (const vehicle of fleet) if (vehicle.id !== except && within(vehicle, point)) found.circles.push(...vehicleCircles(vehicle))
      if (!store.quiet) for (const vehicle of traffic) if (within(vehicle, point)) found.circles.push(...vehicleCircles(vehicle))
      return found
    },
    summon(kind, point) {
      const id = `own-${kind}`
      let vehicle = store.find(id)
      if (!vehicle) {
        vehicle = { id, kind, colour: PAINTS[kind][0], ...STANDING, x: point[0], z: point[1], heading: 0 }
        fleet.push(vehicle)
      }
      return store.place(vehicle, point)
    },
    place(vehicle, point) {
      const { id, kind } = vehicle
      const others = store.worldWithVehicles(id)
      const fits = (candidate: VehiclePose) => vehicleFits(others, kind, candidate)
      // Best with free road in front, so that it can pull away.
      const open = (candidate: VehiclePose) =>
        [0, 2.5, 5].every((ahead) =>
          fits({ ...candidate, x: candidate.x + Math.sin(candidate.heading) * ahead, z: candidate.z - Math.cos(candidate.heading) * ahead }),
        )
      const pose: VehiclePose =
        nearestRoadPose(life, point, 'campus', open) ??
        nearestRoadPose(life, point, 'campus', fits) ??
        nearestRoadPose(life, point) ?? { x: point[0], z: point[1], heading: 0 }
      return Object.assign(vehicle, pose, STANDING)
    },
    near([x, z]) {
      let best: FleetVehicle | null = null
      let reach = Infinity
      for (const vehicle of fleet) {
        const spec = VEHICLE_SPECS[vehicle.kind]
        // Distance to the body's centre line, so long vehicles can be boarded anywhere along them.
        const half = Math.max(0, (spec.lengthM - spec.widthM) / 2)
        const [fx, fz] = [Math.sin(vehicle.heading), -Math.cos(vehicle.heading)]
        const along = Math.max(-half, Math.min(half, (x - vehicle.x) * fx + (z - vehicle.z) * fz))
        const gap = Math.hypot(x - vehicle.x - fx * along, z - vehicle.z - fz * along) - spec.widthM / 2
        if (gap < 1.8 && gap < reach) {
          best = vehicle
          reach = gap
        }
      }
      return best
    },
  }
  // One stride, so that nobody starts out facing the same way.
  store.step(0.25)
  return store
}
