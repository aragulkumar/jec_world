import type { VehicleKind } from '../../contracts'

export const VEHICLES: ReadonlyArray<readonly [VehicleKind, string]> = [
  ['car', 'Car'],
  ['bicycle', 'Bicycle'],
  ['motorbike', 'Motorbike'],
  ['rickshaw', 'Auto-rickshaw'],
  ['bus', 'College bus'],
]

export const vehicleName = (kind: VehicleKind) => VEHICLES.find(([value]) => value === kind)![1]
