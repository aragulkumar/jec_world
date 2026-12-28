/**
 * Ripples that the wind raises on ponds: trains of waves that run with it, each at the speed that
 * belongs to its length, higher in the gusts that pass over. Those too fine for a pixel make the water
 * rougher instead, so a pond keeps its look from the shore up to the sky.
 */
import { GRAVITY, GUSTS, trains } from './waves'

const gl = (value: number) => value.toFixed(4)
/** Trains of waves on high and on low detail. */
const [FINE, PLAIN] = [10, 7]

/** As numbers in the code the driver would write out every train, and take a third of a second longer to compile the ground. */
export const rippleUniforms = {
  trains: { value: Float32Array.from([...trains(FINE), ...trains(PLAIN)].flatMap(({ k, pace, steep }) => [...k, pace, steep].map((value) => Number(gl(value))))) },
  trainsOf: { value: Int32Array.of(0, FINE, FINE, FINE + PLAIN) },
}

/** Needs uTime from the motion clock. */
export const RIPPLE_GLSL = /* glsl */ `
/** radians to a metre along x and z, radians to a second, and the greatest slope */
uniform vec4 trains[${FINE + PLAIN}];
/** the first of them and the one after the last, on high and on low detail */
uniform ivec4 trainsOf;
#ifdef FINE_LIGHT
  #define TRAINS trainsOf.xy
#else
  #define TRAINS trainsOf.zw
#endif

/**
 * Slope of the water \`at\` a place, and in z how much the slopes vary that are finer than a pixel.
 * \`still\` is 0 in the open and 1 in shelter, \`eye\` the way to the viewer.
 */
vec3 ripples(vec2 at, float pixel, float still, vec3 eye) {
  vec4 gust = macroAt((at - vec2(${GUSTS.way.map(gl).join(', ')}) * uTime) / 71.0);
  float strong = mix(0.3, 1.8, smoothstep(0.34, 0.7, gust.x * 0.6 + gust.y * 0.4)) * (1.0 - 0.75 * still);
  // Crests wind about and come in groups, or they would run on as straight as a ruler.
  vec2 wound = at + 0.38 * sin(at.yx * vec2(0.53, 0.61) + vec2(0.0, 1.7)) + 0.1 * sin(at.yx * vec2(1.97, 1.73) + vec2(4.1, 2.3));
  vec3 found = vec3(0.0, 0.0, 0.0002);
  for (int i = 0; i < TRAINS.y - TRAINS.x; i++) {
    vec4 train = trains[TRAINS.x + i];
    float k = train.z * train.z / ${gl(GRAVITY)};
    float run = dot(train.xy, wound) - train.z * uTime;
    float group = 1.0 + 0.8 * sin(0.27 * (train.x * wound.y - train.y * wound.x) + 0.09 * run + 0.045 * train.z * uTime + float(i) * 1.7);
    float steep = train.w * strong * group;
    float seen = smoothstep(2.4, 0.8, k * pixel);
    found.xy += train.xy * (steep * seen / k * cos(run + float(i) * 2.1));
    found.z += 0.5 * steep * steep * (1.0 - seen * seen);
  }
  // Of waves too fine to see, more turn their faces to the viewer than away: ruffled water mirrors a higher, darker sky.
  float level = max(length(eye.xz), 0.001);
  found.xy -= eye.xz / level * min(found.z * level / max(eye.y, 0.01), sqrt(found.z));
  // None mirrors what lies below the horizon: there the next wave stands in the way, and that one mirrors the sky.
  vec3 back = reflect(-eye, normalize(vec3(-found.x, 1.0, -found.y)));
  back.y = sqrt(back.y * back.y + 0.0016);
  vec3 face = back + eye;
  found.xy = -face.xz / max(face.y, 0.02);
  return found;
}`
