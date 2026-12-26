/**
 * How a person holds and moves the body. The feet come from sim/gait.ts; hips, back, arms and head
 * follow from them, from what the person is doing and from habits of their own. Everything changes
 * over time and nothing jumps: a new thing to do is reached from whatever came before.
 */
import * as THREE from 'three'
import { ankleOf, createGait, placeGait, stepGait, type Gait } from '../../sim/gait'
import { BONE, BONE_COUNT, HIP_DROP, JOINTS, KNUCKLES, LENGTH, reach, type Build } from './skeleton'

const TAU = Math.PI * 2

/** What a person is up to at this moment; CrowdPerson fits it. */
export interface Moment {
  x: number
  z: number
  /** 0 faces -Z, positive turns east */
  heading: number
  /** on the feet, whose steps follow from where the person goes, or sitting */
  pose: 'walk' | 'stand' | 'sit'
  /** height of the seat, 0 for the ground */
  seatM?: number
  busy?: 'talk' | 'phone' | null
  /** someone who talks moves the hands, someone who listens nods */
  speaking?: boolean
  /** place they look at, if any */
  look?: { x: number; z: number } | null
}

/** Where a rider holds on and rests the feet, in the vehicle's own frame, left first. */
export interface Hold {
  seat: [number, number, number]
  hands: [[number, number, number], [number, number, number]]
  feet: [[number, number, number], [number, number, number]]
  /** how far the back leans forward */
  lean: number
}

/** Ways to hold an arm: wrist from the shoulder (outwards, up, forwards), where the elbow points, turn of the palm (up is negative), bend of the wrist, curl of the fingers. */
type ArmPose = readonly [out: number, up: number, front: number, elbowOut: number, elbowUp: number, elbowFront: number, twist: number, bend: number, curl: number]
const ARM: Record<string, ArmPose> = {
  hang: [0.045, -0.53, 0.045, 0.3, 0, -1, 0.15, 0.05, 0.35],
  pocket: [0.035, -0.45, 0.075, 0.7, 0.1, -1, 0.3, 0.1, 0.2],
  behind: [-0.15, -0.4, -0.19, 1, 0, -0.3, 0.9, 0.2, 0.9],
  clasp: [-0.14, -0.45, 0.17, 0.9, -0.2, -0.5, 0.5, 0.35, 0.8],
  foldOver: [-0.15, -0.205, 0.2, 0.6, -1, -0.1, 0.2, 0.25, 0.6],
  foldUnder: [-0.12, -0.245, 0.165, 0.6, -1, -0.1, 0.1, 0.2, 0.4],
  phone: [-0.11, -0.19, 0.25, 0.35, -1, -0.15, -1.25, 0.5, 0.6],
  phoneBoth: [-0.15, -0.2, 0.25, 0.4, -1, -0.15, -1.1, 0.4, 0.8],
  strap: [-0.035, -0.13, 0.13, 0.4, -1, 0.1, 0.1, 0.5, 1.7],
  hug: [-0.15, -0.17, 0.185, 0.45, -1, -0.15, 0.1, 0.1, 0.5],
  book: [-0.01, -0.36, 0.2, 0.35, -0.5, -1, -0.15, 0.1, 1.2],
  talk: [-0.02, -0.25, 0.27, 0.55, -1, -0.35, -0.7, 0.15, 0.25],
}
const ARM_VALUES = 9

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value))
const smooth = (low: number, high: number, value: number) => {
  const t = clamp((value - low) / (high - low), 0, 1)
  return t * t * (3 - 2 * t)
}
const mix = (a: number, b: number, share: number) => a + (b - a) * share
const hash = (value: number) => {
  const s = Math.sin(value * 127.1 + 11.7) * 43758.5453
  return s - Math.floor(s)
}
/** Wanders between 0 and 1, about once per unit of `at`; `lane` keeps uses of it apart. */
const wander = (lane: number, at: number) => {
  const step = Math.floor(at)
  const share = at - step
  return mix(hash(lane * 57.3 + step), hash(lane * 57.3 + step + 1), share * share * (3 - 2 * share))
}

const V = () => new THREE.Vector3()
const Q = () => new THREE.Quaternion()
/** The figure being posed; read by whoever draws it right after. */
export const posed = { joints: Array.from({ length: BONE_COUNT }, V), turns: Array.from({ length: BONE_COUNT }, Q) }
const [spot, pole, hip, wrist, flat] = Array.from({ length: 5 }, V)
const spin = Q()
const euler = new THREE.Euler(0, 0, 0, 'YXZ')
const turned = (out: THREE.Quaternion, yaw: number, pitch: number, roll: number) => out.setFromEuler(euler.set(pitch, yaw, roll))

const LEGS = [
  { root: BONE.thighL, middle: BONE.shinL, end: BONE.footL, toes: BONE.toesL, side: 1 },
  { root: BONE.thighR, middle: BONE.shinR, end: BONE.footR, toes: BONE.toesR, side: -1 },
] as const
const ARMS = [
  { root: BONE.armL, middle: BONE.foreL, end: BONE.handL, fingers: BONE.fingersL, side: 1 },
  { root: BONE.armR, middle: BONE.foreR, end: BONE.handR, fingers: BONE.fingersR, side: -1 },
] as const

interface Arm {
  /** 0 swings with the walk, 1 is held as `pose` says */
  held: number
  pose: number[]
}

/** Ankles, knees and feet of someone sitting on the ground: left leg, then right. */
const SEATED = {
  crossed: { hips: 0.115, lean: 0.16, legs: [{ x: -0.11, y: 0.075, z: 0.27, knee: [1, 0.4, 0.1], yaw: -1.35, roll: 0.75 }, { x: 0.12, y: 0.07, z: 0.2, knee: [1, 0.4, 0.1], yaw: 1.35, roll: -0.75 }] },
  drawnUp: { hips: 0.115, lean: 0.22, legs: [{ x: 0.1, y: 0.075, z: 0.43, knee: [0.12, 1, 0.3], yaw: 0.12, roll: 0 }, { x: -0.1, y: 0.075, z: 0.4, knee: [0.12, 1, 0.3], yaw: -0.12, roll: 0 }] },
} as const

export class Figure {
  readonly build: Build
  readonly size: number
  readonly seed: number
  readonly gait: Gait
  private readonly arms: [Arm, Arm] = [
    { held: 0, pose: [...ARM.hang] },
    { held: 0, pose: [...ARM.hang] },
  ]
  private time: number
  private yaw = 0
  private nod = 0
  /** 0 on the feet to 1 sitting */
  private seat = 0
  private onGround = true
  private seatY = 0.45
  private busy: Moment['busy'] = null
  private speaking = 0
  private fresh = true

  /** `seed` gives each person habits of their own; `carries` keeps an arm busy. */
  readonly carries: 'none' | 'book'

  constructor(build: Build, size: number, seed: number, carries: 'none' | 'book' = 'none') {
    this.build = build
    this.size = size
    this.seed = seed
    this.carries = carries
    this.time = hash(seed) * 100
    this.gait = createGait(0, 0, 0, 0, hash(seed + 3), size)
  }

  /** Starts anew at a place, without a way there. */
  place(moment: Moment, speed: number) {
    placeGait(this.gait, moment.x, moment.z, moment.heading, speed, hash(this.seed + 3 + moment.x), this.size)
    this.seat = moment.pose === 'sit' ? 1 : 0
    this.fresh = true
  }

  /** The hand that writes, points and holds the phone. */
  private get rightHanded() {
    return hash(this.seed + 22) < 0.88
  }

  /** Whether the last step is done and the arms have come to rest. */
  get settled() {
    const { walking, feet, go } = this.gait
    return !walking && go < 0.02 && !feet[0].up && !feet[1].up
  }

  /** What is in which hand, for drawing it; 1 is the left hand. */
  get busyHand(): { thing: 'phone' | 'book'; side: 1 | -1 } | null {
    if (this.busy === 'phone') return { thing: 'phone', side: this.rightHanded ? -1 : 1 }
    return this.carries === 'book' ? { thing: 'book', side: this.rightHanded ? 1 : -1 } : null
  }

  /** Moves on by `dt` seconds. */
  move(moment: Moment, dt: number) {
    const { gait, seed } = this
    this.time += dt
    // With a book in the arm the phone stays in the pocket.
    this.busy = moment.busy === 'phone' && this.carries === 'book' ? null : moment.busy
    const sitting = moment.pose === 'sit'
    // A step is taken with the feet under the body again, not through the seat.
    if (!sitting || this.seat < 0.5) stepGait(gait, moment.x, moment.z, moment.heading, dt, this.size)
    else if (Math.hypot(moment.x - gait.x, moment.z - gait.z) > 0.02 || gait.heading !== moment.heading) placeGait(gait, moment.x, moment.z, moment.heading, 0, gait.phase, this.size)
    const ease = (seconds: number) => (this.fresh ? 1 : 1 - Math.exp(-dt / seconds))
    this.seat += ((sitting ? 1 : 0) - this.seat) * ease(0.28)
    if (sitting) {
      this.onGround = !moment.seatM
      if (moment.seatM) this.seatY = moment.seatM / this.size
    }
    this.speaking += ((moment.speaking ? 1 : 0) - this.speaking) * ease(0.35)

    // Eyes go to whoever is being talked to, to the phone, or wander.
    const { time } = this
    const phone = this.busy === 'phone'
    let yaw = (wander(seed + 1, time / 2.7) - 0.5) * mix(1.3, 0.5, gait.go)
    let nod = 0.03 + (wander(seed + 2, time / 3.1) - 0.5) * 0.16
    if (moment.look) {
      const [dx, dz] = [moment.look.x - moment.x, moment.look.z - moment.z]
      if (dx * dx + dz * dz > 0.04) {
        const toward = Math.atan2(dx, -dz) - moment.heading
        // As seen from the body, a turn to the right is negative.
        yaw = clamp(-Math.atan2(Math.sin(toward), Math.cos(toward)), -1.15, 1.15) + yaw * 0.16
      }
      if (moment.busy === 'talk' && !moment.speaking) nod += Math.max(0, Math.sin(time * 5.2)) * 0.1 * smooth(0.6, 0.75, wander(seed + 5, time / 1.7))
    }
    if (phone) {
      // Now and then a glance up from it.
      const up = smooth(0.74, 0.84, wander(seed + 6, time / 2.2))
      yaw *= 0.15 + 0.85 * up
      nod = mix(0.52, 0.02, up)
    }
    this.yaw += (yaw - this.yaw) * ease(0.2)
    this.nod += (nod - this.nod) * ease(0.18)

    this.arms.forEach((arm, index) => {
      const pose = this.armPose(index)
      arm.held += ((pose ? 1 : 0) - arm.held) * ease(0.2)
      if (pose) for (let i = 0; i < ARM_VALUES; i += 1) arm.pose[i] += (pose[i] - arm.pose[i]) * (arm.held < 0.02 ? 1 : ease(0.16))
    })
    this.fresh = false
  }

  /** How an arm is held just now; null lets it hang and swing. */
  private armPose(index: number): ArmPose | null {
    const { seed, gait } = this
    const habit = hash(seed + 21)
    const rightHand = this.rightHanded ? 1 : 0
    if (this.busy === 'phone') {
      if (index === rightHand) return ARM.phone
      return gait.go < 0.5 && habit < 0.35 ? ARM.phoneBoth : habit < 0.7 ? null : ARM.pocket
    }
    if (this.carries === 'book' && index !== rightHand) return habit < 0.5 ? ARM.hug : ARM.book
    if (this.speaking > 0.5 && (index === rightHand || hash(seed + Math.floor(this.time / 3)) < 0.45)) return ARM.talk
    if (gait.go > 0.5) {
      if (gait.run > 0.3) return null
      return habit < 0.12 && index === rightHand ? ARM.strap : habit > 0.93 && index !== rightHand ? ARM.pocket : null
    }
    if (this.seat > 0.5) return null
    // Standing about: people change how they hold their arms every now and then.
    const mood = hash(seed * 3.1 + Math.floor(this.time / (9 + habit * 9)))
    if (mood < 0.2) return index === 0 ? ARM.foldOver : ARM.foldUnder
    if (mood < 0.32) return ARM.behind
    if (mood < 0.42) return ARM.clasp
    if (mood < 0.6) return index === rightHand ? ARM.pocket : null
    if (mood < 0.7) return ARM.pocket
    return mood < 0.8 && index === rightHand ? ARM.strap : null
  }

  /** Works out all joints for this moment, in the person's own frame and size. */
  pose() {
    const { gait, seed, time, seat } = this
    const { joints, turns } = posed
    const rest = JOINTS[this.build]
    const pace = gait.speed / this.size
    const effort = clamp(pace / 1.2, 0.35, 1) * gait.go
    const stay = 1 - gait.go
    const { run, phase, ground } = gait
    const beat = phase * TAU

    // Standing, the weight rests on one leg and changes over to the other after a while.
    const weight = (2 * smooth(0.36, 0.64, wander(seed + 8, time / (5 + 4 * hash(seed + 9)))) - 1) * stay * (1 - seat)
    const lead = clamp((pace * gait.turning) / 9.81, -0.25, 0.25)
    const bobAt = (ground - 0.5) / 2
    const bob = (-0.022 * (1 - run) * Math.cos(2 * (beat - bobAt * TAU)) - 0.034 * run * Math.cos(2 * (beat - (ground / 2) * TAU))) * effort
    const breath = Math.sin(time * 1.5 + seed) * 0.5 + 0.5

    const hips = joints[BONE.hips]
    hips.set(
      0.021 * Math.sin(beat) * effort * (1 - 0.5 * run) + weight * 0.032 - lead * 0.3,
      rest[BONE.hips][1] - mix(0.011, mix(0.03, 0.058, run), gait.go) + bob - Math.abs(weight) * 0.004,
      -0.01 + run * 0.015,
    )
    const hipYaw = -0.085 * Math.cos(beat) * effort
    const list = (0.05 * Math.sin(beat) * effort + 0.065 * weight) * (1 - seat)
    turned(turns[BONE.hips], hipYaw, 0.03 + 0.1 * run * gait.go, list + lead * 0.5)

    // Feet as seen from the body, in its own size.
    const [fx, fz] = [Math.sin(gait.heading), -Math.cos(gait.heading)]
    gait.feet.forEach((foot, index) => {
      const leg = LEGS[index]
      const dx = (foot.atX - gait.x) / this.size
      const dz = (foot.atZ - gait.z) / this.size
      const yaw = gait.heading - foot.atTurn
      const [along, up] = ankleOf(foot)
      joints[leg.end].set(dx * fz - dz * fx + Math.sin(yaw) * along, up, dx * fx + dz * fz + Math.cos(yaw) * along)
      turned(turns[leg.end], yaw, foot.pitch, 0)
      turned(turns[leg.toes], yaw, foot.toes, 0)
      // The hips come down as far as the leg on the ground needs.
      if (!foot.up && seat < 0.01) {
        hip.set(rest[leg.root][0], -HIP_DROP, 0).applyQuaternion(turns[BONE.hips]).add(hips)
        const flatX = joints[leg.end].x - hip.x
        const flatZ = joints[leg.end].z - hip.z
        const span = (LENGTH.thigh + LENGTH.shin) * 0.998
        const room = Math.sqrt(Math.max(0.2, span * span - flatX * flatX - flatZ * flatZ)) + up - hip.y
        if (room < 0) hips.y += room
      }
    })

    const down = this.onGround ? (hash(seed + 14) < 0.62 ? SEATED.crossed : SEATED.drawnUp) : null
    if (seat > 0.001) {
      spot.set(0, down ? down.hips : this.seatY + 0.1, down ? -0.06 : -0.02)
      hips.lerp(spot, seat)
      turned(spin, 0, down ? 0.02 : -0.08, 0)
      turns[BONE.hips].slerp(spin, seat)
    }

    LEGS.forEach((leg, index) => {
      const ankle = joints[leg.end]
      const knees = pole.set(0.07 * leg.side, 0, 1).applyQuaternion(turns[BONE.hips])
      spot.set(0, 0, 1).applyQuaternion(turns[leg.end]).setY(0)
      knees.addScaledVector(spot, 0.8)
      if (seat > 0.001) {
        const sits = down?.legs[index]
        if (sits) {
          flat.set(sits.x, sits.y, sits.z)
          turned(spin, sits.yaw, 0.15, sits.roll)
          knees.lerp(spot.set(sits.knee[0] * leg.side, sits.knee[1], sits.knee[2]), seat)
        } else {
          flat.set(leg.side * 0.11, 0.075, 0.4 + 0.05 * (hash(seed + index) - 0.5))
          turned(spin, leg.side * 0.12, 0, 0)
          knees.lerp(spot.set(leg.side * 0.1, 0.4, 1), seat)
        }
        ankle.lerp(flat, seat)
        turns[leg.end].slerp(spin, seat)
        turns[leg.toes].slerp(spin, seat)
      }
      this.leg(leg, hips, ankle, knees)
    })

    // Back and shoulders turn against the hips; walking people lean a little into it.
    const gaze = this.yaw
    const lean = 0.02 + 0.035 * gait.go + run * gait.go * (0.1 + 0.012 * Math.max(0, pace - 3)) + clamp(gait.gain * 0.018, -0.09, 0.12) + (this.busy === 'phone' ? 0.05 : 0)
    const sway = (wander(seed + 11, time / 4) - 0.5) * 0.03 * stay
    turned(
      turns[BONE.chest],
      (0.075 + 0.1 * run) * Math.cos(beat) * effort + gaze * 0.28 * stay + sway * 2,
      mix(lean, down ? down.lean : 0.05 + (this.busy === 'phone' ? 0.1 : 0), seat) - 0.008 * breath,
      -0.022 * Math.sin(beat) * effort - weight * 0.045 + lead * 0.9 + sway,
    )
    this.torso(rest)

    const head = turns[BONE.head]
    turned(head, gaze, this.nod + 0.02 * run * Math.sin(2 * beat), -gaze * 0.05 + lead * 0.4 - weight * 0.015)
    this.armsOf(beat, effort, seat, down === SEATED.drawnUp)
    this.hairOf(rest, beat, effort, run, pace)
  }

  /** A leg from the hip to an ankle, and the toes at its end. */
  private leg(leg: (typeof LEGS)[number], hips: THREE.Vector3, ankle: THREE.Vector3, knees: THREE.Vector3) {
    const { joints, turns } = posed
    const rest = JOINTS[this.build]
    const root = joints[leg.root].set(rest[leg.root][0], -HIP_DROP, 0).applyQuaternion(turns[BONE.hips]).add(hips)
    reach(root, ankle, LENGTH.thigh, LENGTH.shin, knees, 1, joints[leg.middle], turns[leg.root], turns[leg.middle])
    joints[leg.toes].set(0, -0.053, 0.125).applyQuaternion(turns[leg.end]).add(ankle)
  }

  /** Waist, neck and shoulders, once hips and chest have been turned. */
  private torso(rest: (typeof JOINTS)[Build]) {
    const { joints, turns } = posed
    const [base, waist, neck] = [rest[BONE.hips], rest[BONE.chest], rest[BONE.head]]
    joints[BONE.chest].set(waist[0] - base[0], waist[1] - base[1], waist[2] - base[2]).applyQuaternion(turns[BONE.hips]).add(joints[BONE.hips])
    const onChest = (bone: number, at: readonly number[]) =>
      joints[bone].set(at[0] - waist[0], at[1] - waist[1], at[2] - waist[2]).applyQuaternion(turns[BONE.chest]).add(joints[BONE.chest])
    onChest(BONE.head, neck)
    for (const { root } of ARMS) onChest(root, rest[root])
  }

  private armsOf(beat: number, effort: number, seat: number, hugging: boolean) {
    const { gait, seed, time } = this
    const { joints, turns } = posed
    const { run } = gait
    const chest = turns[BONE.chest]
    const own = 0.75 + 0.5 * hash(seed + 31)
    ARMS.forEach((arm, index) => {
      const { side } = arm
      const { held, pose } = this.arms[index]
      // An arm swings forward while the leg of the same side goes back.
      const swing = -Math.cos(beat + index * Math.PI - 0.25)
      const forward = mix(0.05, mix(-0.05 + 0.36 * own * swing, -0.1 + 0.72 * swing, run), effort) + 0.02 * (1 - effort) * Math.sin(time * 0.9 + seed)
      const bent = mix(0.16, mix(0.2 + 0.17 * Math.max(0, swing + 0.3), 1.5 + 0.2 * swing, run), effort)
      const out = 0.09 + 0.05 * run + 0.02 * hash(seed + 32)
      const across = Math.sin(bent) * (0.12 + 0.3 * run * (0.5 + 0.5 * swing))
      const lower = forward + bent
      wrist.set(
        LENGTH.arm * Math.sin(out) + LENGTH.fore * (Math.sin(out) * 0.4 - across),
        -LENGTH.arm * Math.cos(out) * Math.cos(forward) - LENGTH.fore * Math.cos(lower),
        LENGTH.arm * Math.cos(out) * Math.sin(forward) + LENGTH.fore * Math.sin(lower),
      )
      pole.set(Math.sin(out) + 0.25, -Math.cos(forward) + Math.cos(lower), Math.sin(forward) - Math.sin(lower))
      let twist = mix(0.15, 0, run)
      let bend = 0.05
      let curl = mix(0.35, 1.75, run * gait.go)
      if (seat > 0.001) {
        // Hands rest on the knees or round them, in the lap of the chest's own frame.
        const knee = joints[LEGS[index].middle]
        spot.copy(knee)
        if (hugging) spot.set(knee.x * 0.35, knee.y - 0.06, knee.z + 0.03)
        else spot.lerp(joints[LEGS[index].root], this.onGround ? 0.12 : 0.42).add(flat.set(0, this.onGround ? 0.085 : 0.105, 0))
        spot.sub(joints[arm.root]).applyQuaternion(spin.copy(chest).invert())
        spot.x *= side
        wrist.lerp(spot, seat)
        pole.lerp(spot.set(0.7, -0.6, -0.8), seat)
        twist = mix(twist, 1.5, seat)
        bend = mix(bend, 0.25, seat)
        curl = mix(curl, 0.45, seat)
      }
      if (held > 0.001) {
        spot.set(pose[0], pose[1], pose[2])
        if (this.speaking > 0.01) {
          // Hands underline what is said.
          const pulse = time * (1.7 + hash(seed + 33)) + index * 2.1
          spot.x += this.speaking * 0.1 * (wander(seed + 34 + index, pulse) - 0.4)
          spot.y += this.speaking * 0.13 * (wander(seed + 36 + index, pulse * 1.3) - 0.45)
          spot.z += this.speaking * 0.07 * (wander(seed + 38 + index, pulse) - 0.5)
        } else if (this.busy === 'phone') spot.y += 0.006 * Math.sin(time * 2.2 + seed)
        // Walking shakes what is held a little.
        spot.y += 0.01 * Math.sin(2 * beat) * effort
        wrist.lerp(spot, held)
        pole.lerp(spot.set(pose[3], pose[4], pose[5]), held)
        twist = mix(twist, pose[6], held)
        bend = mix(bend, pose[7], held)
        curl = mix(curl, pose[8], held)
      }
      wrist.x *= side
      pole.x *= side
      this.arm(arm, wrist.applyQuaternion(chest).add(joints[arm.root]), pole.applyQuaternion(chest), twist, bend, curl)
    })
  }

  private arm(arm: (typeof ARMS)[number], hand: THREE.Vector3, elbow: THREE.Vector3, twist: number, bend: number, curl: number) {
    const { joints, turns } = posed
    joints[arm.end].copy(hand)
    reach(joints[arm.root], joints[arm.end], LENGTH.arm, LENGTH.fore, elbow, -1, joints[arm.middle], turns[arm.root], turns[arm.middle])
    // The forearm turns the palm, the wrist bends it.
    turns[arm.end].copy(turns[arm.middle]).multiply(turned(spin, -arm.side * twist, 0, -arm.side * bend))
    joints[arm.fingers].set(KNUCKLES[0] * arm.side, KNUCKLES[1], KNUCKLES[2]).applyQuaternion(turns[arm.end]).add(joints[arm.end])
    turns[arm.fingers].copy(turns[arm.end]).multiply(turned(spin, 0, 0, -arm.side * curl))
  }

  private hairOf(rest: (typeof JOINTS)[Build], beat: number, effort: number, run: number, pace: number) {
    const { joints, turns } = posed
    const [neck, tail] = [rest[BONE.head], rest[BONE.tail]]
    joints[BONE.tail].set(tail[0] - neck[0], tail[1] - neck[1], tail[2] - neck[2]).applyQuaternion(turns[BONE.head]).add(joints[BONE.head])
    // Hair hangs down and lags behind each step.
    turned(turns[BONE.tail], this.yaw * 0.5, 0.05 + run * Math.min(0.5, 0.07 * pace) + 0.07 * effort * Math.sin(2 * beat - 1), -0.1 * effort * Math.sin(beat - 0.7))
  }

  /** Works out all joints of someone on or in a vehicle, in the vehicle's frame; `steer` turns the bars. */
  ride(hold: Hold, dt: number, look: number) {
    this.time += dt
    const { joints, turns } = posed
    const rest = JOINTS[this.build]
    const { size, seed, time } = this
    const hips = joints[BONE.hips].set(...hold.seat).multiplyScalar(1 / size)
    hips.y += 0.1
    turned(turns[BONE.hips], 0, hold.lean * 0.6, 0)
    LEGS.forEach((leg, index) => {
      const ankle = joints[leg.end].set(...hold.feet[index]).multiplyScalar(1 / size)
      ankle.y += 0.075
      turned(turns[leg.end], leg.side * 0.1, 0.08, 0)
      turned(turns[leg.toes], leg.side * 0.1, 0.08, 0)
      this.leg(leg, hips, ankle, pole.set(leg.side * 0.18, 0.35, 1))
    })
    turned(turns[BONE.chest], 0, hold.lean + 0.006 * Math.sin(time * 1.5 + seed), 0)
    this.torso(rest)
    this.yaw += (clamp(look, -0.9, 0.9) + (wander(seed + 1, time / 3) - 0.5) * 0.25 - this.yaw) * (this.fresh ? 1 : 1 - Math.exp(-dt / 0.25))
    this.fresh = false
    turned(turns[BONE.head], this.yaw, 0.04, 0)
    ARMS.forEach((arm, index) => {
      // The wrist stops short of the bar that the fingers close on.
      wrist.set(...hold.hands[index]).multiplyScalar(1 / size)
      spot.copy(joints[arm.root]).sub(wrist).normalize()
      wrist.addScaledVector(spot, 0.075)
      this.arm(arm, wrist, pole.set(arm.side * 0.7, -1, -0.35), 1.3, 0.2, 1.6)
    })
    this.hairOf(rest, 0, 0, 0, 0)
  }
}
