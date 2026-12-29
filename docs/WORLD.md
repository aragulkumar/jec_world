# Campus world

Everything visible in JEC World is generated in the browser from prepared map data. No GLB or downloaded model is used for buildings, ground or labels.

```text
data/source/map.osm ── normalize-campus.mjs ── data/generated/campus.json ─┐
data/buildings.json (owner-edited names, floors, flags) ───────────────────┴─ buildBuildingViews() ─┐
                                                                                                    ▼
                                                                         Canvas + CampusScene modules (src/world/)
```

## Data flow

- `scripts/normalize-campus.mjs` projects OSM lat/lon to EPSG:32644, subtracts the boundary centroid, clips to boundary `way/1067904862`, resolves multipolygon courtyards and writes `data/generated/campus.json`. `pnpm data:check` fails if the generated file is stale.
- `src/data/campus.ts` joins each generated footprint to its entry in `data/buildings.json` by `osm_id`. Entries with `remove: true` are skipped. Every generated footprint must have a valid numbered entry; missing entries or invalid numbers throw instead of inventing a label.
- Floors come from the owner file when supplied. `null` floors use `defaults.assumedFloors` (3) and are marked estimated in the summary and information.
- The owner-approved inventory is 18 buildings, numbered 1–9, 12–16 and 18–21. Numbers 10, 11 and 17 are never assigned, and the two owner-excluded footprints are removed in `scripts/normalize-campus.mjs`. The glass building by the avenue is kept apart as `unnumberedBuildings` / `unnumberedStructures`: drawn and solid everywhere, but absent from labels, lists, search and selection.

## Rendering modules

Scene code is under `src/world/`, interface code under `src/ui/`, data access under `src/data/`. Shared types are in `src/contracts.ts`.

| Part | What it does |
| --- | --- |
| Facades | Every footprint has its own builder in `src/world/buildings/` (see [Buildings](#buildings)). Data: `data/appearance.json` ([`APPEARANCE.md`](APPEARANCE.md)). |
| Materials | `src/world/materials/`: one shared set of surfaces (plaster, concrete, roof, metal, stone, tile, paint, steel, soil, water, wood and the kinds of ground), all drawn by code. See [Materials](#materials). |
| Scenery | Lamps, gates and wetland from `data/generated/site-details.json`, built by `scripts/generate-site-details.mjs`. |
| Main gate | `src/world/landmarks/gate.ts` and `entrance.ts` build it and what stands before it, `gateLeaf.ts` draws the ironwork, `boards.ts` prints the boards. `src/sim/gate.ts` swings the leaves open for vehicles from 28 m and people from 8.5 m, only in the opening they are nearest to. Two guards keep their posts and turn to whoever comes (`sim/crowd.ts`). |
| Planting | `src/world/flora/`: site trees and shrubs, further trees from a fixed seed (`foliage.ts`), woods outside, wild grass, and single blades on lawns and turf round the viewer. See [Plants](#plants). |
| Streets | `src/world/Streets.tsx`: a compound wall along the boundary with closed grille gates where roads meet it, benches and bins (`furniture.ts`, solid in walk mode). Their shapes and those of the lamps and wall are in `streetGeometry.ts`, with a lighter set for low detail. |
| People | `src/world/people/` draws them, `src/sim/gait.ts` works out their steps, `src/sim/crowd.ts` decides where they go. One draw call for everybody, in four levels of detail. See [People](#people). |
| Surroundings | Unlabelled, non-selectable OpenStreetMap buildings, roads, water, wetland, green areas and railway from `data/generated/surroundings.json`. Beyond the edge of the extract the land goes on, made up, and melts into the sky at the horizon: `ground/country.ts` lays out towns, ponds and lots once, for the ground shader that paints them and for the houses that stand on them. |
| Ground | `src/world/ground/`: open land, roads, paving, sports grounds and shores, with their edges and wear. See [Ground and roads](#ground-and-roads). |
| Light and sky | `src/world/light/`: five times of day with the sun where it stands over Chennai, shadows over the whole campus, light sent back by ground and walls, street lamps and lit rooms. See [Light](#light). `src/world/sky/`: the sky as it is drawn, clouds, stars and a far skyline. See [Sky, wind and water](#sky-wind-and-water). |
| Walk mode | Original rounded student, follow camera, keyboard and touch controls, collision in `src/data/collision.ts`. Walking starts in front of the selected building, otherwise near the viewed spot. A crown makes way while the line from the camera to the student runs through it. Benches, bins and trunks are solid; bushes, kerbs and grass are not. The boundary stops the walker at the wall and its gates. |
| Driving | `src/world/life/` for the visitor, `src/world/vehicles/` for the shapes: car, college bus, auto-rickshaw, motorbike and bicycle. The bus and auto follow the campus video; the name on the bus is painted by the app. Physics from `src/sim/vehicle.ts`, springs from `src/sim/ride.ts`, keyboard and touch input, chase camera that avoids walls, indicators, brake lamps and headlamps. See [Vehicles](#vehicles). The brake stops, holds for half a second and then reverses; people are never driven into and make way. A vehicle stays where it is left and is solid to the walker. |
| Parking, traffic and crowd | Eight college buses and two cars parked inside and eight student motorbikes outside the main gate, all drivable; one car and a convoy of three college buses driving by themselves (`src/sim/traffic.ts`); 82 students (`src/sim/crowd.ts`), two of them on a bench, and two guards at the gate. All invented, within the owner's rule for vehicles inside the campus ([`DATA-PROVENANCE.md`](DATA-PROVENANCE.md)). Vehicles and people are drawn in full near the camera and simplified further off, within a triangle budget on low quality. A stuck traffic vehicle is only moved where nobody can see it. |
| Camera | Orbit controls, fly-to the selected building, framing that stays clear of open panels. |
| Diagnostics | `?debug` exposes camera, draw counts, mode, walk and drive status, and positions of vehicles, traffic and people with what that layer drew. |

## Buildings

`facadeFor(building, detail)` in `src/world/facade.ts` returns one mesh per building plus its finials, signs and walk-mode obstacles. `detail` is `coarse` (low detail), `fine` (high detail) or `near` (high detail, for the buildings around the viewer): it adds roundness, frames and trim, never different openings. `BuildingMassing.tsx` swaps a building to its near form within 95 m (45 m on low detail) and back 15 m further out.

- **Walls** are plain panels. `buildings/facadeMaterial.ts` draws the openings in the fragment shader from the library in `buildings/openings.ts`: it follows the view line through the wall, so arches and windows are real recesses with jambs, ledges, a corridor with doors behind, their own sun patches and lamp light after dark. An opening costs no triangles, and the pattern is filtered by pixel size, so distant walls do not flicker.
- **`buildings/solid.ts`** collects panels, boxes, gables and columns. Each vertex carries its place on the wall, the bay width and the opening's number, plus its material and how weathered it is. **`buildings/finial.ts`** is the roof turret, in three levels of detail.
- **`buildings/plain.ts`** builds the hostel (1), the arched hall (18), the block behind the University Building (19) and the small house with the domed kiosk (21). A footprint without a look of its own would become a plain box.
- **`buildings/arcade.ts`** builds the teaching blocks from `arcade` in the data: runs of bays listed left to right as seen from outside, towers one level taller and as deep as the block, gables, porch, end walls. The backs are drawn like the one back that the video shows (building 15, east side). `stepAfter` splits a front with a step in it into two blocks (building 6), `sheds` are the white rooms on the roofs of 12 and 16, `porch.board` colours a sign board, and `stripes` paints an end wall in upright bands.
- **`buildings/blue.ts`** builds the Blue Building (8), measured in the frame at 69.5 s: glass wall, arched end frames, round tower, open ground floor. Its other three sides are not seen in the video and are a guess. `model` in the data picks such a builder.
- **`buildings/university.ts`** builds the University Building (20): the east front measured at 24.6 s, the courtyard as seen at 26.6 s. Its outer south and west sides are not seen and repeat the north side.
- **`buildings/glasshouse.ts`** builds the unnumbered glass building by the avenue from its two footprints.
- `topM` in the data is the top of the highest part. It places the label and frames the camera.

To compare with a frame of the video, render the model from the same place and look at both side by side.

## Materials

Buildings, landmarks, the compound wall, benches, bins, lamps and finials share one set of surfaces, so concrete looks like the same concrete everywhere.

- `kinds.ts` lists the surfaces: size of the pattern in metres, relief, sheen, how far the colour varies, and how it weathers. A part's `Finish` is its colour, its surface and its wear.
- `surfaceMaps.ts` draws the patterns and the broad noise for stains on the graphics card once at start (one texture array). No image is downloaded.
- `patch.ts` adds our code to three's own materials at named places, with the uniforms they all share. What is lit has a pixel program of our own (`litPixels`): three's standard material as far as this site uses it, with every direction in the world. A feature of three beyond colour, roughness, metal, emission and vertex colours has to be added there before a material can use it.
- `surfaceShader.ts` turns the patterns into relief, sheen, soft bevelled edges, drips below ledges and dirt near the ground. The pattern is placed in world metres and taken at two scales, so it neither slides nor visibly repeats.
- `surfaceMesh.ts` is the base of all shape builders (`Solid`, `Mesher`). A vertex takes 32 bytes: place, direction, colour with its material code, and its place on the panel, which is what the bevel and the weathering are measured from.

Wear is a visual estimate: grey drips, stained parapets and dirt near the ground are what the owner's photos show in general; no single stain is surveyed.

## Light

All light comes from one worked-out state, `Light` in `light/light.ts`, for each of the five times (`day`, `noon`, `golden`, `dusk`, `night`; values in `light/moments.ts`). No material has a light of its own, and three's lights only carry the shadow maps.

- `solar.ts` gives the direction of the sun at Chennai for an hour in early February. `scattering.ts` sums the light that air and haze scatter along each line of sight; sunlight, sky picture and ambient light all come from that sum. `tests/light.test.mjs` checks that they agree.
- `state.ts` holds the values as uniforms that all compiled programs share. `materials/patch.ts` puts our light into three's standard materials: `patchMaterial(material)` is needed for every new material, otherwise it stays black.
- `shade.ts` has the shadow maps: near the viewer, whole campus, and moving things. They lie above each other in one picture and share one rotation, so a material needs one texture and two rows of numbers a map. What moves needs `userData.moves = true`. Set `shadeState.stale` when something near the viewer that throws a shadow came or went, `shadeState.campus` when it changed everywhere.
- `surround.ts` paints two pictures from the plan of the campus (`groundPlan.ts`): how high the skyline stands to the east, south, west and north at four eye heights, and how much light the ground sends back. They are painted at the start, when the light changes, and when a lost graphics context comes back.
- `lamps.ts` keeps the street lamps in a grid picture, so a pixel reads at most four of them.
- `stage.ts` (mounted by `Picture.tsx`) draws the scene into a picture of its own on high detail, finds dark corners from its depth, and puts both on the screen. A material's alpha tells it how much of a pixel is soft light. Phones draw straight to the screen.
- The film curve and the exposure are in `lightShader.ts` and `Daylight.tsx`. At night and at dusk the foot of the curve is lifted (`opened` in `moments.ts`), as the eye opens to the dark; otherwise moonlit grass would be black. Colours in the data are shares of reflected light, not screen colours: white paint is about 0.8, concrete 0.4, grass 0.1.

## Start and frame rate

- **Bytes:** the interface and the maps are the first script, without three.js; the 3D view is the second and is asked for at once.
- **Shaders** (`shaders.ts`, `ShaderStart.tsx`): a stand-in object for every program is compiled while the scene is still being built. No picture is drawn before its programs are ready: first the plan of the campus with its trees, then the buildings, then, one piece at a time, what is only seen from close by. **A new material or a new kind of mesh needs a stand-in there**; `tests/e2e/loading.spec.ts` fails without it. A change of detail level is shown once its shaders are ready.
- **The card compiles one program after another**, so in the opening nothing but the plan's programs is sent off before its first picture is on the screen. Whatever stands on the campus belongs in `RISING` (`motion/rise.ts`); left out, it is part of the plan, and the first picture waits for its program.
- **Derivatives** (`dFdx`, `fwidth`, and `texture()` where it picks its own level) are taken before any condition that can differ between neighbouring pixels of one triangle. Behind it GLSL leaves them undefined: one card draws the same picture, another draws dots. `pnpm qa:compare --set regression --gpu gl,vulkan --max-specks 40` finds them.
- **Edges of faces:** a pixel that a face covers only in part is shaded a little outside it. A value whose sign carries a meaning (which side of a pier, inside or outside a petal) flips there and draws a dashed line. Pass such facts as a value that is constant over the face (`vInner` in `surfaceShader.ts`).
- **Edges in the picture stage:** the depth of a picture with four samples knows one side of an outline, its colour holds both. `codeAt` in `light/stage.ts` looks at the neighbours before it judges such a pixel.
- **Textures** are painted with the first picture that needs them (`usePainted.ts`), also after a lost graphics context.
- **Programs are shared:** all walls, landmarks and street furniture use one surface material, single pieces go through `Instances` for the same reason. The traffic of the main road, letters, flags, the gate leaf, the fountain and nets are patches of one program, chosen by a uniform (`materials/odds.ts`). A shared program carries more than each of them needs, so whatever is seen through leaves empty pixels before the light is worked out: without that, nets cost a third more than with a program of their own.
- **Programs go when nobody needs them:** those that paint textures once the start is over (`putAway` in `shaders.ts`). three keeps every program a material was ever drawn with until the material is disposed of, so a change of the detail level disposes of all materials (`setFineLight` in `materials/patch.ts`); they are drawn again with the programs of the new level.
- **What a pixel program costs on the card** (`lightShader.ts`, `groundShader.ts`), measured on an Intel Iris Xe:
  - *Values that wait.* Each one takes up registers, and so does each value handed on from the corners. With few enough of them Intel's compiler shades 16 pixels at a time instead of 8; with too many it swaps them out to memory. So the shadows and the mirrored sky come first, sums come late, and one test for several kinds of ground takes the place of six.
  - *Leaves are better off with 8.* Of 16 pixels side by side one nearly always lies on a leaf, so hardly ever is a whole group done early. With high detail the shadows on plants are therefore read last (`SUN_LAST`): all the rest waits meanwhile, and the variant for 16 no longer fits. Far plants cost a quarter less for it. `INTEL_SIMD_DEBUG=fs8` against `fs8,fs16` in front of a measuring tool shows what a program would gain; sky and last step need the 16, walls and ground do not mind.
  - *Pictures are read in groups,* and only then is the first of them used; otherwise the card waits for each of them in turn. The nine reads of a shadow, the skyline with the light of the ground, and the sky of the haze with the mirrored sky are such groups.
  - *No loop over things of which nearly every pixel needs all,* such as the shadow maps: the program gets smaller, but the picture up to 8 % slower. Where most pixels need none of it (lamps by day, waves) a loop is right; its bound is a uniform, for a number would have the compiler write it out.
- **A `dispose` takes a shared uniform back only while it still holds its own texture.** When the detail level changes, React makes the new shadow maps, clouds and so on before it cleans up the old ones, sometimes with a picture drawn in between.
- **Memory:** a program's shaders are detached once it is linked (`settle` in `shaders.ts`), or the driver keeps their text and code. Shadow maps have no colour plane (`depthOnly`), and on high detail the canvas has no depth or samples of its own, for the scene is drawn into a picture. A texture painted by the page comes from `drawnTexture` (`textures.ts`), which gives the canvas back after the upload and paints again if the graphics context was lost. The shapes of far plants go once their pictures are painted.
- **Numbers are lent to the card** (`lend.ts`): a shape that never changes gives its arrays away once they have been sent, and is made once more should anybody still ask, which only happens after a lost graphics context. So nothing that runs in every picture, or on a tap, may read them; what the page needs itself (the walls for a tap, the order in a batch) is named in `keep`. The near model of a building goes with the walker (`dropFacade`), and all 7,000 plants are rows of one table (`flora/plants.ts`).
- **What runs for every vertex at the start, or for every body in every picture,** makes no lists or objects, reads arrays by index and compares squares or takes `Math.sqrt`; `Math.hypot` costs about ten times as much. Shape builders write into a `Stack` (`stack.ts`), light values are rows of numbers (`light/state.ts`), and every question about points, lines and outlines goes to `src/data/plane.ts`.
- **Resolution** (`src/sim/resolution.ts`, `Pace.tsx`): when pictures take longer than 25 ms on average while something moves, the pixel ratio goes down in steps, never below 0.85, and back up where that does not help or once there is time to spare. With `?debug` it is fixed; `&adapt` lets it change.
- **Without a graphics card** the processor works out every pixel. `src/ui/webgl.ts` tells by the name of the renderer; the app then starts with low detail, smooths no edges and draws no more than 720 × 450 pixels, however large the window. Low detail is drawn straight to the screen whenever the canvas has a depth of its own (`Picture.tsx`).

## Sky, wind and water

Weather is made up; only its colours follow from the worked-out light.

- **Clouds** (`sky/clouds.ts`, `cloudShader.ts`): a layer between 950 and 2,550 m, marched through tiling 3D noise (`cloudNoise.ts`) into a picture of the whole sky, a small piece with every frame. Two finished pictures, both carried on by the wind, are cross-faded, so nothing jumps. After a change of light a coarse picture stands in for about a second. Computers: 2048 × 512, phones 1024 × 256.
- **The same clouds everywhere:** they shade the ground (`sunShade` in `lightShader.ts`), are mirrored by glass and water (high detail), and dim the glare of the sun.
- **Light shafts** (`dustAt` in `light/stage.ts`, high detail): lit dust between the trees, summed along the line of sight through the shadow maps. Only while the sun is lower than about 30 degrees.
- **Wind** (`wind.ts`): one direction and one clock for flags, plants, water and clouds. `Weather.tsx` asks for six pictures a second at rest on computers and none on phones or slow devices; reduced motion holds everything still.
- **Ponds** (`ground/waves.ts`, `ripples.ts`): ten trains of waves (seven on phones), each at the speed that belongs to its length. Those finer than a pixel become roughness. Gusts pass over with the wind.

## Plants

`flora/plants.ts` lists every plant with its place, kind, size and colour; `species.ts` describes the kinds. Nothing is a model file: `grow.ts` grows trunk, limbs, twigs and sprays of leaves from a fixed seed, and `leafPictures.ts` draws the leaves, fronds, blossom and grass on one canvas at start.

- **Near the viewer** a plant is grown in full: about 1,000 to 1,500 triangles for a tree, 550 to 800 for a palm, 230 to 330 for a bush, about half of that on phones. All of them are one draw call (`BatchedMesh`) with a fixed number of seats, 300 or 80. How far they reach depends on how large a tree stands on the screen: 34 to 92 m, on phones 24 to 44 m. Bushes and grass turn sooner than trees.
- **Further away** each plant is one flat picture of the same shape, taken from the nearest of 24 directions. The graphics card paints these pictures at start (`distant.ts`) as direction, shade and kind of surface, not as colours, so the light of the hour falls on them like on everything else. All of them are one draw call that never changes.
- The two forms hand over within about five metres, one of them always whole, so nothing pops and nothing shines through.
- **Light:** leaves let part of the sun through, the inside of a crown is dark, gloss is held low. A soft dark patch lies under every plant.
- **Wind** (`WIND_PARS` in `floraShader.ts`): gusts that travel over the campus bend whole plants, branches swing, leaves tremble. Shadows stay still, because they are kept from picture to picture. Reduced motion stops the wind.
- **Grass:** `Grass.tsx` lays pieces of 1.6 m with single blades round the viewer, only for what is in view: 430 bent blades in each piece up to 9 m and 150 plain ones up to 26 m, on phones 110 up to 12 m. The blades take their colour, their height and the level they stand on from a picture of the ground from above (`ground/overhead.ts`), so they fit whatever lies there, and they bend round the student's feet. Nothing grows where that picture sees a roof or a ledge (`LID_M`). `flora/wild.ts` places the taller tufts at walls and trunks and the reeds.

## Ground and roads

Everything level on the campus is one mesh with one material, everything outside another with the same material. No picture file is used.

- **One list** (`ground/pads.ts`): every flat piece of made ground with its outline, height, make and slabs. The drawing, the height under feet and wheels (`level.ts`), the edges and the wear all read it, so they cannot disagree. Bare yards and cricket grounds are not in it: they are open ground.
- **Roads** (`roads.ts`): the lines are the map's. Where one crosses the plaza it is part of the paving there: `pads.ts` cuts it at the edge of the apron. A road that runs on through a junction stays one strip with its bays running on, side roads end at its edge, and their corners are rounded with a radius of 3.2 m.
- **Edges** (`outline.ts`, `edges.ts`): wherever a piece ends above something lower it gets a side, and against open ground a bank of soil 1.15 m wide.
- **The plan picture** (`groundMap.ts`): four distances for every place of the campus: to the edge of made ground, to sandy ground, to the next wall or kerb, and to the middle of the lane that traffic drives. The graphics card paints it at start and again after a lost context. Distances change evenly, so 0.6 m to a pixel is enough for sharp edges.
- **The material** (`groundShader.ts`) works out what lies at each place from the kind of the piece, noise of three sizes at different angles, and those four distances (the fourth channel of the noise is flat patches with hard rims, good for asphalt repairs, never for a tone seen close by):
  - *Concrete* is cast in bays of 4.5 m, paving in slabs of 1.2 m. No two have the same tone, a few were cast anew, some have a crack. Tyres leave two darker, smoother bands, oil drips between them, dust drifts where no wheel goes. Walls and kerbs keep dirt and moss at their foot.
  - *Open ground* is soil, sand and grass in patches, bare and littered with leaves under trees, worn beside roads and where cars are parked. Sandy tracks have two ruts.
  - *Paving* of the plaza has dirt in short runs along its joints, as the video shows.
  - *Soil* washes in over every edge, more in one place than in the next.
  - *Gravel* before the main gate is pressed firm by wheels; beside their tracks crushed stone lies loose.
  - *Marsh* is beds of reed and sedge with pools between them, *land beyond the map* fields, hedges, roofs and trees by the lots of `country.ts`.
  - *Clay, turf, asphalt and water* have their own branch. On turf and grass `ground/overhead.ts` tells the single blades how tall they are.
  - Patterns fade out before they get finer than a pixel, and a side too thin to see takes the colour of its top.
- **Shores** (`shore.ts`): along the outline of ponds and marsh lies a strip 9 m wide in which the waterline wanders. It slopes down to the level of the land and takes the look of the land before it ends, so its far edge cannot be seen. Any strip that lies over other ground has to do both. The land of the campus leaves out the bed of a pond (`bed`): 2 cm below all of the water it would show through from afar.
- **Large level faces are cut up** before they are drawn (`cutUp` in `surfaceMesh.ts`, `longestSide` in `mesher.ts`). In software drawing the depth of a triangle that reaches from far behind the viewer to far ahead is off by more than the thickness of a road.
- **Main road outside** (`highway.ts`, `Highway.tsx`): cars, lorries, buses and lamps, made up and without labels, one instanced draw call that the vertex shader moves. Nothing of it comes near the campus.

## People

Nobody is modelled after a real person: bodies, clothes and the one plain face are our own shapes, built from rings around the joints in `people/body.ts`.

- **Bodies:** two builds, seven cuts of clothing (shirt, tucked shirt, T-shirt, kurta), six ways to wear the hair, rucksack, satchel, scarf, card on a band, notebook and phone. `people/looks.ts` dresses person number *n* always the same way. Four levels of detail: about 3,900, 1,300, 300 and 80 triangles.
- **Skeleton:** 20 joints (`people/skeleton.ts`). Arms and legs are bent so that hands and feet reach the place they should be at (two-bone inverse kinematics).
- **Footsteps** (`sim/gait.ts`): a foot is set down at a place on the ground and stays exactly there until it is lifted. Walking, jogging, running, turning on the spot, side steps and stopping are all made of such steps, so feet never slide. Length and rhythm of the steps follow from the speed and the size of the person.
- **Posture** (`people/figure.ts`): hips, back, arms and head follow the feet. People shift their weight, look at whoever talks, talk with their hands, fold their arms, check the phone, sit on the ground or on a bench. Everything is reached gradually from what came before.
- **Drawing** (`people/people.ts`, `peopleShader.ts`): one `BatchedMesh`; the joints of everybody travel to the graphics card in one small picture and the shader poses the bodies. `life/cast.ts` chooses the level of detail by how tall someone is on the screen and keeps all of them within a triangle budget (60,000, on phones 7,000).
- **Riders** (`life/holds.ts`) sit in the vehicle's frame: hands turn with the bars about their raked axis, one foot goes down when a two-wheeler stands, pedals turn with the wheels.
- **Shade:** soft patches under body and feet, and where no shadow map shows them (on phones, and far away) a patch in the shape of their shadow (`life/sunPatches.ts`).

**Crowd** (`sim/crowd.ts`): walkers go in threes, twos and alone. Company walks side by side after a common point and waits for stragglers. People keep left, make way early for those who come towards them, walk round groups and parked vehicles, wait for a vehicle before they cross, and now and then stop to talk or to look at a phone. Speeds change gradually. The simulation runs in steps of 1/30 s and is interpolated for every picture. Whoever cannot make way in time is put right at once, which shows as a quick shuffle beside a passing bus.

**What everybody costs on the processor.** All of it runs for every picture, so:

- *Ask only who is near.* The crowd keeps for each person a list of whom they may meet, made anew once somebody has gone 0.6 m; a driver looks round once per step and then minds only what is in reach. `sim/obstacles.ts` remembers which squares of ground no wall runs through.
- *Keep what holds for a while:* the random values behind posture change every few seconds, the ground under somebody who stands does not change at all.
- *Hand over objects, not numbers.* V8 wraps every number that is given to a function which does not become part of its caller, and throws it away again. `Math.hypot` never becomes part of it; `lengthOf` (`data/plane.ts`) does.

`ground/level.ts` gives the exact height of road, paving, turf or soil at any place, for feet and wheels alike.

## Vehicles

All shapes are our own and follow no make; sizes are estimates.

- **Shapes:** `vehicles/hull.ts` describes a body by its outline seen from above at every height, and everything on the skin (sill, lamp, grille, door gap) is placed on it. `car.ts`, `bus.ts`, `rickshaw.ts` and `bikes.ts` build the five kinds, `wheels.ts` their wheels, `shell.ts` collects the triangles. Three levels of detail: about 3,100 to 6,700, 900 to 1,700 and 150 to 340 triangles.
- **Drawing** (`vehicles/vehicles.ts`): one `BatchedMesh` for everything solid and one for panes one can look through. A kind is built when the first of it comes into view. How finely a vehicle is drawn depends on its size in the picture and on a triangle budget (90,000, on phones 12,000) that includes whoever sits in it.
- **Surfaces** (`vehicles/vehicleShader.ts`): paint, chrome, rubber, cloth, lamps and glass. Paint colour, lamps that are on and a random number travel with each vehicle in one colour value.
- **Springs** (`sim/ride.ts`): one for each wheel, on the level `ground/level.ts` gives at that spot. Speeding up, braking and bends push on the body; two-wheelers lean until they balance.
- **Physics** (`sim/vehicle.ts`): pull is limited by grip at low speed and by power above, pedal and steering move at the speed of a foot and a hand, and the body turns about its rear axle.
- **The visitor at the wheel** (`sim/pilot.ts`): what is between the hands and the physics. It brakes for people like a driver instead of stopping dead, undoes a step that would touch somebody but always lets the vehicle back away, counts a tap on a pedal, and notices when pedals are pressed and nothing moves; then the display offers the way back to the road (key R). People take the driver's wish for speed (`intent`), so they step aside for a car that stands and wants to go.
- **Pedals** (`ui/drive/DriveControls.tsx`) show where fingers are used, as the device says or as its first touch shows (`useTouch`), and on small screens. A finger may slide across the arrows, which steer further the further out it is, and from one pedal to the other.
- **Traffic** (`sim/traffic.ts`): lanes are smoothed curves beside the road graph, one-way where the map says so. Speed follows from the bend ahead, from people, from what stands in the way and from the vehicle in front; `carPasses` checks the space the body sweeps through. Indicators start 24 m before a turn.
- **Headlamps** (`light/beams.ts`): up to four beams, on phones one, that light whatever is ahead. They cast no shadows.

## Coordinates and layers

World units are metres with `+X` east, `+Y` up and `-Z` grid north. Shape outlines are built in shape-space `(x, -z)` and rotated into the XZ plane. Extrusions rise from `Y = 0`.

Open ground lies at `Y = 0`, the land outside the boundary at -0.6 m. Made ground lies a little above it: lawns 0.03 m, the running track 0.04 m, courts and artificial grass 0.045 to 0.06 m, roads and paving 0.10 m, the avenue 0.114 m, footways and the drain 0.12 m. Steps of a few millimetres keep pieces that overlap from flickering.

The camera is demand-driven (`frameloop="demand"`), so in overview frames render only while the view changes; walking and driving render every frame because people and traffic keep moving. Looked at closely in overview they move at about 12 frames a second. A hidden tab or a reduced-motion preference stops them. Orbit damping and reset invalidate the demand loop. After a drag the overview glides on by time (`GLIDE` in `CameraRig.tsx`), not by a share of the way for every picture, or it would creep on for half a minute where pictures are slow. The near plane follows the orbit distance (2% of distance, clamped 0.5–120 m) so layered ground polygons remain depth-accurate when zoomed far out on a phone.

The cameras behind the walker and the vehicle (`walkCamera.ts`) hang on a boom of a fixed length. A wall that crosses it brings the camera in front of the wall: buildings, and the landmarks that `landmarkScreens` lists. Over walls up to 2 m the walker's camera climbs instead (`pitchOver`), under the canopy of the main gate both duck (`pitchUnder`). What is new and hides somebody belongs in that list; nets, bars and columns do not.

## What is measured and what is estimated

Full list: [`DATA-PROVENANCE.md`](DATA-PROVENANCE.md).

- **Mapped**: boundary, footprints and courtyards, roads, footways, park, grass and track outlines, two gates, wetland, and the surrounding footprints, roads, water, green areas and railway.
- **Owner-supplied**: building numbers, available names, supplied floor counts.
- **Photo-guided**: the look of buildings 13 and 20 (building 20 is an assumption about which block the photos show).
- **Estimated**: all other facades, trees (including the extra cover and outside woods), shrubs, flowers, grass tufts, lamps, kerbs, the compound wall and gate grilles, benches, bins, doors, sunshades, stair heads, bays and slabs, height and wear of all ground, the drain by the avenue, land beyond the edge of the extract, surface patterns and weathering, vehicles, parking spots, traffic, people and what they do, floors, windows and roofs of surrounding buildings, floor heights, widths and colours.

## Current limits

- No terrain elevation and no interiors.
- Traffic vehicles cannot be boarded, their doors do not open and nobody rides along.
- Traffic has no timetable: the car roams and the convoy goes round and round.
- The follow camera gets out of the way of walls and landmarks, not of trees or portico roofs.
- Frame rate on a physical phone has not been measured.
