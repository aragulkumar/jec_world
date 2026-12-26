/**
 * Clouds as solid shapes. `MARCH` walks through them along every line of sight and paints what it
 * finds into a picture of the whole sky; `SHADE` does the same from the ground towards the sun. How
 * much light a cloud throws on is kept apart from the light itself, so the pictures stay true while
 * the light changes.
 */
import { LAYER, PANORAMA_M, SHADE_SPAN_M } from './weather'

const m = (value: number) => value.toFixed(1)

/** The shape of the clouds, read by both walks. */
const SHAPE = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler3D;
uniform sampler3D noise;
/** towards the sun or the moon */
uniform vec3 sunWay;
/** metres the wind has carried the clouds from where they started, and how far their shapes have changed since */
uniform vec3 gone;
/** share of the sky under cloud */
uniform float cover;

const float EARTH = 6360000.0;
const float BASE = ${m(LAYER.base)};
const float TALL = ${m(LAYER.top - LAYER.base)};
/** light held back by a metre of full cloud */
const float THICK = 0.042;

/** How strongly warm air rises at a place, 0 to 1: the cloud above it grows as tall as that. */
float rising(vec2 at, float blur) {
  float wide = textureLod(noise, vec3(at / 14300.0, gone.z * 0.6 + 0.37), blur).b;
  float near = textureLod(noise, vec3(vec2(0.8 * at.x - 0.6 * at.y, 0.6 * at.x + 0.8 * at.y) / 5200.0, gone.z + 0.11), blur).r;
  return clamp((wide * 0.62 + near * 0.5 - mix(0.78, 0.36, cover)) * 3.2, 0.0, 1.0);
}

/** 1 on the round of a billow, 0 in the creases between them, where the last call of cloudAt looked. */
float round_ = 1.0;

/** How dense the cloud is at a place, at a height of 0 (base) to 1 (top of the layer). */
float cloudAt(vec3 at, float h, float tall, float blur) {
  // Billows on billows: big ones make the towers, small ones the cauliflower on them.
  float billow = textureLod(noise, at / 1900.0 + vec3(0.0, -gone.z * 2.0, 0.0), blur).r;
  float body = tall * (0.5 + 0.9 * billow) - h * 1.05 - 0.09;
  if (body < -0.12) return 0.0;
  float curl = textureLod(noise, at / 520.0 + vec3(0.0, -gone.z * 5.0, 0.0), blur + 0.5).g;
  body += (curl - 0.52) * mix(0.34, 0.2, h);
  round_ = smoothstep(0.25, 0.8, billow * 0.55 + curl * 0.5);
  // Flat below, where the rising air turns to cloud all at one height.
  return clamp(body * 6.5, 0.0, 1.0) * smoothstep(-0.02, 0.05, h + (curl - 0.5) * 0.05);
}`

export const MARCH = /* glsl */ `
${SHAPE}
in vec2 spot;
/** r sunlight thrown to all sides, g light of the sky, b sunlight thrown on forward, a what still shows of the sky behind */
out vec4 seen;
/** most steps along the line of sight, and looks towards the sun */
uniform ivec2 steps;
/** length of a step close by */
uniform float stride;

/** Distance to a height along a line that rises with sine \`up\`, over a round earth. */
float reaches(float high, float up) {
  float sink = EARTH * up;
  float lift = high * (2.0 * EARTH + high);
  return lift / (sqrt(sink * sink + lift) + sink);
}

/** Thin ice cloud far above, combed out by the wind. */
float iceAt(vec2 at) {
  vec2 combed = vec2(dot(at, vec2(0.93, -0.37)), dot(at, vec2(0.37, 0.93)));
  float patch_ = textureLod(noise, vec3(at / 61000.0, 0.71 + gone.z * 0.2), 0.0).b;
  float bend = textureLod(noise, vec3(combed / vec2(47000.0, 21000.0), 0.23), 0.0).b;
  float thread = textureLod(noise, vec3(combed.x / 30000.0, combed.y / 5200.0 + bend * 1.6, 0.47 + gone.z * 0.3), 0.0).b;
  float fine = textureLod(noise, vec3(combed.x / 9000.0, combed.y / 1300.0 + bend * 4.0, 0.83), 0.0).b;
  return smoothstep(0.47, 0.75, patch_) * smoothstep(0.36, 0.8, thread * 0.62 + fine * 0.38);
}

void main() {
  float up = spot.y * spot.y;
  float level = sqrt(max(1.0 - up * up, 0.0));
  float turn = (spot.x - 0.5) * 6.2831853;
  vec3 way = vec3(sin(turn) * level, up, -cos(turn) * level);
  float through = 1.0;
  vec3 thrown = vec3(0.0);
  float t = reaches(BASE, up);
  float end = min(reaches(BASE + TALL, up), t + 16000.0);
  if (t < 60000.0) {
    float chance = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    float step_ = max(stride, t * 0.0042);
    t += step_ * chance;
    bool leapt = true;
    for (int k = 0; k < steps.x; k += 1) {
      if (t > end || through < 0.012) break;
      vec3 at = vec3(way.x * t - gone.x, up * t + t * t * level * level / (2.0 * EARTH), way.z * t - gone.y);
      float h = (at.y - BASE) / TALL;
      float blur = max(log2(t * 0.0042 / 22.0), 0.0);
      float tall = rising(at.xz, 0.0);
      if (tall <= 0.0 || h > tall * 1.4) {
        // Nothing can be here: a long step through clear air.
        leapt = true;
        t += step_ * 2.6;
        continue;
      }
      if (leapt) {
        // The last step was a long one: go back to where the cloud may have begun.
        leapt = false;
        t -= step_ * 1.6;
        continue;
      }
      float dense = cloudAt(at, h, tall, blur);
      if (dense <= 0.0) {
        t += step_;
        continue;
      }
      // Creases get less of the light that goes to and fro between the billows.
      float crease = mix(0.55, 1.12, round_);
      // What lies between here and the sun.
      float deep = 0.0;
      float away = 0.0;
      float look = 42.0;
      for (int j = 0; j < steps.y; j += 1) {
        vec3 to = at + sunWay * (away + look * 0.5);
        float high = (to.y - BASE) / TALL;
        float grown = rising(to.xz, 0.0);
        if (grown > 0.0 && high < grown * 1.4) deep += cloudAt(to, high, grown, blur + 0.6 + 0.4 * float(j)) * look;
        away += look;
        look *= 1.75;
      }
      deep *= THICK;
      float kept = exp(-dense * THICK * step_);
      float share = through * (1.0 - kept);
      // Light bounces about inside a cloud and comes out again far from where it went in.
      thrown.r += share * crease * (0.52 * exp(-0.32 * deep) + 0.48 * exp(-0.075 * deep));
      thrown.b += share * exp(-deep);
      thrown.g += share * crease * mix(0.4, 1.0, clamp(h / max(tall, 0.05), 0.0, 1.0));
      through *= kept;
      t += step_;
    }
  }
  // From the ground the ice lies behind all other clouds.
  float high = reaches(9200.0, up);
  float ice = iceAt(way.xz * high * 0.92 - gone.xy) * 0.36 * smoothstep(0.02, 0.2, up) * (0.4 + 0.9 * cover);
  thrown += through * ice * vec3(0.55, 0.6, 0.5);
  through *= 1.0 - ice * 0.75;
  seen = vec4(thrown, through);
}`

/** Share of the sun that comes through the clouds, for every place on the ground. */
export const SHADE = /* glsl */ `
${SHAPE}
in vec2 spot;
out vec4 open;
uniform int looks;
void main() {
  // The picture is fixed to the clouds and repeats; each texel stands for the copy nearest to the campus.
  vec2 at = spot * ${m(SHADE_SPAN_M)};
  at += ${m(SHADE_SPAN_M)} * floor((-gone.xy - at) / ${m(SHADE_SPAN_M)} + 0.5);
  vec2 lean = sunWay.xz / max(sunWay.y, 0.16);
  float step_ = TALL * 0.8 / float(looks);
  float deep = 0.0;
  for (int k = 0; k < looks; k += 1) {
    float high = (float(k) + 0.5) * step_;
    vec3 to = vec3(at.x + lean.x * (BASE + high), BASE + high, at.y + lean.y * (BASE + high));
    float tall = rising(to.xz, 0.0);
    float h = high / TALL;
    if (tall > 0.0 && h < tall * 1.4) deep += cloudAt(to, h, tall, 2.4) * step_;
  }
  // Thin rims let much of the light through, scattered but still from about the same side.
  open = vec4(exp(-deep * THICK * length(vec3(lean, 1.0)) * 0.16), 0.0, 0.0, 1.0);
}`

/** Reads a picture of the whole sky, and lights what it shows. */
export const CLOUD_GLSL = /* glsl */ `
/** sunlight, light of the sky and light from the ground as they reach the clouds */
uniform vec3 cloudLight[3];

/** Where a direction lies in a picture of the whole sky. */
vec2 skySpot(vec3 way) { return vec2(atan(way.x, 0.000001 - way.z) * 0.15915494 + 0.5, sqrt(max(way.y, 0.0))); }

/** Light thrown almost straight on: the glare round the sun, and the bright rims of clouds before it. */
float forward(float toward, float g) { return (1.0 - g * g) / (12.5663706 * pow(1.0 + g * g - 2.0 * g * toward, 1.5)); }

/** The sky in a direction with the clouds in front of it. */
vec3 cloudsOver(vec3 sky, vec3 way, vec4 cloud) {
  float toward = dot(way, sunWay);
  vec3 lit = cloudLight[0] * (cloud.r * 0.205 + cloud.b * (0.3 * forward(toward, 0.82) + 0.015))
    + cloudLight[1] * cloud.g + cloudLight[2] * (1.0 - cloud.a);
  // The further off a cloud stands, the more of the haze lies before it.
  vec3 clear = exp(-airLoss * 640.0 / max(way.y + 0.003, 0.012));
  return sky * mix(vec3(1.0), vec3(cloud.a), clear) + lit * clear;
}`

/** The picture that is shown: two of them, painted some time ago, each carried on by the wind since. */
export const SHOWN_GLSL = /* glsl */ `
uniform sampler2D cloudsWas;
uniform sampler2D cloudsNext;
/** 0 shows the first, 1 the second */
uniform float cloudsFade;
/** metres the clouds have moved since each was painted */
uniform vec4 cloudsGone;
vec4 cloudsAt(vec3 way) {
  vec4 on = cloudsGone * (max(way.y, 0.0) / ${m(PANORAMA_M)});
  return mix(
    textureLod(cloudsWas, skySpot(normalize(way - vec3(on.x, 0.0, on.y))), 0.0),
    textureLod(cloudsNext, skySpot(normalize(way - vec3(on.z, 0.0, on.w))), 0.0),
    cloudsFade);
}`
