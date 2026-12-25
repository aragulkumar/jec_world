/** Where the sun stands over the campus, worked out from the time of day. */

/** Degrees north, as in the map extract. */
const LATITUDE = (12.87 * Math.PI) / 180
/** Declination early in February, when the air over Chennai is at its clearest. */
const DECLINATION = (-14.5 * Math.PI) / 180

export type Direction = [x: number, y: number, z: number]

/**
 * Direction to the sun in world axes (+X east, +Y up, -Z north) at an hour of local solar time, so
 * that 12 is when it stands highest.
 */
export function sunDirection(hour: number): Direction {
  const turn = ((hour - 12) * Math.PI) / 12
  const [sinL, cosL, sinD, cosD] = [Math.sin(LATITUDE), Math.cos(LATITUDE), Math.sin(DECLINATION), Math.cos(DECLINATION)]
  const up = sinL * sinD + cosL * cosD * Math.cos(turn)
  const west = cosD * Math.sin(turn)
  const north = cosL * sinD - sinL * cosD * Math.cos(turn)
  return [-west, up, -north]
}

/** Direction from a compass bearing and an elevation, both in degrees. */
export function bearing(azimuth: number, elevation: number): Direction {
  const [a, e] = [(azimuth * Math.PI) / 180, (elevation * Math.PI) / 180]
  return [Math.cos(e) * Math.sin(a), Math.sin(e), -Math.cos(e) * Math.cos(a)]
}
