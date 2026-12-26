/**
 * Fixed viewpoints for the visual audit and the benchmark, in campus metres (+X east, +Y up,
 * -Z grid north). They never change between runs, so captures and timings can be compared.
 */

/** @typedef {{ name: string, title: string, position: number[], target: number[], fov?: number, light?: 'day' | 'noon' | 'golden' | 'dusk' | 'night', phone?: boolean, ui?: boolean, mode?: 'walk' }} AuditView */

/** The ten viewpoints of the visual audit. @type {AuditView[]} */
export const AUDIT_VIEWS = [
  { name: '01-aerial', title: 'High-altitude aerial view', position: [520, 430, 560], target: [-10, 0, 20], fov: 38 },
  { name: '02-campus', title: 'Medium-distance campus overview', position: [215, 78, 190], target: [-20, 4, 10], fov: 45 },
  { name: '03-street', title: 'Street-level walking perspective', position: [66, 1.7, 9], target: [-60, 5.5, 26], fov: 55 },
  { name: '04-facade', title: 'Close-up building facade', position: [-22, 5.2, 27], target: [-36, 7.2, 48], fov: 50 },
  { name: '05-entrance', title: 'Building entrance', position: [-50, 1.8, 14], target: [-57, 4.6, 45], fov: 55 },
  { name: '06-road', title: 'Road and vehicle interaction', position: [120, 2.2, 5], target: [96, 1.2, 1], fov: 50 },
  { name: '07-vegetation', title: 'Vegetation close-up', position: [214, 1.8, 26.5], target: [246, 4.2, 31], fov: 55 },
  { name: '08-golden-hour', title: 'Golden-hour lighting', position: [66, 9, -4], target: [-60, 6, 34], fov: 50, light: 'golden' },
  { name: '09-night', title: 'Night lighting', position: [66, 4, 4], target: [-60, 6, 26], fov: 55, light: 'night' },
  { name: '10-phone', title: 'Mobile viewport', position: [150, 40, 120], target: [-10, 4, 10], fov: 60, phone: true, ui: true },
]

/** Where frame time is measured: the busiest pictures of each way of using the app. @type {AuditView[]} */
export const BENCH_VIEWS = [
  { name: 'aerial', title: 'Aerial', position: [520, 430, 560], target: [-10, 0, 20], fov: 38 },
  { name: 'campus', title: 'Campus', position: [215, 78, 190], target: [-20, 4, 10], fov: 45 },
  { name: 'street', title: 'Street', position: [66, 1.7, 9], target: [-60, 5.5, 26], fov: 55 },
  { name: 'avenue', title: 'Avenue', position: [170, 9, 21], target: [325, 4, 43], fov: 50 },
  { name: 'gate', title: 'Gate', position: [370, 14, 51], target: [200, 3, 20], fov: 50 },
  { name: 'sports', title: 'Sports ground', position: [0, 6, 300], target: [-60, 2, 60], fov: 50 },
]
