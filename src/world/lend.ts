import type * as THREE from 'three'

type Numbers = THREE.BufferAttribute['array']

/**
 * Shapes whose numbers go from the page as soon as the graphics card has them, where they would lie for good. Whoever
 * still asks for them has the shapes made once more: a card that has lost everything, or a shape that is drawn again
 * after `dispose`. `keep` names what is still read here, as `position` for something that can be tapped.
 */
export function lend<T extends Record<string, THREE.BufferGeometry>>(make: () => T, keep: readonly string[] = [], shapes = make()): T {
  const held = new Map<string, Numbers>()
  const rows = (made: T) =>
    Object.entries(made).flatMap(([shape, { attributes, index }]) =>
      Object.entries({ ...attributes, index: index as THREE.BufferAttribute })
        .filter(([name, row]) => row && !keep.includes(name))
        .map(([name, row]) => [`${shape} ${name}`, row as THREE.BufferAttribute] as const),
    )
  // three measures a shape that is always drawn only once it has been sent.
  for (const shape of Object.values(shapes)) if (!shape.boundingSphere) shape.computeBoundingSphere()
  for (const [name, row] of rows(shapes)) {
    held.set(name, row.array)
    Object.defineProperty(row, 'array', {
      get() {
        if (!held.has(name)) for (const [each, { array }] of rows(make())) held.set(each, array)
        return held.get(name)
      },
    })
    row.onUpload(() => held.delete(name))
  }
  return shapes
}
