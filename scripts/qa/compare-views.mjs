/**
 * Cameras for side-by-side comparisons, one set for each part of the world. Metres of the campus, as in views.mjs.
 * `light` is the time of day, `phone` the touch screen of 390 × 844 at 2×, `title` what to look at.
 */
import { AUDIT_VIEWS, BENCH_VIEWS } from './views.mjs'

/** @typedef {{ name: string, title: string, position: number[], target: number[], fov?: number, light?: 'day' | 'noon' | 'golden' | 'dusk' | 'night', phone?: boolean, quality?: 'high' | 'low' }} CompareView */

const view = (name, title, position, target, fov = 50, more = {}) => ({ name, title, position, target, fov, ...more })
const night = { light: 'night' }
const dusk = { light: 'dusk' }
const golden = { light: 'golden' }
const phone = { phone: true }

/** @type {Record<string, CompareView[]>} */
export const COMPARE_SETS = {
  buildings: [
    view('01-campus', 'Whole campus from the south-east', [215, 78, 190], [-20, 4, 10], 45),
    view('02-facade', 'Building 13: arches with depth, plaster, drips', [-22, 5.2, 27], [-36, 7.2, 48]),
    view('03-entrance', 'Building 13: porch and lettering', [-50, 1.8, 14], [-57, 4.6, 45], 55),
    view('04-sill', 'Window and sill from close by', [-38, 3.2, 40], [-42, 4.4, 48], 45),
    view('05-corridor', 'Rooms behind the arches', [-26, 1.7, 41], [-34, 2.4, 47], 60),
    view('06-roofs', 'Roofs, parapets and tanks', [-20, 34, 10], [-52, 13, 56], 45),
    view('07-blue-building', 'Glass front', [-74, 4, 2], [-118, 8.5, -10], 60),
    view('08-hostel', 'Hostel', [120, 5, -70], [98, 5, -110], 55),
    view('09-mess', 'Food Mess', [-150, 4, 185], [-178, 4, 160], 55),
    view('10-pavilion', 'Domed pavilion', [-22, 3.2, 16], [-45, 4.4, 2]),
    view('11-obelisk', 'Obelisk', [22, 1.8, 24], [7, 8.5, 14.6], 62),
    view('12-gate', 'Main gate', [364, 3.2, 56], [326, 4, 43], 55),
    view('13-bench', 'Bench and bin', [262.6, 1.35, 38.6], [260.8, 0.5, 42.2]),
    view('14-planter', 'Planter from close by', [-24, 1.7, 26], [-31, 0.4, 32]),
    view('15-phone-facade', 'Building 13 on a phone', [-22, 5.2, 27], [-36, 7.2, 48], 60, phone),
  ],
  light: [
    view('01-aerial-day', 'Sun, sky light and haze', [520, 430, 560], [-10, 0, 20], 38),
    view('02-aerial-dusk', 'The same at dusk', [520, 430, 560], [-10, 0, 20], 38, dusk),
    view('03-plaza-day', 'Shadows on the plaza', [36, 5, 36], [0, 0.5, 16]),
    view('04-plaza-dusk', 'Low sun on the plaza', [66, 9, -4], [-60, 6, 34], 50, dusk),
    view('05-plaza-night', 'Lamps and lit rooms', [66, 4, 4], [-60, 6, 26], 55, night),
    view('06-arcade', 'Dark corners inside the porch', [-50, 1.8, 14], [-57, 4.6, 45], 55),
    view('07-avenue-day', 'Shadows under the avenue trees', [262, 2.2, 62], [246, 1, 52], 55),
    view('08-avenue-night', 'Street lamps on the avenue', [230, 2, 24], [280, 2.5, 34], 55, night),
    view('09-glass', 'What the glass front mirrors', [-74, 4, 2], [-118, 8.5, -10], 60),
    view('10-contact', 'Shade where things stand on the ground', [257.5, 1.6, 38.6], [261, 0.6, 42], 45),
    view('11-phone-day', 'Phone, day', [66, 9, -4], [-60, 6, 34], 60, phone),
    view('12-phone-night', 'Phone, night', [66, 4, 4], [-60, 6, 26], 60, { ...phone, ...night }),
  ],
  plants: [
    view('01-avenue', 'Avenue trees', [214, 1.8, 26.5], [246, 4.2, 31], 55),
    view('02-palms', 'Palms on the median', [230, 2, 24], [280, 2.5, 34], 55),
    view('03-trunk', 'Trunk, bark and litter', [252, 1.6, 73], [245.5, 1, 69.5], 55),
    view('04-crown', 'Leaves of a crown', [262, 1.7, 48], [250, 6.5, 53], 50),
    view('05-shrubs', 'Shrubs in the beds', [-9.5, 1.7, 2.5], [-13, 0.9, 9]),
    view('06-plaza-trees', 'Plaza trees in planters', [-24, 2.2, 30], [-44, 3.4, 38], 50),
    view('07-grass', 'Blades of grass', [40, 0.8, 30], [30, 0.2, 24], 50),
    view('08-reeds', 'Reeds at the wetland', [-60, 4, 460], [-120, 2, 360], 55),
    view('09-woods', 'Woods from above', [150, 40, 120], [60, 2, 60], 50),
    view('10-golden', 'Low sun through the leaves', [262, 1.7, 48], [224, 6.5, 60], 60, golden),
    view('11-phone', 'Avenue on a phone', [214, 1.8, 26.5], [246, 4.2, 31], 60, phone),
  ],
  people: [
    view('01-group', 'Group in conversation', [7.5, 1.7, 29], [2.5, 0.9, 25.9], 45),
    view('02-pair', 'Pair on the plaza', [24, 1.7, 26], [19.3, 0.9, 21.1], 40),
    view('03-pavilion', 'Group at the pavilion', [-41, 1.9, -11.5], [-45.5, 0.5, -14.4], 42),
    view('04-close', 'Clothes and hair from close by', [17, 1.6, 5], [13, 0.9, 1.5], 40),
    view('05-gate', 'At the gate', [321, 1.7, 34], [317, 0.9, 30], 45),
    view('06-bench', 'Seated on a bench', [166, 1.6, 21.4], [170, 0.6, 25], 45),
    view('07-plaza', 'Crowd at a distance', [36, 5, 36], [0, 0.5, 16]),
    view('08-phone', 'Group on a phone', [7.5, 1.7, 29], [2.5, 0.9, 25.9], 55, phone),
  ],
  vehicles: [
    view('01-car', 'Parked car', [138, 1.6, 2], [133.4, 0.7, 6.5], 45),
    view('02-car-close', 'Wheel, lamps and panels', [136.4, 1.1, 3.4], [133.6, 0.6, 5.6], 45),
    view('03-buses', 'College buses in the yard', [307, 2, 3], [292, 1.5, 14], 52),
    view('04-bus-front', 'Front of a bus', [300, 1.7, 27], [296, 1.6, 17], 50),
    view('05-bus-close', 'Windows and band of a bus', [303.6, 1.8, 20], [300, 1.6, 15.5], 55),
    view('06-motorbikes', 'Motorbikes outside the gate', [331.5, 1.6, 33.5], [339, 0.6, 28.2], 45),
    view('07-motorbike-close', 'One motorbike from close by', [333, 1.2, 29.6], [335.4, 0.5, 27], 45),
    view('08-second-car', 'Second parked car', [-93.5, 1.5, -17.5], [-98.1, 0.6, -21.9], 45),
    view('09-above', 'Yard and avenue from above', [330, 26, 92], [306, 0, 22]),
    view('10-phone', 'Buses on a phone', [307, 2, 3], [292, 1.5, 14], 60, phone),
  ],
  ground: [
    view('01-lane', 'Road: bays, joints, tyre bands, verge', [180, 6, 12], [200, 0, 14], 55),
    view('02-lane-close', 'The same from eye height', [214, 1.7, 14.6], [222, 0, 13.4], 55),
    view('03-junction', 'Junction from above', [240, 90, 60], [240, 0, 20], 45),
    view('04-verge', 'Edge of the road and soil', [206, 1.5, 30], [212, 0, 36]),
    view('05-plaza', 'Slabs of the plaza', [18, 1.7, 20], [8, 0, 24], 55),
    view('06-turf', 'Turf against paving', [36, 5, 36], [0, 0.5, 16]),
    view('07-clay', 'Clay court', [-74, 1.7, 150], [-90, 0.3, 135], 55),
    view('08-pitch', 'Football pitch', [44, 1.7, 286], [10, 0.5, 268], 55),
    view('09-yard', 'Bare yard and tracks', [-8, 1.7, 180], [-22, 0.2, 145], 55),
    view('10-shore', 'Shore of the wetland', [-20, 60, 520], [-90, 0, 380]),
    view('11-land', 'Land around the campus', [520, 430, 560], [-10, 0, 20], 38),
    view('12-phone', 'Road on a phone', [214, 1.7, 14.6], [222, 0, 13.4], 60, phone),
  ],
  atmosphere: [
    view('01-plaza-day', 'Sky over the plaza', [66, 9, -4], [-60, 18, 34], 60),
    view('02-overview-day', 'Clouds and far land', [300, 60, 300], [-200, 66, -300], 60),
    view('03-noon', 'Noon', [66, 1.7, 9], [-60, 42, 26], 62, { light: 'noon' }),
    view('04-overview-golden', 'Clouds at golden hour', [300, 60, 300], [-200, 66, -300], 60, golden),
    view('05-dust-golden', 'Dust in the low sun', [300, 2, 60], [262, 8, 72], 60, golden),
    view('06-plaza-dusk', 'Dusk', [66, 9, -4], [-60, 18, 34], 60, dusk),
    view('07-dust-dusk', 'Dust behind the pavilion', [30, 2.5, -8], [-8, 8, 4], 60, dusk),
    view('08-overview-night', 'Clouds by moonlight', [300, 60, 300], [-200, 66, -300], 60, night),
    view('09-glass', 'Clouds and trees in the glass front', [-86, 9, 14], [-128, 13, -12], 45),
    view('10-lake', 'Ripples and mirrored clouds', [330, 1.9, -262], [230, 0.5, -300], 60),
    view('11-lake-golden', 'The same at golden hour', [330, 1.9, -262], [230, 0.5, -300], 60, golden),
    view('12-lake-above', 'Pond from above', [300, 70, -120], [240, 0, -280], 55),
    view('13-phone-day', 'Phone, day', [66, 9, -4], [-60, 18, 34], 65, phone),
    view('14-phone-golden', 'Phone, golden hour', [300, 60, 300], [-200, 66, -300], 65, { ...phone, ...golden }),
  ],
  /** The main gate; the first two cameras stand where the owner's street pictures were taken. */
  entrance: [
    view('01-side', 'Main gate from the side', [340.69, 2.6, 44.77], [328.6, 0.22, 28.84], 81),
    view('02-front', 'Main gate from the front', [347.63, 2.4, 52.14], [328.13, 0.4, 47.71], 81),
    view('03-leaf', 'Leaf of the gate', [333.9, 2.5, 38.1], [329.2, 2.65, 38.95], 55),
    view('04-room', 'Guard room', [334.52, 1.7, 43.06], [328.76, 1.4, 43.6], 55),
    view('05-guard', 'Guard at the northern opening', [336.7, 1.65, 39.76], [331.92, 1.25, 40.94], 40),
    view('06-porch', 'Second guard, porch and yard gate', [339.12, 1.65, 37.24], [335.92, 1.25, 34.15], 40),
    view('07-boards', 'Boards on the verge', [341.28, 1.9, 55.26], [330.74, 2.2, 61.07], 60),
    view('08-wall', 'Green wall and motorbikes', [342.85, 2, 32.55], [336.53, 1.6, 15.22], 60),
    view('09-above', 'Forecourt from above', [384.88, 26, 46.19], [327.43, 2, 37.25], 45),
    view('10-inside', 'Main gate from inside', [305.53, 2, 34.33], [329.16, 3.2, 38.67], 65),
    view('11-golden', 'Golden hour', [340.69, 2.6, 44.77], [328.6, 0.22, 28.84], 81, golden),
    view('12-night', 'Night', [340.69, 2.6, 44.77], [328.6, 0.22, 28.84], 81, night),
    view('13-phone', 'Phone', [347.63, 2.4, 52.14], [328.13, 0.4, 41.71], 75, phone),
  ],
  /** Must look the same after work on speed alone. */
  regression: [
    ...AUDIT_VIEWS.map(({ ui, ...one }) => one),
    ...BENCH_VIEWS.filter(({ name }) => ['avenue', 'gate', 'sports'].includes(name)).map((one, index) => ({ ...one, name: `${11 + index}-${one.name}` })),
    view('14-dusk', 'Low sun', [66, 9, -4], [-60, 18, 34], 60, dusk),
    view('15-lake', 'Water', [330, 1.9, -262], [230, 0.5, -300], 60),
    view('16-group', 'People', [7.5, 1.7, 29], [2.5, 0.9, 25.9], 45),
    view('17-buses', 'Vehicles', [307, 2, 3], [292, 1.5, 14], 52),
    view('18-phone-street', 'Phone, street', [66, 1.7, 9], [-60, 5.5, 26], 60, phone),
    view('19-phone-night', 'Phone, night', [66, 4, 4], [-60, 6, 26], 60, { ...phone, ...night }),
  ],
}
