type Numbers = Float32Array | Float64Array | Uint32Array | Uint16Array | Int8Array

/**
 * Numbers of one kind in a row that makes room for itself. For vertices, of which there are hundreds
 * of thousands: a plain list takes 8 bytes for each number and is copied once more into the array that is sent.
 */
export class Stack<T extends Numbers> {
  data: T
  size = 0

  constructor(kind: new (length: number) => T, room = 1024) {
    this.data = new kind(room)
  }

  /** Makes room for `more` numbers, zeros until they are written, and tells where the first goes. */
  add(more: number): number {
    const at = this.size
    this.size += more
    if (this.size > this.data.length) {
      const grown = new (this.data.constructor as new (length: number) => T)(Math.max(this.size, this.data.length * 2))
      grown.set(this.data)
      this.data = grown
    }
    return at
  }

  /** All numbers, in memory of just their size. */
  cut(): T {
    return this.data.slice(0, this.size) as T
  }
}
