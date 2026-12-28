/**
 * Changes that are done bit by bit. How large the bit is depends only on the time that has passed, which is the same for
 * everybody in a picture, so it is worked out once and not for each of a hundred people.
 */
export function easing<Name extends string>(takes: Readonly<Record<Name, number>>): (dt: number) => Readonly<Record<Name, number>> {
  const names = Object.keys(takes) as Name[]
  const shares = { ...takes } as Record<Name, number>
  let passed = NaN
  /** the share of each change that is done after `dt`; `takes` says in how many seconds two thirds of it are */
  return (dt) => {
    if (dt !== passed) for (const name of names) shares[name] = 1 - Math.exp(-dt / takes[name])
    passed = dt
    return shares
  }
}
