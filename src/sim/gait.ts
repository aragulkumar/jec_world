/**
 * How a person's feet go. Each foot is set down at a place on the ground and stays exactly there until
 * it is lifted, so nobody slides: walking, running, turning on the spot, stepping aside and coming to
 * a stop are all made of such steps. The body above follows from where the feet are.
 *
 * Lengths inside are those of a person of size 1 (1.73 m tall); taller people take longer steps.
 */

import { lengthOf } from '../data/plane'
import { easing } from './ease'

/** Ankle above a flat sole; ball and heel of the foot as seen from the ankle; the toes beyond the ball. */
export const FOOT = { ankle: 0.075, ballZ: 0.125, ballY: 0.05, heelZ: 0.05, toes: 0.07 }
/** Half the distance between the feet when standing, walking and running. */
const APART = { stand: 0.105, walk: 0.055, run: 0.025 }
/** Toes point outwards a little. */
const SPLAY = 0.13
/** m/s at which someone starts to walk, and below which they stop. */
const START = 0.22
const STOP = 0.12
/** A standing foot steps after the body when it is this far from its place or turned this far off. */
const OFF_PLACE_M = 0.11
const OFF_TURN = 0.5
/** Seconds that changes of the body and of a foot take. */
const TAKES = { speed: 0.09, gain: 0.18, go: 0.16, foot: 0.022 }
const sharesAfter = easing(TAKES)
const AT_ONCE: Readonly<typeof TAKES> = { speed: 1, gain: 1, go: 1, foot: 1 }

export interface Foot {
  /** where it stands on the ground; while lifted, where it will be set down */
  x: number
  z: number
  turn: number
  /** where it was lifted */
  fromX: number
  fromZ: number
  fromTurn: number
  /** off the ground, the share of that step done, and how much of its time had passed when it began */
  up: boolean
  step: number
  since: number
  /** as drawn: the place under the ankle of the flat foot, and which way it points */
  atX: number
  atZ: number
  atTurn: number
  /** positive with the heel raised, negative with the toes raised; the toes have their own */
  pitch: number
  toes: number
  /** height of the lowest point of the sole */
  lift: number
}

export interface Gait {
  /** left, then right */
  readonly feet: readonly [Foot, Foot]
  /** place of the body when last stepped, metres */
  x: number
  z: number
  heading: number
  /** 0 to 1 over two steps; the left foot is set down at 0 */
  phase: number
  walking: boolean
  /** smoothed: m/s, metres per second per second along the way, radians per second */
  speed: number
  gain: number
  turning: number
  /** way of moving as seen from the body: 1, 0 is straight ahead, 0, 1 to the left */
  ahead: number
  aside: number
  /** 0 standing to 1 on the move; 0 walking to 1 running */
  go: number
  run: number
  /** share of the two steps for which a foot stays on the ground */
  ground: number
}

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value))
const smooth = (low: number, high: number, value: number) => {
  const t = clamp((value - low) / (high - low), 0, 1)
  return t * t * (3 - 2 * t)
}
const mix = (a: number, b: number, share: number) => a + (b - a) * share
const part = (value: number) => value - Math.floor(value)
/** Shortest signed turn from one angle to another. */
export const turnTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from))

/** Metres covered by two steps at a speed, as people choose them. */
export function strideAt(speed: number): number {
  const walk = Math.min(1.14 * Math.sqrt(speed), speed / 0.55)
  const run = speed / (1.22 + 0.082 * speed)
  return Math.max(0.05, mix(walk, run, smooth(1.95, 2.55, speed)))
}

/** Metres the body moves on while one foot stands. */
const travelAt = (stride: number) => Math.min(0.8, 0.61 * stride)
/** How far ahead of the body a foot is set down. */
const reachAt = (travel: number) => Math.min(0.345, 0.44 * travel)

const newFoot = (): Foot => ({
  x: 0, z: 0, turn: 0, fromX: 0, fromZ: 0, fromTurn: 0, up: false, step: 0, since: 0, atX: 0, atZ: 0, atTurn: 0, pitch: 0, toes: 0, lift: 0,
})

/** Forgets the past and puts the feet where they would be in the middle of a walk, or side by side when standing. */
export function placeGait(gait: Gait, x: number, z: number, heading: number, speed: number, phase: number, size: number) {
  Object.assign(gait, { x, z, heading, phase: part(phase), speed, gain: 0, turning: 0, ahead: 1, aside: 0, walking: speed > START, go: speed > START ? 1 : 0 })
  const stride = strideAt(speed / size) * size
  const travel = travelAt(stride / size) * size
  gait.ground = travel / stride
  gait.run = smooth(1.95, 2.55, speed / size)
  const [fx, fz] = [Math.sin(heading), -Math.cos(heading)]
  gait.feet.forEach((foot, index) => {
    const side = index === 0 ? 1 : -1
    const at = part(gait.phase + index * 0.5)
    let along = 0
    if (gait.walking) {
      const reach = reachAt(travel / size) * size
      const lifted = at >= gait.ground
      along = lifted ? reach + (1 - at) * stride : reach - at * stride
      foot.up = lifted
      foot.step = lifted ? (at - gait.ground) / (1 - gait.ground) : 0
    } else {
      foot.up = false
      foot.step = 0
    }
    const apart = side * size * (gait.walking ? APART.walk : APART.stand)
    foot.x = x + fx * along + fz * apart
    foot.z = z + fz * along - fx * apart
    foot.turn = heading - side * SPLAY
    foot.fromX = foot.x - (foot.up ? fx * stride : 0)
    foot.fromZ = foot.z - (foot.up ? fz * stride : 0)
    foot.fromTurn = foot.turn
    foot.since = 0
    foot.pitch = foot.toes = foot.lift = 0
    show(gait, foot, at, size, AT_ONCE)
  })
}

export function createGait(x: number, z: number, heading: number, speed = 0, phase = 0, size = 1): Gait {
  const gait: Gait = {
    feet: [newFoot(), newFoot()],
    x, z, heading, phase, walking: false, speed, gain: 0, turning: 0, ahead: 1, aside: 0, go: 0, run: 0, ground: 0.6,
  }
  placeGait(gait, x, z, heading, speed, phase, size)
  return gait
}

/** Works out how a foot is held at this moment of its step, and brings it nearer to that by a share of the way. */
function show(gait: Gait, foot: Foot, at: number, size: number, share: Readonly<typeof TAKES>) {
  const { run, ground } = gait
  // Slow steps are flat steps.
  const effort = clamp(gait.speed / size / 1.1, 0.3, 1)
  const strike = mix(-0.32, -0.04, run) * effort
  const push = mix(1.02, 1.12, run) * mix(0.45, 1, effort)
  let pitch = 0
  let toes = 0
  let high = 0
  if (!foot.up) {
    foot.atX = foot.x
    foot.atZ = foot.z
    foot.atTurn = foot.turn
    if (gait.walking) {
      const done = clamp(at / ground, 0, 1)
      const land = 1 - Math.min(1, done / 0.14)
      const off = clamp((done - mix(0.5, 0.42, run)) / mix(0.5, 0.58, run), 0, 1)
      pitch = strike * land * land + push * off ** 1.7
      // The toes stay down while the heel comes up.
      toes = Math.min(0, pitch)
    }
  } else {
    const u = foot.step
    // It leaves the ground rolling and comes to rest on it.
    const way = u * (0.5 + u * (1.9 - 1.4 * u))
    foot.atX = foot.fromX + (foot.x - foot.fromX) * way
    foot.atZ = foot.fromZ + (foot.z - foot.fromZ) * way
    foot.atTurn = foot.fromTurn + turnTo(foot.fromTurn, foot.turn) * way
    if (gait.walking) {
      const walkPitch = push * (1 - smooth(0, 0.56, u)) * (1 + 0.5 * u) + strike * smooth(0.5, 0.95, u)
      const runPitch = push * (1 - smooth(0.3, 0.9, u)) * (1 + 0.45 * u) + strike * smooth(0.8, 1, u)
      pitch = mix(walkPitch, runPitch, run)
      const kick = run * mix(0.2, 0.42, clamp((gait.speed / size - 2.4) / 6, 0, 1)) * Math.sin(Math.PI * u ** 0.75) ** 1.3
      high = (0.012 + 0.016 * effort) * Math.sin(Math.PI * u) + kick
    } else {
      pitch = 0.42 * Math.sin(Math.PI * Math.min(1, u * 1.35)) * (1 - u)
      high = 0.035 * Math.sin(Math.PI * u)
    }
    toes = pitch > 0 ? pitch * smooth(0, 0.3, u) : pitch
  }
  foot.pitch += (pitch - foot.pitch) * share.foot
  foot.toes += (toes - foot.toes) * share.foot
  foot.lift += (high - foot.lift) * share.foot
}

/** Moves the feet along with a body that is now at x, z and faces `heading`. */
export function stepGait(gait: Gait, x: number, z: number, heading: number, dt: number, size = 1): void {
  if (dt <= 0) return
  const dx = x - gait.x
  const dz = z - gait.z
  const moved = lengthOf(dx, dz)
  const speed = moved / dt
  // Put somewhere else, or a picture came very late.
  if (moved > 1.5 * size) {
    placeGait(gait, x, z, heading, Math.min(speed, gait.speed), gait.phase, size)
    return
  }
  const share = sharesAfter(dt)
  const before = gait.speed
  gait.speed += (speed - gait.speed) * share.speed
  gait.gain += ((gait.speed - before) / dt - gait.gain) * share.gain
  gait.turning += (turnTo(gait.heading, heading) / dt - gait.turning) * share.gain
  gait.x = x
  gait.z = z
  gait.heading = heading
  const fx = Math.sin(heading)
  const fz = -Math.cos(heading)
  if (moved > 1e-5) {
    // The left of someone facing fx, fz lies along fz, -fx.
    gait.ahead += ((dx * fx + dz * fz) / moved - gait.ahead) * share.speed
    gait.aside += ((dx * fz - dz * fx) / moved - gait.aside) * share.speed
  }
  const pace = gait.speed / size
  const [left, right] = gait.feet
  const wasWalking = gait.walking
  gait.walking = gait.speed > (wasWalking ? STOP : START)
  gait.go += ((gait.walking ? 1 : 0) - gait.go) * share.go
  gait.run = smooth(1.95, 2.55, pace)

  // Way the body goes, for the place of the next step.
  const norm = lengthOf(gait.ahead, gait.aside) || 1
  const wayX = (fx * gait.ahead + fz * gait.aside) / norm
  const wayZ = (fz * gait.ahead - fx * gait.aside) / norm

  if (gait.walking) {
    const stride = strideAt(pace) * size
    const travel = travelAt(stride / size) * size
    const reach = reachAt(travel / size) * size
    gait.ground = travel / stride
    /** how far a foot is behind the body */
    const behind = (foot: Foot) => (x - foot.x) * wayX + (z - foot.z) * wayZ
    if (!wasWalking) {
      // The foot that lags behind goes first, unless one is already off the ground.
      const first = left.up ? 0 : right.up ? 1 : behind(left) >= behind(right) ? 0 : 1
      const foot = gait.feet[first]
      gait.phase = part(gait.ground + (foot.up ? foot.step * (1 - gait.ground) : 0) - first * 0.5 + 1)
    }
    // A leg that trails too far hurries the steps along.
    let late = 0
    for (const foot of gait.feet) if (!foot.up) late = Math.max(late, behind(foot) - (travel - reach) - 0.04 * size)
    gait.phase += (moved / stride) * (1 + clamp(late / (0.1 * size), 0, 2))
    gait.phase = part(gait.phase)
    const apart = mix(APART.walk, APART.run, gait.run) * size
    for (const foot of gait.feet) {
      const side = foot === left ? 1 : -1
      const at = part(gait.phase + (foot === left ? 0 : 0.5))
      let along = reach - at * stride
      let set = true
      if (at < gait.ground) {
        // It stays, unless it trails too far or pictures are so far apart that its step was not seen to the end: set it where it belongs by now.
        set = foot.up ? foot.step < 0.6 && at * stride > 0.1 * size : behind(foot) > travel + 0.25 * size
        foot.up = false
      } else {
        const gone = (at - gait.ground) / (1 - gait.ground)
        // A step that begins late, as the first ones do, goes the whole way in the time that is left.
        if (!foot.up) lift(foot, gone < 0.12 ? 0 : gone)
        foot.step = (gone - foot.since) / (1 - foot.since)
        along = reach + (1 - at) * stride
      }
      if (set) {
        foot.x = x + wayX * along + fz * side * apart
        foot.z = z + wayZ * along - fx * side * apart
        foot.turn = heading + gait.turning * 0.12 - side * SPLAY * (1 - 0.6 * gait.run)
      }
      show(gait, foot, at, size, share)
    }
    return
  }

  // Standing: one foot after the other goes back to its place under the body.
  const lead = clamp(gait.turning, -3, 3) * 0.16
  let worst: Foot | null = null
  let most = 1
  for (const foot of gait.feet) {
    const side = foot === left ? 1 : -1
    const homeX = x + fz * side * APART.stand * size
    const homeZ = z - fx * side * APART.stand * size
    const homeTurn = heading - side * SPLAY
    if (foot.up) {
      foot.x = homeX + dx * 4
      foot.z = homeZ + dz * 4
      foot.turn = homeTurn + lead
      foot.step += dt / 0.36
      if (foot.step >= 1) {
        foot.up = false
        foot.step = 0
      }
    } else {
      const off = Math.max(lengthOf(homeX - foot.x, homeZ - foot.z) / (OFF_PLACE_M * size), Math.abs(turnTo(foot.turn, homeTurn)) / OFF_TURN)
      if (off > most) {
        most = off
        worst = foot
      }
    }
    show(gait, foot, 0, size, share)
  }
  if (worst && !left.up && !right.up) lift(worst, 0)
}

function lift(foot: Foot, since: number) {
  foot.up = true
  foot.step = 0
  foot.since = since
  foot.fromX = foot.x
  foot.fromZ = foot.z
  foot.fromTurn = foot.turn
}

const ankle = { along: 0, up: 0 }
/** Where the ankle of a drawn foot is, as seen from the place under it: forwards and up, for size 1. Holds until it is asked again. */
export function ankleOf(foot: Foot): Readonly<typeof ankle> {
  const c = Math.cos(foot.pitch)
  const s = Math.sin(foot.pitch)
  if (foot.pitch >= 0) {
    // Rolling over the ball, whose sole is on the ground; hanging toes must clear it too.
    const drop = foot.toes > 0 ? Math.sin(foot.toes) * FOOT.toes : 0
    ankle.along = FOOT.ballZ + FOOT.ballY * s - FOOT.ballZ * c
    ankle.up = FOOT.ankle - FOOT.ballY + FOOT.ballY * c + FOOT.ballZ * s + drop + foot.lift
  } else {
    ankle.along = -FOOT.heelZ + FOOT.ankle * s + FOOT.heelZ * c
    ankle.up = FOOT.ankle * c - FOOT.heelZ * s + foot.lift
  }
  return ankle
}
