import {
  Color,
  DoubleSide,
  GLSL3,
  Matrix3,
  Matrix4,
  NormalBlending,
  RepeatWrapping,
  ShaderMaterial,
  type Texture,
  TextureLoader,
  Vector2,
  Vector3,
  Vector4,
} from "three";
import looks from "./looks.json" with { type: "json" };
import { size } from "./size.ts";
import { STUDIO_GLSL, studioUniforms } from "./studio.ts";

/*
 * What everything is made of. One program for all: a base with metal or not,
 * two fine layers (the grain of the surface, and the marks of use), a mirror
 * that asks the studio what it sees, and light with real shadows from a few
 * directions at a time. A picture that may take its time adds up hundreds of
 * such directions, and mirrors look a little elsewhere in each round.
 */

export type LookName = keyof typeof looks;
type Look = {
  color: string;
  metal: number;
  rough: number;
  fine?: string;
  bump?: number;
  /** How often the fine surface repeats, in tiles of 64 mm. */
  size?: number;
  worn?: number;
  stretch?: number;
  coat?: number;
  soft?: number;
  glass?: number;
  /** What light turns to on its way through thin plastic. */
  through?: string;
  /** How much the edges are rubbed, and how much dust lies in corners. */
  edge?: number;
  dust?: number;
  /** Open like foam. */
  pores?: number;
};
/** So many directions of light, each with a shadow of its own, in one round. */
export const LAMPS = 4;

export const common = {
  ...studioUniforms,
  shade: { value: new Vector4(0, 0, 56, 45) },
  shadeTurn: { value: new Vector2(1, 0) },
  shadows: { value: null as Texture | null },
  lampWay: { value: Array.from({ length: LAMPS }, () => new Vector3(0, 1, 0)) },
  lampColor: { value: Array.from({ length: LAMPS }, () => new Color(0)) },
  lampSpace: { value: Array.from({ length: LAMPS }, () => new Matrix4()) },
  /** 0 is drawn at once. More than that is one round of many. */
  round: { value: 0 },
  /** Shifts the grain of the quick picture, so that the eye sees none. */
  stir: { value: 0 },
  /** The size of a point of the shadows, in millimetres. */
  grain: { value: 0.3 },
  /** How high everything stands, from above: middle and half its width. */
  heights: { value: null as Texture | null },
  field: { value: new Vector4(0, 0, 80, 200) },
  /** Whether the quick picture looks for them too. */
  traces: { value: 1 },
  marks: { value: null as Texture | null },
  /** Back from the floor's measures to the player's own. */
  toPlayer: { value: new Matrix4() },
  toPlayerTurn: { value: new Matrix3() },
};

const vertex = /* glsl */ `
in vec2 uv1;
out vec3 vAt, vNormalW, vPart, vOwn;
out vec2 vTile, vAtlas;
uniform vec2 slide;
uniform mat4 toPlayer;
void main() {
  vec4 at = modelMatrix * vec4(position, 1.);
  vAt = at.xyz;
  vPart = (toPlayer * at).xyz;
  vOwn = normal;
  vNormalW = mat3(modelMatrix) * normal;
  vTile = uv + slide;
  vAtlas = uv1;
  gl_Position = projectionMatrix * viewMatrix * at;
}`;

export const LIGHT_GLSL = /* glsl */ `
#define LAMPS ${LAMPS}
uniform highp sampler2D shadows;
uniform vec3 lampWay[LAMPS], lampColor[LAMPS];
uniform mat4 lampSpace[LAMPS];
uniform float round_, grain, stir;

/** Chance too, but neighbours differ as much as they can. */
float even(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
float hash(vec3 p) {
  p = fract(p * vec3(.1031, .1030, .0973));
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}
/** How much of one lamp gets here: 0 behind something, 1 in the open. */
float open_(int i, vec3 at, vec3 n) {
  vec3 q = (lampSpace[i] * vec4(at + n * grain * (round_ > 0. ? 1.2 : 2.2), 1.)).xyz;
  if (q.x < 0. || q.y < 0. || q.x > 1. || q.y > 1.) return 1.;
  vec2 corner = vec2(i % 2, i / 2) * .5;
  vec2 texel = 1. / vec2(textureSize(shadows, 0));
  vec2 low = corner + texel, high = corner + .5 - texel, spot = corner + q.xy * .5;
  if (round_ > 0.) {
    vec2 off = (fract(vec2(even(gl_FragCoord.xy + 11.), even(gl_FragCoord.yx + 53.)) + round_ * vec2(.569840, .438579)) - .5) * 2.4;
    return step(q.z, texture(shadows, clamp(spot + off * texel, low, high)).r);
  }
  // The further away what stands in the light, the softer its shadow.
  float turn = 6.2831853 * fract(even(gl_FragCoord.xy) + stir);
  float found = 0., gap = 0.;
  for (int k = 0; k < 8; k++) {
    float a = turn + float(k) * 2.399963, r = sqrt((float(k) + .5) / 8.) * 9. / grain;
    float z = texture(shadows, clamp(spot + vec2(cos(a), sin(a)) * r * texel, low, high)).r;
    if (z < q.z - r * .00012 * grain) { found += 1.; gap += (q.z - z) * 1600.; }
  }
  if (found == 0.) return 1.;
  float wide = clamp(gap / found * .42 / grain, 1.4, 60.), sum = 0.;
  for (int k = 0; k < 16; k++) {
    float a = turn + float(k) * 2.399963, r = sqrt((float(k) + .5) / 16.) * wide;
    sum += step(q.z - r * .00012 * grain, texture(shadows, clamp(spot + vec2(cos(a), sin(a)) * r * texel, low, high)).r);
  }
  return sum / 16.;
}`;

const fragment = /* glsl */ `
precision highp float;
precision highp int;
#define CHASSIS ${size.chassis.z.toFixed(2)}
in vec3 vAt, vNormalW, vPart, vOwn;
in vec2 vTile, vAtlas;
out vec4 color_;
uniform vec3 tint;
uniform float metal, rough, bump, often, worn, stretch, coat, soft, glass, glow;
uniform sampler2D fine, marks, print, baked;
uniform float hasFine, hasPrint, hasBaked, clear_, edge, dust, pores;
uniform vec3 through;
uniform mat3 toPlayerTurn;
${STUDIO_GLSL}
${LIGHT_GLSL}

/** The way u runs on the surface, so that fine lines lie as they should. */
mat3 frame(vec3 n, vec3 p, vec2 uv) {
  vec3 dx = dFdx(p), dy = dFdy(p);
  vec2 ux = dFdx(uv), uy = dFdy(uv);
  vec3 a = cross(dy, n), b = cross(n, dx);
  vec3 t = a * ux.x + b * uy.x, s = a * ux.y + b * uy.y;
  float most = inversesqrt(max(max(dot(t, t), dot(s, s)), 1e-20));
  return mat3(t * most, s * most, n);
}
uniform highp sampler2D heights;
uniform vec4 field;
uniform float traces;
/** Whether a mirrored ray gets out, or meets a part beside it: 0 to 1. */
float free_(vec3 from, vec3 way, float start) {
  float far = .5 + start * .6;
  for (int k = 0; k < 14; k++) {
    vec3 p = from + way * far;
    vec2 q = (p.xz - field.xy) / field.z;
    // Down on the floor, or away over it.
    if (p.y < .1 || abs(q.x) > 1. || abs(q.y) > 1.) return 1.;
    // Nothing here is thicker than this, so one can look in below it.
    float over = (1. - texture(heights, vec2(q.x, -q.y) * .5 + .5).r) * field.w - p.y;
    if (over > .25 && over < 5. + far * .2) return 0.;
    far = far * 1.32 + .12;
  }
  return 1.;
}
/** The same for the quick picture: no yes or no, but how near it goes by. */
float gap_(vec3 from, vec3 way, float wide) {
  float far = .7, most = 0.;
  for (int k = 0; k < 14; k++) {
    vec3 p = from + way * far;
    vec2 q = (p.xz - field.xy) / field.z;
    if (p.y < .1 || abs(q.x) > 1. || abs(q.y) > 1.) break;
    float over = (1. - texture(heights, vec2(q.x, -q.y) * .5 + .5).r) * field.w - p.y;
    float soft = .4 + far * wide, deep = 5. + far * .2;
    most = max(most, smoothstep(-soft * .3, soft, over) * smoothstep(deep + soft, deep, over));
    far = far * 1.32 + .12;
  }
  return 1. - most;
}
const float FAN[4] = float[4](.0985, .298, .51, .76);
const float GAPS[4] = float[4](.45, .5, .75, 1.4);
/** A tiny mirror of a rough surface, picked by chance as often as it is seen. */
vec3 facet(vec3 v, vec2 a, vec2 u) {
  vec3 h = normalize(vec3(a * v.xy, v.z));
  float l = dot(h.xy, h.xy);
  vec3 t = l > 0. ? vec3(-h.y, h.x, 0.) / sqrt(l) : vec3(1., 0., 0.);
  vec3 b = cross(h, t);
  float r = sqrt(u.x), f = 6.2831853 * u.y;
  float x = r * cos(f), y = r * sin(f), s = .5 * (1. + h.z);
  y = (1. - s) * sqrt(max(0., 1. - x * x)) + s * y;
  vec3 m = x * t + y * b + sqrt(max(0., 1. - x * x - y * y)) * h;
  return normalize(vec3(a * m.xy, max(0., m.z)));
}

void main() {
  vec3 n = normalize(gl_FrontFacing ? vNormalW : -vNormalW);
  vec3 flat_ = n;
  vec3 v = normalize(cameraPosition - vAt);
  mat3 lay = frame(n, vAt, vTile);
  vec3 used = texture(marks, vTile * .83 + vec2(.13, .37)).rgb;
  float r = rough + (used.r - .42) * .34 * worn;
  vec3 base = tint;
  float metal_ = metal;
  if (hasPrint > .5) {
    vec4 ink = texture(print, vAtlas);
    base = mix(base, ink.rgb, ink.a);
    // Ink on metal is no metal any more.
    metal_ *= 1. - ink.a;
    r = mix(r, .5, ink.a * metal);
  }
  // Straight from the back: how much of the room this spot sees.
  float ao = 1.;
  // The cover lies behind all that, or on the floor beside it.
  if (hasBaked > .5 && vPart.z > 1.7 && abs(vPart.x) < 56.) {
    vec3 deep = normalize((toPlayerTurn * n));
    float back = smoothstep(.3, .8, -deep.z);
    vec2 deepAt = texture(baked, vec2(vPart.x / 128. + .5, .5 - vPart.y / 96.)).rg;
    // The steel plate has a sheet of its own, as others stand before it.
    ao = mix(1., abs(vPart.z - CHASSIS) < .3 ? deepAt.g : deepAt.r, back);
  }
  if (hasFine > .5) {
    vec3 f = texture(fine, vTile * often).rgb;
    r += (f.b - .5) * .16;
    if (pores > 0.) {
      // Open foam: light threads, and dark holes between them. Where one
      // looks along it, only the threads show, and they catch the light.
      float thread = smoothstep(.36, .72, f.b);
      float along_ = 1. - clamp(dot(flat_, v), 0., 1.);
      base *= mix(1., mix(.42, 1.3, thread) * (1. + 1.1 * along_ * along_ * along_), pores);
    }
    vec3 m = normalize(vec3((f.rg * 2. - 1.) * bump, 1.));
    vec3 fresh = lay * m;
    if (dot(fresh, fresh) > .01) n = normalize(fresh);
    // Seen at a slant a bump may look away. It must not.
    n = normalize(n + v * max(0., .02 - dot(n, v)));
    // What is too fine for the picture makes the surface look rougher.
    float lost = length(fwidth(vTile)) * often * 180.;
    r = sqrt(clamp(r * r + bump * bump * .05 * clamp(lost, 0., 1.), 0., 1.));
  }
  base = mix(base, metal > .5 ? vec3(.95) : vec3(.5), used.g * (metal > .5 ? .2 : .13) * worn);
  base = mix(base, vec3(.55, .53, .5), used.b * .1 * worn);
  if (edge > 0.) {
    vec3 own = abs(normalize(vOwn));
    float rub = smoothstep(.985, .8, max(own.x, max(own.y, own.z))) * smoothstep(.3, .5, used.r) * edge;
    base = mix(base, metal > .5 ? vec3(.86, .85, .83) : vec3(.3), rub);
  }
  if (dust > 0.) {
    float lies = smoothstep(.45, .1, ao) * smoothstep(.3, .6, used.r) * .5 * dust * max(0., n.y);
    base = mix(base, vec3(.36, .33, .28), lies);
    metal_ *= 1. - lies * .7;
    r = mix(r, .9, lies);
  }
  r = clamp(r, .035, 1.);

  // The light that is spread out.
  vec3 wide = vec3(0.);
  vec3 wrapN = n;
  if (round_ > 0.) {
    for (int i = 0; i < LAMPS; i++) {
      float c = dot(n, lampWay[i]);
      if (through.r > 0.) {
        // Whatever is thinner than this lets some light come through.
        vec3 far = vAt + lampWay[i] * 1.5;
        wide += through * through * lampColor[i] * (.11 + .24 * max(0., -c)) * open_(i, far, vec3(0.));
      }
      float bent = soft > 0. ? max(0., (c + soft * .5) / (1. + soft * .5)) / (1. + soft * .5) : max(c, 0.);
      if (bent <= 0. || (dot(flat_, lampWay[i]) <= 0. && soft == 0.)) continue;
      vec3 l = lampColor[i] * bent;
      if (lampWay[i].y < 0.) l *= floorShade(vAt.xz - lampWay[i].xz / min(lampWay[i].y, -.05) * max(vAt.y, 0.), 0.);
      wide += l * open_(i, vAt, flat_);
    }
  } else {
    vec3 got = vec3(0.), all = vec3(1e-5);
    for (int i = 0; i < LAMPS; i++) {
      vec3 l = lampColor[i] * max(0., dot(n, lampWay[i]) * .7 + .3);
      all += l;
      got += l * open_(i, vAt, flat_);
    }
    wide = allLight(n) * mix(got / all, vec3(1.), .12) * mix(1., ao, .6);
    if (through.r > 0.) wide += through * through * allLight(-n) * .22 * ao;
  }
  // What comes back from the parts around it.
  wide += allLight(n) * (1. - ao) * .1 + .02;

  // What it mirrors.
  vec3 look = reflect(-v, n);
  float nv = clamp(dot(n, v), .001, 1.);
  vec3 f0 = mix(vec3(.035), base, metal_);
  vec3 gloss = vec3(0.);
  float out_ = 1.;
  vec3 up = f0;
  float flatness = sqrt(1. - .9 * stretch);
  vec2 a = max(vec2(r * r / flatness, r * r * flatness), vec2(.001));
  float most = max(a.x, a.y), least = min(a.x, a.y);
  mat3 tangent;
  tangent[2] = n;
  vec3 line = lay[0] - n * dot(lay[0], n);
  // Where the lines have no direction, any will do.
  if (!(dot(line, line) > 1e-6)) line = cross(n, abs(n.y) < .9 ? vec3(0., 1., 0.) : vec3(1., 0., 0.));
  tangent[0] = normalize(line);
  tangent[1] = cross(n, tangent[0]);
  if (round_ > 0.) {
    vec3 vt = v * tangent;
    // Every point starts by chance, and then goes round evenly.
    vec2 u = vec2(hash(vec3(gl_FragCoord.xy, 3.)), hash(vec3(gl_FragCoord.yx, 5.)));
    u = fract(u + round_ * vec2(.754877, .569840));
    vec3 h = tangent * facet(vec3(vt.xy, max(vt.z, .01)), a, u);
    look = reflect(-v, h);
    float down = dot(look, n);
    float fr = pow(1. - clamp(dot(v, h), 0., 1.), 5.);
    up = f0 + (1. - f0) * fr;
    float g = down > 0. ? 2. * down / (down + sqrt(r * r * r * r + (1. - r * r * r * r) * down * down)) : 0.;
    gloss = studio(vAt, look, .015) * up * g;
    out_ = free_(vAt + flat_ * mix(1.1, .2, abs(flat_.y)), look, fract(hash(vec3(gl_FragCoord.yx, 11.)) + round_ * .6180340));
  } else {
    // The same mirrors, but always the same eight. They lie in a fan across
    // the brushed lines, each as blurred as it takes to meet the next one.
    vec3 vt = v * tangent;
    vt.z = max(vt.z, .01);
    float fan = a.x >= a.y ? 0. : .25;
    for (int i = 0; i < 8; i++) {
      float x = FAN[i / 2] * (i % 2 == 0 ? 1. : -1.);
      float y = sqrt(1. - x * x) * (i % 4 < 2 ? .42 : -.42);
      vec3 h = tangent * facet(vt, a, vec2(x * x + y * y, atan(y, x) / 6.2831853 + fan));
      vec3 to = reflect(-v, h);
      float down = dot(to, n);
      if (down <= 0.) continue;
      float g = 2. * down / (down + sqrt(r * r * r * r + (1. - r * r * r * r) * down * down));
      gloss += studio(vAt, to, .015 + most * GAPS[i / 2] + least * .5) * (f0 + (1. - f0) * pow(1. - clamp(dot(v, h), 0., 1.), 5.)) * g / 8.;
    }
    up = f0 + (max(vec3(1. - r), f0) - f0) * pow(1. - nv, 5.) * (1. - r * .7);
  }
  // Deep down it mirrors the dark walls around it, not the studio.
  float reach = clamp(pow(nv + ao, exp2(-10. * r - 1.)) - 1. + ao, 0., 1.);
  float lit = clamp(dot(wide, vec3(.333)) / max(dot(allLight(flat_), vec3(.333)), .01) * 1.5, 0., 1.);
  // Looking down a ray meets the lit tops of other parts, looking up their
  // dark undersides.
  vec3 met = allLight(vec3(0., 1., 0.)) * mix(.03, .075, smoothstep(.1, -.35, look.y)) * up;
  if (round_ > 0.) {
    gloss = mix(met, gloss * mix(1., reach, .3), out_);
    reach = mix(.05, reach, out_);
  } else {
    if (traces > 0.) {
      // The same with three rays, spread as wide as the surface is rough.
      out_ = 0.;
      for (int i = -1; i <= 1; i++) {
        vec3 h = normalize(flat_ + (tangent[0] * a.x + tangent[1] * a.y * .5) * float(i) * .8);
        out_ += gap_(vAt + flat_ * mix(1.1, .2, abs(flat_.y)), reflect(-v, h), .1 + most) / 3.;
      }
    }
    gloss = mix(met, gloss * mix(1., reach, traces > 0. ? .3 : 1.) * mix(.25, 1., lit), out_);
  }

  vec3 body = base * (1. - metal_) * wide / 3.14159265;
  vec3 sum = body * (1. - up * (1. - metal_)) + gloss;
  if (coat > 0.) {
    float fr = .04 + .96 * pow(1. - clamp(dot(flat_, v), 0., 1.), 5.);
    sum = mix(sum, studio(vAt, reflect(-v, flat_), .02), fr * coat * reach);
  }
  sum += tint * glow;
  // One number that is none would spoil this spot for good.
  if (!(dot(sum, vec3(1.)) < 1e4)) sum = tint * .3;
  color_ = vec4(max(sum, 0.), 1.);
  if (glass > 0.) {
    // Clear plastic: what it mirrors on top of what is behind it.
    float fr = .04 + .96 * pow(1. - clamp(dot(flat_, v), 0., 1.), 5.);
    vec3 mirror = studio(vAt, reflect(-v, flat_), .01 + used.r * .02) * fr * 1.15;
    float haze = used.g * .07 + max(0., used.r - .5) * .05 + used.b * .05;
    color_ = vec4(mirror + wide / 3.14159265 * haze * .5, clamp((1. - glass) * .7 + haze * .5 + fr + .05, 0., 1.));
  }
  if (clear_ < 1.) color_ *= clear_;
}`;

const loader = new TextureLoader();
const loaded = new Map<string, Texture>();
/** A small surface that is laid out over and over again. */
export function tile(name: string, ready?: () => void) {
  let texture = loaded.get(name);
  if (!texture) {
    texture = loader.load(`/player/${name}.webp`, ready);
    texture.wrapS = texture.wrapT = RepeatWrapping;
    texture.anisotropy = 8;
    // The picture is upside down for WebGL, but Blender's is not.
    loaded.set(name, texture);
  }
  return texture;
}

export type Skin = ShaderMaterial;
export type Extra = {
  print?: Texture;
  baked?: Texture;
  color?: string | Color;
};
/** A material by its name in looks.json. */
export function skin(name: string, extra: Extra = {}): Skin {
  const look = (looks as Record<string, unknown>)[name] as Look | undefined;
  if (!look) throw new Error(`No look called ${name}`);
  common.marks.value ??= tile("marks");
  const { round, ...rest } = common;
  const material = new ShaderMaterial({
    glslVersion: GLSL3,
    vertexShader: vertex,
    fragmentShader: fragment,
    uniforms: {
      ...rest,
      round_: round,
      tint: { value: new Color(extra.color ?? look.color) },
      metal: { value: look.metal },
      rough: { value: look.rough },
      bump: { value: look.bump ?? 0 },
      often: { value: look.size ?? 1 },
      worn: { value: look.worn ?? 0 },
      stretch: { value: look.stretch ?? 0 },
      coat: { value: look.coat ?? 0 },
      soft: { value: look.soft ?? 0 },
      through: { value: new Color(look.through ?? "#000") },
      edge: { value: look.edge ?? 0 },
      dust: { value: look.dust ?? 0 },
      pores: { value: look.pores ?? 0 },
      glass: { value: look.glass ?? 0 },
      glow: { value: 0 },
      clear_: { value: 1 },
      fine: { value: look.fine ? tile(look.fine) : common.marks.value },
      hasFine: { value: look.fine ? 1 : 0 },
      print: { value: extra.print ?? common.marks.value },
      hasPrint: { value: extra.print ? 1 : 0 },
      baked: { value: extra.baked ?? common.marks.value },
      hasBaked: { value: extra.baked ? 1 : 0 },
      slide: { value: new Vector2() },
    },
  });
  material.name = name;
  if (look.glass) {
    material.transparent = true;
    material.depthWrite = false;
    material.blending = NormalBlending;
    material.premultipliedAlpha = true;
    material.side = DoubleSide;
  }
  return material;
}
