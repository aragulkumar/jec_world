/**
 * Camera flights as pure functions of time: the opening that raises the campus from its plan, and a
 * drone tour along the shots of the owner's video. Angles follow three.js: azimuth 0 puts the camera
 * south of its target and +PI/2 east of it; polar is measured from straight up.
 */
import type { FlightRequest, LandmarkFile } from '../contracts'
import type { BuildingView } from '../data/campus'

type Vec3 = [number, number, number]

export interface Pose {
  position: Vec3
  target: Vec3
}

/** A camera placed around what it looks at. */
export interface Orbit {
  target: Vec3
  azimuth: number
  polar: number
  distance: number
}

export interface Shot extends Orbit {
  name: string
  /** the place named on screen while the camera is here */
  caption: string
  /** seconds after the tour starts that the camera passes this shot */
  t: number
}

export interface FlightSample {
  pose: Pose
  /** how far the campus has risen from its plan, 0 to 1 */
  rise: number
  /** the place in view, during a tour */
  caption: string | null
}

export interface FlightPlan {
  durationS: number
  at: (t: number) => FlightSample
}

/** Limits of the orbit controls. A tour stays inside them, so control can be handed back at any instant. */
export const ORBIT_LIMITS = {
  minDistance: 55,
  maxDistance: 6500,
  minPolar: 0.18,
  maxPolar: Math.PI / 2 - 0.055,
  maxTargetY: 24,
  /** how far past the campus extent the target may go */
  slackM: 80,
}
export const OPENING_S = 3.5
export const TOUR_S = 45
export const STILL_S = 4
/** Downward tilt of every shot: the horizon then lies about 15 percent below the top of the picture. */
export const SHOT_POLAR = Math.PI / 2 - 0.236
/** A caption appears this long before the first shot and stays this long after the last. */
const CAPTION_LEAD_S = 2
/** The shots shown, one after another without movement, when motion is reduced. */
const STILLS = ['gate', 'plaza', 'blue', 'university', 'turf']

const clamp01 = (value: number) => Math.min(1, Math.max(0, value))
const smooth = (value: number) => clamp01(value) ** 2 * (3 - 2 * clamp01(value))
/** The same angle, within half a turn of `near`. */
const unwrap = (angle: number, near: number) => near + Math.atan2(Math.sin(angle - near), Math.cos(angle - near))

export function toPose({ target, azimuth, polar, distance }: Orbit): Pose {
  const flat = distance * Math.sin(polar)
  return {
    target: [...target],
    position: [target[0] + flat * Math.sin(azimuth), target[1] + distance * Math.cos(polar), target[2] + flat * Math.cos(azimuth)],
  }
}

export function toOrbit({ position, target }: Pose): Orbit {
  const [dx, dy, dz] = [position[0] - target[0], position[1] - target[1], position[2] - target[2]]
  const distance = Math.hypot(dx, dy, dz)
  return { target: [...target], azimuth: Math.atan2(dx, dz), polar: Math.acos(Math.min(1, Math.max(-1, dy / distance))), distance }
}

/** No opening with reduced motion; with ?debug only when &opening asks for it, so tests stay fast. */
export function openingWanted(search: string, reducedMotion: boolean): boolean {
  const query = new URLSearchParams(search)
  return !reducedMotion && (!query.has('debug') || query.has('opening'))
}

export function openingPlan(overview: Pose): FlightPlan {
  const end = toOrbit(overview)
  // Nearly straight down at first, so that the ground plan shows.
  const start = { ...end, azimuth: end.azimuth - 0.55, polar: 0.2, distance: end.distance * 1.05 }
  return {
    durationS: OPENING_S,
    at(t) {
      const glide = smooth(t / OPENING_S)
      const mix = (a: number, b: number) => a + (b - a) * glide
      return {
        pose:
          t >= OPENING_S
            ? overview
            : toPose({
                target: end.target,
                azimuth: mix(start.azimuth, end.azimuth),
                polar: mix(start.polar, end.polar),
                distance: mix(start.distance, end.distance),
              }),
        rise: 1 - (1 - clamp01((t - 0.35) / 2.6)) ** 3,
        caption: null,
      }
    },
  }
}

/**
 * The shots of the video in order: gate, avenue, plaza, dome, Blue Building, courts, University
 * Building and football turf. They are placed from the data, so they follow it if it moves.
 */
export function tourShots(marks: LandmarkFile, buildings: Pick<BuildingView, 'id' | 'geometry'>[]): Shot[] {
  const find = (id: string) => {
    const item = marks.structures.find((entry) => entry.id === id)
    if (!item) throw new Error(`The tour needs the landmark ${id}`)
    return item
  }
  const mean = (points: number[][]): [number, number] => [
    points.reduce((sum, point) => sum + point[0], 0) / points.length,
    points.reduce((sum, point) => sum + point[1], 0) / points.length,
  ]
  const centre = (id: string) => {
    const surface = marks.surfaces.find((entry) => entry.id === id)
    if (!surface) throw new Error(`The tour needs the surface ${id}`)
    return mean(surface.polygon)
  }

  const gate = find('main-gate')
  const obelisk = find('globe-obelisk')
  const dome = find('dome-pavilion')
  const median = marks.lines.find((line) => line.id === 'avenue-median')
  const university = buildings.find((building) => building.id === 'relation/14231039')
  if (!median || !university) throw new Error('The tour needs the avenue and the University Building')
  const [from, to] = [median.points[median.points.length - 1], median.points[0]]
  const along = (part: number): [number, number] => [from[0] + (to[0] - from[0]) * part, from[1] + (to[1] - from[1]) * part]
  // Behind a camera that travels from the gate along the avenue.
  const behindAvenue = Math.atan2(from[0] - to[0], from[1] - to[1])
  // Unit vector along the plaza towards its east end; the Blue Building faces that way.
  const [east, south] = [Math.sin(obelisk.heading), -Math.cos(obelisk.heading)]
  const flags = mean(marks.structures.filter((entry) => entry.id.startsWith('blue-flag')).map((flag) => [flag.x, flag.z]))
  const courts = mean(['clay-court-1', 'clay-court-2', 'clay-court-3'].map(centre))
  const turf = centre('football-turf')
  const ring = university.geometry.polygons.flatMap((polygon) => polygon[0])
  const [xs, zs] = [ring.map((point) => point[0]), ring.map((point) => point[1])]
  const porch: [number, number] = [Math.max(...xs) - 14, (Math.min(...zs) + Math.max(...zs)) / 2]

  const shot = (
    name: string,
    caption: string,
    t: number,
    [x, z]: [number, number],
    y: number,
    azimuth: number,
    distance: number,
  ): Shot => ({ name, caption, t, target: [x, y, z], azimuth, polar: SHOT_POLAR, distance })
  return [
    shot('gate', 'Main gate', 5.5, [gate.x, gate.z], 5, Math.PI - gate.heading, 100),
    shot('avenue', 'Avenue', 9, along(0.35), 3, behindAvenue, 95),
    shot('avenue-end', 'Avenue', 12.5, along(0.8), 3, behindAvenue, 95),
    shot('plaza', 'Plaza', 17, [obelisk.x - 8 * east, obelisk.z - 8 * south], 8, -(obelisk.heading + Math.PI), 92),
    shot('dome', 'Plaza', 21.5, [dome.x, dome.z], 8, 0.99, 90),
    shot('blue', 'Blue Building', 26, [flags[0] - 12 * east, flags[1] - 12 * south], 9, 1.02, 110),
    shot('courts', 'Sports courts', 31, courts, 3, 0.91, 110),
    shot('university', 'University Building', 35.5, porch, 7, Math.PI / 2, 130),
    shot('turf', 'Sports courts', 39.5, turf, 2, 2.51, 110),
  ]
}

/** The caption at a moment of the tour: that of the nearest shot, and none while arriving or leaving. */
function captionAt(shots: Shot[], t: number): string | null {
  if (!shots.length || t < shots[0].t - CAPTION_LEAD_S || t > shots[shots.length - 1].t + CAPTION_LEAD_S) return null
  return shots.reduce((best, shot) => (Math.abs(shot.t - t) < Math.abs(best.t - t) ? shot : best)).caption
}

/** Slopes for a curve through the keys that never overshoots them and starts and ends at rest. */
function slopes(times: number[], values: number[]): number[] {
  return values.map((value, i) => {
    if (i === 0 || i === values.length - 1) return 0
    const [before, after] = [times[i] - times[i - 1], times[i + 1] - times[i]]
    const [rise, next] = [(value - values[i - 1]) / before, (values[i + 1] - value) / after]
    if (rise * next <= 0) return 0
    const [w1, w2] = [2 * after + before, after + 2 * before]
    return (w1 + w2) / (w1 / rise + w2 / next)
  })
}

function curve(times: number[], values: number[]) {
  const tangents = slopes(times, values)
  return (t: number) => {
    let i = 0
    while (i < times.length - 2 && t >= times[i + 1]) i += 1
    const span = times[i + 1] - times[i]
    const s = clamp01((t - times[i]) / span)
    return (
      (2 * s ** 3 - 3 * s ** 2 + 1) * values[i] +
      (s ** 3 - 2 * s ** 2 + s) * span * tangents[i] +
      (3 * s ** 2 - 2 * s ** 3) * values[i + 1] +
      (s ** 3 - s ** 2) * span * tangents[i + 1]
    )
  }
}

/** From wherever the camera is, through the shots, back to the overview. */
export function tourPlan(from: Pose, overview: Pose, shots: Shot[]): FlightPlan {
  const keys: Shot[] = [
    { name: 'start', caption: '', t: 0, ...toOrbit(from) },
    ...shots,
    { name: 'overview', caption: '', t: TOUR_S, ...toOrbit(overview) },
  ]
  for (let i = 1; i < keys.length; i += 1) keys[i] = { ...keys[i], azimuth: unwrap(keys[i].azimuth, keys[i - 1].azimuth) }
  const times = keys.map((key) => key.t)
  const track = (read: (key: Shot) => number) => curve(times, keys.map(read))
  const [x, y, z] = [0, 1, 2].map((axis) => track((key) => key.target[axis]))
  const azimuth = track((key) => key.azimuth)
  const polar = track((key) => key.polar)
  // Zooming is even when the distance changes by ratio rather than by metres.
  const distance = track((key) => Math.log(key.distance))
  return {
    durationS: TOUR_S,
    at(t) {
      const pose = t >= TOUR_S ? overview : toPose({ target: [x(t), y(t), z(t)], azimuth: azimuth(t), polar: polar(t), distance: Math.exp(distance(t)) })
      return { pose, rise: 1, caption: captionAt(shots, t) }
    },
  }
}

/** With reduced motion the tour is a few still views, ending on the overview. */
export function stillPlan(overview: Pose, shots: Shot[]): FlightPlan {
  const stills = shots.filter((shot) => STILLS.includes(shot.name))
  const views = [...stills.map(toPose), overview]
  return {
    durationS: views.length * STILL_S,
    at: (t) => {
      const index = Math.min(views.length - 1, Math.max(0, Math.floor(t / STILL_S)))
      return { pose: views[index], rise: 1, caption: stills[index]?.caption ?? null }
    },
  }
}

/** The shots are framed for a wide screen; a narrow one stands further back to fit the same things in. */
export function fitShots(shots: Shot[], aspect: number): Shot[] {
  const back = Math.min(1.7, Math.max(1, 1.2 / aspect))
  return shots.map((shot) => ({ ...shot, distance: shot.distance * back }))
}

export function planFlight(
  kind: FlightRequest['kind'],
  { from, overview, shots, reducedMotion, aspect = 16 / 9 }: { from: Pose; overview: Pose; shots: Shot[]; reducedMotion: boolean; aspect?: number },
): FlightPlan {
  if (kind === 'opening') return reducedMotion ? { durationS: 0, at: () => ({ pose: overview, rise: 1, caption: null }) } : openingPlan(overview)
  const framed = fitShots(shots, aspect)
  return reducedMotion ? stillPlan(overview, framed) : tourPlan(from, overview, framed)
}
