import type { WalkStatus } from '../contracts'

/** Holds the walker position outside React state so 5 Hz updates only redraw the readout. */
export function createWalkStore() {
  let status: WalkStatus | null = null
  const listeners = new Set<() => void>()
  return {
    get: () => status,
    set: (next: WalkStatus | null) => {
      status = next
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

export type WalkStore = ReturnType<typeof createWalkStore>
