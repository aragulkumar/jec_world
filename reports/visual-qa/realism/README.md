# Before and after

195 pairs. Each half is a screenshot of the running app: same camera, time of day, window and quality. Left the build before a change, right the build with it. Made with `pnpm qa:compare`, without a card with `pnpm qa:processor`, this page with `pnpm qa:gallery`; numbers are in [`reports/performance`](../../performance).

| Part | Pull request | Pairs |
| --- | --- | ---: |
| [The whole programme: before it began, and now](#the-whole-programme-before-it-began-and-now) | #13 | 26 |
| [Buildings, landmarks, street furniture](#buildings-landmarks-street-furniture) | #2 | 15 |
| [Light and shadows](#light-and-shadows) | #4 | 12 |
| [Plants](#plants) | #5 | 11 |
| [People](#people) | #6 | 8 |
| [Vehicles](#vehicles) | #7 | 10 |
| [Ground and roads](#ground-and-roads) | #8 | 12 |
| [Sky, wind and water](#sky-wind-and-water) | #9 | 14 |
| [Performance: nothing may look different](#performance-nothing-may-look-different) | #10 | 19 |
| [Main gate](#main-gate) | #11 | 13 |
| [Visual check](#visual-check) | #11 | 16 |
| [Final pass](#final-pass) | #12 | 24 |
| [Optimisation: two samples in place of four on sharp displays](#optimisation-two-samples-in-place-of-four-on-sharp-displays) | #13 | 2 |
| [Without a graphics card: the detail the app chooses by itself](#without-a-graphics-card-the-detail-the-app-chooses-by-itself) | none, straight into `main` | 5 |
| [The camera behind walker and bus](#the-camera-behind-walker-and-bus) | none, straight into `main` | 8 |

## The whole programme: before it began, and now

**From the air** (desktop, day, high; 91.9 % of pixels changed; draw calls 62 → 58; triangles 158,741 → 210,565)
![From the air](compare/11-programme/01-aerial.jpg)

**From the air, golden hour** (desktop, golden, high; 96.3 % of pixels changed; draw calls 64 → 58; triangles 158,937 → 210,565)
![From the air, golden hour](compare/11-programme/02-aerial-golden.jpg)

**From the air, night** (desktop, night, high; 61.4 % of pixels changed; draw calls 64 → 57; triangles 158,937 → 209,749)
![From the air, night](compare/11-programme/03-aerial-night.jpg)

**Over the campus** (desktop, day, high; 85.7 % of pixels changed; draw calls 57 → 50; triangles 159,152 → 208,422)
![Over the campus](compare/11-programme/04-campus.jpg)

**On the plaza** (desktop, day, high; 57.6 % of pixels changed; draw calls 61 → 74; triangles 173,213 → 467,696)
![On the plaza](compare/11-programme/05-plaza.jpg)

**On the plaza, noon** (desktop, noon, high; 80.4 % of pixels changed; draw calls 56 → 50; triangles 163,506 → 306,672)
![On the plaza, noon](compare/11-programme/06-plaza-noon.jpg)

**On the plaza, dusk** (desktop, dusk, high; 95 % of pixels changed; draw calls 64 → 78; triangles 174,827 → 401,335)
![On the plaza, dusk](compare/11-programme/07-plaza-dusk.jpg)

**On the plaza, night** (desktop, night, high; 98.6 % of pixels changed; draw calls 63 → 70; triangles 173,108 → 430,350)
![On the plaza, night](compare/11-programme/08-plaza-night.jpg)

**Arches, plaster and windows** (desktop, day, high; 57.9 % of pixels changed; draw calls 50 → 43; triangles 152,765 → 213,150)
![Arches, plaster and windows](compare/11-programme/09-facade.jpg)

**Porch** (desktop, day, high; 63.2 % of pixels changed; draw calls 52 → 47; triangles 156,890 → 279,368)
![Porch](compare/11-programme/10-porch.jpg)

**Glass front** (desktop, day, high; 75.1 % of pixels changed; draw calls 41 → 54; triangles 154,180 → 345,670)
![Glass front](compare/11-programme/11-glass.jpg)

**Main gate** (desktop, day, high; 43.3 % of pixels changed; draw calls 78 → 76; triangles 199,708 → 454,503)
![Main gate](compare/11-programme/12-gate.jpg)

**Main gate, night** (desktop, night, high; 97.4 % of pixels changed; draw calls 80 → 64; triangles 199,904 → 355,487)
![Main gate, night](compare/11-programme/13-gate-night.jpg)

**Avenue trees** (desktop, day, high; 80.9 % of pixels changed; draw calls 41 → 51; triangles 174,306 → 455,512)
![Avenue trees](compare/11-programme/14-avenue.jpg)

**Palms on the median** (desktop, day, high; 86.3 % of pixels changed; draw calls 41 → 50; triangles 162,367 → 437,042)
![Palms on the median](compare/11-programme/15-palms.jpg)

**Trees on open ground** (desktop, day, high; 91 % of pixels changed; draw calls 31 → 47; triangles 161,333 → 441,372)
![Trees on open ground](compare/11-programme/16-trees.jpg)

**Lake** (desktop, day, high; 63.4 % of pixels changed; draw calls 34 → 40; triangles 126,921 → 324,902)
![Lake](compare/11-programme/17-lake.jpg)

**People** (desktop, day, high; 76.7 % of pixels changed; draw calls 49 → 44; triangles 157,848 → 319,704)
![People](compare/11-programme/18-people.jpg)

**Car** (desktop, day, high; 69.3 % of pixels changed; draw calls 58 → 69; triangles 180,462 → 484,961)
![Car](compare/11-programme/19-car.jpg)

**College buses** (desktop, day, high; 40.4 % of pixels changed; draw calls 69 → 71; triangles 181,081 → 438,513)
![College buses](compare/11-programme/20-buses.jpg)

**Road** (desktop, day, high; 80.4 % of pixels changed; draw calls 57 → 67; triangles 166,058 → 438,492)
![Road](compare/11-programme/21-road.jpg)

**Clay court** (desktop, day, high; 77.3 % of pixels changed; draw calls 37 → 51; triangles 144,015 → 353,852)
![Clay court](compare/11-programme/22-clay.jpg)

**Phone, plaza** (phone, day, low; 50.9 % of pixels changed; draw calls 48 → 52; triangles 65,429 → 153,007)
![Phone, plaza](compare/11-programme/23-phone-plaza.jpg)

**Phone, over the campus** (phone, day, low; 78.3 % of pixels changed; draw calls 51 → 60; triangles 70,905 → 160,322)
![Phone, over the campus](compare/11-programme/24-phone-campus.jpg)

**Phone, golden hour** (phone, golden, low; 97.4 % of pixels changed; draw calls 52 → 60; triangles 68,104 → 137,603)
![Phone, golden hour](compare/11-programme/25-phone-golden.jpg)

**Phone, night** (phone, night, low; 98.7 % of pixels changed; draw calls 51; triangles 65,908 → 150,967)
![Phone, night](compare/11-programme/26-phone-night.jpg)

## Buildings, landmarks, street furniture

**Halls and courts from the south-east** (desktop, day, high; 5.7 % of pixels changed; draw calls 61 → 62; triangles 168,228 → 214,356)
![Halls and courts from the south-east](compare/1-buildings/01-campus.jpg)

**Building 13: arches with depth, plaster, drips** (desktop, day, high; 32.3 % of pixels changed; draw calls 50 → 51; triangles 152,765 → 202,569)
![Building 13: arches with depth, plaster, drips](compare/1-buildings/02-facade.jpg)

**Building 13: porch and lettering** (desktop, day, high; 26.7 % of pixels changed; draw calls 52 → 53; triangles 156,890 → 209,966)
![Building 13: porch and lettering](compare/1-buildings/03-entrance.jpg)

**Window and sill from close by** (desktop, day, high; 65 % of pixels changed; draw calls 50 → 51; triangles 153,478 → 204,850)
![Window and sill from close by](compare/1-buildings/04-sill.jpg)

**Rooms behind the arches** (desktop, day, high; 47.1 % of pixels changed; draw calls 49 → 50; triangles 153,307 → 203,111)
![Rooms behind the arches](compare/1-buildings/05-corridor.jpg)

**Roofs, parapets and tanks** (desktop, day, high; 28 % of pixels changed; draw calls 50 → 51; triangles 153,697 → 205,293)
![Roofs, parapets and tanks](compare/1-buildings/06-roofs.jpg)

**Glass front** (desktop, day, high; 16.2 % of pixels changed; draw calls 44; triangles 155,512 → 204,112)
![Glass front](compare/1-buildings/07-blue-building.jpg)

**Hostel** (desktop, day, high; 7.3 % of pixels changed; draw calls 45 → 46; triangles 153,113 → 202,805)
![Hostel](compare/1-buildings/08-hostel.jpg)

**Food Mess, arches and plaster** (desktop, day, high; 3.2 % of pixels changed; draw calls 42; triangles 148,450 → 183,926)
![Food Mess, arches and plaster](compare/1-buildings/09-mess.jpg)

**Domed pavilion** (desktop, day, high; 11.5 % of pixels changed; draw calls 45 → 46; triangles 155,053 → 208,841)
![Domed pavilion](compare/1-buildings/10-pavilion.jpg)

**Obelisk** (desktop, day, high; 11.1 % of pixels changed; draw calls 49 → 50; triangles 157,898 → 214,822)
![Obelisk](compare/1-buildings/11-obelisk.jpg)

**Compound wall and street lamp** (desktop, day, high; 1.1 % of pixels changed; draw calls 42; triangles 160,897 → 200,873)
![Compound wall and street lamp](compare/1-buildings/12-wall.jpg)

**Bench** (desktop, day, high; 5.3 % of pixels changed; draw calls 41; triangles 194,170 → 234,422)
![Bench](compare/1-buildings/13-bench.jpg)

**Planter and kerb** (desktop, day, high; 21.4 % of pixels changed; draw calls 48 → 49; triangles 151,651 → 201,455)
![Planter and kerb](compare/1-buildings/14-planter.jpg)

**Building 13 on a phone** (phone, day, low; 31.8 % of pixels changed; draw calls 49 → 50; triangles 63,082 → 74,808)
![Building 13 on a phone](compare/1-buildings/15-phone-facade.jpg)

## Light and shadows

**The campus from the air: sun, sky light and haze** (desktop, day, high; 87.4 % of pixels changed; draw calls 62 → 65; triangles 194,521 → 194,531)
![The campus from the air: sun, sky light and haze](compare/2-light/01-aerial-day.jpg)

**The campus from the air at dusk** (desktop, dusk, high; 82.8 % of pixels changed; draw calls 64 → 66; triangles 194,717 → 194,531)
![The campus from the air at dusk](compare/2-light/02-aerial-dusk.jpg)

**Shadows on the plaza** (desktop, day, high; 87.6 % of pixels changed; draw calls 55 → 63; triangles 213,220 → 218,912)
![Shadows on the plaza](compare/2-light/03-plaza-day.jpg)

**Low sun on the plaza** (desktop, dusk, high; 93.1 % of pixels changed; draw calls 65 → 105; triangles 236,045 → 462,135)
![Low sun on the plaza](compare/2-light/04-plaza-dusk.jpg)

**Lamps and lit rooms** (desktop, night, high; 77.2 % of pixels changed; draw calls 64 → 101; triangles 234,532 → 459,759)
![Lamps and lit rooms](compare/2-light/05-plaza-night.jpg)

**Dark corners inside the porch** (desktop, day, high; 49.1 % of pixels changed; draw calls 53 → 88; triangles 206,452 → 411,672)
![Dark corners inside the porch](compare/2-light/06-arcade.jpg)

**Shadows on the avenue** (desktop, day, high; 80.9 % of pixels changed; draw calls 41 → 81; triangles 206,977 → 418,641)
![Shadows on the avenue](compare/2-light/07-avenue-day.jpg)

**Street lamps on the avenue** (desktop, night, high; 90.8 % of pixels changed; draw calls 43 → 79; triangles 202,539 → 411,917)
![Street lamps on the avenue](compare/2-light/08-avenue-night.jpg)

**What the glass front mirrors** (desktop, day, high; 73.5 % of pixels changed; draw calls 41 → 78; triangles 198,188 → 406,708)
![What the glass front mirrors](compare/2-light/09-glass.jpg)

**Shade under a parked car** (desktop, day, high; 73.2 % of pixels changed; draw calls 59 → 96; triangles 231,104 → 445,887)
![Shade under a parked car](compare/2-light/10-contact.jpg)

**Phone, day** (phone, day, low; 48.4 % of pixels changed; draw calls 50 → 75; triangles 75,848 → 144,382)
![Phone, day](compare/2-light/11-phone-day.jpg)

**Phone, night** (phone, night, low; 72.4 % of pixels changed; draw calls 52; triangles 74,474 → 74,286)
![Phone, night](compare/2-light/12-phone-night.jpg)

## Plants

**Avenue trees** (desktop, day, high; 45.2 % of pixels changed; draw calls 79 → 60; triangles 432,434 → 402,549)
![Avenue trees](compare/3-plants/01-avenue.jpg)

**Palms on the median** (desktop, day, high; 54 % of pixels changed; draw calls 53 → 46; triangles 219,875 → 227,117)
![Palms on the median](compare/3-plants/02-palms.jpg)

**Trees on open ground** (desktop, day, high; 28.9 % of pixels changed; draw calls 63 → 41; triangles 402,139 → 374,907)
![Trees on open ground](compare/3-plants/03-trees.jpg)

**Leaves of a crown** (desktop, day, high; 54.8 % of pixels changed; draw calls 67 → 60; triangles 231,292 → 229,658)
![Leaves of a crown](compare/3-plants/04-crown.jpg)

**Shrubs in the beds** (desktop, day, high; 28.2 % of pixels changed; draw calls 62 → 56; triangles 215,174 → 228,684)
![Shrubs in the beds](compare/3-plants/05-shrubs.jpg)

**Plaza trees in planters** (desktop, day, high; 29.9 % of pixels changed; draw calls 58 → 51; triangles 208,337 → 211,316)
![Plaza trees in planters](compare/3-plants/06-plaza-trees.jpg)

**Blades of grass** (desktop, day, high; 36.6 % of pixels changed; draw calls 63 → 56; triangles 215,189 → 230,206)
![Blades of grass](compare/3-plants/07-grass.jpg)

**Reeds at the lake** (desktop, day, high; 70.7 % of pixels changed; draw calls 57 → 34; triangles 335,977 → 289,913)
![Reeds at the lake](compare/3-plants/08-reeds.jpg)

**Woods from above** (desktop, day, high; 41.8 % of pixels changed; draw calls 71 → 61; triangles 213,639 → 125,181)
![Woods from above](compare/3-plants/09-woods.jpg)

**Low sun through the leaves** (desktop, golden, high; 35.9 % of pixels changed; draw calls 110 → 87; triangles 445,893 → 392,820)
![Low sun through the leaves](compare/3-plants/10-golden.jpg)

**Avenue on a phone** (phone, day, low; 26.3 % of pixels changed; draw calls 61 → 45; triangles 126,411 → 133,219)
![Avenue on a phone](compare/3-plants/11-phone.jpg)

## People

**Group in conversation** (desktop, day, high; 10.2 % of pixels changed; draw calls 54 → 53; triangles 223,315 → 261,287)
![Group in conversation](compare/4-people/01-group.jpg)

**Group at the obelisk** (desktop, day, high; 10 % of pixels changed; draw calls 54 → 53; triangles 222,593 → 260,793)
![Group at the obelisk](compare/4-people/02-obelisk.jpg)

**Group at the pavilion** (desktop, day, high; 12.6 % of pixels changed; draw calls 56 → 55; triangles 223,246 → 247,763)
![Group at the pavilion](compare/4-people/03-pavilion.jpg)

**Clothes and hair from close by** (desktop, day, high; 33.9 % of pixels changed; draw calls 52 → 53; triangles 216,855 → 239,082)
![Clothes and hair from close by](compare/4-people/04-close.jpg)

**Beside the bus yard** (desktop, day, high; 8.7 % of pixels changed; draw calls 72 → 71; triangles 370,298 → 402,403)
![Beside the bus yard](compare/4-people/05-yard.jpg)

**Seated on a bench** (desktop, day, high; 3.4 % of pixels changed; draw calls 61 → 60; triangles 472,005 → 486,875)
![Seated on a bench](compare/4-people/06-bench.jpg)

**Crowd at a distance** (desktop, day, high; 1.9 % of pixels changed; draw calls 59 → 58; triangles 206,127 → 216,480)
![Crowd at a distance](compare/4-people/07-plaza.jpg)

**Group on a phone** (phone, day, low; 19.8 % of pixels changed; draw calls 38; triangles 75,801 → 80,309)
![Group on a phone](compare/4-people/08-phone.jpg)

## Vehicles

**Parked car** (desktop, day, high; 15.3 % of pixels changed; draw calls 79 → 76; triangles 433,126 → 425,980)
![Parked car](compare/5-vehicles/01-car.jpg)

**Wheel, lamps and panels** (desktop, day, high; 24.6 % of pixels changed; draw calls 64 → 61; triangles 247,148 → 240,002)
![Wheel, lamps and panels](compare/5-vehicles/02-car-close.jpg)

**College buses in the yard** (desktop, day, high; 12.2 % of pixels changed; draw calls 85 → 77; triangles 330,040 → 364,734)
![College buses in the yard](compare/5-vehicles/03-buses.jpg)

**Front of a bus** (desktop, day, high; 25.9 % of pixels changed; draw calls 58 → 52; triangles 341,014 → 368,762)
![Front of a bus](compare/5-vehicles/04-bus-front.jpg)

**Windows and band of a bus** (desktop, day, high; 38 % of pixels changed; draw calls 60 → 52; triangles 224,926 → 250,802)
![Windows and band of a bus](compare/5-vehicles/05-bus-close.jpg)

**Motorbikes outside the gate** (desktop, day, high; 8.1 % of pixels changed; draw calls 50 → 40; triangles 310,459 → 364,307)
![Motorbikes outside the gate](compare/5-vehicles/06-motorbikes.jpg)

**One motorbike from close by** (desktop, day, high; 22.5 % of pixels changed; draw calls 37 → 33; triangles 184,826 → 230,400)
![One motorbike from close by](compare/5-vehicles/07-motorbike-close.jpg)

**Second parked car** (desktop, day, high; 10.7 % of pixels changed; draw calls 64 → 61; triangles 337,469 → 344,801)
![Second parked car](compare/5-vehicles/08-second-car.jpg)

**Yard and avenue from above** (desktop, day, high; 6.1 % of pixels changed; draw calls 65 → 56; triangles 324,868 → 306,692)
![Yard and avenue from above](compare/5-vehicles/09-above.jpg)

**Buses on a phone** (phone, day, low; 15.9 % of pixels changed; draw calls 44 → 41; triangles 75,064 → 79,264)
![Buses on a phone](compare/5-vehicles/10-phone.jpg)

## Ground and roads

**Road: bays, joints, tyre bands, verge** (desktop, day, high; 19.8 % of pixels changed; draw calls 74 → 64; triangles 368,392 → 375,996)
![Road: bays, joints, tyre bands, verge](compare/6-ground/01-lane.jpg)

**Road from close by** (desktop, day, high; 35.2 % of pixels changed; draw calls 51 → 42; triangles 225,192 → 232,796)
![Road from close by](compare/6-ground/02-lane-close.jpg)

**Junction from above** (desktop, day, high; 43.2 % of pixels changed; draw calls 36 → 29; triangles 135,300 → 142,942)
![Junction from above](compare/6-ground/03-junction.jpg)

**Edge of the road and soil** (desktop, day, high; 31.9 % of pixels changed; draw calls 37 → 29; triangles 206,364 → 214,004)
![Edge of the road and soil](compare/6-ground/04-verge.jpg)

**Slabs of the plaza** (desktop, day, high; 13.7 % of pixels changed; draw calls 52 → 44; triangles 257,580 → 265,205)
![Slabs of the plaza](compare/6-ground/05-plaza.jpg)

**Turf against paving** (desktop, day, high; 19.3 % of pixels changed; draw calls 53 → 44; triangles 211,520 → 219,145)
![Turf against paving](compare/6-ground/06-turf.jpg)

**Clay court** (desktop, day, high; 8.2 % of pixels changed; draw calls 56 → 49; triangles 298,457 → 305,998)
![Clay court](compare/6-ground/07-clay.jpg)

**Where buses park** (desktop, day, high; 37.2 % of pixels changed; draw calls 64 → 55; triangles 370,058 → 377,676)
![Where buses park](compare/6-ground/08-bays.jpg)

**Sandy track and bare ground** (desktop, day, high; 24.3 % of pixels changed; draw calls 49 → 43; triangles 287,497 → 295,168)
![Sandy track and bare ground](compare/6-ground/09-yard.jpg)

**Shore of the lake** (desktop, day, high; 56.9 % of pixels changed; draw calls 35 → 29; triangles 215,539 → 223,224)
![Shore of the lake](compare/6-ground/10-shore.jpg)

**Land around the campus** (desktop, day, high; 52.7 % of pixels changed; draw calls 63 → 50; triangles 129,467 → 136,937)
![Land around the campus](compare/6-ground/11-land.jpg)

**Road on a phone** (phone, day, low; 14.1 % of pixels changed; draw calls 54 → 47; triangles 141,231 → 146,518)
![Road on a phone](compare/6-ground/12-phone.jpg)

## Sky, wind and water

**Sky over the plaza** (desktop, day, high; 7.1 % of pixels changed; draw calls 70; triangles 342,729)
![Sky over the plaza](compare/7-atmosphere/01-plaza-day.jpg)

**Clouds and far land** (desktop, day, high; 12.4 % of pixels changed; draw calls 70; triangles 241,018)
![Clouds and far land](compare/7-atmosphere/02-overview-day.jpg)

**Noon** (desktop, noon, high; 5.4 % of pixels changed; draw calls 71; triangles 409,612)
![Noon](compare/7-atmosphere/03-noon.jpg)

**Clouds at golden hour** (desktop, golden, high; 27.2 % of pixels changed; draw calls 71; triangles 242,510)
![Clouds at golden hour](compare/7-atmosphere/04-overview-golden.jpg)

**Dust in the low sun** (desktop, golden, high; 10.9 % of pixels changed; draw calls 67; triangles 381,615)
![Dust in the low sun](compare/7-atmosphere/05-dust-golden.jpg)

**Dusk** (desktop, dusk, high; 11.9 % of pixels changed; draw calls 75; triangles 347,757)
![Dusk](compare/7-atmosphere/06-plaza-dusk.jpg)

**Dust behind the pavilion** (desktop, dusk, high; 8 % of pixels changed; draw calls 50; triangles 258,407)
![Dust behind the pavilion](compare/7-atmosphere/07-dust-dusk.jpg)

**Clouds by moonlight** (desktop, night, high; 12.3 % of pixels changed; draw calls 51 → 49; triangles 140,849 → 140,249)
![Clouds by moonlight](compare/7-atmosphere/08-overview-night.jpg)

**Clouds and trees in the glass front** (desktop, day, high; 6.5 % of pixels changed; draw calls 49; triangles 273,626)
![Clouds and trees in the glass front](compare/7-atmosphere/09-glass.jpg)

**Ripples and mirrored clouds** (desktop, day, high; 32.1 % of pixels changed; draw calls 34; triangles 257,076)
![Ripples and mirrored clouds](compare/7-atmosphere/10-lake.jpg)

**Ripples at golden hour** (desktop, golden, high; 49.8 % of pixels changed; draw calls 38; triangles 280,006)
![Ripples at golden hour](compare/7-atmosphere/11-lake-golden.jpg)

**Pond from above** (desktop, day, high; 8.8 % of pixels changed; draw calls 19; triangles 88,852)
![Pond from above](compare/7-atmosphere/12-lake-above.jpg)

**Phone, day** (phone, day, low; 3 % of pixels changed; draw calls 52; triangles 150,731)
![Phone, day](compare/7-atmosphere/13-phone-day.jpg)

**Phone, golden hour** (phone, golden, low; 24.3 % of pixels changed; draw calls 55; triangles 129,185)
![Phone, golden hour](compare/7-atmosphere/14-phone-golden.jpg)

## Performance: nothing may look different

<details><summary>19 pairs</summary>

**High-altitude aerial view** (desktop, day, high; 0.6 % of pixels changed; draw calls 50 → 48; triangles 136,937 → 138,939)
![High-altitude aerial view](compare/8-performance/01-aerial.jpg)

**Medium-distance campus overview** (desktop, day, high; 0.1 % of pixels changed; draw calls 45 → 43; triangles 136,894 → 138,896)
![Medium-distance campus overview](compare/8-performance/02-campus.jpg)

**Street-level walking perspective** (desktop, day, high; 0 % of pixels changed; draw calls 71 → 69; triangles 411,989 → 416,115)
![Street-level walking perspective](compare/8-performance/03-street.jpg)

**Close-up building facade** (desktop, day, high; 0 % of pixels changed; draw calls 41 → 39; triangles 173,512 → 175,730)
![Close-up building facade](compare/8-performance/04-facade.jpg)

**Building entrance** (desktop, day, high; 0.1 % of pixels changed; draw calls 44 → 42; triangles 227,750 → 229,968)
![Building entrance](compare/8-performance/05-entrance.jpg)

**Road and vehicle interaction** (desktop, day, high; 0 % of pixels changed; draw calls 67 → 65; triangles 394,667 → 398,793)
![Road and vehicle interaction](compare/8-performance/06-road.jpg)

**Vegetation close-up** (desktop, day, high; 0.3 % of pixels changed; draw calls 44 → 43; triangles 399,208 → 403,408)
![Vegetation close-up](compare/8-performance/07-vegetation.jpg)

**Golden-hour lighting** (desktop, golden, high; 0 % of pixels changed; draw calls 51 → 49; triangles 200,781 → 202,999)
![Golden-hour lighting](compare/8-performance/08-golden-hour.jpg)

**Night lighting** (desktop, night, high; 0 % of pixels changed; draw calls 48 → 46; triangles 238,386 → 240,172)
![Night lighting](compare/8-performance/09-night.jpg)

**Mobile viewport** (phone, day, low; 0 % of pixels changed; draw calls 56 → 55; triangles 153,706 → 155,366)
![Mobile viewport](compare/8-performance/10-phone.jpg)

**Avenue** (desktop, day, high; 0.2 % of pixels changed; draw calls 45 → 44; triangles 363,148 → 367,348)
![Avenue](compare/8-performance/11-avenue.jpg)

**Gate** (desktop, day, high; 0 % of pixels changed; draw calls 57 → 55; triangles 195,967 → 198,185)
![Gate](compare/8-performance/12-gate.jpg)

**Sports ground** (desktop, day, high; 0 % of pixels changed; draw calls 61 → 59; triangles 250,532 → 254,658)
![Sports ground](compare/8-performance/13-sports.jpg)

**Low sun** (desktop, dusk, high; 0 % of pixels changed; draw calls 75 → 73; triangles 347,757 → 351,883)
![Low sun](compare/8-performance/14-dusk.jpg)

**Water** (desktop, day, high; 0 % of pixels changed; draw calls 34; triangles 257,076 → 257,508)
![Water](compare/8-performance/15-lake.jpg)

**People** (desktop, day, high; 0 % of pixels changed; draw calls 40 → 39; triangles 266,472 → 268,764)
![People](compare/8-performance/16-group.jpg)

**Vehicles** (desktop, day, high; 0 % of pixels changed; draw calls 66 → 64; triangles 372,227 → 376,353)
![Vehicles](compare/8-performance/17-buses.jpg)

**Phone, street** (phone, day, low; 0 % of pixels changed; draw calls 53 → 51; triangles 152,237 → 153,823)
![Phone, street](compare/8-performance/18-phone-street.jpg)

**Phone, night** (phone, night, low; 0 % of pixels changed; draw calls 33 → 31; triangles 82,285 → 84,071)
![Phone, night](compare/8-performance/19-phone-night.jpg)

</details>

## Main gate

**Main gate from the side** (desktop, day, high; 54.3 % of pixels changed; draw calls 48 → 51; triangles 291,552 → 300,814)
![Main gate from the side](compare/9-entrance/01-side.jpg)

**Main gate from the front** (desktop, day, high; 51.1 % of pixels changed; draw calls 56 → 60; triangles 294,257 → 290,895)
![Main gate from the front](compare/9-entrance/02-front.jpg)

**Leaf of the gate** (desktop, day, high; 60.5 % of pixels changed; draw calls 57 → 60; triangles 290,173 → 304,475)
![Leaf of the gate](compare/9-entrance/03-leaf.jpg)

**Guard room** (desktop, day, high; 60.3 % of pixels changed; draw calls 57 → 60; triangles 298,663 → 314,317)
![Guard room](compare/9-entrance/04-room.jpg)

**Guard at the northern opening** (desktop, day, high; 65.5 % of pixels changed; draw calls 56 → 59; triangles 270,442 → 286,096)
![Guard at the northern opening](compare/9-entrance/05-guard.jpg)

**Second guard, porch and yard gate** (desktop, day, high; 62.2 % of pixels changed; draw calls 42 → 45; triangles 277,824 → 262,966)
![Second guard, porch and yard gate](compare/9-entrance/06-porch.jpg)

**Boards on the verge** (desktop, day, high; 47.5 % of pixels changed; draw calls 53 → 57; triangles 260,849 → 268,331)
![Boards on the verge](compare/9-entrance/07-boards.jpg)

**Green wall and motorbikes** (desktop, day, high; 46.1 % of pixels changed; draw calls 32 → 35; triangles 292,560 → 288,772)
![Green wall and motorbikes](compare/9-entrance/08-wall.jpg)

**Forecourt from above** (desktop, day, high; 39.6 % of pixels changed; draw calls 52 → 56; triangles 189,717 → 198,483)
![Forecourt from above](compare/9-entrance/09-above.jpg)

**Main gate from inside** (desktop, day, high; 11.9 % of pixels changed; draw calls 39 → 43; triangles 359,776 → 369,108)
![Main gate from inside](compare/9-entrance/10-inside.jpg)

**Golden hour** (desktop, golden, high; 56.6 % of pixels changed; draw calls 62 → 65; triangles 396,628 → 407,804)
![Golden hour](compare/9-entrance/11-golden.jpg)

**Night** (desktop, night, high; 37.1 % of pixels changed; draw calls 45 → 48; triangles 289,920 → 299,182)
![Night](compare/9-entrance/12-night.jpg)

**Phone** (phone, day, low; 53.2 % of pixels changed; draw calls 35 → 36; triangles 90,248 → 89,736)
![Phone](compare/9-entrance/13-phone.jpg)

## Visual check

**Land beyond the map, from the air** (desktop, day, high; 21.7 % of pixels changed; draw calls 48 → 57; triangles 138,939 → 205,813)
![Land beyond the map, from the air](compare/9-check/01-aerial.jpg)

**Land beyond the map, over the campus** (desktop, day, high; 9.3 % of pixels changed; draw calls 43 → 49; triangles 138,896 → 203,670)
![Land beyond the map, over the campus](compare/9-check/02-campus.jpg)

**Land beyond the map, from the north-west** (desktop, day, high; 14.6 % of pixels changed; draw calls 48 → 57; triangles 138,939 → 195,413)
![Land beyond the map, from the north-west](compare/9-check/03-north-west.jpg)

**Towns to the east, from the gate roof** (desktop, day, high; 19.3 % of pixels changed; draw calls 34 → 44; triangles 250,722 → 281,239)
![Towns to the east, from the gate roof](compare/9-check/04-gate-roof.jpg)

**Buildings outside the campus** (desktop, day, high; 29.9 % of pixels changed; draw calls 31 → 35; triangles 231,974 → 281,264)
![Buildings outside the campus](compare/9-check/05-outside.jpg)

**Marsh, from the roof of building 20** (desktop, day, high; 21.5 % of pixels changed; draw calls 33 → 37; triangles 177,140 → 221,364)
![Marsh, from the roof of building 20](compare/9-check/06-marsh.jpg)

**Marsh, from straight above** (desktop, day, high; 30.7 % of pixels changed; draw calls 30 → 35; triangles 122,449 → 172,243)
![Marsh, from straight above](compare/9-check/07-marsh-above.jpg)

**Marsh, from near the ground** (desktop, day, high; 32.3 % of pixels changed; draw calls 28 → 32; triangles 194,344 → 238,568)
![Marsh, from near the ground](compare/9-check/08-marsh-near.jpg)

**Road over the paving of the plaza** (desktop, day, high; 0.6 % of pixels changed; draw calls 65 → 69; triangles 398,793 → 443,017)
![Road over the paving of the plaza](compare/9-check/09-junction.jpg)

**Marsh and towns, golden hour** (desktop, golden, high; 14.8 % of pixels changed; draw calls 31 → 35; triangles 174,518 → 218,742)
![Marsh and towns, golden hour](compare/9-check/10-golden.jpg)

**Night, from the air** (desktop, night, high; 18.6 % of pixels changed; draw calls 47 → 56; triangles 138,123 → 204,997)
![Night, from the air](compare/9-check/11-night-air.jpg)

**Night, over the campus** (desktop, night, high; 6.3 % of pixels changed; draw calls 42 → 48; triangles 138,080 → 202,854)
![Night, over the campus](compare/9-check/12-night-campus.jpg)

**Night, on the plaza** (desktop, night, high; 0.3 % of pixels changed; draw calls 65 → 69; triangles 380,898 → 425,122)
![Night, on the plaza](compare/9-check/13-night-plaza.jpg)

**Shadow of the flag on the grass, night** (desktop, night, high; 0 % of pixels changed; draw calls 41 → 45; triangles 257,899 → 295,713)
![Shadow of the flag on the grass, night](compare/9-check/14-flag-shade.jpg)

**Phone, over the campus** (phone, day, low; 3.4 % of pixels changed; draw calls 55 → 59; triangles 155,366 → 157,980)
![Phone, over the campus](compare/9-check/15-phone.jpg)

**Phone, from the air** (phone, day, low; 14.1 % of pixels changed; draw calls 44 → 51; triangles 87,067 → 91,580)
![Phone, from the air](compare/9-check/16-phone-air.jpg)

## Final pass

**Jets of the water channel** (desktop, day, high; 2.8 % of pixels changed; draw calls 42 → 43; triangles 279,435 → 284,255)
![Jets of the water channel](compare/10-final/01-jets.jpg)

**Water channel, golden hour** (desktop, golden, high; 1.4 % of pixels changed; draw calls 43 → 44; triangles 256,586 → 261,372)
![Water channel, golden hour](compare/10-final/02-channel.jpg)

**Dirt in the joints of the paving** (desktop, day, high; 1.3 % of pixels changed; draw calls 72 → 73; triangles 376,231 → 381,493)
![Dirt in the joints of the paving](compare/10-final/03-paving.jpg)

**Dirt in the joints at eye level** (desktop, day, high; 1 % of pixels changed; draw calls 47 → 48; triangles 307,662 → 312,414)
![Dirt in the joints at eye level](compare/10-final/04-paving-near.jpg)

**Edge of the strip along the lake** (desktop, day, high; 8.2 % of pixels changed; draw calls 31 → 32; triangles 326,138 → 332,340)
![Edge of the strip along the lake](compare/10-final/05-shore.jpg)

**Edge of the strip along the lake, from above** (desktop, day, high; 4.7 % of pixels changed; draw calls 24 → 25; triangles 144,550 → 149,664)
![Edge of the strip along the lake, from above](compare/10-final/06-shore-above.jpg)

**Blades of grass that hung in the air at the wall** (desktop, day, high; 10.5 % of pixels changed; draw calls 39 → 40; triangles 329,944 → 334,888)
![Blades of grass that hung in the air at the wall](compare/10-final/07-blades.jpg)

**Blades of grass under a palm** (desktop, day, high; 0.7 % of pixels changed; draw calls 49 → 50; triangles 279,431 → 284,387)
![Blades of grass under a palm](compare/10-final/08-blades-court.jpg)

**Square blocks of light in the shade of trees** (desktop, day, high, enlarged 3.8x; 1.2 % of pixels changed; draw calls 53 → 54; triangles 440,450 → 447,502)
![Square blocks of light in the shade of trees](compare/10-final/09-dapple.jpg)

**Stepped edges of columns and arches** (desktop, day, high, enlarged 3.8x; 1 % of pixels changed; draw calls 67 → 68; triangles 411,777 → 416,971)
![Stepped edges of columns and arches](compare/10-final/10-corners.jpg)

**Dashed dark lines along inner corners** (desktop, day, high, enlarged 3.8x; 1.4 % of pixels changed; draw calls 42 → 43; triangles 206,312 → 211,358)
![Dashed dark lines along inner corners](compare/10-final/11-dashes.jpg)

**Rooms behind the arches of the court** (desktop, day, high, enlarged 2.7x; 19.4 % of pixels changed; draw calls 70 → 71; triangles 389,410 → 394,196)
![Rooms behind the arches of the court](compare/10-final/12-rooms.jpg)

**Fork and bark** (desktop, day, high; 2.7 % of pixels changed; draw calls 48 → 49; triangles 440,776 → 448,644)
![Fork and bark](compare/10-final/13-trunk.jpg)

**Soil and foot of a tree** (desktop, day, high; 2.2 % of pixels changed; draw calls 35 → 36; triangles 277,322 → 282,946)
![Soil and foot of a tree](compare/10-final/14-soil.jpg)

**Trunks of the royal palms** (desktop, day, high; 0.5 % of pixels changed; draw calls 49 → 50; triangles 468,478 → 475,802)
![Trunks of the royal palms](compare/10-final/15-palms.jpg)

**Dark dots on blossom** (desktop, day, high, enlarged 2.9x; 6.5 % of pixels changed; draw calls 37 → 38; triangles 355,770 → 361,870)
![Dark dots on blossom](compare/10-final/16-petals.jpg)

**Net that ended in open threads** (desktop, day, high; 22.9 % of pixels changed; draw calls 56 → 57; triangles 397,271 → 402,351)
![Net that ended in open threads](compare/10-final/17-net.jpg)

**Letters at night** (desktop, night, high; 0.8 % of pixels changed; draw calls 63 → 64; triangles 445,511 → 450,807)
![Letters at night](compare/10-final/18-sign-night.jpg)

**Main road outside, from the east** (desktop, day, high; 0.6 % of pixels changed; draw calls 64 → 65; triangles 300,325 → 305,519)
![Main road outside, from the east](compare/10-final/19-road.jpg)

**Main road outside, dusk** (desktop, dusk, high; 0.7 % of pixels changed; draw calls 49 → 50; triangles 202,806 → 207,558)
![Main road outside, dusk](compare/10-final/20-road-dusk.jpg)

**Main road outside, night** (desktop, night, high; 1.1 % of pixels changed; draw calls 52 → 53; triangles 301,342 → 306,638)
![Main road outside, night](compare/10-final/21-road-night.jpg)

**Grass on a phone** (phone, day, low; 3.2 % of pixels changed; draw calls 35 → 36; triangles 109,886 → 112,196)
![Grass on a phone](compare/10-final/22-phone-grass.jpg)

**Jets on a phone** (phone, day, low; 0.8 % of pixels changed; draw calls 29 → 30; triangles 83,447 → 85,549)
![Jets on a phone](compare/10-final/23-phone-jets.jpg)

**Single blades on short turf, on a phone** (phone, day, low, enlarged 1.6x; 2.7 % of pixels changed; draw calls 29 → 30; triangles 84,682 → 86,784)
![Single blades on short turf, on a phone](compare/10-final/24-phone-turf.jpg)

## Optimisation: two samples in place of four on sharp displays

**Edges on a sharp display** (desktop at 2x, day, high, enlarged 2.0x; 0.4 % of pixels changed; draw calls 43; triangles 216,334)
![Edges on a sharp display](compare/11-optimisation/20-sharp-edges.jpg)

**Leaves and lamp on a sharp display** (desktop at 2x, day, high, enlarged 2.0x; 1.1 % of pixels changed; draw calls 51; triangles 516,050)
![Leaves and lamp on a sharp display](compare/11-optimisation/21-sharp-leaves.jpg)

## Without a graphics card: the detail the app chooses by itself

**Aerial** (desktop, day, no graphics card; 14 % of pixels changed; 2,214 → 406 ms a picture; draw calls 58 → 54; triangles 210,565 → 97,307)
![Aerial](compare/12-software/01-aerial.jpg)

**Campus** (desktop, day, no graphics card; 19.1 % of pixels changed; 1,945 → 476 ms a picture; draw calls 50 → 46; triangles 208,422 → 91,982)
![Campus](compare/12-software/02-campus.jpg)

**Street** (desktop, day, no graphics card; 5.7 % of pixels changed; 2,085 → 475 ms a picture; draw calls 54 → 43; triangles 316,019 → 100,261)
![Street](compare/12-software/03-street.jpg)

**Gate** (desktop, day, no graphics card; 9.5 % of pixels changed; 2,251 → 477 ms a picture; draw calls 65 → 49; triangles 248,993 → 89,477)
![Gate](compare/12-software/04-gate.jpg)

**Lake** (desktop, day, no graphics card; 11.7 % of pixels changed)
![Lake](compare/12-software/05-lake.jpg)

## The camera behind walker and bus

**Pier of the main gate behind the walker** (desktop, day, high, on foot; 87.4 % of pixels changed; draw calls 38; triangles 311,602 → 305,317)
![Pier of the main gate behind the walker](compare/12-camera/01-gate-pier.jpg)

**Admissions board** (desktop, day, high, on foot; 83.5 % of pixels changed; draw calls 39 → 37; triangles 252,490 → 250,791)
![Admissions board](compare/12-camera/02-board.jpg)

**Obelisk** (desktop, day, high, on foot; 83.3 % of pixels changed; draw calls 46 → 45; triangles 292,646 → 316,411)
![Obelisk](compare/12-camera/03-obelisk.jpg)

**White wall of the sports courts** (desktop, day, high, on foot; 80.7 % of pixels changed; draw calls 54; triangles 287,632 → 295,393)
![White wall of the sports courts](compare/12-camera/04-court-wall.jpg)

**Shelter at the entrance** (desktop, day, high, on foot; 94.9 % of pixels changed; draw calls 39 → 35; triangles 296,287 → 280,703)
![Shelter at the entrance](compare/12-camera/05-shelter.jpg)

**Compound wall: seen over from higher up** (desktop, day, high, on foot; 62.4 % of pixels changed; draw calls 60; triangles 288,787 → 286,652)
![Compound wall: seen over from higher up](compare/12-camera/06-compound-wall.jpg)

**Bus that has just passed the main gate** (desktop, day, high, driving the bus; 82 % of pixels changed; draw calls 36; triangles 235,097 → 250,452)
![Bus that has just passed the main gate](compare/12-camera/07-bus.jpg)

**Pier of the main gate on a phone** (phone, day, low, on foot; 74.5 % of pixels changed; draw calls 21 → 20; triangles 69,711 → 68,992)
![Pier of the main gate on a phone](compare/12-camera/08-phone.jpg)
