# Open points

As of 2026-12-27, after the follow-ups of the realism programme. Start here when the work goes on.

## To run again

The last change, level ground cut into smaller triangles, came after the full test run.

1. Browser suite, 81 tests: `E2E_GPU=gl`, then `vulkan`, then `swiftshader` with `pnpm exec playwright test`. It last passed in full on `13c72e4`.
2. Speed and memory with the 6,000 added triangles: `pnpm qa:bench --against <older build>`, phone profile first.
3. `pnpm qa:processor` and its pairs (`reports/visual-qa/realism/compare/12-software`): taken before that change.
4. A data test for `cutUp`: no side too long, same area, neighbours meet. It once ran without end on triangles with two equal long sides.
5. More places without a graphics card: from a vehicle, from medium height, at night, and with high detail chosen.

## Known flaws

- Without a graphics card walking is not smooth, about two pictures a second.
- Pressed against the compound wall, only the hair of the walker shows above it.
- People: hair is one smooth shape, faces do not move, steps shuffle beside a passing bus.
- Vehicles: steering wheels do not turn, doors do not open, nobody rides along, headlamp beams pass through walls.
- Plants: on phones trees change over as fine dots; bare branches stay when a crown makes way for the camera; their shadows do not move in the wind.
- "JEPPIAAR" over the main gate reads mirrored from inside.
- Lines show where the edges of roads meet at a junction. The far shore is not mirrored in ponds.
- Buildings outside the campus share one kind of window.
- No physical phone has been measured.

## For the owner to check

- Course names and the code 1306 on the admissions board were read from a small picture.
- The avenue is one way as the map has it, in along the south and out along the north; in the video buses leave along the south.
- The drain by the avenue, corners of junctions, parking bays and the swinging gate leaves are estimates.
