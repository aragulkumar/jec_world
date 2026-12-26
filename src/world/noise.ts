/** Repeatable noise for placing things. It imports nothing: the maps use it before the 3D view and three.js are loaded. */

/** Repeatable 0..1 value for a grid cell. */
export function noise(x: number, z: number, salt = 0): number {
  const value = Math.sin(x * 127.1 + z * 311.7 + salt * 74.7) * 43758.5453
  return value - Math.floor(value)
}

/** Smooth noise, for woods that clump instead of an even scatter. */
export function clump(x: number, z: number, size: number): number {
  const [gx, gz] = [Math.floor(x / size), Math.floor(z / size)]
  const [fx, fz] = [x / size - gx, z / size - gz]
  const [sx, sz] = [fx * fx * (3 - 2 * fx), fz * fz * (3 - 2 * fz)]
  const top = noise(gx, gz) * (1 - sx) + noise(gx + 1, gz) * sx
  const bottom = noise(gx, gz + 1) * (1 - sx) + noise(gx + 1, gz + 1) * sx
  return top * (1 - sz) + bottom * sz
}
