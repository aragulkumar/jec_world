import type { VehicleKind } from '../../contracts'

const NAMES: Record<VehicleKind, string> = {
  car: 'Car',
  bicycle: 'Bicycle',
  motorbike: 'Motorbike',
  rickshaw: 'Auto-rickshaw',
  bus: 'College bus',
}

/** What the Drive menu offers, in this order. */
export const VEHICLES: readonly VehicleKind[] = ['car', 'rickshaw', 'bus']

export const vehicleName = (kind: VehicleKind) => NAMES[kind]
