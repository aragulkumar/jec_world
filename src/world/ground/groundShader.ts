/**
 * Everything level that people walk and drive on: open ground, lawns, artificial grass, roads and
 * paving. What a place is made of comes from the same table as the walls (materials/kinds.ts), how
 * it is worn from the plan picture (groundMap.ts). All patterns are laid out in metres of the world,
 * so neighbouring pieces meet without a seam and nothing swims when the viewer moves.
 *
 * Open ground works out its own soil, sand and grass at every place. Made ground lies on top of it and
 * lets it creep in over its edges, so that nothing ends in a straight, clean line.
 *
 * Asked to, the same materials picture themselves from above instead: their colour, and how tall
 * grass grows on them (ground/overhead.ts).
 */
import * as THREE from 'three'
import { surroundings } from '../../data/surroundings'
import { COLORS } from '../config'
import { SURROUND_M } from '../light/state'
import { KIND_COUNT, KIND_STEPS, kindIndex, type KindName } from '../materials/kinds'
import { patchMaterial } from '../materials/patch'
import { SURFACE } from '../materials/surfaceMaps'
import { surfaceUniforms } from '../materials/surfaceShader'
import { GROUND_MAP_GLSL, groundMapUniforms } from './groundMap'
import { RIPPLE_GLSL } from './ripples'

/** Height of grass that the picture from above can tell at most. */
export const GRASS_TOP_M = 0.5

export const groundUniforms = {
  ...surfaceUniforms,
  ...groundMapUniforms,
  /** 1 while the picture from above is taken */
  fromAbove: { value: 0 },
}

/** Width of the soft edge where the map of the surroundings runs out. */
const FADE_M = 260
/** From where the land melts into the haze for good, and where it ends. */
const MELT_M = 7000
export const HORIZON_M = 13000

const is = (...names: KindName[]) => `(${names.map((name) => `groundKind == ${kindIndex(name)}`).join(' || ')})`
const vec3 = (color: string) => {
  const { r, g, b } = new THREE.Color(color)
  return `vec3(${[r, g, b].map((value) => value.toFixed(4)).join(', ')})`
}
const { minX, maxX, minZ, maxZ } = surroundings.meta.extent

const VERTEX_PARS = /* glsl */ `
attribute vec4 laid;
varying vec4 vLaid;
varying vec3 vUp;`

const VERTEX_MAIN = /* glsl */ `
vLaid = laid;
vUp = mat3(modelMatrix) * objectNormal;`

const PARS = /* glsl */ `
uniform vec4 surfaceKinds[${KIND_COUNT * 2}];
uniform float fromAbove;
uniform float uTime;
varying vec4 vLaid;
varying vec3 vUp;
${GROUND_MAP_GLSL}
${RIPPLE_GLSL}

const vec3 SAND = ${vec3(COLORS.sandTrack)};
const vec3 CLAY = ${vec3(COLORS.clay)};
const vec3 STONE = ${vec3(COLORS.gravel)};
const vec3 WATER = vec3(0.02, 0.027, 0.02);

/** Share of a pixel covered by a line whose middle runs \`off\` metres away. */
float lineOn(float off, float wide, float pixel) {
  return clamp((0.5 * (wide + pixel) - off) / pixel, 0.0, 1.0) * min(1.0, wide / pixel);
}`

/**
 * Leaves behind in main(): groundSlope (bends the normal), groundRough, groundGrass (share under
 * grass) and groundTall (its height in metres).
 */
const COLOR = /* glsl */ `
float groundCode = vColor.a * ${KIND_STEPS}.0;
diffuseColor.a = 1.0;
int groundKind = int(groundCode);
float groundWear = clamp((groundCode - float(groundKind) - 0.01) / 0.98, 0.0, 1.0);
vec4 groundFine = surfaceKinds[groundKind * 2];
vec4 groundTable = surfaceKinds[groundKind * 2 + 1];
vec2 groundAt = vPlace.xz;
vec2 groundSlope = vec2(0.0);
float groundRough = groundTable.x;
float groundGrass = 0.0;
float groundTall = 0.0;
vec3 groundUp = vUp;
{
  vec3 told = diffuseColor.rgb;
  bool natural = ${is('open', 'land', 'lawn', 'water', 'marsh', 'shore')};
  bool upright = abs(vUp.y) < 0.5;
  // Derivatives are taken here for all that follows; behind a condition they are undefined.
  vec2 px = dFdx(groundAt);
  vec2 py = dFdy(groundAt);
  vec2 laidX = dFdx(vLaid.xy);
  vec2 laidY = dFdy(vLaid.xy);
  /** metres of ground in one pixel, the long way */
  float pixel = max(length(px), length(py));
  vec2 laidPixel = max(abs(laidX) + abs(laidY), vec2(0.0004));
  /** 1 beside the viewer, 0 where single blotches and grains can no longer be told apart */
  float near = 1.0 - smoothstep(0.12, 0.55, pixel);
  /** the same for the grain of the surface maps, whose repeat would show from above */
  float close = 1.0 - smoothstep(0.03, 0.17, pixel);
  /** 1 on the land outside the campus */
  float beyond = smoothstep(-0.12, -0.3, vPlace.y);

  // Noise of three sizes. Each lies at its own angle and is pushed about a little by the one before, so that no repeat shows.
  vec4 broad = macroOnce(vec2(0.8 * groundAt.x - 0.6 * groundAt.y, 0.6 * groundAt.x + 0.8 * groundAt.y) / 139.0 + 0.21, pixel / 139.0);
  vec4 middle = macroOnce((groundAt + (broad.xy - 0.5) * 13.0) / 31.0 + 0.4, pixel / 31.0);
  vec4 small = vec4(0.5);
  if (near > 0.0) small = mix(small, macroOnce(vec2(0.6 * groundAt.x + 0.8 * groundAt.y, 0.6 * groundAt.y - 0.8 * groundAt.x) / 5.3 + middle.yx * 0.2, pixel / 5.3), near);

  vec4 plan = planAt(groundAt);
  /** metres from the edge of made ground, negative on it */
  // Marks within a sports ground are none of the pieces that the picture knows.
  float edge = natural ? plan.x : plan.x > 0.8 ? -4.0 : min(plan.x, 0.0);
  float across = 0.0;
  if (${is('asphalt')}) {
    // Roads outside the campus know their own width.
    across = abs(vLaid.y - 0.5 * vLaid.w);
    edge = across - 0.5 * vLaid.w;
    vec2 past = abs(groundAt - vec2(${((minX + maxX) / 2).toFixed(1)}, ${((minZ + maxZ) / 2).toFixed(1)})) - vec2(${((maxX - minX) / 2 - FADE_M).toFixed(1)}, ${((maxZ - minZ) / 2 - FADE_M).toFixed(1)});
    edge += 3.0 * smoothstep(0.4, 1.0, length(max(past, 0.0)) / ${FADE_M.toFixed(1)});
  }
  /** metres by which an edge wanders to and fro */
  float ragged = (small.x - 0.5) * 0.9 + (middle.y - 0.5) * 0.8;

  vec3 openColor = vec3(0.0);
  vec2 openSlope = vec2(0.0);
  float openRough = 1.0;
  if (natural || edge > -0.9) {
    Detail blades = Detail(vec2(0.0), 1.0, 1.0);
    Detail earth = blades;
    if (near > 0.0) {
      blades = detailAt(groundAt, ${SURFACE.turf.toFixed(1)}, 1.3);
      earth = detailAt(groundAt + 3.1, ${SURFACE.soil.toFixed(1)}, 2.3);
      blades.tone = mix(1.0, blades.tone, close);
      earth.tone = mix(1.0, earth.tone, close);
    }

    /** how well things grow here, about -1 to 1, and how dry the soil is */
    float thrive = (broad.y - 0.5) * 1.7 + (middle.x - 0.5) * 1.7 + (small.y - 0.5) * 0.9 + 0.04;
    float dry = 0.55 + (broad.x - 0.5) * 1.5 + (middle.y - 0.5) * 0.7;
    if (beyond > 0.0) {
      vec4 vast = macroOnce(groundAt / 1310.0 + 0.4, pixel / 1310.0);
      thrive += ((vast.x - 0.5) * 3.0 + (vast.y - 0.5) * 1.6) * beyond;
      dry += (vast.y - 0.5) * -1.6 * beyond;
    }
    float litter = 0.0;
    #ifdef FINE_LIGHT
    {
      // Under trees lie leaves, and little grows.
      vec2 spot = groundAt / ${(SURROUND_M * 2).toFixed(1)} + 0.5;
      if (max(abs(spot.x - 0.5), abs(spot.y - 0.5)) < 0.5) litter = textureLod(floorMap, spot, 0.0).a;
      litter *= 1.0 - beyond;
    }
    #endif
    /** bare sand of tracks and yards, and the worn strip beside roads and along walls */
    float sandy = smoothstep(0.55, -0.55, plan.y + ragged * 1.5);
    float trodden = smoothstep(1.7, 0.15, edge + ragged * 0.7);
    float foot = exp(-plan.z / 0.4) * (1.0 - beyond);

    vec3 soil = mix(vec3(0.205, 0.147, 0.094), vec3(0.355, 0.276, 0.195), clamp(dry, 0.0, 1.0));
    if (${is('land', 'lawn')}) {
      float green = clamp((told.g - told.r) * 14.0 + 0.5, 0.0, 1.0);
      soil = mix(soil, told, 0.6);
      thrive = green * 1.15 - 0.55 + thrive * 0.8 + (${is('lawn')} ? 0.9 : 0.0);
      sandy = 0.0;
      litter = 0.0;
    } else if (${is('marsh', 'shore')}) {
      thrive += 0.7;
      soil = vec3(0.075, 0.062, 0.042);
      sandy = 0.0;
    }
    soil *= 0.86 + 0.28 * middle.x;
    soil = mix(soil, vec3(0.12, 0.078, 0.042) * (0.55 + 0.9 * small.w), clamp(litter * 1.1 + (small.x - 0.5) * 0.8 * litter, 0.0, 0.75));
    soil = mix(soil, SAND * (0.7 + 0.26 * middle.x + 0.34 * broad.x) * mix(vec3(0.97, 1.0, 1.04), vec3(1.03, 1.0, 0.94), broad.y), max(sandy * 0.9, trodden * 0.6));
    thrive -= litter * 0.45 + sandy * 1.5 + trodden * 0.42 * (1.0 - sandy);

    // Wheels press two smooth ruts into a sandy track; grass holds out between and beside them.
    float rut = smoothstep(0.42, 0.14, abs(plan.w - 0.8)) * sandy;
    thrive += sandy * (smoothstep(0.35, 0.05, plan.w) * 0.55 + smoothstep(1.3, 1.9, plan.w) * 0.6) * smoothstep(0.35, 0.65, small.y * 0.5 + middle.x * 0.5);
    soil *= 1.0 + 0.1 * rut;
    // Rain runs off roads and walls: a line of weeds, and soil that is darker where it splashes.
    thrive += smoothstep(0.34, 0.12, abs(edge - 0.05)) * (small.y * 2.2 - 0.9) + foot * (small.y * 1.8 + middle.x - 1.1);
    soil *= 1.0 - 0.3 * foot;

    groundGrass = smoothstep(-0.26, 0.32, thrive + (blades.tone - 1.0) * 0.6);
    float fresh = smoothstep(0.1, 0.9, 0.45 + thrive * 0.45 + (middle.y - 0.5) * 1.1 - (dry - 0.55) * 0.5);
    vec3 grass = mix(vec3(0.225, 0.19, 0.088), vec3(0.092, 0.127, 0.038), fresh);
    if (${is('land', 'lawn')}) grass = mix(grass, told, 0.3);
    openColor = mix(soil * mix(1.0, earth.tone, groundFine.w), grass * mix(1.0, blades.tone, 0.9), groundGrass);
    openSlope = mix(earth.slope * (1.0 - 0.6 * rut), blades.slope, groundGrass) * 0.8 * near;
    // Taller where it is left alone, short where it is thin.
    groundTall = 0.34 * groundGrass * groundGrass * mix(0.3, 1.0, smoothstep(0.38, 0.62, middle.y * 0.6 + broad.x * 0.4));
    if (${is('lawn')}) groundTall *= 0.3;

    if (beyond > 0.0 && pixel > 0.4) {
      // Far off, roofs and yards show as pale patches between the green. Made up, and too far away to tell.
      vec4 country = macroOnce(groundAt / 5200.0 + 0.21, pixel / 5200.0);
      float off = smoothstep(700.0, 1500.0, length(groundAt));
      openColor = mix(openColor, vec3(0.33, 0.31, 0.27), 0.6 * off * smoothstep(0.53, 0.68, country.y) * smoothstep(0.45, 0.62, middle.w * 0.4 + broad.w * 0.6));
    }

    /** 1 under water */
    float wet = ${is('water')} ? 1.0 : 0.0;
    if (${is('marsh')}) wet = smoothstep(0.55, 0.6, broad.x * 0.45 + middle.x * 0.45 + small.x * 0.1);
    if (${is('shore')}) wet = smoothstep(0.35, -0.35, vLaid.y + ragged * 2.6);
    if (wet > 0.0) {
      openColor = mix(openColor * mix(1.0, 0.55, min(1.0, wet * 3.0)), WATER, smoothstep(0.3, 1.0, wet));
      groundGrass *= 1.0 - wet;
      groundTall *= 1.0 - wet;
      vec3 ripple = ripples(groundAt, pixel, ${is('water')} ? 0.0 : 1.0, normalize(cameraPosition - vPlace));
      openRough = mix(1.0, sqrt(sqrt(2.0 * ripple.z)), smoothstep(0.4, 0.9, wet));
      openSlope = mix(openSlope, ripple.xy, smoothstep(0.3, 0.8, wet));
    }
  }

  if (natural) {
    diffuseColor.rgb = openColor;
    groundSlope = openSlope;
    groundRough = openRough;
  } else {
    Detail fine = Detail(vec2(0.0), 1.0, 1.0);
    if (near > 0.0) {
      fine = detailAt(groundAt, groundFine.x, groundFine.y);
      fine.tone = mix(1.0, fine.tone, close);
    }
    groundSlope = fine.slope * groundFine.z * near;
    groundRough += (fine.rough - 1.0) * 0.3;
    /** how much soil lies on it */
    float dust = 0.0;
    /** how much grass comes up through it, and its blades */
    float grown = 0.0;
    Detail blades = Detail(vec2(0.0), 1.0, 1.0);

    if (upright) {
      // Rain and soil darken the sides of slabs. One too thin to see takes after the top, or it would show as a row of dots.
      float seen = 1.0 - smoothstep(0.4, 1.3, pixel / max(vLaid.w, 0.01));
      diffuseColor.rgb *= mix(1.0, 0.62 * (0.75 + 0.5 * small.x) * (0.8 + 0.4 * middle.x), seen);
      groundUp = mix(vec3(0.0, 1.0, 0.0), vUp, seen);
      edge = -1.0;
    } else if (${is('concrete', 'paving', 'drain')}) {
      bool paved = ${is('paving')};
      bool covers = ${is('drain')};
      vec2 bay = max(vLaid.zw, vec2(0.01));
      bool slabs = vLaid.z > 0.01;
      vec2 grid = vLaid.xy / bay;
      vec2 cell = floor(grid);
      /** metres to the joints beside this place */
      vec2 off = (0.5 - abs(grid - cell - 0.5)) * bay;
      float lot = slabs ? hash21(cell + 0.5) : 0.5;
      float other = slabs ? hash21(cell.yx + 17.3) : 0.5;
      diffuseColor.rgb *= mix(1.0, fine.tone, groundFine.w) * (1.0 + (middle.x - 0.5) * 0.34 + (broad.x - 0.5) * 0.3 + (small.x - 0.5) * 0.2);
      // No two casts are quite alike.
      diffuseColor.rgb *= 1.0 + (lot - 0.5) * 0.17;
      diffuseColor.rgb *= mix(vec3(1.0), vec3(1.03, 1.0, 0.95), other);

      dust = smoothstep(1.5, 0.0, -edge + ragged * 1.3) * 0.85;
      if (paved || covers) {
        dust = max(dust, 0.25 * smoothstep(0.5, 0.75, middle.y * 0.55 + broad.y * 0.45));
      } else {
        /** what wheels and wind have drawn out along the road: drifts some metres long, and fine streaks */
        vec4 drawn = macroAt(vec2(vLaid.y / 12.0, vLaid.x / 80.0) + 0.13);
        /** 0 in the middle of the road to 1 where no wheel goes; \`rut\` is where they all go */
        float idle = smoothstep(1.15, 1.75, plan.w);
        /** 0 where no lane runs, as on a court */
        float driven = smoothstep(3.6, 2.8, plan.w);
        float rut = smoothstep(0.55, 0.1, abs(plan.w - 0.8)) * clamp(0.75 + (drawn.z - 0.5) * 3.0 + (middle.x - 0.5) * 1.5, 0.0, 1.4) * groundWear;
        diffuseColor.rgb *= 1.0 + (drawn.x - 0.5) * 0.36 * (1.0 - 0.6 * idle);
        dust = max(dust, smoothstep(0.5, 0.72, drawn.y * 0.6 + middle.y * 0.4) * mix(0.3, 0.3 + 0.4 * idle, driven));
        dust *= 1.0 - 0.75 * min(rut * 2.0, 1.0);
        // Rubber darkens the two bands where tyres run and polishes them.
        diffuseColor.rgb *= 1.0 - 0.3 * min(rut, 1.0);
        groundRough -= 0.14 * min(rut, 1.0);
        // Oil has dripped along the middle of the lane, and here and there a bay was cast anew.
        diffuseColor.rgb *= 1.0 - 0.34 * groundWear * smoothstep(0.32, 0.05, plan.w) * smoothstep(0.55, 0.72, small.x * 0.6 + middle.y * 0.4);
        if (slabs && lot < 0.045) diffuseColor.rgb *= vec3(0.84, 0.85, 0.87);
      }

      if (slabs) {
        float wide = covers ? 0.022 : paved ? 0.009 : 0.013;
        float joint = max(lineOn(off.x, wide, laidPixel.x), lineOn(off.y, wide, laidPixel.y));
        float beside = exp(-min(off.x, off.y) / 0.045) * near;
        // Some joints are filled with sand, others are open and dark.
        vec3 filled = mix(diffuseColor.rgb * 0.3, SAND * 0.62, covers ? 0.0 : smoothstep(0.4, 0.65, middle.y));
        diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 - 0.13 * beside), filled, joint * 0.85);
        if (pixel < 0.02) {
          // The rims are rounded. The place in the pattern changes evenly across a joint, which the distance to it does not.
          vec2 rim = smoothstep(0.03, 0.006, off) * step(wide * 0.5, off) * sign(cell + 0.5 - grid) * smoothstep(0.012, 0.004, laidPixel) * 0.5;
          groundSlope += growth(px, py, laidX.x, laidY.x) * rim.x + growth(px, py, laidX.y, laidY.y) * rim.y;
        }
        if (covers) {
          // Two holes to lift each cover by, and every tenth one an iron grating.
          vec2 mid = abs(vLaid.xy - (cell + 0.5) * bay);
          bool grating = mod(cell.x, 10.0) == 4.0;
          float slot = grating
            ? lineOn(abs(fract(vLaid.x / 0.06) - 0.5) * 0.06, 0.03, laidPixel.x) * step(mid.y, 0.25) * step(mid.x, 0.4)
            : smoothstep(0.03, 0.02, length(max(mid - vec2(bay.x * 0.5 - 0.19, 0.03), 0.0) + max(vec2(bay.x * 0.5 - 0.21, 0.0) - mid, 0.0))) * near;
          if (grating && max(mid.x - 0.43, mid.y - 0.28) < 0.0) diffuseColor.rgb = vec3(0.075, 0.068, 0.062) * (0.7 + 0.6 * small.x);
          diffuseColor.rgb *= 1.0 - 0.85 * slot;
        }
        #ifdef FINE_LIGHT
          groundSlope += (vec2(lot, other) - 0.5) * (paved ? 0.022 : covers ? 0.05 : 0.008);
          if (lot > (paved ? 0.93 : 0.72) && !covers && pixel < 0.12) {
            // Here and there a slab has cracked: a line that wanders across it from edge to edge.
            float turn = (other - 0.5) * 1.6;
            vec2 from = vLaid.xy - (cell + 0.5 + (vec2(hash21(cell + 5.1), hash21(cell + 9.7)) - 0.5) * 0.5) * bay;
            float wander = (macroOnce(groundAt / 2.9, pixel / 2.9).x - 0.5) * 0.42;
            float split = abs(dot(from, vec2(cos(turn), sin(turn))) + wander);
            float open = lineOn(split, 0.003 + 0.004 * small.y, pixel) * smoothstep(0.3, 0.45, small.w + 0.2);
            diffuseColor.rgb *= 1.0 - 0.6 * open - 0.1 * exp(-split / 0.02) * near;
          }
          if (!paved && !covers && pixel < 0.016) {
            // The marks of the broom that roughened the wet concrete.
            float brushed = macroAt(vec2(vLaid.x / 0.8, vLaid.y / 2.6)).z - 0.5;
            diffuseColor.rgb *= 1.0 + brushed * 0.1 * (1.0 - smoothstep(0.006, 0.016, pixel));
          }
        #endif
      }
      // Walls and kerbs keep the dirt that the rain brings them.
      float foot = exp(-plan.z / 0.3);
      diffuseColor.rgb *= 1.0 - 0.32 * foot * (0.5 + small.x);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.145, 0.075), 0.35 * exp(-plan.z / 0.14) * smoothstep(0.5, 0.75, middle.x * 0.6 + small.y * 0.4));
    } else if (${is('asphalt')}) {
      float half_ = 0.5 * vLaid.w;
      float lane = abs(across - half_ * 0.5);
      float rut = smoothstep(0.55, 0.15, abs(lane - 0.8)) * (0.6 + 0.8 * middle.w);
      diffuseColor.rgb *= mix(1.0, fine.tone, groundFine.w) * (1.0 + (middle.x - 0.5) * 0.5 + (broad.x - 0.5) * 0.4) * (1.0 - 0.16 * rut);
      groundRough -= 0.1 * rut;
      dust = smoothstep(1.7, 0.0, -edge + ragged * 1.6) * 0.9;
      dust = max(dust, 0.3 * smoothstep(0.35, 0.0, across) + 0.3 * smoothstep(0.5, 0.75, middle.y));
    } else if (${is('turf')}) {
      groundGrass = 1.0;
      groundTall = groundTable.w;
      vec3 tint = vec3(1.0) + (middle.x - 0.5) * vec3(0.3, 0.2, 0.2) + (broad.x - 0.5) * vec3(0.3, 0.2, 0.25);
      diffuseColor.rgb *= tint * mix(1.0, fine.tone, groundFine.w);
      // Trodden places lie flat and look paler; the sand that holds the pile down shows through.
      float worn = smoothstep(0.54, 0.76, middle.y * 0.5 + broad.y * 0.3 + small.x * 0.2) * groundWear;
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.25 + vec3(0.035, 0.03, 0.016), worn * 0.7);
      groundTall *= 1.0 - 0.6 * worn;
      dust = smoothstep(0.5, 0.0, -edge + ragged) * 0.4;
    } else {
      // Clay, sand and gravel.
      diffuseColor.rgb *= mix(1.0, fine.tone, groundFine.w) * (1.0 + (middle.x - 0.5) * 0.34 + (broad.x - 0.5) * 0.4 + (small.x - 0.5) * 0.16);
      float worn = smoothstep(0.44, 0.7, middle.y * 0.45 + broad.y * 0.35 + small.x * 0.2);
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb, SAND, 0.45), worn * 0.7);
      // Lines of lime are scuffed by whoever runs over them.
      diffuseColor.rgb = mix(diffuseColor.rgb, CLAY, smoothstep(0.5, 0.65, told.b) * (0.12 + 0.62 * smoothstep(0.42, 0.62, small.x * 0.5 + middle.y * 0.5 + (fine.tone - 1.0) * 0.4)));
      if (${is('gravel')}) {
        // Wheels press the stone dust firm and pale. Beside their tracks crushed stone lies loose, in drifts.
        float rut = smoothstep(0.75, 0.2, abs(plan.w - 0.8));
        float loose = smoothstep(0.45, 0.6, middle.x * 0.5 + broad.y * 0.25 + small.x * 0.25) * (1.0 - 0.9 * rut);
        diffuseColor.rgb = mix(diffuseColor.rgb, told * (1.0 + 0.1 * rut), 0.35 + 0.3 * rut);
        Detail stones = Detail(vec2(0.0), 1.0, 1.0);
        if (near > 0.0) stones = detailAt(groundAt + 7.7, ${SURFACE.asphalt.toFixed(1)}, 2.7);
        float lump = clamp((stones.tone - 0.84) * 3.0, 0.0, 1.0);
        // Between the stones it is dark.
        vec3 stone = STONE * mix(0.9, 0.3 + 0.62 * stones.tone, close);
        diffuseColor.rgb = mix(diffuseColor.rgb, stone, loose * 0.85);
        groundSlope = mix(groundSlope, stones.slope * near, loose * lump);
      }
      grown = smoothstep(0.52, 0.72, broad.y * 0.55 + middle.x * 0.35 + small.y * 0.1) * groundWear * 0.75;
      blades = detailAt(groundAt, ${SURFACE.turf.toFixed(1)}, 1.3);
      dust = smoothstep(1.0, 0.0, -edge + ragged * 1.4) * 0.6;
    }

    dust = clamp(dust + (small.y - 0.5) * 0.5 * step(0.01, dust), 0.0, 0.9);
    diffuseColor.rgb = mix(diffuseColor.rgb, SAND * (0.8 + 0.4 * small.x) * mix(1.0, fine.tone, 0.5), dust * 0.62);
    groundRough += 0.1 * dust;
    if (grown > 0.0) {
      // Grass comes up through bare ground that nobody rolls.
      groundGrass = smoothstep(0.1, 0.7, grown + (blades.tone - 1.0) * 0.5 * near);
      groundTall = 0.12 * groundGrass;
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.225, 0.19, 0.088), vec3(0.11, 0.135, 0.045), middle.w) * mix(1.0, blades.tone, 0.9 * near), groundGrass);
      groundSlope = mix(groundSlope, blades.slope * 0.8 * near, groundGrass);
    }
    if (edge > -0.9) {
      // Soil has washed in over the edge, more in one place than in the next.
      float over = smoothstep(-0.13, 0.0, edge + max(ragged, -0.2) * 0.45 + (fine.tone - 1.0) * 0.08);
      diffuseColor.rgb = mix(diffuseColor.rgb, openColor, over);
      groundSlope = mix(groundSlope, openSlope, over);
      groundRough = mix(groundRough, 1.0, over);
      groundGrass = ${is('turf')} ? mix(1.0, groundGrass, over) : groundGrass * over;
      groundTall = ${is('turf')} ? groundTall : groundTall * over * 0.6;
    }
  }
}

if (fromAbove > 0.5) {
  gl_FragColor = vec4(sqrt(clamp(diffuseColor.rgb, 0.0, 1.0)), groundTall / ${GRASS_TOP_M.toFixed(2)});
  return;
}`

const NORMAL = /* glsl */ `
normal = normalize(normalize((viewMatrix * vec4(groundUp, 0.0)).xyz) - (viewMatrix * vec4(groundSlope.x, 0.0, groundSlope.y, 0.0)).xyz);`

const LIGHT = /* glsl */ `
if (groundGrass > 0.0) {
  vec3 eye = normalize(cameraPosition - vPlace);
  float toward = dot(normalize(eye.xz + 0.0001), normalize(sunWay.xz + 0.0001)) * (1.0 - abs(eye.y));
  // With the sun behind the viewer no shade shows between the blades. Against the light it does, and their tips glow.
  reflectedLight.directDiffuse *= 1.0 + 0.3 * groundGrass * toward;
  reflectedLight.directDiffuse += directLight.color * RECIPROCAL_PI * diffuseColor.rgb * vec3(1.3, 1.2, 0.4) * (groundGrass * max(-toward, 0.0) * 0.3);
  reflectedLight.directSpecular *= 1.0 - 0.85 * groundGrass;
  reflectedLight.indirectSpecular *= 1.0 - 0.7 * groundGrass;
}`

const OUTPUT = /* glsl */ `
if (length(vPlace.xz) > ${MELT_M.toFixed(1)}) outgoingLight = mix(outgoingLight, skyAt(vec3(vPlace.x - cameraPosition.x, 0.0, vPlace.z - cameraPosition.z), 1.5), smoothstep(${MELT_M.toFixed(1)}, ${(HORIZON_M * 0.93).toFixed(1)}, length(vPlace.xz)));`

/** For geometry of a Mesher that has slabs `laid`. */
export function groundMaterial() {
  // The highest layer is drawn first and stays, also where the depth buffer cannot tell two apart.
  const material = new THREE.MeshStandardMaterial({ depthFunc: THREE.LessDepth, vertexColors: true })
  material.userData.ground = true
  return patchMaterial(material, {
    key: 'ground',
    uniforms: groundUniforms,
    vertexPars: VERTEX_PARS,
    vertexMain: VERTEX_MAIN,
    fragmentPars: PARS,
    sun: { facing: 'vUp' },
    color: COLOR,
    rough: 'roughnessFactor = clamp(groundRough, 0.05, 1.0);',
    normal: NORMAL,
    light: LIGHT,
    output: OUTPUT,
  })
}
