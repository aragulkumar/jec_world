# What the campus video shows

The owner supplied a 75-second video of the college on 2026-12-25 and allowed it to be used as a **reference** for the model. The video and its frames are private: they are ignored by Git, never published and never used as textures. This page records what was read from it, with the time in seconds, so every modelled detail can be traced. Colours are approximate because the clips are colour-graded.

Positions come from the overhead view at 34.3 s, fitted to the OSM outlines, and are stored in `data/landmarks.json`: about 3 m accuracy in plan, about 20 % in height.

## Buildings

North is `-Z`. "Arcade" means the pattern shared by most blocks: bays about 3.8 m wide, each with a **pair of round-arched openings** on every floor, slim pilasters between bays, about 1.2 bay widths from floor to floor (about 4.2 m), a plain parapet band above the top arches, and **towers one level taller** with paired arches and usually a low gable. White roof rooms stand behind the towers. Between towers, a pale onion-shaped finial sits on the parapet above each pilaster. Porticoes are one storey, 5–6 bays wide, on thick columns, with a flat roof and a low pediment in the front edge.

| No. | What is seen | Seen at |
| --- | --- | --- |
| 5, 9 | Arcade, 3 levels, cream to pale yellow, white pilasters and finials. Towers at both ends (2–3 bays) and centre (3 bays). Portico on the plaza side (S). End walls white, with paired arches near the front corner. | 12.5, 16.8, 20.5, 21.8, 61.6, 65.2 |
| 13, 14 | As 5 and 9, facing the plaza (portico N). White end walls and towers. | 12.5, 61.6, 63.5 |
| 15 | **West side** (plaza): arcade in cream with white pilasters and finials, three towers with white roof rooms, portico in the centre, dark door in the north tower. **East side** (gate): dark maroon, 3 levels of narrow windows between pale vertical fins, three taller maroon towers. | 18.8 (west); 46.6, 52.8, 55.0 (east) |
| 12 | Arcade, all white, 25 bays, towers with gables at both ends only, dark doorways in the towers, portico S with a dark blue board: "JEPPIAAR UNIVERSITY / SCHOOL OF ENGINEERING & TECHNOLOGY". | 30.5, 32.6, 36.4, 37.4 |
| 16 | As 12, white, portico S. East end wall has blue-grey and white vertical stripes. | 36.4, 37.4, 52.8, 55.0 |
| 3, 6, 7, 2, 4 | Arcade, 3 levels, **pink** walls with darker pilasters, finials and gabled towers. Only roofs and upper walls are visible. | 20.5, 37.4, 61.6, 65.2 |
| 8 | East side: blue glass curtain wall in a square grid, white edge strips. Open ground floor on white columns. In the centre a round tower: three glass bands between white rings and strips, then a lantern under a wide white disc and a low dome. At each end a white frame with one tall arched opening between two tall narrow ones. White roof, set-back upper block. Four flagpoles in front. | 12.5, 14.0, 16.8, 67.4, 69.5 |
| 20 | Four wings round a courtyard, 3 levels. East front: very pale pink with tall dark window slots about 5 m apart running through all levels, taller plain centre, and a glazed porch about 23 m wide on white columns with a gold square panel and a green and white U-shaped emblem. Red letters "JEPPIAAR UNIVERSITY" on the roof edge of the north half. Other faces and courtyard: white with rows of small paired windows. | 22.4, 23.4, 24.6, 25.4, 26.6 |
| 20, courtyard | A cricket ground: red soil and patchy grass, pitch near the centre, practice nets in the south-west corner, floodlight masts at the corners. It replaces the lawns and paths mapped in OSM. | 25.4, 26.6, 34.3 |
| 21 | One storey, white, flat roof with railings and outside stairs; a small round kiosk with a white dome on ochre columns stands on the roof. | 22.4, 23.4, 24.6 |
| 18 | One tall storey, large weathered flat roof with rows of bare column stubs, round arches along the walls, portico on the east. | 26.6, 34.3, 61.6 |
| 19 | Plain weathered block against the west side of 20. | 25.4, 34.3 |
| 1 | Plain 3-storey blocks with small square windows and thin shades. South part beige, the rest white, small portico on the east side. | 1.8, 52.8 |

Tower and level counts are used for drawing only. `floors` in `data/buildings.json` stays as the owner supplied it.

## Grounds

- **Main gate** (1.8, 50.6, 52.8, 55.0, 60.2; now modelled after the street pictures below): white ribbed pillars, flat white beam, red block letters JEPPIAAR facing out, two openings with tall black gates with gold ornaments, a dark door in the centre pillar and in the north pillar, planters by the north door, small lamps under the letters. An older still at 73.0 shows yellow letters; the drone clips show red.
- **Avenue** (4.0, 46.6, 50.6, 55.0): two pale concrete carriageways, a grass median with royal palms about 5 m apart, kerbs striped dark green and cream, a low white wall with dark posts on the north, a hedge fence and wild green on the south. Outside the gate, a solar lamp with panels like petals.
- **Plaza** (12.5, 14.0, 16.8, 20.5, 21.8, 34.3, 58.0, 61.6, 63.5): bands of green turf and pale stone. White dome on columns with square pergola frames on a stepped white platform, steps on the west; a sloping water channel with a line of jets, white tiles and yellow-green shrubs; a tall tapered pale-blue tiled obelisk with a wire globe; a dark stone platform with steps, red letters JEPPIAAR facing east, and a tall mast with the Indian flag. Low dark kerb walls, trees in square planters along both long sides, slim two-arm lamps. The paving has patches where many joints are dark with dirt, seen from above as short dashes in both directions (12.5, 20.5).
- **Sports** (24.6, 28.5, 29.4, 32.6, 33.2, 36.4): striped football turf with white markings and a tall net fence, metal-roofed shelters on its north side, three red clay courts, blue and teal practice nets, a grass practice area with a white screen wall, bare ground.

## Main gate, from two street pictures

On 2026-12-26 the owner supplied two Google Street View pictures of the gate (taken April 2026), one from the front and one from the side. They are private references like the video. Where they differ from the video they are followed, because they are newer. Sizes were worked out from both views together: about 0.3 m on the gate itself, about 1 m further out.

- **Gate:** piers clad in white ribbed sheet, a flat canopy reaching out like wings, red letters on it, small lamps along its edge, a lamp under the beam of the northern opening.
- **Leaves:** black iron with 20 bars, gilded lattice at both edges, rings in the middle and under the curved top rail, a medallion, curls along the top. The southern pair and one northern leaf are shut, the other northern leaf stands open outwards.
- **Rooms:** a guard room in the middle pier with a barred door and a window at the back; stools and a white plastic chair beside it. In the northern pier a second room up two steps, with flower pots.
- **Before the gate:** grey gravel, loose between the wheel tracks. South: a verge with a kerb, a board with the courses on offer and a red board of the National Cadet Corps. In the middle a tall white pole on a green and white base. North: a wall of artificial green with the orange letters #JEPPIAAR EDUCITY, a black gate to the bus yard, motorbikes in a row.
- **Inside, north of the drive:** a vaulted shelter of white tubes, partly roofed.
- **People:** two guards in blue polo shirts with a small white emblem and a card, dark trousers and caps.
- **Left out:** telephone numbers and emblems on the boards; the auto-rickshaw, the car and all but eight of the motorbikes (the owner's vehicle rules); faces.
- **Invented:** that the leaves are swung open for whoever comes, and what the guards do.

## Planting

What the video shows in general; single plants are not surveyed, and no species is confirmed.

- **Planters on the plaza** (12.5, 14.0, 16.8, 20.5): small trees of about 5 to 8 m with open crowns, dark olive green with yellowish parts, branches visible between the leaves, crowns nearly touching. A few are thin or bare.
- **Avenue median** (4.0, 46.6, 50.6): young palms about 4 m tall in all, about as high as a bus: a short, swollen, pale trunk, a green shaft and arching feather fronds.
- **South of the avenue** (4.0, 50.6, 52.8, 55.0): dense light-green scrub and large dark-green shade trees with sunlit tops. Some trees near the gate are full of yellow blossom (50.6, 52.8).
- **Drive to the University Building** (22.4, 24.6): a marsh of tall, dense reeds and low scrub beside it, small palms along it.

## Life

- College buses: orange-yellow, dark window band, pale grey roof with yellow edges, white JEPPIAAR on the top of the windscreen, long mirrors. They run in convoys along the avenue and the plaza roads and park on the open ground north of the avenue.
- Orange-yellow auto-rickshaws, motorbikes, cars and small white campus buggies. Students in groups on the plaza and the avenue. Pigeons over the plaza.
- **Not all of this is modelled.** The owner's rule of 2026-12-26 goes before the video: inside the campus the model has only the college buses and at most three cars. Eight student motorbikes stand outside the main gate. No motorbike, bicycle or auto-rickshaw is parked inside or drives by itself; only a visitor can bring one in.

## Left out on purpose

- Faces, the statue's likeness, portraits on posters and buses.
- The white building with sports courts at 38–42 s: the University Building is visible behind it, so it lies east of the campus boundary and stays plain surroundings.
- The two-storey glass building north of the avenue (1.8, 4.0, 52.8): now drawn. It matches the footprints `way/1067904831` and `way/1067904832`; the owner approved adding it on 2026-12-25 without a number or a name. West part: grey panel frame round a long dark window, shop windows with coloured posters, white base wall, dark doorway with steps. East part: white, one long window to the avenue and one to the gate, an awning.
