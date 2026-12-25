/** Holds a live value outside React state, so frequent updates only redraw what reads it. */
export function createStore<T>() {
  let value: T | null = null
  const listeners = new Set<() => void>()
  return {
    get: () => value,
    set: (next: T | null) => {
      value = next
      listeners.forEach((listener) => listener())
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}

export type Store<T> = ReturnType<typeof createStore<T>>
