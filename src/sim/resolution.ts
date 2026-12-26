/**
 * How many pixels the scene is drawn with on devices that cannot keep up: fewer while pictures take too long, and
 * all of them again where that does not help or once there is time to spare. A plain calculation, tested without a browser.
 */

/** The steps, as shares of the full pixel ratio, and the ratio below which lettering and leaves go soft. */
const SHARES = [1, 0.8, 0.65]
const LEAST = 0.85
/** Average time of a picture that is too long, and one that leaves room, in milliseconds. */
const SLOW_MS = 25
const QUICK_MS = 18
/** Movement judged at a time; the pictures right after a change do not count. */
const LOOK_MS = 1500
const SKIPPED = 6
/** A step down has to make pictures this much quicker, or the pixels are not what takes the time. Found so twice, some looks apart, it is left at that. */
const WORTH = 0.9
const MISSES = 2
const PAUSE = 10
/** How many quick looks in a row allow a step up, and how often that is tried. */
const LOOKS_UP = 8
const CLIMBS = 2

export class Resolution {
  private step = 0
  private gaps: number[] = []
  private time = 0
  private skip = SKIPPED
  /** the average before the last step down, until that has shown its worth */
  private before: number | null = null
  private quick = 0
  private climbs = 0
  private misses = 0
  private pause = 0

  /** The pixel ratio to draw with where `full` is the best one for the device. */
  ratio(full: number): number {
    return Math.min(full, Math.max(LEAST, Math.round(full * SHARES[this.step] * 100) / 100))
  }

  /** Takes note of a picture that came `ms` after the one before, with no rest between; true when `ratio` has changed. */
  picture(ms: number, full: number): boolean {
    if (this.misses >= MISSES) return false
    if (this.skip > 0) {
      this.skip -= 1
      return false
    }
    this.gaps.push(ms)
    this.time += ms
    if (this.time < LOOK_MS || this.gaps.length < 10) return false
    // Single pictures held up by something else say nothing about the rest.
    const sorted = this.gaps.sort((a, b) => a - b)
    const kept = sorted.slice(0, Math.ceil(sorted.length * 0.9))
    const average = kept.reduce((sum, gap) => sum + gap, 0) / kept.length
    this.gaps = []
    this.time = 0

    if (this.before !== null && average > this.before * WORTH) {
      this.before = null
      this.misses += 1
      this.pause = PAUSE
      return this.move(-1, full)
    }
    this.before = null
    if (this.pause > 0) {
      this.pause -= 1
      return false
    }
    if (average > SLOW_MS) {
      this.quick = 0
      if (!this.move(1, full)) return false
      this.before = average
      return true
    }
    this.quick = average < QUICK_MS ? this.quick + 1 : 0
    if (this.step === 0 || this.quick < LOOKS_UP || this.climbs >= CLIMBS) return false
    this.quick = 0
    this.climbs += 1
    return this.move(-1, full)
  }

  private move(by: number, full: number): boolean {
    const now = this.ratio(full)
    const from = this.step
    this.step = Math.max(0, Math.min(SHARES.length - 1, from + by))
    if (this.ratio(full) === now) {
      this.step = from
      return false
    }
    this.skip = SKIPPED
    return true
  }
}

/** With ?debug the resolution stays as it is, so that pictures and timings can be compared; &adapt lets it change. */
export function adaptWanted(search: string): boolean {
  const query = new URLSearchParams(search)
  return !query.has('debug') || query.has('adapt')
}
