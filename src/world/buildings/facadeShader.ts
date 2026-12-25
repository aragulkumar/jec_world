/**
 * Shader code of the building walls. Every arch and window is a real recess, found by following the
 * view line through the wall, with its own light and shade, and the thin mouldings, sills and
 * pilasters throw shadows that are worked out from the sun and not read from a shadow map. So whole
 * rows of arcades stay crisp near and far without a triangle, and fade to an even tone where they get
 * smaller than a pixel.
 *
 * Table layout, OPENING_SLOTS vec4 per opening:
 * size (half width, height, sill, pair offset), wall (level, head radius, reveal, kind),
 * inner (rgb, corridor depth), trim (rgb, ledge height),
 * extra (shade overhang, cladding panel height, moulding height, half width of the pilasters).
 */
import { SURFACE_COLOR, SURFACE_LIMIT, SURFACE_PARS, SURFACE_VERTEX_MAIN, SURFACE_VERTEX_PARS } from '../materials/surfaceShader'
import { OPENING_SLOTS, openingTable, PANE_M } from './openings'

export const TABLE = openingTable()

/** How far the thin parts stand out of the wall, in metres. */
const PROUD = { ledge: 0.07, band: 0.035, shade: 0.5, pilaster: 0.3, coping: 0.09 }

export const FACADE_VERTEX_PARS = /* glsl */ `${SURFACE_VERTEX_PARS}
attribute vec4 facade;
varying vec4 vFacade;`

export const FACADE_VERTEX_MAIN = /* glsl */ `${SURFACE_VERTEX_MAIN}
vFacade = facade;`

export const FACADE_PARS = /* glsl */ `${SURFACE_PARS}
varying vec4 vFacade;
uniform vec4 facadeTable[${TABLE.length}];
/** share of rooms with their lamps on, and how bright those are */
uniform vec2 facadeLamp;

struct FacadeOpening { vec4 size; vec4 wall; vec4 inner; vec4 trim; vec4 extra; float headY; float period; float share; };

/** Light that a white surface facing n sends back under the open sky. */
vec3 openLight(vec3 n) {
  #if NUM_HEMI_LIGHTS > 0
    return mix(hemisphereLights[0].groundColor, hemisphereLights[0].skyColor, 0.5 + 0.5 * n.y) * RECIPROCAL_PI;
  #else
    return vec3(0.0);
  #endif
}

/** Colour and direction of the sun in world axes. */
vec3 sunRay(out vec3 direction) {
  #if NUM_DIR_LIGHTS > 0
    direction = (vec4(directionalLights[0].direction, 0.0) * viewMatrix).xyz;
    return directionalLights[0].color * RECIPROCAL_PI;
  #else
    direction = vec3(0.0, 1.0, 0.0);
    return vec3(0.0);
  #endif
}

/** Share of a window of width w around x that lies in strips of the given half width, at both offsets in every period. */
float facadeShare(float x, float period, float offset, float extent, float w) {
  vec2 e = vec2(x - 0.5 * w, x + 0.5 * w) / period + 0.5;
  vec2 n = floor(e);
  vec2 l = (e - n - 0.5) * period;
  vec2 m = n * 4.0 * extent + clamp(l + offset, -extent, extent) + clamp(l - offset, -extent, extent);
  return (m.y - m.x) * (offset > 0.0 ? 1.0 : 0.5) / w;
}

/** 1 inside any opening of the row, 0 outside, with a soft edge. q is measured from the bay centre and the floor. */
float facadeHole(vec2 q, FacadeOpening o, float soft) {
  float x = abs(abs(q.x - o.period * floor(q.x / o.period + 0.5)) - o.size.w);
  float d = max(x - o.size.x, max(o.size.z - q.y, q.y - o.size.z - o.size.y));
  if (q.y > o.headY) d = max(d, length(vec2(x, q.y - o.headY)) - o.wall.y);
  return smoothstep(soft, -soft, d);
}

/** Distance from the rim of the opening, positive on the wall, and the way straight out of it. */
vec3 facadeRim(vec2 p, FacadeOpening o) {
  float side = p.x < 0.0 ? -1.0 : 1.0;
  vec2 q = vec2(abs(p.x) - o.size.x, max(o.size.z - p.y, p.y - o.size.z - o.size.y));
  if (o.wall.y < 50.0 && p.y > o.headY) {
    vec2 h = vec2(p.x, p.y - o.headY);
    float reach = length(h);
    if (reach - o.wall.y > q.x) return vec3(reach - o.wall.y, h / max(reach, 0.001));
    return vec3(q.x, side, 0.0);
  }
  float up = o.size.z > p.y ? -1.0 : 1.0;
  if (q.x > 0.0 && q.y > 0.0) return vec3(length(q), normalize(q) * vec2(side, up));
  return q.x > q.y ? vec3(q.x, side, 0.0) : vec3(q.y, 0.0, up);
}

/** Shadow under a level ledge that stands \`proud\` of the wall; \`below\` is measured down from its lower edge. */
float facadeLedge(float below, float proud, vec3 sun, float blur) {
  float drop = proud * max(sun.y, 0.0) / max(sun.z, 0.03);
  // The sun is a disc, so the shadow frays with distance; along a wall it hardly shows.
  float soft = blur + below * 0.02;
  return clamp((drop - below) / (2.0 * soft) + 0.5, 0.0, 1.0) * clamp(below / (2.0 * blur) + 0.5, 0.0, 1.0) * smoothstep(0.04, 0.24, sun.z);
}

/** Sun that falls through the openings onto a surface behind the wall face. p is (x from the bay centre, y above the floor, depth); n is in wall axes. */
float facadeSun(vec3 p, vec3 n, vec3 sun, FacadeOpening o) {
  float facing = dot(n, sun);
  if (sun.z < 0.03 || facing <= 0.0) return 0.0;
  // The jambs and the pilasters beside them keep out light that runs along the wall.
  float entry = 1.0 - abs(sun.x) / sun.z * (o.wall.z + 0.3) / (2.0 * o.size.x);
  if (entry <= 0.0) return 0.0;
  return facing * facadeHole(p.xy + sun.xy / sun.z * p.z, o, 0.012 + p.z * 0.012) * min(1.0, entry * 1.5);
}

/** Colour of the lamps of one room: mostly white tubes, some warm bulbs. */
vec3 facadeTint(float pick) { return pick < 0.72 ? mix(vec3(0.8, 0.93, 1.0), vec3(1.0, 0.94, 0.84), pick / 0.72) : vec3(1.0, 0.72, 0.42); }

/** What a flat pane mirrors: the sky above an uneven tree line, the dark ground below it. */
vec3 facadeMirror(vec3 dir) {
  float around = atan(dir.z, dir.x);
  float trees = 0.05 + 0.16 * macroAt(vec2(around * 0.9, 0.31)).y + 0.05 * macroAt(vec2(around * 4.0, 0.77)).x;
  vec3 above = openLight(vec3(0.0, 1.0, 0.0)) * mix(1.35, 0.75, smoothstep(0.0, 0.7, dir.y));
  vec3 below = openLight(vec3(0.0, -1.0, 0.0)) * vec3(0.16, 0.2, 0.12);
  return mix(below, above, smoothstep(trees - 0.02, trees + 0.02, dir.y));
}

/** What is seen through an opening at \`local\` (from its centre and the floor) along the view line. */
vec3 facadeBehind(vec2 local, float side, vec2 cell, vec3 paint, float sunShade, vec2 foot, FacadeOpening o) {
  vec3 outward = normalize(vWallNormal);
  vec3 across = normalize(vec3(outward.z, 0.0, -outward.x));
  vec3 ray = normalize(vWallPosition - cameraPosition);
  vec2 slope = vec2(dot(ray, across), ray.y) / max(-dot(ray, outward), 0.05);
  float shift = side * o.size.w;
  vec3 sunWay;
  vec3 sunColor = sunRay(sunWay) * sunShade;
  vec3 sun = vec3(dot(sunWay, across), sunWay.y, dot(sunWay, outward));
  // The outside as an opening sees it: the sky from below, the sunlit ground from above.
  vec3 fromSky = openLight(normalize(outward + vec3(0.0, 0.8, 0.0)));
  vec3 fromGround = openLight(normalize(outward - vec3(0.0, 0.8, 0.0)));

  // Depth at which the view line meets a jamb, the ledge or the head of the opening.
  float leave = 1000.0;
  vec3 n = vec3(0.0, 0.0, 1.0);
  if (abs(slope.x) > 0.0001) {
    leave = (sign(slope.x) * o.size.x - local.x) / slope.x;
    n = vec3(-sign(slope.x), 0.0, 0.0);
  }
  if (slope.y < -0.0001) {
    float z = (o.size.z - local.y) / slope.y;
    if (z < leave) { leave = z; n = vec3(0.0, 1.0, 0.0); }
  }
  if (o.wall.y > 50.0) {
    float z = (o.size.z + o.size.y - local.y) / max(slope.y, 0.0001);
    if (slope.y > 0.0001 && z < leave) { leave = z; n = vec3(0.0, -1.0, 0.0); }
  } else {
    vec2 c = vec2(local.x, local.y - o.headY);
    float qa = max(dot(slope, slope), 0.000001);
    float qb = dot(c, slope);
    float disc = qb * qb - qa * (dot(c, c) - o.wall.y * o.wall.y);
    if (disc > 0.0) {
      float z = (sqrt(disc) - qb) / qa;
      vec2 hit = c + slope * z;
      if (z > 0.0 && z < leave && hit.y > 0.0) { leave = z; n = vec3(-hit / o.wall.y, 0.0); }
    }
  }

  float pick = hash21(cell + 17.3);
  float lit = pick < facadeLamp.x ? facadeLamp.y * (0.55 + 0.9 * hash21(cell + 5.7)) : 0.0;
  vec3 lamp = facadeTint(hash21(floor(cell / vec2(3.0, 1.0)) + 31.0)) * lit;
  if (leave < o.wall.z) {
    // Inside of the wall: jamb, sill or head, its front edge rounded and its depth in shade.
    vec3 p = vec3(local + slope * leave, leave);
    p.x += shift;
    float deep = leave / o.wall.z;
    vec3 albedo = n.y > 0.5 ? o.trim.rgb * 0.86 : paint;
    n = normalize(n + vec3(0.0, 0.0, 1.2 * edgeRound(leave, 0.05, max(foot.x, foot.y))));
    float open = mix(0.6, 0.22, deep) * (n.y < -0.5 ? 0.62 : 1.0);
    vec3 light = mix(fromGround, fromSky, clamp(0.5 + 0.5 * n.y + 0.2, 0.0, 1.0)) * open + sunColor * facadeSun(p, n, sun, o);
    return albedo * light + albedo * lamp * 0.2 * deep;
  }

  if (o.wall.w > 0.5 && o.wall.w < 1.5) {
    // A window: frame, one mullion and a transom, and tinted glass in front of a dim room.
    vec2 h = local + slope * o.wall.z;
    float edge = min(o.size.x - abs(h.x), min(h.y - o.size.z, o.size.z + o.size.y - h.y));
    float rail = abs(h.y - o.size.z - o.size.y * 0.7);
    float bar = min(min(edge, abs(h.x) + 0.02), rail + 0.03);
    float wood = 1.0 - smoothstep(0.055 - foot.x, 0.055 + foot.x, bar);
    float sunIn = facadeSun(vec3(h.x + shift, h.y, o.wall.z), vec3(0.0, 0.0, 1.0), sun, o);
    float top = o.size.z + o.size.y - h.y;
    float open = 0.62 * (0.45 + 0.55 * smoothstep(0.0, 0.5, top)) * (0.7 + 0.3 * smoothstep(0.0, 0.3, o.size.x - abs(h.x)));
    vec3 light = mix(fromGround, fromSky, 0.6) * open + sunColor * sunIn;
    float glance = pow(1.0 - clamp(-dot(ray, outward), 0.0, 1.0), 5.0);
    vec3 face = normalize(outward + 0.03 * (across * (hash21(cell + step(0.0, h.x)) - 0.5) + vec3(0.0, hash21(cell + 9.0) - 0.5, 0.0)));
    vec3 mirror = facadeMirror(reflect(ray, face)) * open * 1.5;
    // Half-drawn curtains in some rooms, and the grey of the room behind.
    float drawn = hash21(cell + 41.0);
    float cloth = drawn < 0.35 ? smoothstep(0.02, -0.02, abs(h.x) - o.size.x * (0.2 + drawn)) : drawn < 0.5 ? 1.0 : 0.0;
    vec3 room = o.inner.rgb * mix(0.25, 0.5, smoothstep(0.2, 1.0, top)) + (1.0 - cloth) * 0.12;
    vec3 pane = room * light * 0.55 + mirror * (0.05 + 0.9 * glance) + lamp * (0.4 + 0.5 * room);
    vec3 frame = o.trim.rgb * light * (0.75 + 0.25 * smoothstep(0.0, 0.05, bar));
    return mix(pane, frame, wood);
  }

  if (o.wall.w > 2.5) {
    // Tinted mirror glass. Every pane hangs at its own slight angle, which breaks up the image.
    vec2 h = local + slope * o.wall.z;
    vec2 pane = cell;
    vec2 seam = vec2(1000.0);
    float line = 0.0;
    if (o.size.y > ${(PANE_M * 2).toFixed(2)}) {
      float wide = o.size.x > 0.6 ? o.size.x : 1000.0;
      pane = vec2(cell.x * 7.0 + floor(h.x / wide), floor(h.y / ${PANE_M.toFixed(2)}));
      seam = vec2(abs(fract(h.x / wide + 0.5) - 0.5) * wide, abs(fract(h.y / ${PANE_M.toFixed(2)} + 0.5) - 0.5) * ${PANE_M.toFixed(2)});
      line = max(facadeShare(h.x + 0.5 * wide, wide, 0.0, 0.03, foot.x), facadeShare(h.y, ${PANE_M.toFixed(2)}, 0.0, 0.03, foot.y));
    }
    float near = 1.0 - smoothstep(0.2, 0.7, foot.x);
    float odd = hash21(pane) - 0.5;
    vec3 face = normalize(outward + near * 0.03 * (across * (hash21(pane + 5.0) - 0.5) + vec3(0.0, odd, 0.0)));
    float shut = o.wall.z > 0.5 ? 0.7 : 1.0;
    vec3 light = mix(fromGround, fromSky, 0.6) * 0.6 * shut + sunColor * facadeSun(vec3(h.x + shift, h.y, o.wall.z), vec3(0.0, 0.0, 1.0), sun, o);
    vec3 mirror = facadeMirror(reflect(ray, face)) * shut;
    float glance = pow(1.0 - clamp(-dot(ray, outward), 0.0, 1.0), 5.0);
    // A thin coat of dust, thicker in the lower corners of each pane.
    float dust = 0.03 + 0.05 * exp(-min(seam.x, seam.y) / 0.06) * near;
    vec3 glass = o.inner.rgb * (mirror * 2.4 + light * 0.22) * (1.0 + near * 0.3 * odd) + mirror * (0.04 + 0.8 * glance) + light * dust;
    // Rooms light up a few panes at a time.
    vec2 room = floor(pane / vec2(4.0, 3.0));
    float glow = hash21(room + 23.1) < facadeLamp.x ? facadeLamp.y * (0.5 + 0.6 * hash21(room + 3.0)) : 0.0;
    glass += facadeTint(hash21(room + 7.0)) * glow * (0.45 + 0.3 * odd) * mix(vec3(1.0), o.inner.rgb * 2.0, 0.35);
    return mix(glass, o.trim.rgb * light * 1.2, line);
  }

  // Follow the view line across the passage to its floor, ceiling or back wall.
  float reach = o.wall.z + o.inner.w;
  float ceiling = min(o.wall.x, 4.1) - 0.4;
  n = vec3(0.0, 0.0, 1.0);
  if (slope.y < 0.0 && -local.y / slope.y < reach) { reach = -local.y / slope.y; n = vec3(0.0, 1.0, 0.0); }
  if (slope.y > 0.0 && (ceiling - local.y) / slope.y < reach) { reach = (ceiling - local.y) / slope.y; n = vec3(0.0, -1.0, 0.0); }
  vec3 h = vec3(local + slope * reach, reach);
  h.x += shift;
  // Only the open share of the wall lets daylight in. The back wall sees the sky from low down and
  // the ground from high up; the floor and ceiling get most of theirs beside the openings.
  float rise = (o.size.z + 0.5 * o.size.y - h.y) / (o.inner.w + 0.2);
  float falls = 1.0 / (1.0 + rise * rise);
  vec3 direct = n.z > 0.5
    ? mix(fromGround, fromSky, clamp(0.5 + 0.7 * rise, 0.0, 1.0)) * 1.5 * falls
    : n.y > 0.5 ? fromSky * 1.7 * exp(-(h.z - o.wall.z) / 1.5) : fromGround * 1.6 * exp(-(h.z - o.wall.z) / 1.7);
  float bounced = max(sun.z, 0.0) * 0.45;
  vec3 light = o.share * (direct * 0.8 + (fromSky + fromGround) * 0.24 + sunColor * bounced);
  vec3 albedo = o.inner.rgb;
  float gloss = 0.0;
  if (o.wall.w > 1.5) {
    light *= 0.5;
  } else if (n.z > 0.5) {
    // The back wall has the colour of the front. Rooms open off it, their doors chosen per bay.
    albedo = mix(albedo, paint, 0.65) * 0.86;
    float run = h.x + cell.x * o.period;
    float room = floor(run / o.period + 0.5);
    float chosen = hash21(vec2(room, cell.y + 7.0));
    float x = abs(run - (room + (chosen - 0.5) * 0.5) * o.period);
    vec2 blur = foot + 0.012;
    if (chosen <= 0.6) {
      float leaf = (1.0 - smoothstep(-blur.x, blur.x, x - 0.58)) * (1.0 - smoothstep(-blur.y, blur.y, h.y - 2.35));
      float inner = (1.0 - smoothstep(-blur.x, blur.x, x - 0.5)) * (1.0 - smoothstep(-blur.y, blur.y, h.y - 2.27));
      // Two sunk panels in a boarded door.
      float panels = (1.0 - smoothstep(-blur.x, blur.x, x - 0.36)) * smoothstep(-blur.y, blur.y, abs(h.y - 1.2) - 0.1) * smoothstep(-blur.y, blur.y, h.y - 0.25) * (1.0 - smoothstep(-blur.y, blur.y, h.y - 2.05));
      albedo = mix(albedo, vec3(0.26, 0.17, 0.12), leaf);
      albedo = mix(albedo, vec3(0.15, 0.085, 0.055) * (1.0 - 0.28 * panels), inner);
    } else if (chosen <= 0.86) {
      float frame = (1.0 - smoothstep(-blur.x, blur.x, x - 0.76)) * smoothstep(-blur.y, blur.y, h.y - 0.94) * (1.0 - smoothstep(-blur.y, blur.y, h.y - 2.36));
      float pane = (1.0 - smoothstep(-blur.x, blur.x, x - 0.7)) * smoothstep(-blur.y, blur.y, h.y - 1.0) * (1.0 - smoothstep(-blur.y, blur.y, h.y - 2.3));
      float bars = smoothstep(-blur.x, blur.x, abs(x - 0.24) - 0.022) * smoothstep(-blur.y, blur.y, abs(h.y - 1.92) - 0.022);
      albedo = mix(albedo, vec3(0.2, 0.13, 0.095), frame);
      albedo = mix(albedo, vec3(0.045, 0.05, 0.052), pane * bars);
      gloss = pane * bars * 0.12;
    }
    // A darker band of wear where shoulders and shoes touch the wall.
    albedo *= 1.0 - 0.12 * smoothstep(1.3, 0.0, h.y);
  } else if (n.y > 0.5) {
    albedo *= 0.62;
  }
  // One tube on the ceiling of every bay.
  vec3 tube = vec3(o.period * floor(h.x / o.period + 0.5), ceiling - 0.12, o.wall.z + 0.5 * o.inner.w) - h;
  float far2 = dot(tube, tube) + 0.25;
  float glow = max(dot(n, tube) / sqrt(far2), 0.0) / far2 * 3.2 + 0.16;
  light += sunColor * facadeSun(h, n, sun, o);
  vec3 seen = albedo * light + fromSky * gloss * o.share + albedo * lamp * glow;
  if (n.y < -0.5) seen += lamp * 2.2 * (1.0 - smoothstep(0.02, 0.07, abs(tube.z))) * (1.0 - smoothstep(0.55, 0.65, abs(tube.x)));
  return seen;
}`

/** Finish of the wall itself, then the shade of everything that stands out of it. */
export const FACADE_COLOR = /* glsl */ `
vec3 wallOut = normalize(vWallNormal);
bool wallUpright = abs(wallOut.y) < 0.5;
vec3 wallAcross = wallUpright ? normalize(vec3(wallOut.z, 0.0, -wallOut.x)) : vec3(1.0, 0.0, 0.0);
vec3 wallAlong = wallUpright ? vec3(0.0, 1.0, 0.0) : vec3(0.0, 0.0, -1.0);
// Round parts bring their own unrolled coordinates.
vec2 wallAt = vFacade.z < 0.0 ? vFacade.xy : wallUpright ? vec2(dot(vWallPosition, wallAcross), vWallPosition.y) : vec2(vWallPosition.x, -vWallPosition.z);
${SURFACE_COLOR}
vec3 sunWay;
sunRay(sunWay);
vec3 wallRay = vec3(dot(sunWay, wallAcross), sunWay.y, dot(sunWay, wallOut));
// The thin shadow of the coping, too narrow for the shadow map.
if (wallUpright && vPanel.z < 0.0) wallSun *= 1.0 - facadeLedge(-vPanel.z - 0.12, ${PROUD.coping}, wallRay, 0.006 + wallFoot.y * 0.5);

vec2 facadeFoot = max(fwidth(vFacade.xy), vec2(0.0002));
int facadeName = int(vFacade.w);
float facadeCover = 0.0;
float facadeSide = 1.0;
vec2 facadeCell = vec2(0.0);
vec2 facadeLocal = vec2(0.0);
FacadeOpening facadeOpening;

if (facadeName > 0) {
  int slot = (facadeName - 1) * ${OPENING_SLOTS};
  facadeOpening.size = facadeTable[slot];
  facadeOpening.wall = facadeTable[slot + 1];
  facadeOpening.inner = facadeTable[slot + 2];
  facadeOpening.trim = facadeTable[slot + 3];
  facadeOpening.extra = facadeTable[slot + 4];
  facadeOpening.period = vFacade.z;
  vec4 size = facadeOpening.size;
  float level = facadeOpening.wall.x;
  float radius = facadeOpening.wall.y;
  facadeOpening.headY = size.z + size.y - radius;
  facadeOpening.share = clamp((size.w > 0.0 ? 4.0 : 2.0) * size.x * size.y * 0.92 / (vFacade.z * min(level, 4.1)), 0.05, 0.8);
  facadeCell = floor(vFacade.xy / vec2(vFacade.z, level) + vec2(0.5, 0.0));
  vec2 inBay = vFacade.xy - facadeCell * vec2(vFacade.z, level);
  facadeSide = size.w > 0.0 && inBay.x < 0.0 ? -1.0 : 1.0;
  facadeLocal = vec2(inBay.x - facadeSide * size.w, inBay.y);
  facadeCover =
    facadeShare(vFacade.x, vFacade.z, size.w, size.x, facadeFoot.x) *
    facadeShare(vFacade.y - size.z - 0.5 * size.y, level, 0.0, 0.5 * size.y, facadeFoot.y);
  if (radius < 50.0 && facadeLocal.y > facadeOpening.headY) {
    vec2 head = vec2(facadeLocal.x, facadeLocal.y - facadeOpening.headY);
    float reach = length(head);
    float width = max(dot(abs(head), facadeFoot) / max(reach, 0.001), 0.0002);
    float curve = clamp(0.5 - (reach - radius) / width, 0.0, 1.0);
    facadeCover *= mix(curve, 1.0, smoothstep(0.5, 1.4, facadeFoot.x / size.x));
  }
  float blur = 0.005 + 0.5 * facadeFoot.y;

  float ledge = facadeOpening.trim.w;
  if (ledge > 0.0) {
    // The sill stands out of the wall: a rounded front, dust on top, a shadow and drips below.
    float low = size.z - ledge;
    float row = facadeShare(vFacade.x, vFacade.z, size.w, size.x + 0.1, facadeFoot.x);
    float face = facadeShare(vFacade.y - size.z + 0.5 * ledge, level, 0.0, 0.5 * ledge, facadeFoot.y) * row;
    float below = mod(low - vFacade.y, level);
    float slide = facadeShare(vFacade.x + below * wallRay.x / max(wallRay.y, 0.05), vFacade.z, size.w, size.x + 0.1, facadeFoot.x + 0.02);
    wallSun *= 1.0 - (1.0 - face) * slide * facadeLedge(below, ${PROUD.ledge}, wallRay, blur);
    wallSky *= 1.0 - (1.0 - face) * row * 0.42 * exp(-below / 0.09);
    vec4 trail = macroAt(vec2(wallAt.x / 3.1, wallAt.y / 17.0));
    float stain = (1.0 - face) * row * smoothstep(0.46, 0.8, trail.z) * exp(-below / (0.18 + 0.7 * trail.y));
    diffuseColor.rgb *= 1.0 - stain * (0.16 + wallWear * 0.7);
    diffuseColor.rgb = mix(diffuseColor.rgb, facadeOpening.trim.rgb * (0.94 - 0.1 * wallClose.x), face);
    float up = inBay.y - low;
    wallSlope.y += row * (edgeRound(up, 0.028, facadeFoot.y) - edgeRound(up - ledge, 0.028, facadeFoot.y)) * 1.1;
  }

  float band = facadeOpening.extra.z;
  if (band > 0.0) {
    // A thin moulding runs from pier to pier where the arches begin to curve.
    float middle = facadeOpening.headY;
    float face = facadeShare(vFacade.y - middle, level, 0.0, 0.5 * band, facadeFoot.y);
    float below = mod(middle - 0.5 * band - vFacade.y, level);
    wallSun *= 1.0 - (1.0 - face) * facadeLedge(below, ${PROUD.band}, wallRay, blur);
    wallSky *= 1.0 - (1.0 - face) * 0.3 * exp(-below / 0.05);
    diffuseColor.rgb = mix(diffuseColor.rgb, facadeOpening.trim.rgb * 0.95, face * 0.8);
    float up = inBay.y - middle + 0.5 * band;
    wallSlope.y += (edgeRound(up, 0.02, facadeFoot.y) - edgeRound(up - band, 0.02, facadeFoot.y)) * 0.9;
  }

  float joint = facadeOpening.extra.y;
  if (joint > 0.0) {
    float pixel = max(fwidth(vWallPosition.y), 0.0002);
    float line = facadeShare(vWallPosition.y, joint, 0.0, 0.012, pixel);
    diffuseColor.rgb *= 1.0 - 0.6 * line;
    float off = (fract(vWallPosition.y / joint + 0.5) - 0.5) * joint;
    wallSlope.y += sign(off) * edgeRound(abs(off) - 0.012, 0.014, pixel) * 0.8;
    // Metal panels: each reflects a little differently and is smoother than plaster.
    wallGloss += 0.35;
    diffuseColor.rgb *= 0.97 + 0.06 * hash21(vec2(floor(vWallPosition.y / joint + 0.5), 4.0));
  }

  float shade = facadeOpening.extra.x;
  if (shade > 0.0) {
    // A slab over each window keeps the high sun off it.
    float top = size.z + size.y + 0.12;
    float row = facadeShare(vFacade.x, vFacade.z, size.w, size.x + shade, facadeFoot.x);
    float face = facadeShare(vFacade.y - top - 0.05, level, 0.0, 0.05, facadeFoot.y) * row;
    float below = mod(top - vFacade.y, level);
    float slide = facadeShare(vFacade.x + below * wallRay.x / max(wallRay.y, 0.05), vFacade.z, size.w, size.x + shade, facadeFoot.x + 0.03);
    wallSun *= 1.0 - (1.0 - face) * slide * facadeLedge(below, ${PROUD.shade}, wallRay, blur + 0.01);
    wallSky *= 1.0 - (1.0 - face) * row * 0.5 * exp(-below / 0.4);
    diffuseColor.rgb = mix(diffuseColor.rgb, facadeOpening.trim.rgb * 0.9, face);
  }

  float pier = facadeOpening.extra.w;
  if (pier > 0.0) {
    // The pilasters on the bay lines are geometry; their shade on the wall is exact here.
    float from = fract(vFacade.x / vFacade.z + 0.5) * vFacade.z;
    float gap = (wallRay.x > 0.0 ? vFacade.z - from : from) - pier;
    float width = ${PROUD.pilaster} * abs(wallRay.x) / max(wallRay.z, 0.03);
    wallSun *= 1.0 - clamp((width - gap) / (0.012 + facadeFoot.x) + 0.5, 0.0, 1.0);
    float beside = max(min(from, vFacade.z - from) - pier, 0.0);
    wallSky *= 1.0 - 0.34 * exp(-beside / 0.22);
  }

  // The rim of each opening is rounded into the recess.
  vec3 rim = facadeRim(facadeLocal, facadeOpening);
  if (rim.x > -0.01 && rim.x < 0.035) wallSlope += rim.yz * edgeRound(rim.x, 0.035, max(facadeFoot.x, facadeFoot.y)) * 0.9;
}
${SURFACE_LIMIT}`

export const FACADE_OUTPUT = /* glsl */ `
if (facadeCover > 0.002) {
  float sunShade = wallSun;
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
    if (receiveShadow) {
      DirectionalLightShadow sun = directionalLightShadows[ 0 ];
      sunShade *= getShadow( directionalShadowMap[ 0 ], sun.shadowMapSize, sun.shadowIntensity, sun.shadowBias, sun.shadowRadius, vDirectionalShadowCoord[ 0 ] );
    }
  #endif
  float far = facadeOpening.wall.w > 2.5 ? 0.0 : smoothstep(0.7, 2.2, max(facadeFoot.x / facadeOpening.size.x, 2.0 * facadeFoot.y / facadeOpening.size.y));
  vec3 behind = vec3(0.0);
  // Pixels half on the wall look in from just inside the rim.
  vec3 inset = facadeRim(facadeLocal, facadeOpening);
  facadeLocal -= inset.yz * max(inset.x + 0.004, 0.0);
  if (far < 1.0) behind = facadeBehind(facadeLocal, facadeSide, facadeCell, wallPaint, sunShade, facadeFoot, facadeOpening);
  if (far > 0.0) {
    vec3 dim = (openLight(normalize(wallOut + vec3(0.0, 0.8, 0.0))) + openLight(normalize(wallOut - vec3(0.0, 0.8, 0.0)))) * facadeOpening.share * 0.62;
    behind = mix(behind, facadeOpening.inner.rgb * 0.7 * dim + vec3(0.9, 0.88, 0.8) * facadeLamp.x * facadeLamp.y * 0.35, far);
  }
  outgoingLight = mix(outgoingLight, behind + totalEmissiveRadiance, facadeCover);
}`
