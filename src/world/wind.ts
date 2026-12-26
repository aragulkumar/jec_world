/** Where the wind blows: a little east of north, in the heading convention. Flags, plants, water and clouds all follow it. */
export const WIND = 0.35

/** Seconds of movement shown so far. Holding it still holds every flag, jet, leaf and ripple still. */
export const motionClock = { value: 0 }

/** Whether plants stand near enough to the viewer to be seen moving; told by flora/Flora.tsx. */
export const breeze = { near: false }
