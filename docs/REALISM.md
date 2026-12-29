# Realism programme

Started 2026-12-26 on the owner's directive to make JEC World as close to a real place as a browser allows. The work runs in phases, each on a branch of its own (`realism/1-buildings`, `realism/2-light` and so on) with its own pull request into the one before; every phase states what was limiting, what was changed, what was measured and what is still open. Geography, building numbers, names, exclusions and the vehicle rules of `AGENTS.md` do not change.

## How it is judged

A build that compiles proves nothing about realism, so every phase is judged on pictures and numbers from the same places.

- **Pictures:** `pnpm qa:audit` captures ten fixed viewpoints (`scripts/qa/views.mjs`) from the production build. The state before the programme is kept in [`reports/visual-qa/realism/before`](../reports/visual-qa/realism/before).
- **Before and after:** `pnpm qa:compare --set <part> --before <older build>` puts two builds side by side from the same camera, light, size and quality (`scripts/qa/compare-views.mjs`) and measures how far they differ. With `--max-change` it fails when a picture changes that should not. All pairs, by part of the world: [`reports/visual-qa/realism`](../reports/visual-qa/realism/README.md).
- **Numbers:** `pnpm qa:bench` measures processor time, GPU time, draw calls, triangles and memory at six viewpoints, for a desktop and for a phone profile (390 × 844 touch screen at 2×, processor slowed four times). The state before is [`reports/performance/realism-before.json`](../reports/performance/realism-before.json).
- **Reference:** the owner's private photos and campus video. They are looked at, never copied into textures or published.

Timings are from one laptop (Intel Iris Xe, no frame limit). They compare one build with another; they do not predict a given phone. The laptop changes its clock from minute to minute, so only builds measured in turn within one run (`pnpm qa:bench --against <older build>`) can be compared: the same phase 1 build has shown 2.7 ms and 4.9 ms for one view on one evening. A real phone has not been measured.

## Before the programme

| Profile | View | Draw calls | Triangles | Processor ms | GPU ms |
| --- | --- | ---: | ---: | ---: | ---: |
| Desktop | Aerial | 62 | 158,741 | 0.6 | 2.0 |
| Desktop | Street | 61 | 172,611 | 0.5 | 2.3 |
| Desktop | Gate | 74 | 227,823 | 0.6 | 2.8 |
| Phone | Aerial | 49 | 67,773 | 1.6 | 1.3 |
| Phone | Street | 47 | 64,511 | 1.6 | 1.5 |
| Phone | Gate | 67 | 92,804 | 1.3 | 2.2 |

GPU memory: 114 MB on the desktop profile, 34 MB on the phone profile. JavaScript heap: 15.5 MB and 15.0 MB.

What the pictures show, in order of how much it hurts:

1. Walls are one flat colour with no surface, reflections or change of sheen, and every edge is knife-sharp.
2. Trees past the first ring are faceted blobs, near ones are half-shells of leaves, palms are flat blades.
3. The ground is flat colour: turf, concrete and paving have no grain, joints, wear or edges.
4. Light comes from one sun and an even fill. Nothing darkens where surfaces meet, arches are too bright inside, and nothing reflects the sky.
5. The sky is a plain gradient; far towers float over a gap in the haze; the land ends in white.
6. At night every window has the same orange light.
7. People are blocky and their feet slide; vehicles stay level when they brake and turn.

## Phase 1: buildings, landmarks and street furniture

Pictures: [`phase-1`](../reports/visual-qa/realism/phase-1). Numbers: [`realism-phase-1.json`](../reports/performance/realism-phase-1.json).

**What limited it.** Four buildings had real detail; the rest shared a painted-on facade. No surface had grain, sheen or age, every edge was knife-sharp, and each landmark had its own way of making shapes and materials.

**What changed**

- Every building is a model made from its own entry in `data/appearance.json`. The shared painted facade is gone.
- Arches, windows, corridors, doors, sills, mouldings and pilasters have depth. The shader follows the view line into each opening, so the depth holds at every angle and costs no triangles.
- Walls, landmarks and street furniture share one table of twelve materials (`src/world/materials/kinds.ts`): plaster, concrete, roof screed, coated metal, granite, tile, gloss paint, steel, soil, leaf, water and wood, each with its own roughness, metalness, grain and way of ageing.
- Their fine structure is painted by the graphics card at start into one small picture per surface. No image file is shipped.
- Rain streaks below copings and sills, splashes at the foot of walls, standing-water marks on roofs and worn edges follow the shape of each building. How strong they are is set per building.
- Free edges are rounded by the light, inner corners are darker.
- Buildings, roof turrets, lamps, benches and bins change to a finer shape near the viewer.

**What it costs** (same laptop as above)

| Profile | View | Draw calls | Triangles | Processor ms | GPU ms |
| --- | --- | ---: | ---: | ---: | ---: |
| Desktop | Aerial | 62 | 194,521 | 0.3 | 2.3 |
| Desktop | Street | 62 | 234,035 | 0.5 | 2.7 |
| Desktop | Gate | 74 | 263,299 | 0.6 | 3.3 |
| Phone | Aerial | 49 | 68,659 | 1.6 | 1.5 |
| Phone | Street | 48 | 73,378 | 1.8 | 1.4 |
| Phone | Gate | 67 | 93,690 | 1.9 | 2.3 |

GPU memory: 127 MB on the desktop profile (114 before), 37 MB on the phone profile (34 before). Script time at start: 2.5 s (2.1 s before). The first version needed 4.8 s, because the Intel driver took over four seconds to compile the program that paints the surfaces. Each noise is now called in one place and the loops cannot be unrolled, which brought that step down to 67 ms.

**Still open**

- Shaded walls look muddy and nothing beyond 80 m has a shadow: phase 2.
- Ground, turf and paving are still flat colour: phase 6.
- Sides of buildings that no reference shows stay plain and are marked as estimated.

## Phase 2: light and shadows

Pictures: [`phase-2`](../reports/visual-qa/realism/phase-2). Numbers: [`realism-phase-2.json`](../reports/performance/realism-phase-2.json), with phase 1 measured beside it.

**What limited it.** One sun and one even fill for the whole campus, in colours chosen by eye for three times of day. Nothing beyond 80 m threw a shadow, corners were as bright as open walls, glass reflected nothing, and phones had only a painted blob under things. Colours of ground and paint were brighter than real ones, so an honest sun would have burnt them out.

**What changed**

- Light comes from one worked-out state per time of day (`src/world/light/`). The sun stands where it stands over Chennai at that hour in early February; its colour and the sky's come from the same sum of light scattered by air and haze. Ambient light is taken from that sky, so shade is blue at noon and warm in the evening without a colour filter.
- Five times instead of three: morning (9 h), afternoon (13:10, sun 63° high, short shadows), golden hour (17 h), sunset (17:33, lamps coming on) and night (moon, lamps, lit rooms, faint glow of the city). Changing between them, the sun travels along its path.
- Shadows everywhere: a sharp map around the viewer, a wide one over the whole campus, and one for people and vehicles. What stands still is drawn once and kept, so in a still view shadows cost nothing. Shadow edges widen with the distance to what throws them. Phones have the first two at a quarter of the size.
- Light that does not come from the sun knows its surroundings: two small pictures, painted by the graphics card from the plan of the campus, say how high buildings and trees stand around every place and how much light the ground there sends back. Courtyards and arcades are darker, walls beside sunlit paving are brighter and warmer.
- Glass, metal, tiles and water mirror the sky, the skyline and the ground in front of them.
- On high detail the picture passes through one more step that darkens corners and gaps up to 1.3 m wide (ambient occlusion). It touches only soft light, so sunlit walls do not get grey rims.
- Street lamps light the ground, walls and trees around them, up to four per place. Lit windows are rooms with different brightness, not one orange.
- One film curve for all, with highlights that roll off. Paint and ground colours were set to the share of light such surfaces really reflect. Exposure opens a little when seen from high up.
- Haze takes light away with distance and adds the light of the sky behind it, in the direction looked at.

**What it costs**, measured in turn with phase 1:

| Profile | View | Draw calls | Triangles | Processor ms | GPU ms |
| --- | --- | ---: | ---: | ---: | ---: |
| Desktop | Aerial | 62 → 65 | 194,521 → 194,531 | 0.6 → 0.6 | 2.4 → 6.0 |
| Desktop | Street | 63 → 75 | 232,424 → 244,511 | 0.6 → 0.7 | 2.7 → 6.4 |
| Desktop | Gate | 74 → 87 | 263,343 → 290,578 | 0.5 → 0.8 | 3.3 → 8.0 |
| Phone | Aerial | 49 → 50 | 68,659 → 68,667 | 1.5 → 2.0 | 1.4 → 2.0 |
| Phone | Street | 48 → 49 | 73,378 → 73,386 | 1.6 → 1.8 | 1.9 → 3.0 |
| Phone | Gate | 67 → 68 | 93,690 → 91,813 | 2.0 → 1.9 | 1.6 → 3.0 |

The older desktop figures leave out about 1 ms that the browser spent on smoothing edges outside the measurement; it is inside the new ones. GPU memory: 142 MB on the desktop profile (127 before), 44 MB on the phone profile (37 before). A still view draws nothing, as before.

**Still open**

- On a screen with many pixels (a laptop at 1.75 pixels per point) an integrated chip will not reach 60 pictures a second with all of this. Resolution and detail have to follow the speed of the device: phase 8.
- Starting takes longer, because there are more programs to compile: 4.4 s of script time on the Intel driver (2.4 s for phase 1): phases 8 and 11.
- Clouds are still faint and throw no shadow, and pigeons fly at night: phase 7.
- Trees, people and the ground now stand out as the crudest parts: phases 3, 4 and 6.

## Phase 3: plants

Pictures: [`phase-3`](../reports/visual-qa/realism/phase-3). Numbers: [`realism-phase-3.json`](../reports/performance/realism-phase-3.json), with phase 2 measured beside it.

**What limited it.** Every tree was one of a few half-shells of leaves near the viewer and a faceted blob further off, and the change between them popped. Palms were flat blades. Nothing moved in the wind, leaves did not let light through, lawns were flat colour, and the ground under plants was as bright as open ground.

**What changed**

- Ten kinds of plants in fourteen shapes, grown from a seed: open olive trees as in the plaza's planters, dense shade trees, wide umbrellas, upright trees, young royal palms as on the avenue's median, coconut palms, round bushes, bougainvillea, wild grass and reeds. Trunks swell at the foot, fork into limbs and twigs, and carry sprays of drawn leaves in clumps with sky between them.
- Each plant differs in turn, size, habit and colour. One in four of the trees that can flower does so, most of them yellow, as near the gate in the video.
- Near the viewer plants are grown in full; further off each is a picture of itself taken from the direction it is seen from, lit like everything else. They hand over within five metres without a pop.
- Leaves glow against the sun, crowns are dark inside, and every plant has soft shade at its foot.
- Wind: gusts travel over the campus, branches swing, leaves tremble. Reduced motion stops it.
- Lawns and turf have single blades round the viewer that take the colour and height of the ground they stand on and bend round the student's feet.
- Wild grass grows at the foot of walls and round trunks, reeds stand in the marsh by the University Building.
- Soil, grass, turf, clay, sand, gravel, asphalt and paving have their own pattern and relief. This was needed to stand grass on; roads and wear follow in phase 6.

**Corrected on the way**

- The light around walls was read in blocks of three metres, which left faint square steps in the shade. It is now smooth.
- Everything planted outside the boundary stood 0.6 m above the ground.
- The fixed viewpoints of phases 1 and 2 had their sharp shadows centred on the wrong spot, so a few near shadows in those pictures are softer than visitors saw them.

**What it costs**, measured in turn with phase 2:

| Profile | View | Draw calls | Triangles | Processor ms | GPU ms |
| --- | --- | ---: | ---: | ---: | ---: |
| Desktop | Aerial | 65 → 62 | 194,531 → 125,229 | 0.6 → 0.5 | 6.0 → 6.8 |
| Desktop | Street | 75 → 68 | 244,511 → 250,958 | 0.7 → 0.8 | 6.3 → 7.2 |
| Desktop | Avenue | 57 → 48 | 244,447 → 193,169 | 0.6 → 0.6 | 5.5 → 8.4 |
| Desktop | Gate | 87 → 79 | 290,578 → 178,191 | 0.8 → 0.8 | 7.9 → 7.8 |
| Phone | Aerial | 50 → 48 | 68,667 → 72,137 | 1.8 → 1.5 | 1.9 → 2.2 |
| Phone | Street | 49 → 41 | 73,386 → 77,335 | 2.2 → 2.5 | 2.1 → 2.1 |
| Phone | Gate | 68 → 56 | 91,813 → 81,984 | 2.5 → 2.8 | 2.9 → 3.0 |

GPU memory: 156 MB on the desktop profile (142 before) and 52 MB on the phone profile (44 before), most of it the pictures of distant plants. Script time at start: 4.3 s (3.3 s before) and 5.4 s (4.7 s before), again for compiling programs. Working out where everything grows takes about half as long as before, although there is more of it.

**Still open**

- On phones the handover between the two forms of a tree is a fine dot pattern, because those screens draw without smoothed edges.
- A crown that makes way for the camera leaves its bare branches.
- Shadows of plants stand still in the wind.
- Outside the wall the land is still smooth colour, and soil meets concrete in straight lines: phase 6.

## Phase 4: people

Pictures: [`phase-4`](../reports/visual-qa/realism/phase-4). Numbers: [`realism-phase-4.json`](../reports/performance/realism-phase-4.json), with phase 3 measured beside it.

**What limited it.** One rounded doll with four fixed poses. Legs swung by a formula that knew nothing of the ground, so feet slid and sank into paving. Everybody walked alone at a constant speed and turned on the spot, groups stood like posts, and everyone wore the same cut. The student the visitor walks as was the same doll, always in the middle of the picture.

**What changed**

- New bodies in natural proportions: two builds, seven cuts of clothing, six ways to wear the hair, bags, scarves, cards on a band, books and phones. Cloth has soft folds, skin lets a little light through. Nobody real is shown and all share one plain face.
- Feet stay where they are set down until they are lifted. Walking, jogging, running, turning, side steps and stopping are all made of such steps, their length and rhythm follow from speed and size. Knees and elbows are bent so that feet and hands reach their place.
- People shift their weight, look at whoever speaks, talk with their hands, fold their arms, check a phone, sit on the ground or on a bench. They pass from one to the next without a jump.
- They walk in threes, twos and alone, side by side; they keep left, make way early, walk round groups and parked vehicles, wait for a vehicle before crossing, and stop now and then to talk.
- Riders hold the bars, put a foot down when the vehicle stands, and pedal.
- Everybody is drawn in one draw call, posed by the graphics card, in four levels of detail within a fixed number of triangles.
- On phones, and far away, people and vehicles now throw a sun shadow too: one flat patch each in the shape of their shadow.
- Feet and wheels stand on the exact height of the road, paving or turf under them. The gate forecourt had swallowed 13 cm of everybody.

**Corrected on the way**

- The foot of every wall, bin and trunk was lit by the soft edge of its own shadow, which made things float a little. Shadows now start at the foot.
- A bench and a bin stood behind the hedge.

**What it costs**, measured in turn with phase 3:

| Profile | View | Draw calls | Triangles | Processor ms | GPU ms |
| --- | --- | ---: | ---: | ---: | ---: |
| Desktop | Aerial | 62 → 63 | 125,229 → 124,855 | 0.6 → 0.5 | 6.9 → 6.9 |
| Desktop | Street | 68 → 67 | 250,958 → 266,181 | 0.8 → 1.2 | 7.3 → 7.3 |
| Desktop | Gate | 79 → 78 | 178,191 → 179,193 | 0.8 → 1.3 | 8.0 → 8.1 |
| Phone | Aerial | 48 → 49 | 72,137 → 72,073 | 2.0 → 2.0 | 2.4 → 2.4 |
| Phone | Street | 41 → 41 | 77,335 → 78,671 | 2.6 → 3.0 | 2.7 → 2.8 |
| Phone | Gate | 56 → 56 | 81,727 → 83,159 | 2.4 → 3.4 | 2.9 → 3.6 |

GPU memory: 157 MB on the desktop profile and 53 MB on the phone profile, about 1 MB more on each. Posing everybody in view takes 0.5 ms of processor time per picture, 1 ms on the slowed phone profile. The start times in the file cannot be compared: the driver had kept the compiled programs of the older build.

**Still open**

- Close up, hair is one smooth shape and faces do not move.
- People far away are posed in every picture, although nobody could tell if it were every second one: phase 8.
- Beside a passing bus somebody is now and then pushed aside too quickly.
- The student's usual pace is 3.6 m/s, so they jog. The speed was not changed.

## Phase 5: vehicles

Pictures: [`phase-5`](../reports/visual-qa/realism/phase-5), with [vehicles before and after](../reports/visual-qa/realism/phase-5/11-vehicles-before-after.jpg). Numbers: [`realism-phase-5.json`](../reports/performance/realism-phase-5.json), with phase 4 measured beside it.

**What limited it.** Vehicles were boxes with painted windows. They stayed level when they braked and turned, turned about their middle, reached full speed at once, and followed the corner points of the road graph. Headlamps were a bright patch lying on the ground, and drivers were missing.

**What changed**

- New shapes for car, college bus, auto-rickshaw, motorbike and bicycle, built from outlines at several heights so that sides, bonnet and roof are really curved. Doors have gaps, wheels have rims, tread and wells, lamps have bowls and ribs, and the cabins have seats, a dashboard and a driver behind glass one can look through. They follow no make.
- Paint, chrome, rubber, cloth and glass each reflect in their own way. Paint gathers dust near the ground.
- Every wheel stands on the ground under it, through a spring with a damper. Bodies dip when braking, squat when starting, lean out in bends and rock over a kerb. Motorbike and bicycle lean into the bend.
- The engine has limited power, so speed builds up quickly at first and slowly later. Brakes and steering follow a foot and a hand instead of jumping, and the body swings round its rear axle.
- Traffic drives along smoothed lanes. It slows for bends, people, parked vehicles and whoever drives ahead, checks the space its body sweeps through, and signals 24 m before it turns. In 100 simulated minutes nothing was touched and nothing got stuck.
- The avenue is one-way on each side, as in the map.
- Brake lamps, indicators, reversing lamps and lights inside the buses work. Headlamps light the road, walls and people ahead of them.
- Every vehicle is drawn in one draw call, its panes in a second.

**Corrected on the way**

- Riders held the bars beside the grips in tight bends, and pedals turned backwards.
- Wells of the wheels, the bench and the hood of the auto-rickshaw had gaps.

**What it costs**, measured in turn with phase 4:

| Profile | View | Draw calls | Triangles | Processor ms | GPU ms |
| --- | --- | ---: | ---: | ---: | ---: |
| Desktop | Aerial | 63 → 63 | 124,855 → 129,467 | 0.6 → 0.6 | 6.9 → 7.0 |
| Desktop | Street | 67 → 60 | 266,181 → 264,245 | 1.3 → 1.2 | 7.3 → 7.4 |
| Desktop | Avenue | 47 → 37 | 190,935 → 163,427 | 0.7 → 0.6 | 8.4 → 8.6 |
| Desktop | Gate | 78 → 67 | 179,193 → 174,087 | 1.3 → 1.4 | 7.9 → 8.1 |
| Phone | Aerial | 49 → 49 | 72,073 → 72,865 | 2.1 → 2.3 | 2.4 → 2.4 |
| Phone | Street | 41 → 41 | 78,671 → 78,679 | 3.2 → 2.9 | 3.3 → 2.5 |
| Phone | Avenue | 27 → 27 | 57,033 → 66,765 | 2.1 → 2.3 | 1.8 → 1.9 |
| Phone | Gate | 56 → 51 | 83,159 → 82,491 | 3.2 → 3.0 | 3.0 → 2.5 |

GPU memory is unchanged (157 MB and 53 MB). The JavaScript heap grew by 2.2 MB, because the shapes are also kept in memory. The pictures-per-second column in the file says little: without a frame limit the browser queues pictures until the graphics card falls behind, and a short measurement catches that in one build and not in another.

**Still open**

- Steering wheels of car and bus do not turn, although the driver's hands do.
- Doors do not open and buses carry no passengers.
- Headlamps shine through walls, because they cast no shadows of their own.
- On phones a car right beside the viewer is in full detail, but one a few metres further is angular.

## Phase 6: ground and roads

Pictures: [`phase-6`](../reports/visual-qa/realism/phase-6), with [the ground before and after](../reports/visual-qa/realism/phase-6/11-ground-before-after.jpg). Numbers: [`realism-phase-6.json`](../reports/performance/realism-phase-6.json), with phase 5 measured beside it.

**What limited it.** Roads and paving were flat sheets that lay up to 25 cm above the soil, with straight edges and no side to them. A road was a ribbon that crossed the next one at every junction. One even pattern covered all concrete, so nothing told a road from a court or a lane from its verge, and clean turf met clean concrete in a ruled line. The land outside was one painted picture. Drawing, height under feet and wheels, and traffic each had a list of their own of what lies where.

**What changed**

- Every flat piece of made ground is in one list, which everything else reads: what is drawn, how high feet and wheels stand, which edges are open, and where wear shows.
- Roads are cast in bays with joints, run on through junctions, and have rounded corners where they meet. Their lines are still those of the map.
- Roads and paving lie a hand's breadth above the soil, with a side to them. Soil is banked against that side and washes in over the edge, more in one place than in the next.
- Each place knows how far it is from the edge of the paving, from sandy ground, from the next wall and from the middle of the lane. From that come tyre bands, oil in the middle of the lane, drifts of dust where no wheel goes, dirt and moss at the foot of walls and kerbs, weeds along edges, and ruts in sandy tracks.
- No two bays have the same tone, some have a crack, and a few were cast anew.
- Soil, sand and grass grow into each other. Under trees lies litter and little grows; beside roads and where cars are parked the ground is worn bare.
- A covered drain runs along the south side of the avenue, with lifting holes and a grating here and there.
- Clay is trodden and its lime lines are scuffed. The turf of the plaza is even and olive green, as artificial grass is.
- Ponds and marsh have a shore that wanders, and pools between the reeds.
- Outside the wall roads have dusty verges, buildings have a parapet and a roof, and the land goes on to the horizon.

**Corrected on the way**

- Parked cars stood in tall grass.
- The avenue's paving left a gap at the end of the median.

**What it costs**, measured in turn with phase 5:

| Profile | View | Draw calls | Triangles | Processor ms | GPU ms |
| --- | --- | ---: | ---: | ---: | ---: |
| Desktop | Aerial | 63 → 50 | 129,467 → 136,937 | 0.7 → 0.6 | 7.1 → 8.0 |
| Desktop | Campus | 55 → 45 | 129,290 → 136,894 | 1.1 → 1.3 | 8.2 → 7.2 |
| Desktop | Street | 60 → 51 | 263,929 → 271,554 | 1.2 → 1.3 | 7.5 → 7.0 |
| Desktop | Avenue | 37 → 31 | 163,535 → 171,198 | 0.6 → 0.6 | 8.5 → 7.8 |
| Desktop | Gate | 67 → 56 | 174,219 → 181,799 | 1.7 → 1.6 | 8.0 → 7.2 |
| Desktop | Sports ground | 61 → 50 | 156,031 → 163,527 | 1.3 → 1.4 | 8.4 → 6.3 |
| Phone | Aerial | 49 → 40 | 72,865 → 78,114 | 2.8 → 2.2 | 3.0 → 2.9 |
| Phone | Campus | 45 → 36 | 70,983 → 76,232 | 2.9 → 2.9 | 2.3 → 2.2 |
| Phone | Street | 41 → 33 | 78,671 → 83,924 | 3.3 → 2.9 | 2.7 → 2.5 |
| Phone | Avenue | 27 → 22 | 66,837 → 73,296 | 2.5 → 2.5 | 1.9 → 1.8 |
| Phone | Gate | 51 → 42 | 82,563 → 87,812 | 3.5 → 2.9 | 2.2 → 1.9 |
| Phone | Sports ground | 45 → 36 | 68,178 → 73,319 | 2.8 → 3.2 | 2.6 → 1.9 |

All ground of the campus is now one draw call and all land outside another, so there are fewer calls than before although the shapes are finer. GPU memory went from 157 to 153 MB on the desktop profile and stayed at 53 MB on the phone profile; the JavaScript heap grew by 0.3 MB. Script time at the start went from 4.2 to 3.9 s and from 7.0 to 6.3 s.

**Still open**

- The campus roads have no markings, because the video shows none.
- On phones the cracks and the marks of the broom are left out.
- There is no wet ground after rain, and the land has no slopes.
- Buildings outside the campus are still large plain blocks: phase 9.

## Phase 7: sky, wind and water

Before/after from identical cameras: [`compare/7-atmosphere`](../reports/visual-qa/realism/compare/7-atmosphere). Numbers: [`realism-phase-7.json`](../reports/performance/realism-phase-7.json), [`realism-phase-7-load.json`](../reports/performance/realism-phase-7-load.json).

**What limited it.** Clouds were a faint smear of noise on the sky; they did not shade the ground and nothing mirrored them. The air was clear between the viewer and the trees. Ponds were flat mirrors, and far towers hung in the haze without a foot.

**What changed**

- Clouds are marched through 3D noise and lit by the sun of the hour, the sky and the ground. They drift and change, shade the ground, and are mirrored by glass and water.
- With a low sun, dust shines where the light comes through between trees and buildings.
- Ponds have ripples at their true speed, gusts that pass over, and rougher or smoother patches. Water in the plaza channel runs downhill.
- The far skyline stands on the horizon with real heights.
- Pigeons roost at night.

**What it costs**, measured in turn with phase 6 on an Intel Iris Xe. A frame counts once the graphics card has finished it:

| Profile | View | Frame ms | FPS | CPU ms | GPU ms | Draw calls | Triangles |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Desktop | Aerial | 13.1 → 13.3 | 76 → 75 | 0.7 → 0.5 | 7.8 → 8.4 | 50 → 50 | 136,937 → 136,937 |
| Desktop | Campus | 12.7 → 12.9 | 79 → 78 | 1.3 → 1.2 | 7.1 → 7.7 | 45 → 45 | 136,894 → 136,894 |
| Desktop | Street | 11.6 → 13.0 | 86 → 77 | 1.3 → 1.2 | 7.0 → 7.4 | 51 → 51 | 272,573 → 272,573 |
| Desktop | Avenue | 12.7 → 13.5 | 79 → 74 | 0.6 → 0.6 | 7.6 → 8.3 | 31 → 31 | 171,198 → 171,198 |
| Desktop | Gate | 12.3 → 13.1 | 81 → 76 | 1.6 → 1.5 | 6.9 → 7.4 | 56 → 56 | 181,799 → 181,799 |
| Desktop | Sports ground | 11.8 → 11.6 | 85 → 86 | 1.4 → 1.5 | 6.3 → 6.8 | 50 → 50 | 163,527 → 163,527 |
| Phone | Aerial | 7.5 → 7.3 | 133 → 137 | 2.4 → 2.0 | 2.5 → 2.5 | 40 → 40 | 78,114 → 78,114 |
| Phone | Campus | 8.3 → 8.0 | 120 → 125 | 2.5 → 2.5 | 3.2 → 2.9 | 36 → 36 | 76,232 → 76,232 |
| Phone | Street | 10.4 → 9.8 | 96 → 102 | 3.0 → 3.2 | 3.4 → 2.8 | 33 → 33 | 83,928 → 83,928 |
| Phone | Avenue | 6.8 → 7.0 | 147 → 143 | 2.1 → 2.4 | 1.8 → 1.9 | 22 → 22 | 73,296 → 73,296 |
| Phone | Gate | 8.9 → 9.2 | 112 → 109 | 3.0 → 2.8 | 3.0 → 2.3 | 42 → 42 | 87,812 → 87,812 |
| Phone | Sports ground | 8.5 → 8.7 | 118 → 115 | 2.5 → 2.8 | 2.9 → 2.7 | 36 → 36 | 73,319 → 73,319 |

GPU memory: 153 → 167 MB on the desktop profile, 53 → 56 MB on the phone profile. JavaScript heap: 22.7 → 22.9 MB. First picture on a cold start: 4.1 → 4.4 s on the desktop profile, 6.9 s on both phone builds; the fine clouds are complete 1.7 s after it. At rest a computer now draws six pictures a second so that clouds drift; phones, slow devices and reduced motion draw none.

**Still open**

- Phones: no dust in the light, and glass and water mirror the clear sky without clouds.
- The far shore is not mirrored in ponds.
- It never rains, and the cloud cover is the same at every time of day.

## Phase 8: performance

Start and regression pairs from identical cameras: [`compare/8-performance`](../reports/visual-qa/realism/compare/8-performance). Numbers: [`realism-phase-8.json`](../reports/performance/realism-phase-8.json), [`realism-phase-8-load.json`](../reports/performance/realism-phase-8-load.json).

**What limited it.** The page stood still while the graphics card compiled 38 programs, 1.9 s in all on an Intel Iris Xe, and again whenever something was first seen from close by. The interface waited for three.js. The ground took 42 % of the GPU time at street level. Slow graphics cards got every pixel, however long that took.

**What changed**

- Shaders are compiled in the background while the scene is built, 29 programs instead of 38. The opening starts as soon as the plan of the campus can be drawn; buildings rise when theirs are ready. Nothing is compiled after the start.
- The first script holds the interface and the maps only: 124 instead of 247 KB gzip.
- Ground and walls: each costly function is called once, work in shade is skipped, hidden pixels are rejected by depth first. A soft shadow takes five reads instead of nine wherever those agree.
- Walls, landmarks and street furniture share one material and one program.
- People find their way with a grid of obstacles instead of testing each one.
- On a slow graphics card the resolution goes down in steps, and up again where that does not help.

**What it brings**, measured in turn with phase 7 on an Intel Iris Xe:

| Profile | View | Frame ms | FPS | CPU ms | GPU ms | Draw calls | Triangles |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Desktop | Aerial | 14.0 → 12.9 | 71 → 78 | 0.6 → 0.4 | 8.2 → 7.8 | 50 → 48 | 136,937 → 138,939 |
| Desktop | Campus | 13.4 → 12.4 | 75 → 81 | 1.2 → 1.1 | 7.4 → 7.2 | 45 → 43 | 136,894 → 138,896 |
| Desktop | Street | 12.4 → 11.5 | 81 → 87 | 1.3 → 1.3 | 7.3 → 5.8 | 51 → 49 | 272,573 → 274,475 |
| Desktop | Avenue | 13.3 → 13.2 | 75 → 76 | 0.6 → 0.6 | 8.1 → 7.9 | 31 → 30 | 171,198 → 173,490 |
| Desktop | Gate | 13.0 → 11.9 | 77 → 84 | 1.6 → 1.3 | 7.3 → 6.6 | 56 → 54 | 181,799 → 184,017 |
| Desktop | Sports ground | 12.3 → 11.3 | 81 → 88 | 1.4 → 1.3 | 6.7 → 6.0 | 50 → 48 | 163,527 → 165,745 |
| Phone | Aerial | 7.3 → 6.8 | 137 → 147 | 2.1 → 1.7 | 2.7 → 2.4 | 40 → 38 | 78,114 → 79,900 |
| Phone | Campus | 7.8 → 7.6 | 128 → 132 | 2.7 → 2.4 | 2.8 → 2.3 | 36 → 34 | 76,232 → 78,018 |
| Phone | Street | 9.7 → 8.0 | 103 → 125 | 3.3 → 3.0 | 2.5 → 1.6 | 33 → 31 | 83,928 → 85,930 |
| Phone | Avenue | 7.1 → 6.8 | 141 → 147 | 2.5 → 2.3 | 1.9 → 1.6 | 22 → 21 | 73,296 → 75,372 |
| Phone | Gate | 10.6 → 9.2 | 94 → 109 | 3.1 → 2.6 | 3.5 → 2.3 | 42 → 40 | 87,812 → 89,598 |
| Phone | Sports ground | 9.7 → 9.0 | 103 → 111 | 2.8 → 2.3 | 2.4 → 3.0 | 36 → 34 | 73,319 → 75,105 |

| | Desktop | Phone |
| --- | ---: | ---: |
| First picture, cold start | 4.33 → 2.86 s | 6.93 → 3.72 s |
| Complete | 5.99 → 5.14 s | 8.61 → 5.86 s |
| Script time until then | 5.48 → 3.04 s | 7.83 → 4.83 s |
| Interface at 10 Mbit/s | 0.43 → 0.31 s | 0.58 → 0.43 s |
| GPU memory | 167 → 167 MB | 56 → 56 MB |
| JavaScript heap | 22.8 → 23.2 MB | 22.3 → 22.6 MB |

Nothing visible changed: over 19 views on each of two graphics cards the largest difference is 0.29 % of full brightness, and no view has more than 6 more pixels that stand alone ([Intel](../reports/visual-qa/realism/compare/8-performance/regression-intel.json), [RTX](../reports/visual-qa/realism/compare/8-performance/regression-rtx.json)).

That was not so at first. The rounded edges of surfaces took derivatives behind a condition, where GLSL leaves them undefined, and Intel's compiler returned leftovers: [black dots along the edges of roofs](../reports/visual-qa/realism/compare/8-performance/edges-intel.jpg), 1,373 lone pixels in the campus view instead of 195. The comparison had only been made on the RTX card. `pnpm qa:compare` now takes several cards (`--gpu gl,vulkan`) and counts lone pixels (`--max-specks`).

**Tried and left out.** Uploading textures in turns over several pictures, and shaders compiled for 16 lanes: neither gave a gain that could be measured.

**Still open**

- Memory is unchanged; that is phase 11.
- 0.36 s of the opening still pass in one piece, while buildings are handed to the graphics card.
- Clouds drift at rest on computers, six pictures a second. Phase 7 took such a computer for a slow one, because the compiling at the start held it up, and left them standing.
- No physical phone has been measured.

## Phase 9: visual check

### Main gate, from the owner's two street pictures

Before/after from identical cameras: [`compare/9-entrance`](../reports/visual-qa/realism/compare/9-entrance). What the pictures show and what is left out: [`VIDEO-SURVEY.md`](VIDEO-SURVEY.md), "Main gate, from two street pictures".

- Four wrought leaves with lattice posts, rings, scrolls and a medallion in worn gilding. They open for vehicles and people that come near and shut behind them.
- Guard room with an open door, stools and a chair; a second room with a barred gate and plants on its step.
- Two guards in blue shirts, dark trousers and a cap. Generic figures.
- Forecourt of stone dust with wheel ruts instead of concrete slabs; two boards on a verge; flag pole; green wall with letters, and the eight motorbikes in a row along it; bus shelter; yard gate.
- A lamp under the gate lights the drive at night.

### Five defects of the ten audit views

The ten views were judged one by one; these stood out most and are fixed. Before/after from identical cameras: [`compare/9-check`](../reports/visual-qa/realism/compare/9-check).

| Defect | Cause | Now |
| --- | --- | --- |
| The campus stood in an empty plain | Beyond the map extract there was only noise in two colours | Towns, flats, fields, ponds and trees by one plan (`ground/country.ts`), painted by the ground shader and, up to 2.3 km, standing as houses; main roads and the railway run on |
| Buildings outside were identical white slabs | One height, one wall, no openings | One to four floors by footprint, nine wall colours, rows of windows, lit rooms at night, parapets, stair heads and tanks |
| The marsh looked like camouflage with a ditch round it | Hard spots of one size, and the shore of a pond along its outline | Reed beds, sedge, large pools with floating plants; no open water along the outline |
| Lawns and woods were black at night | The film curve swallows everything below 1 % | Its foot is lifted at night and dusk (`opened`); on the plaza the lawn went from 6, 16, 8 to 14, 25, 15 of 255 |
| Two sets of joints where a road crosses the paving of the plaza | Road and paving were two layers with slabs of their own | The road is cut at the paving and is part of it there |

Found on the way: blades of grass ignored the shadows of people, vehicles and flags. They read them now.

**What both parts cost**, measured in turn with phase 8 on an Intel Iris Xe:

| Profile | View | Frame ms | FPS | CPU ms | GPU ms | Draw calls | Triangles |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Desktop | Aerial | 12.8 → 13.8 | 78 → 72 | 0.5 → 0.5 | 7.8 → 8.8 | 48 → 57 | 138,939 → 205,813 |
| Desktop | Campus | 13.5 → 13.8 | 74 → 72 | 1.1 → 1.1 | 7.2 → 8.0 | 43 → 49 | 138,896 → 203,670 |
| Desktop | Street | 11.8 → 11.8 | 85 → 85 | 1.2 → 1.3 | 5.9 → 6.1 | 49 → 53 | 274,475 → 312,193 |
| Desktop | Avenue | 13.5 → 14.0 | 74 → 71 | 0.6 → 0.7 | 8.1 → 8.3 | 30 → 37 | 173,490 → 214,444 |
| Desktop | Gate | 12.5 → 13.2 | 80 → 76 | 1.5 → 1.6 | 6.7 → 7.3 | 54 → 64 | 184,017 → 241,837 |
| Desktop | Sports ground | 11.8 → 11.4 | 85 → 88 | 1.5 → 1.5 | 6.2 → 6.5 | 48 → 54 | 165,745 → 223,119 |
| Phone | Aerial | 6.7 → 6.3 | 149 → 159 | 1.8 → 2.1 | 2.1 → 2.1 | 38 → 44 | 79,900 → 87,809 |
| Phone | Campus | 7.4 → 7.5 | 135 → 133 | 2.6 → 2.5 | 2.2 → 2.5 | 34 → 39 | 78,018 → 83,867 |
| Phone | Street | 8.1 → 8.4 | 123 → 119 | 3.2 → 3.1 | 2.1 → 1.8 | 31 → 31 | 85,930 → 84,499 |
| Phone | Avenue | 7.9 → 8.4 | 127 → 119 | 2.0 → 2.6 | 2.7 → 2.7 | 21 → 24 | 75,372 → 74,325 |
| Phone | Gate | 9.4 → 9.3 | 106 → 108 | 2.6 → 3.4 | 3.2 → 3.2 | 40 → 42 | 89,598 → 88,694 |
| Phone | Sports ground | 9.0 → 9.1 | 111 → 110 | 2.3 → 2.4 | 3.3 → 3.1 | 34 → 34 | 75,105 → 73,502 |

| | Desktop | Phone |
| --- | ---: | ---: |
| First picture, cold start | 2.89 → 3.16 s | 3.80 → 4.11 s |
| Complete | 5.20 → 5.45 s | 5.97 → 6.26 s |
| All scripts, gzip | 586 → 602 KB | 586 → 602 KB |
| GPU memory | 167 → 174 MB | 56 → 58 MB |
| JavaScript heap | 23.3 → 24.7 MB | 22.6 → 23.7 MB |

Phones stay within their limits: at most 166,686 of 170,000 triangles and 74 of 130 draw calls in pictures that also redraw shadows.

**Still open**

- The added cost: up to 1 ms of GPU time from the air and 0.3 s at the start. Phase 11 looks for it.
- Buildings outside share one kind of window.
- `JEPPIAAR` above the gate is mirrored from inside, as free-standing letters are.

## Phase 10: final pass

The app was looked at the way a visitor does: 24 random places at eye level, seven overall views at four times of day, and films of the camera moving (`pnpm qa:motion` scores jumps between pictures). What gave the model away was fixed. Before/after from identical cameras, small defects enlarged: [`compare/10-final`](../reports/visual-qa/realism/compare/10-final).

| Seen | Cause | Now |
| --- | --- | --- |
| Blades of grass hung in the air at walls and under palms | Height read from one texel of the plan, colour as a mean of four | No blade grows where the plan sees a lid (`LID_M`) |
| Dashed dark lines along columns and piers | The sign of a varying told inner from outer corners; it flips in pixels that a face covers only in part | The kind of each edge is constant over the face (`vInner`) |
| Stepped edges of columns and roofs against far ground | Shade was taken from the depth of one side of the outline | `codeAt` in the picture stage weighs both sides |
| Arches cut out like paper, black rooms | Hard choice between wall and room per pixel; unknown rooms got half the light | The rim is blended over one pixel; the floor beside the opening is lit |
| Square blocks of light in tree shade | Shadow reads stopped early when the first five agreed | Always nine reads; no measurable cost |
| Dark dots on blossom | The rib of a petal counted as leaf | Ribs of petals stay petals |
| Straight green edge 4.5 m from every shore | The strip along the water ended at full strength | It slopes and fades into the land |
| Fountain jets were white cones | Four-sided cones | Spray and foam, fewer triangles |
| Trunks like turned wood, a collar at every fork | No bark; limbs stuck on | Fissures and blotches, rings on palms, flared limbs, soil at the foot |
| Letters glowed as one red block at night | Sides as bright as the front | Sides are darker |
| Nets ended in loose threads | The pattern was cut anywhere | A thread on all four sides |
| Even, clean paving on the plaza | — | Dirt along the joints in patches, as in the video |
| An empty four-lane road outside | — | Cars, lorries, buses, lamps: one draw call, moved by its shader. Invented, plain, unlabelled |
| On phones 2,000 far houses appeared at once at 24 m | A switch by height | They rise between 16 and 34 m |
| Single blades on a phone's lawns looked like litter | 110 blades to a piece are too few for turf | They stand in tall grass only |

Single pixels that stand out of their surroundings, summed over the 19 regression views: 1,271 → 936 on an RTX 4060, 1,490 → 1,131 on an Intel Iris Xe; over the campus 210 → 73, at the gate 150 → 52.

Cost, measured in turn with phase 9 on an Intel Iris Xe:

| Profile | View | Frame ms | FPS | CPU ms | GPU ms | Draw calls | Triangles |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Desktop | Aerial | 14.2 → 14.0 | 70 → 71 | 0.5 → 0.5 | 8.8 → 8.7 | 57 → 58 | 205,813 → 210,565 |
| Desktop | Campus | 13.7 → 13.5 | 73 → 74 | 1.2 → 1.1 | 7.9 → 7.8 | 49 → 50 | 203,670 → 208,422 |
| Desktop | Street | 12.1 → 11.8 | 83 → 85 | 1.4 → 1.3 | 6.1 → 6.2 | 53 → 54 | 312,193 → 317,047 |
| Desktop | Avenue | 14.0 → 13.4 | 71 → 75 | 0.6 → 0.6 | 8.3 → 7.9 | 37 → 38 | 214,444 → 219,830 |
| Desktop | Gate | 13.3 → 13.1 | 75 → 76 | 1.5 → 1.5 | 7.3 → 7.3 | 64 → 65 | 241,837 → 246,623 |
| Desktop | Sports ground | 12.1 → 12.0 | 83 → 83 | 1.5 → 1.5 | 6.5 → 6.5 | 54 → 55 | 223,119 → 227,871 |
| Phone | Aerial | 7.0 → 6.9 | 143 → 145 | 2.0 → 2.2 | 2.3 → 2.1 | 44 → 45 | 87,809 → 89,911 |
| Phone | Campus | 7.8 → 7.7 | 128 → 130 | 2.3 → 2.8 | 2.7 → 2.4 | 39 → 40 | 83,867 → 85,969 |
| Phone | Street | 9.3 → 8.8 | 108 → 114 | 3.0 → 3.0 | 2.5 → 2.3 | 31 → 32 | 84,499 → 86,601 |
| Phone | Avenue | 8.5 → 7.9 | 118 → 127 | 2.6 → 2.5 | 2.6 → 2.4 | 24 → 25 | 74,325 → 76,603 |
| Phone | Gate | 10.0 → 10.2 | 100 → 98 | 3.4 → 3.2 | 3.2 → 3.2 | 42 → 43 | 88,694 → 90,796 |
| Phone | Sports ground | 9.0 → 9.1 | 111 → 110 | 2.9 → 3.2 | 2.5 → 3.1 | 34 → 35 | 73,502 → 75,604 |

| | Desktop | Phone |
| --- | ---: | ---: |
| First picture, cold start | 3.13 → 3.24 s | 4.11 → 4.21 s |
| Complete | 5.49 → 5.49 s | 6.29 → 6.39 s |
| All scripts, gzip | 602 → 608 KB | 602 → 608 KB |
| GPU memory | 174 → 174 MB | 58 → 58 MB |
| JavaScript heap | 24.7 → 24.8 MB | 23.7 → 23.9 MB |

**Still open**

- The outer land has no terrain, and the traffic outside neither overtakes nor turns off.
- From the ground a phone shows no houses beyond the map.

## Phase 11: optimisation

The question was whether 10 to 50 % of the memory can be saved, looked for with flame graphs and the kernel's own counters. Nothing may look different.

**What was found and changed.** Each effect was measured on its own, on an Intel Iris Xe:

| Found | Change | Effect |
| --- | --- | --- |
| The driver keeps text and code of every compiled shader while it is attached | Shaders are detached once their program is linked | Graphics process 182 → 141 MB |
| Shadow maps had a colour plane, the canvas depth and samples, the page a gradient behind it: nobody saw any of them | Gone | −22 MB, −37 MB on a sharp display |
| Canvases that had painted a texture, and the shapes of far plants behind their pictures, stayed | Given back after use, made again if the graphics context is lost | −17 MB |
| Four samples to a pixel on displays with two pixels to a point | Two there; [enlarged pair](../reports/visual-qa/realism/compare/11-optimisation) | −52 MB on a sharp display |
| In the opening the shaders of the buildings were compiled before the first picture of the plan, and boards, gate leaves and the main road stood in the plan | The plan's own shaders first, nothing else until it is on the screen | First picture 3.0 → 1.8 s, phone profile 4.6 → 2.8 s |
| Shape builders made a small list for every corner; each lamp was tested against every cell; corners of vehicles were joined by text | Rows of numbers (`stack.ts`), only the cells a lamp reaches, numbers as keys; nine copies of point-in-outline became one (`data/plane.ts`) | Scripts at the start 1,130 → 740 ms |
| Traffic, people, light and preference queries made new lists and objects in every picture | None on the way | New objects for each picture 998 → 342 KB on the street, 799 → 262 KB walking |

**Memory**, the page, the browser's graphics process and the graphics card together, middle of three runs (`pnpm qa:memory`, [`realism-phase-11-memory.json`](../reports/performance/realism-phase-11-memory.json)):

| Held together | Before the programme | Phase 10 | Phase 11 | Change |
| --- | ---: | ---: | ---: | ---: |
| Intel Iris Xe, desktop | 518 MB | 614 MB | 529 MB | −14 % |
| Intel Iris Xe, desktop at 2x | 678 MB | 843 MB | 685 MB | −19 % |
| Intel Iris Xe, phone profile | 377 MB | 404 MB | 354 MB | −12 % |
| RTX 4060 Laptop, desktop | 414 MB | 469 MB | 435 MB | −7 % |
| RTX 4060 Laptop, desktop at 2x | 534 MB | 613 MB | 516 MB | −16 % |
| RTX 4060 Laptop, phone profile | 270 MB | 296 MB | 285 MB | −4 % |

**Time**, both builds in turn:

| Profile | View | Frame ms | FPS | CPU ms | GPU ms | Draw calls | Triangles |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Desktop | Aerial | 13.8 → 12.9 | 72 → 78 | 0.5 → 0.4 | 8.6 → 8.5 | 58 | 210,565 |
| Desktop | Campus | 12.5 → 12.9 | 80 → 78 | 1.0 → 0.9 | 7.8 → 7.7 | 50 | 208,422 |
| Desktop | Street | 11.9 → 11.0 | 84 → 91 | 1.3 → 1.1 | 6.1 → 6.0 | 54 | 317,047 → 316,684 |
| Desktop | Avenue | 13.6 → 13.2 | 74 → 76 | 0.7 → 0.5 | 8.0 → 7.8 | 38 | 219,830 |
| Desktop | Gate | 13.0 → 12.4 | 77 → 81 | 1.6 → 1.4 | 7.3 → 7.1 | 65 | 246,623 |
| Desktop | Sports ground | 12.1 → 10.8 | 83 → 93 | 1.5 → 1.1 | 6.5 → 6.3 | 55 | 227,871 |
| Phone | Aerial | 6.7 → 6.2 | 149 → 161 | 2.0 → 1.5 | 2.2 → 2.2 | 45 | 89,911 |
| Phone | Campus | 7.7 → 7.1 | 130 → 141 | 2.4 → 2.4 | 2.5 → 2.5 | 40 | 85,969 |
| Phone | Street | 8.5 → 7.3 | 118 → 137 | 3.1 → 2.3 | 2.3 → 1.6 | 32 | 86,601 |
| Phone | Avenue | 7.9 → 7.1 | 127 → 141 | 2.6 → 2.2 | 2.6 → 2.6 | 25 | 76,603 |
| Phone | Gate | 8.9 → 8.8 | 112 → 114 | 3.2 → 2.4 | 2.8 → 3.0 | 43 | 90,796 |
| Phone | Sports ground | 8.1 → 7.3 | 123 → 137 | 2.5 → 2.1 | 2.3 → 2.3 | 35 | 75,604 |

| Cold start | Desktop | Phone |
| --- | ---: | ---: |
| Opening: first picture | 3.0 → 1.8 s | 4.6 → 2.8 s |
| Opening: buildings begin to rise | 3.6 → 3.8 s | 5.4 → 4.5 s |
| Without the opening (`?debug`): first picture of the campus | 3.3 → 3.1 s | 4.2 → 3.3 s |
| Without the opening: clouds painted, all in place | 5.6 → 5.3 s | 6.3 → 5.4 s |
| All scripts and styles, gzip | 608 → 609 KB | 608 → 609 KB |

Before the programme the first picture of the opening came after 1.8 s, and 2.8 s on the phone profile: it is back there. The people in the street view walk, so its triangles move by a few hundred.

Processor time of the scripts for one picture, at the screen's own pace on the RTX: 1.94 → 1.72 ms on the street, 1.67 → 1.28 ms walking.

Flame graphs, before and after: start ([before](../reports/performance/flame/start-before.svg), [after](../reports/performance/flame/start-after.svg)), one picture on the street ([before](../reports/performance/flame/street-before.svg), [after](../reports/performance/flame/street-after.svg)), new objects while walking ([before](../reports/performance/flame/walk-objects-before.svg), [after](../reports/performance/flame/walk-objects-after.svg)).

**Proof that nothing else changed.** 21 views on each of two graphics cards are the same pixel for pixel: desktop, phone, desktop with low detail, four times of day ([Intel](../reports/visual-qa/realism/compare/11-optimisation/regression-intel.json), [RTX](../reports/visual-qa/realism/compare/11-optimisation/regression-rtx.json)). 61 of 63 meshes are the same byte for byte, the other two (ground) hold the same triangles in another order. 106 people and vehicles stand at the same places after 240 simulated seconds, with three seeds.

**Tried and left out**

- Skipping uniform values that have not changed: 97 % of them, yet no measurable time in page or graphics process.
- Uploading textures in strips, or waiting for the card between them: the page stood still for longer.
- Dropping the blur behind the cards of the interface, or giving them layers of their own: no measurable time, 1 MB.

**The whole programme**, every pull request in one run on an Intel Iris Xe, each build opened by itself:

| Build | Desktop, aerial | Desktop, street | Phone, aerial | Phone, street | On the card, desktop / phone | JavaScript | First picture, desktop / phone |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Before | 6.8 ms, 62 calls, 159k | 6.7 ms, 62 calls, 171k | 5.2 ms, 49 calls, 68k | 5.2 ms, 47 calls, 65k | 114 / 33 MB | 16 MB | 2.4 / 3.3 s |
| Phase 1 | 7.4 ms, 62 calls, 195k | 7.6 ms, 63 calls, 232k | 5.8 ms, 49 calls, 69k | 6.4 ms, 48 calls, 73k | 127 / 36 MB | 16 MB | 2.8 / 4.0 s |
| Phase 2 | 10.9 ms, 65 calls, 195k | 11.6 ms, 75 calls, 245k | 6.9 ms, 50 calls, 69k | 7.9 ms, 49 calls, 73k | 142 / 43 MB | 17 MB | 4.7 / 5.7 s |
| Phase 3 | 11.9 ms, 62 calls, 125k | 11.7 ms, 68 calls, 251k | 8.0 ms, 48 calls, 72k | 8.0 ms, 41 calls, 77k | 156 / 51 MB | 18 MB | 4.5 / 6.0 s |
| Phase 4 | 11.9 ms, 63 calls, 125k | 12.6 ms, 67 calls, 266k | 7.5 ms, 49 calls, 72k | 10.2 ms, 41 calls, 79k | 157 / 53 MB | 20 MB | 4.7 / 6.3 s |
| Phase 5 | 12.1 ms, 63 calls, 129k | 12.0 ms, 60 calls, 264k | 8.1 ms, 49 calls, 73k | 10.0 ms, 41 calls, 79k | 158 / 53 MB | 22 MB | 5.4 / 8.1 s |
| Phase 6 | 12.8 ms, 50 calls, 137k | 12.5 ms, 51 calls, 272k | 7.2 ms, 40 calls, 78k | 8.3 ms, 33 calls, 84k | 154 / 53 MB | 22 MB | 4.1 / 6.8 s |
| Phase 7 | 13.4 ms, 50 calls, 137k | 13.0 ms, 51 calls, 272k | 7.3 ms, 40 calls, 78k | 8.3 ms, 33 calls, 84k | 168 / 56 MB | 22 MB | 4.4 / 6.8 s |
| Phase 8 | 12.5 ms, 48 calls, 139k | 11.5 ms, 49 calls, 274k | 7.3 ms, 38 calls, 80k | 7.4 ms, 31 calls, 86k | 168 / 56 MB | 23 MB | 2.8 / 3.7 s |
| Phase 9 | 14.2 ms, 57 calls, 206k | 11.6 ms, 53 calls, 312k | 6.9 ms, 44 calls, 88k | 7.8 ms, 31 calls, 84k | 174 / 58 MB | 24 MB | 3.0 / 4.0 s |
| Phase 10 | 13.9 ms, 58 calls, 211k | 11.5 ms, 54 calls, 316k | 6.7 ms, 45 calls, 90k | 7.6 ms, 32 calls, 87k | 174 / 58 MB | 24 MB | 3.2 / 4.1 s |
| Phase 11 | 13.7 ms, 58 calls, 211k | 10.5 ms, 54 calls, 316k | 6.4 ms, 45 calls, 90k | 6.7 ms, 32 calls, 87k | 165 / 56 MB | 24 MB | 3.2 / 3.2 s |

**Still open**

- On a card with memory of its own the saving is smaller, for its driver keeps no shader code in the graphics process.
- On the desktop profile the buildings begin to rise 0.2 s later than before, since their shaders wait for the first picture.
- No physical phone has been measured.

## Follow-up: without a graphics card

Every phase was tested and measured on graphics cards. At the end the browser suite ran without one, as promised in phase 2: the browser then works out every pixel in software. 75 of 80 tests passed, and the other five showed what the cards had hidden.

| Seen | Cause | Now |
| --- | --- | --- |
| A picture took 4 to 5 times as long as before the programme, the opening 31.1 s | Nothing told the app who draws, so it chose high detail | It knows software renderers by name (`src/ui/webgl.ts`) and starts with low detail, no smoothed edges and at most 720 × 450 pixels. High detail can still be chosen |
| After a drag the view crept on for half a minute | The overview glided by a share of the way for every picture | It glides by time: at rest after two seconds, with 4 pictures a second as with 60. That helps every slow device |
| Land showed through the lake | It lay 2 cm below the water, too little for the depth that software works out on large faces | The land leaves out the bed of the pond |
| On foot whole roads, lawns or the marsh vanished at some places, more so with fewer pixels | The same: a triangle from far behind the viewer to far ahead comes out too high, and the land covers what lies on it | Level ground is cut up (`cutUp`): no side longer than 60 m on the campus, longer farther out; 6,000 more triangles. Compared with a card at 60 random places on foot, more than 2 % of the picture was wrong at 3, now at none |

SwiftShader, window of 1440 × 900, builds in turn (`pnpm qa:processor`, [`realism-software.json`](../reports/performance/realism-software.json), [pairs](../reports/visual-qa/realism/compare/12-software)):

| | Before the programme | Phase 11 | Now |
| --- | ---: | ---: | ---: |
| Aerial | 407 ms, 2.5 FPS | 2,214 ms, 0.5 FPS | 406 ms, 2.5 FPS |
| Campus | 538 ms, 1.9 FPS | 1,945 ms, 0.5 FPS | 476 ms, 2.1 FPS |
| Street | 541 ms, 1.8 FPS | 2,085 ms, 0.5 FPS | 475 ms, 2.1 FPS |
| Gate | 622 ms, 1.6 FPS | 2,251 ms, 0.4 FPS | 477 ms, 2.1 FPS |
| First picture of the opening | 1.2 s | 1.8 s | 1.8 s |
| Opening over | 12.5 s | 31.1 s | 9.8 s |
| Detail, pixels | high, 1440 × 900 | high, 1224 × 765 | low, 720 × 450 |

With a card the scene looks as before: of 23 views on an Intel Iris Xe and on an RTX 4060 none has changed by more than 0.06 %. The view from the air changed most, in the lake: the capture tools look with the near plane of someone on foot, and from high up that let the land show through on cards as well.

The browser tests take the machine's card now, if there is one, and no longer draw in software unasked.

**Still open**

- A few pictures a second are what software can do here. Looking round works, walking is not smooth.

## Follow-up: the camera behind walker and vehicle

The camera that follows somebody knew the walls of buildings only. With a pier of the main gate, a board, the obelisk, a shed, the shelter or a white wall behind the walker it stood behind or inside of it, and behind a bus that had just passed the gate it was in the canopy.

| Behind the walker or the vehicle | Now |
| --- | --- |
| Landmarks that hide somebody (`landmarkScreens` in `src/data/landmarks.ts`) | The camera stays in front of them, as with buildings. Nets, bars and columns are looked through |
| Compound wall, 1.94 m | The camera climbs until it sees over the wall, to 37° at most |
| Canopy of the main gate | The camera ducks under it |

Counted with the real meshes, from every place where somebody can stand, 2 m apart, in 16 directions each (1,214,976 views): head and chest are hidden in 1,566 instead of 5,722, or 0.13 % instead of 0.47 %. Car and bus on all roads: 97 instead of 250 of 46,760. Pictures on foot, on a phone and at the wheel: [pairs](../reports/visual-qa/realism/compare/12-camera) (`pnpm qa:compare --set camera`).

One picture of the browser tests had shown the ground in front of the walker as missing. That was the debug bridge: when it let go of the camera, it put back the near plane of the overview, 17 m. Visitors never saw it; it is mended.

**Still open**

- Pressed against the compound wall, only the hair of the walker shows above it.
- Trees and portico roofs do not move the camera. Crowns make way instead.

## Second round of optimisation

Flame graphs once more, now also of what is held in memory and by whom. What changed in each step is in [`STATUS.md`](STATUS.md), how the parts work now in [`WORLD.md`](WORLD.md). Here are the sums: the build that was live until then (`e364926`, "live" below) against this one in the same run. The laptop ran in its power-saving profile, so times are longer than in the tables above.

| Held together, middle of five runs | Live | Now | Change | Of it the page |
| --- | ---: | ---: | ---: | ---: |
| Intel Iris Xe, desktop | 534 MB | 492 MB | −8 % | 87 → 70 MB |
| Intel Iris Xe, desktop at 2x | 663 MB | 613 MB | −8 % | 85 → 70 MB |
| Intel Iris Xe, phone profile | 346 MB | 312 MB | −10 % | 77 → 65 MB |
| RTX 4060 Laptop, desktop | 433 MB | 411 MB | −5 % | 87 → 71 MB |
| RTX 4060 Laptop, desktop at 2x | 513 MB | 488 MB | −5 % | 87 → 71 MB |
| RTX 4060 Laptop, phone profile | 284 MB | 269 MB | −5 % | 77 → 66 MB |

The browser alone, with an empty canvas as large, takes 145, 189 and 127 MB on the Intel card. So what is ours fell by 11, 11 and 16 %, and what the scripts hold by 35 % (35 → 23 MB, phone profile 31 → 22). After HD has been pressed twice the graphics process holds 133 MB instead of 222, in the phone profile 115 instead of 202.

| Start and work | Desktop | Phone profile |
| --- | ---: | ---: |
| Opening: first picture | 3.9 → 3.5 s | 7.3 → 7.0 s |
| Opening: buildings begin to rise | 7.7 → 5.9 s | 11.3 → 9.6 s |
| Calls to the card for one picture, driving | 843 → 779 | 688 → 571 |
| Processor work for one picture, driving | not measured | 8.8 → 7.1 ms |
| New objects for one picture, walking | not measured | 823 → 285 KB |

| Intel Iris Xe | Main pass on the card, desktop, day / night | The same, phone profile | Whole picture, desktop | The same, phone profile |
| --- | ---: | ---: | ---: | ---: |
| From the air | −14 / −13 % | −10 / −10 % | 20.1 → 17.8 ms | 15.6 → 13.3 ms |
| Campus | −14 / −13 % | −10 / −9 % | 19.6 → 18.1 ms | 19.1 → 18.1 ms |
| Street | −10 / −8 % | −6 / −3 % | 18.5 → 16.2 ms | 22.6 → 17.0 ms |
| Avenue | −10 / −10 % | −7 / −4 % | 20.2 → 17.0 ms | 22.0 → 17.7 ms |
| Gate | −14 / −12 % | −8 / −6 % | 20.8 → 18.4 ms | 21.9 → 20.4 ms |
| Sports ground | −11 / −10 % | −9 / −8 % | 18.8 → 17.9 ms | 21.0 → 16.7 ms |

A whole picture is processor and card one after the other, the better of two runs. On the RTX the changes stay within the noise of its clock.

Without a graphics card one picture takes 1.15 s from the air instead of 1.19, and 1.26 on the street instead of 1.52. Five places look the same to the pixel there; nine more were compared with a card's picture (from the wheel, from medium height, at night, with high detail chosen), and nothing is missing.

Numbers: [memory](../reports/performance/second-round-memory.json), [start](../reports/performance/second-round-load.json), [main pass](../reports/performance/second-round-card.json), [whole pictures](../reports/performance/second-round-frames.json), [without a card](../reports/performance/second-round-software.json). Flame graphs, before and after: driving ([before](../reports/performance/flame/second-round/drive-before.svg), [after](../reports/performance/flame/second-round/drive-after.svg)), new objects while walking ([before](../reports/performance/flame/second-round/walk-objects-before.svg), [after](../reports/performance/flame/second-round/walk-objects-after.svg)).

**What is left on the card.** For the desktop profile the Intel driver lists 262 MB in its own books (`INTEL_DEBUG=buf`): 61 the browser with an empty canvas, 60 the picture with four samples a pixel and its depth, 28 the pictures of far plants, 28 the shadow maps, 33 surfaces, ground plan and leaves, 22 shapes, 30 sky, letters, light and interface. All of it is looked at in every picture, so less of it would show.

**Measured and dropped**

- A loop over the shadow maps: a smaller program, but the main pass took 7 to 8 % longer.
- Shading 8 pixels at a time for more than plants: sky and last step take 14 to 38 % longer, everything built nearby gains from the air and loses at the gate and the sports ground. In the phone profile plants lose by it too.
- Dropping the blur behind the cards of the interface: one scratch picture of 4 MB.
- Rounded constants, reading the reflection table early, handing over the way from the viewer: no gain.

**Weighed and not built**

- Fewer samples or a coarser depth: visible. Drawing the picture in two bands: half the samples, but the scene is drawn twice.
- Compressing painted textures on the card: their four channels have nothing to do with each other, so half the size at best, with visible blocks, and only on computers.
- Uploads that wait for the graphics process: 4 to 6 MB less for a slower start.
- Compiling programs for close-by things only when they are needed: the same peak, and a stutter when somebody comes near.

**Still open**

- No physical phone has been measured, and none has been driven on.
