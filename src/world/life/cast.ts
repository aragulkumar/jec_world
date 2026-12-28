/**
 * Everybody on screen: the student the visitor walks as, people on foot, and whoever sits in a
 * vehicle. Each keeps a figure of their own that goes on moving while they stay in view. How finely
 * they are drawn depends on how tall they are in the picture and on what all of them may cost.
 */
import type * as THREE from 'three'
import type { Quality } from '../../contracts'
import type { CrowdPerson } from '../../sim/crowd'
import { CUTS, DETAILS, type Detail } from '../people/body'
import { Figure, type Hold, type Moment } from '../people/figure'
import { driverLook, guardLook, personLook, STUDENT_LOOK, type PersonLook } from '../people/looks'
import { People } from '../people/people'
import type { FleetVehicle, Walking } from './store'
import type { SunPatches } from './sunPatches'
import { groundLevel } from '../ground/level'

/** Room for the whole crowd, the student and everybody who drives. */
const CAPACITY = 112

interface Level {
  /** how many pixels tall someone is from whom on they are drawn at detail 0, 1 and 2 */
  tall: readonly [number, number, number]
  /** nobody is drawn beyond this */
  farM: number
  /** triangles of the people on foot */
  budget: number
  /** the student is always drawn at this detail, close as the camera is */
  student: Detail
}

/** On low quality the whole moving layer stays within a phone's 22k triangles. */
const LEVELS: Record<Quality, Level> = {
  high: { tall: [150, 52, 15], farM: 450, budget: 60_000, student: 0 },
  low: { tall: [Infinity, 105, 26], farM: 260, budget: 7000, student: 1 },
}
/** Someone out of view for longer than this starts afresh when they come back. */
const FORGET_S = 0.6
const TALL_M = 1.7
/** Triangles kept back for each person further off. */
const FAR_COST = 90

interface Actor {
  figure: Figure
  look: PersonLook
  /** triangles at each detail */
  costs: readonly number[]
  /** when they last moved, in seconds */
  at: number
  /** where the ground under them was last looked up, and how high it is */
  onX: number
  onZ: number
  ground: number
}

export interface CastView {
  camera: THREE.PerspectiveCamera
  /** height of the picture in CSS pixels */
  heightPx: number
  quality: Quality
  /** seconds on any clock */
  now: number
  /** false while everybody holds still */
  moving: boolean
  inView: (x: number, z: number, radius: number) => boolean
  /** a soft patch on the ground */
  shadow: (x: number, y: number, z: number, width: number, length: number, heading?: number) => void
  sunPatches: SunPatches
}

export class Cast {
  readonly people = new People(CAPACITY)
  private readonly actors = new Map<string, Actor>()
  /** the actors of the crowd, by their place in it */
  private readonly walkers: Actor[] = []
  /** Who of the crowd is in the picture, and how far away everybody is; the same lists for every picture. */
  private readonly seen: number[] = []
  private readonly far: number[] = []
  private readonly nearer = (a: number, b: number) => (this.far[a] < this.far[b] ? -1 : this.far[a] > this.far[b] ? 1 : 0)
  private view!: CastView
  private level!: Level
  private perMetre = 1

  /** Starts a picture. */
  begin(view: CastView) {
    this.view = view
    this.level = LEVELS[view.quality]
    this.perMetre = view.heightPx / (2 * Math.tan((view.camera.fov * Math.PI) / 360))
    this.people.reset()
  }

  private actor(key: string, dress: () => PersonLook): Actor {
    let actor = this.actors.get(key)
    if (!actor) {
      const look = dress()
      let seed = 7
      for (let i = 0; i < key.length; i += 1) seed = (seed * 31 + key.charCodeAt(i)) % 9973
      const costs = DETAILS.map((detail) => this.people.cost(look, detail))
      actor = { figure: new Figure(CUTS[look.cut].build, look.size, seed, look.carries), look, costs, at: -Infinity, onX: NaN, onZ: NaN, ground: 0 }
      this.actors.set(key, actor)
    }
    return actor
  }

  private detailAt(distance: number): Detail {
    const tall = (TALL_M / Math.max(0.5, distance)) * this.perMetre
    const { tall: steps } = this.level
    return tall >= steps[0] ? 0 : tall >= steps[1] ? 1 : tall >= steps[2] ? 2 : 3
  }

  /** Lets time pass for a figure and gives the seconds since its last picture. */
  private since(actor: Actor, moving: boolean): number {
    const gone = this.view.now - actor.at
    actor.at = this.view.now
    return gone > FORGET_S ? Infinity : moving ? gone : 0
  }

  private stand(actor: Actor, moment: Moment, speed: number, y: number, detail: Detail, moving: boolean) {
    const { figure, look } = actor
    const dt = this.since(actor, moving)
    if (dt === Infinity) figure.place(moment, speed)
    figure.move(moment, dt === Infinity ? 0 : dt)
    this.people.add(figure, look, moment.x, y, moment.z, moment.heading, detail)
    this.shade(figure, moment, y, detail)
  }

  /** The ground under someone: the shade they throw, and how little light gets in close to the feet. */
  private shade(figure: Figure, { x, z, heading, pose, seatM }: Moment, y: number, detail: Detail) {
    const { shadow, sunPatches } = this.view
    const { size } = figure
    if (pose === 'sit') {
      sunPatches.add(x, y, z, heading, 0.62, 0.5, (seatM ?? 0) + 0.8 * size)
      shadow(x, y, z, 0.95 * size, 0.95 * size, heading)
      return
    }
    sunPatches.add(x, y, z, heading, 0.4, 0.3, TALL_M * size)
    shadow(x, y, z, 0.78 * size, 0.62 * size, heading)
    if (detail > 1) return
    for (const foot of figure.gait.feet) {
      // It fades as the foot comes off the ground.
      const share = Math.max(0, 1 - foot.lift / 0.16 - Math.max(0, foot.pitch) * 0.35)
      const ahead = 0.045 * size
      if (share > 0.05) shadow(foot.atX + Math.sin(foot.atTurn) * ahead, y, foot.atZ - Math.cos(foot.atTurn) * ahead, 0.2 * size * share, 0.42 * size * share, foot.atTurn)
    }
  }

  /** The student on foot; tells whether they have come to rest. */
  student({ position, y, heading, gaze }: Walking): boolean {
    const [x, z] = position
    const actor = this.actor('student', () => STUDENT_LOOK)
    // They look where the visitor looks, as far as a neck allows.
    const aside = Math.atan2(Math.sin(gaze - heading), Math.cos(gaze - heading))
    const look = Math.abs(aside) < 2.1 ? { x: x + Math.sin(gaze) * 10, z: z - Math.cos(gaze) * 10 } : null
    this.stand(actor, { x, z, heading, pose: 'walk', look }, 0, y, this.level.student, true)
    return actor.figure.settled
  }

  /** People on foot, nearest first, as finely as the budget allows. */
  crowd(people: readonly CrowdPerson[]) {
    const { seen, far, walkers } = this
    const { camera, inView, moving } = this.view
    const { x, y, z } = camera.position
    seen.length = 0
    for (let index = 0; index < people.length; index += 1) {
      const person = people[index]
      far[index] = Math.sqrt((person.x - x) ** 2 + (y - 1) ** 2 + (person.z - z) ** 2)
      if (far[index] <= this.level.farM && inView(person.x, person.z, 1)) seen.push(index)
    }
    seen.sort(this.nearer)
    let left = this.level.budget
    for (let order = 0; order < seen.length; order += 1) {
      const index = seen[order]
      const person = people[index]
      const actor = (walkers[index] ??= this.actor(`person-${index}`, () => (person.guard === undefined ? personLook(index) : guardLook(person.guard))))
      const spare = left - (seen.length - order - 1) * FAR_COST
      let detail = this.detailAt(far[index])
      while (detail < 3 && actor.costs[detail] > spare) detail = (detail + 1) as Detail
      left -= actor.costs[detail]
      // Most stand or sit still.
      if (actor.onX !== person.x || actor.onZ !== person.z) {
        actor.onX = person.x
        actor.onZ = person.z
        actor.ground = groundLevel(person.x, person.z)
      }
      this.stand(actor, person, person.speed, actor.ground, detail, moving)
    }
  }

  private riding(vehicle: FleetVehicle, driven: boolean): Actor {
    return driven ? this.actor('student', () => STUDENT_LOOK) : this.actor(`driver-${vehicle.id}`, () => driverLook(vehicle.id))
  }

  /** Triangles of whoever rides or drives a vehicle at this distance. */
  riderCost(vehicle: FleetVehicle, driven: boolean, distance: number): number {
    return this.riding(vehicle, driven).costs[this.riderDetail(driven, distance)]
  }

  private riderDetail(driven: boolean, distance: number): Detail {
    return driven ? this.level.student : this.detailAt(distance)
  }

  /** Seats someone in the vehicle whose transform is `frame`. */
  rider(vehicle: FleetVehicle, driven: boolean, hold: Hold, frame: THREE.Matrix4, distance: number) {
    const actor = this.riding(vehicle, driven)
    const dt = this.since(actor, driven || this.view.moving)
    // Eyes follow the bend; as seen from the body, a turn to the right is negative.
    actor.figure.ride(hold, dt === Infinity ? 0 : dt, -vehicle.steer * 1.1)
    this.people.ride(actor.figure, actor.look, frame, this.riderDetail(driven, distance))
  }

  commit() {
    this.people.commit()
  }

  dispose() {
    this.people.dispose()
  }
}
