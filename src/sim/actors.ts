import type { Vec2 } from '../data/campus'
import type { VehicleBody } from './vehicle'

/** What a simulation must react to but does not move itself. */
export interface Actors {
  /** the player on foot; null or absent while driving or in the overview */
  player?: Vec2 | null
  /** the player's vehicle and parked vehicles (and, for the crowd, traffic) */
  vehicles?: readonly VehicleBody[]
  /** walkers and gathering members, for traffic to stop for */
  people?: readonly { x: number; z: number }[]
}
