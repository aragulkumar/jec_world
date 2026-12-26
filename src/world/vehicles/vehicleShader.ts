/**
 * What vehicles are made of. All parts of all vehicles share one material: each point knows what it
 * belongs to, and gaps between doors, grilles, lamps, tyres and rims are drawn from where it lies
 * on the vehicle, in metres. So they stay sharp from close by and cost no pictures.
 */
import type * as THREE from 'three'
import type { MaterialPatch } from '../materials/patch'
import { MADE } from './shell'

/** Bits of the number that goes with a vehicle's colour; from `seed` on it tells vehicles apart. */
export const FLAG = { lamps: 1, brake: 2, left: 4, right: 8, reverse: 16, seed: 32 } as const
/** Whose door gaps a painted part has; the first number of its `spot`, times 255. */
export const GAPS = { none: 0, car: 1, bus: 2, rickshaw: 3 } as const

const POINT_PARS = /* glsl */ `
varying vec3 vLocal;
varying vec3 vFace;
varying vec2 vSpot;
varying vec4 vTint;
varying float vOpen;
flat varying float vMade;
flat varying vec4 vCoat;`

const VERTEX_PARS = /* glsl */ `
attribute vec4 aLook;
attribute vec4 aTint;
${POINT_PARS}`

const VERTEX = /* glsl */ `
vLocal = position;
vFace = normal;
vMade = aLook.x;
vSpot = aLook.yz / 255.0;
vOpen = aLook.w / 255.0;
vTint = vec4(pow(aTint.rgb, vec3(2.2)), aTint.a);
#ifdef USE_BATCHING_COLOR
  vCoat = getBatchingColor(getIndirectIndex(gl_DrawID));
#else
  vCoat = vec4(1.0, 1.0, 1.0, 0.0);
#endif`

const DRAWING = /* glsl */ `
${POINT_PARS}
uniform sampler2D signMap;
const float TURN = 6.2831853;

/** Share of a pixel that a line covers: \`far\` metres away from its middle, \`wide\` metres wide. */
float lineAt(float far, float wide) {
  float pixel = max(fwidth(far), 1e-5);
  return min(clamp(0.5 * (wide + pixel) - abs(far), 0.0, pixel), wide) / pixel;
}
/** 1 where a value is below a limit, with a soft edge of one pixel. */
float under(float value, float limit) {
  float pixel = max(fwidth(value), 1e-5);
  return clamp((limit - value) / pixel + 0.5, 0.0, 1.0);
}

/** Place in the bowl of a lamp, 1 at its rim. Headlamps have two of them side by side. */
vec2 lampSpot(int made) {
  return made == ${MADE.roundLamp} ? vSpot * 2.0 - 1.0 : vec2((vSpot.x - (vSpot.x < 0.5 ? 0.25 : 0.72)) * (vSpot.x < 0.5 ? 4.6 : 4.0), (vSpot.y - 0.5) * 2.15);
}

/** Gaps round doors, bonnet and boot of the car. */
float carGaps(vec3 p, vec3 n) {
  float x = abs(p.x);
  if (abs(n.x) > 0.6) {
    float back = p.y > 0.72 ? p.z + 1.131 : length(p.zy - vec2(-1.275, 0.315)) - 0.43;
    float gap = max(lineAt(p.z - 0.606 - 0.2 * p.y, 0.007), max(lineAt(p.z + 0.32, 0.007), p.z > -1.275 ? lineAt(back, 0.007) : 0.0)) * step(0.285, p.y) * step(p.y, 0.99);
    return max(gap, lineAt(p.y - 0.285, 0.008) * step(-0.86, p.z) * step(p.z, 0.663));
  }
  if (n.z < -0.3) return max(lineAt(x - 0.69, 0.007) * step(0.62, p.y), lineAt(p.y - 0.62, 0.007) * step(x, 0.69));
  return n.y > 0.3 && p.z > 0.78 ? lineAt(x - 0.86 + 0.126 * p.z, 0.007) : 0.0;
}

/** Joints between the panels of the bus, flaps over its luggage and the edge of its bumpers. */
float busGaps(vec3 p, vec3 n) {
  if (abs(n.x) > 0.6) {
    if (p.y > 1.3) return lineAt(p.y - 2.64, 0.008) * 0.7;
    float post = (fract((p.z + 0.19) / 1.23 + 0.5) - 0.5) * 1.23;
    float flap = max(lineAt(p.y - 0.98, 0.008), lineAt(p.y - 0.47, 0.008)) * step(-1.72, p.z) * step(p.z, 2.62);
    return max(lineAt(post, 0.007) * step(p.y, 0.98), flap);
  }
  return max(lineAt(p.y - 0.7, 0.01), n.z < -0.6 ? lineAt(abs(p.x) - 0.78, 0.009) * step(0.7, p.y) * step(p.y, 1.6) : 0.0);
}`

const COLOR = /* glsl */ `
int made = int(vMade + 0.5);
int flags = int(vCoat.a + 0.5);
bool lampsOn = (flags & ${FLAG.lamps}) != 0;
vec3 base = vTint.rgb;
float shine = vTint.a;
float metal = 0.0;
/** light a part gives off itself, and the share of outer light that reaches into gaps */
vec3 glow = vec3(0.0);
float deep = 1.0;
float seed = float(flags / ${FLAG.seed}) * 0.37;
float dust = 0.0;
if (made == ${MADE.paint} || made == ${MADE.solid} || made == ${MADE.canvas} || made == ${MADE.darkGlass}) {
  // Dust from the roads settles low on the sides and on everything that faces up.
  float spots = macroAt(vec2(vLocal.z * 0.31 + seed, vLocal.y * 0.5 + vLocal.x * 0.4)).y;
  dust = clamp((smoothstep(0.85, 0.1, vPlace.y) * 0.65 + 0.12 * max(vFace.y, 0.0)) * (0.2 + spots), 0.0, 1.0);
}
if (made == ${MADE.paint}) {
  base = vCoat.rgb;
  int gaps = int(vSpot.x * 255.0 + 0.5);
  float gap = gaps == ${GAPS.car} ? carGaps(vLocal, vFace) : gaps == ${GAPS.bus} ? busGaps(vLocal, vFace) : 0.0;
  deep = 1.0 - 0.9 * gap;
  base *= 1.0 - 0.8 * gap;
} else if (made == ${MADE.metal}) {
  metal = 1.0;
} else if (made == ${MADE.darkGlass} && vSpot.x > 0.5) {
  // Posts of the bus and one upright in each of its sliding windows.
  float bay = (fract((vLocal.z + 0.19) / 1.23 + 0.5) - 0.5) * 1.23;
  float bar = max(lineAt(bay, 0.09), lineAt(abs(bay) - 0.615, 0.045));
  base = mix(base, vec3(0.012), bar);
  shine = mix(shine, 0.6, bar);
  if (lampsOn) glow = vec3(0.09, 0.092, 0.084) * (1.0 - bar) * smoothstep(1.1, 2.2, vLocal.y);
} else if (made == ${MADE.inside} && vSpot.x > 0.5) {
  if (lampsOn) glow = base * vec3(1.5, 1.55, 1.45) * (0.35 + 0.65 * smoothstep(1.0, 2.6, vLocal.y));
} else if (made == ${MADE.tyre}) {
  float around_ = atan(vLocal.y, vLocal.z) * length(vLocal.yz);
  bool tread = abs(vFace.x) < 0.55;
  float cut = tread ? max(lineAt((fract(vLocal.x / 0.042) - 0.5) * 0.042, 0.007), lineAt((fract(around_ / 0.055 + abs(vLocal.x) * 6.0) - 0.5) * 0.055, 0.008) * 0.7) : 0.0;
  base = mix(base, vec3(0.22, 0.185, 0.14), tread ? 0.2 : 0.1);
  deep = 1.0 - 0.75 * cut;
  base *= deep;
} else if (made == ${MADE.headlamp} || made == ${MADE.roundLamp}) {
  // Bright bowls behind a clear lens.
  vec2 at = lampSpot(made);
  float far = length(at);
  float bowl = under(far, 0.9);
  float bulb = under(far, 0.2);
  metal = bowl * (1.0 - bulb);
  base = mix(vec3(0.05, 0.052, 0.056), vec3(0.86) * (1.0 - 0.55 * smoothstep(0.66, 0.88, far)), bowl);
  shine = mix(0.12, 0.2, bowl);
  if (lampsOn) glow = vec3(1.0, 0.9, 0.72) * (bowl * 1.6 + 14.0 * exp(-far * far * 9.0) + 0.1);
} else if (made == ${MADE.tailLamp} || made == ${MADE.indicator}) {
  bool blinks = (flags & (vLocal.x > 0.0 ? ${FLAG.left} : ${FLAG.right})) != 0;
  bool low = vSpot.y < 0.34;
  bool amber = made == ${MADE.indicator} || (low && vSpot.x < 0.6);
  float ribs = 0.86 + 0.14 * cos(vLocal.y * 420.0) * (1.0 - smoothstep(0.5, 2.0, fwidth(vLocal.y) * 420.0));
  if (amber) {
    base = vec3(0.62, 0.2, 0.015) * ribs;
    if (blinks) glow = vec3(1.9, 0.62, 0.02) * ribs;
  } else if (low) {
    base = vec3(0.55, 0.56, 0.56) * ribs;
    if ((flags & ${FLAG.reverse}) != 0) glow = vec3(2.6, 2.5, 2.3) * ribs;
  } else {
    base = vec3(0.34, 0.012, 0.01) * ribs;
    glow = vec3(1.0, 0.02, 0.008) * ribs * ((flags & ${FLAG.brake}) != 0 ? 1.25 : lampsOn ? 0.3 : 0.0);
  }
  if (made == ${MADE.tailLamp}) deep = 1.0 - 0.7 * max(lineAt(vSpot.y - 0.34, 0.04), lineAt(vSpot.x - 0.6, 0.02) * float(low));
} else if (made == ${MADE.grille}) {
  float slat = (fract(vLocal.y / 0.026) - 0.5) * 0.026;
  deep = 0.25 + 0.75 * lineAt(slat, 0.011);
  base = mix(base * 0.4, base * 3.0, lineAt(slat, 0.011));
} else if (made == ${MADE.plate}) {
  vec2 rim = 0.5 - abs(vSpot - 0.5);
  base *= 1.0 - 0.85 * under(abs(min(rim.x * 4.6, rim.y) - 0.09), 0.025);
} else if (made == ${MADE.sign}) {
  vec4 ink = texture(signMap, vSpot);
  base = mix(vOpen < 0.5 ? vCoat.rgb : base, ink.rgb / max(ink.a, 0.05), clamp(ink.a, 0.0, 1.0));
} else if (made == ${MADE.canvas}) {
  vec4 worn = macroAt(vLocal.zx * 0.8 + seed);
  base *= 0.75 + 0.6 * worn.x;
} else if (made == ${MADE.fins}) {
  float fin = lineAt((fract(vLocal.y / 0.017) - 0.5) * 0.017, 0.008);
  deep = 0.3 + 0.7 * fin;
  base *= 0.35 + 0.65 * fin;
  metal = 0.7;
} else if (made == ${MADE.alloy}) {
  // Five pairs of spokes between hub and rim, dark behind them.
  float r = length(vLocal.yz);
  float turned = abs(fract(atan(vLocal.y, vLocal.z) * 5.0 / TURN) - 0.5) / 5.0 * TURN * r;
  float bars = lineAt(turned - 0.011 - 0.07 * r, 0.026);
  float whole = max(bars, max(under(r, 0.052), 1.0 - under(r, vSpot.x - 0.012)));
  float disc = under(abs(r - 0.1), 0.035);
  metal = mix(0.5 * disc, 0.8, whole);
  base = mix(mix(vec3(0.012), vec3(0.2), disc * 0.6), base * (1.0 - 0.6 * lineAt(r - 0.03, 0.004)), whole);
  deep = mix(0.35, 1.0, whole);
} else if (made == ${MADE.steelWheel}) {
  // A pressed disc with round holes and a ring of nuts.
  float r = length(vLocal.yz) / vSpot.x;
  float turned = atan(vLocal.y, vLocal.z) / TURN;
  float hole = under(length(vec2((fract(turned * 8.0) - 0.5) / 8.0 * TURN * r, r - 0.72)), 0.105);
  float nut = under(length(vec2((fract(turned * 8.0 + 0.5) - 0.5) / 8.0 * TURN * r, r - 0.4)), 0.045);
  base = mix(base, vec3(0.01), hole);
  base *= 1.0 - 0.45 * nut;
  base = mix(base, vec3(0.3, 0.25, 0.19), 0.3 * (1.0 - hole));
  deep = 1.0 - 0.85 * hole;
}
base = mix(base, vec3(0.38, 0.315, 0.235), dust * 0.42);
shine = mix(shine, 0.85, dust * 0.75);
diffuseColor.rgb = base;`

/** The bowl of a lamp is hollow: its upper half mirrors the road, its lower half the sky. */
const NORMAL = /* glsl */ `
#ifdef FINE_LIGHT
if (made == ${MADE.headlamp} || made == ${MADE.roundLamp}) {
  vec2 at = lampSpot(made);
  vec3 px = dFdx(-vViewPosition);
  vec3 py = dFdy(-vViewPosition);
  vec2 sx = dFdx(vSpot);
  vec2 sy = dFdy(vSpot);
  float turn = sx.x * sy.y - sy.x * sx.y < 0.0 ? -1.0 : 1.0;
  vec3 across = (px * sy.y - py * sx.y) * turn;
  vec3 up = (py * sx.x - px * sy.x) * turn;
  if (length(at) < 0.9) normal = normalize(normal - 0.8 * (across / max(length(across), 1e-9) * at.x + up / max(length(up), 1e-9) * at.y));
}
#endif`

const LIGHT = /* glsl */ `
{
  // Little light gets in under the floor and into the cabin.
  float low = smoothstep(0.1, -0.7, vFace.y) * smoothstep(0.9, 0.25, vLocal.y);
  float open_ = vOpen * deep * (1.0 - 0.7 * low);
  if (made == ${MADE.sign}) open_ = 1.0;
  reflectedLight.indirectDiffuse *= open_;
  reflectedLight.indirectSpecular *= open_ * open_;
  float reached = mix(0.35, 1.0, deep);
  #ifndef FINE_LIGHT
    if (made == ${MADE.inside}) reached *= 0.2;
  #endif
  reflectedLight.directDiffuse *= reached;
  reflectedLight.directSpecular *= reached * deep;
  totalEmissiveRadiance += glow;
}`

export const vehiclePatch = (signs: THREE.IUniform): MaterialPatch => ({
  key: 'vehicle',
  uniforms: { signMap: signs },
  vertexPars: VERTEX_PARS,
  vertexShape: VERTEX,
  fragmentPars: DRAWING,
  color: COLOR,
  rough: 'roughnessFactor = shine;',
  metal: 'metalnessFactor = metal;',
  normal: NORMAL,
  light: LIGHT,
})

/** Panes one can look through: they mirror the sky in full and only dim what lies behind them. */
export const panePatch: MaterialPatch = {
  key: 'vehicle-pane',
  vertexPars: VERTEX_PARS,
  vertexShape: VERTEX,
  fragmentPars: /* glsl */ `
${POINT_PARS}
float barAt(float far, float wide) {
  float pixel = max(fwidth(far), 1e-5);
  return min(clamp(0.5 * (wide + pixel) - abs(far), 0.0, pixel), wide) / pixel;
}`,
  color: /* glsl */ `
diffuseColor.rgb = vTint.rgb;
/** frames of sliding windows: one upright in each, and a lid along the top */
float bar = vSpot.x > 0.5 ? max(barAt((fract(vLocal.z / 1.23 + vSpot.y) - 0.5) * 1.23, 0.045), barAt(vLocal.y - 2.2, 0.03)) : 0.0;
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.02), bar);`,
  rough: 'roughnessFactor = mix(vTint.a, 0.5, bar);',
  metal: 'metalnessFactor = 0.0;',
  output: /* glsl */ `
{
  float grazing = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 5.0);
  float dirt = 0.05 + 0.1 * macroAt(vLocal.zy * 0.6).x;
  float held = mix(max(vOpen, grazing), 1.0, bar);
  outgoingLight += (1.0 - bar) * dirt * 0.35 * (reflectedLight.indirectDiffuse + reflectedLight.directDiffuse) / max(vTint.rgb, vec3(0.01));
  diffuseColor.a = clamp(held + dirt * 0.4, 0.0, 1.0);
}`,
}
