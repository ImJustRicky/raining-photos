import {
  Color,
  DepthTexture,
  FloatType,
  GLSL3,
  HalfFloatType,
  LinearFilter,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  NearestFilter,
  type Object3D,
  OrthographicCamera,
  PerspectiveCamera,
  PlaneGeometry,
  RedFormat,
  Scene,
  ShaderMaterial,
  UnsignedByteType,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderer,
  WebGLRenderTarget,
} from "three";
import type { Quality } from "../quality.ts";
import { common, LAMPS, LIGHT_GLSL } from "./skins.ts";
import { plan, type Ray, rays, STUDIO_GLSL } from "./studio.ts";

/*
 * Takes the picture. While something moves it is drawn at once, with a few
 * soft shadows. When it lies still, round after round is added up with other
 * directions of light and other mirrors, until it is as good as a slow
 * renderer's, and then nothing is drawn any more.
 */

/** Things that throw a shadow, and things that move while a tape plays. */
export const CASTS = 1;
export const MOVES = 2;

const LEVELS: Record<
  Quality,
  {
    /** Points of the picture for one of the page: at rest, and on the move. */
    ratio: number;
    draft: number;
    shadow: number;
    rounds: number;
    samples: number;
    /** Whether the draft looks for parts in the way of its mirrors. */
    traces: boolean;
  }
> = {
  light: {
    ratio: 1.5,
    draft: 1,
    shadow: 1024,
    rounds: 48,
    samples: 2,
    traces: false,
  },
  medium: {
    ratio: 1.75,
    draft: 1.15,
    shadow: 2048,
    rounds: 96,
    samples: 4,
    traces: true,
  },
  high: {
    ratio: 2,
    draft: 1.4,
    shadow: 3072,
    rounds: 144,
    samples: 4,
    traces: true,
  },
};
const ALL = 1024;
/** So many lamps make the draft's shadow on the floor, in tiles of a sheet. */
const FLOOR_LAMPS = 16;
const SHEET = 4;

const screen = /* glsl */ `
out vec2 at;
void main() { at = uv; gl_Position = vec4(position.xy, 0., 1.); }`;

export const FILM_GLSL = /* glsl */ `
vec3 film(vec3 v) {
  v *= ${(plan.exposure / 0.6).toFixed(5)};
  v = mat3(.59719, .076, .0284, .35458, .90834, .13383, .04823, .01566, .83777) * v;
  v = (v * (v + .0245786) - .000090537) / (v * (.983729 * v + .432951) + .238081);
  return mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602) * v;
}
vec3 show(vec3 v) {
  vec3 white = film(vec3(${plan.white.toFixed(5)}));
  v = clamp(film(v) / white, 0., 1.);
  return mix(v * 12.92, 1.055 * pow(max(v, .0031308), vec3(1. / 2.4)) - .055, step(.0031308, v));
}`;

/** The digits of a number behind the point, back to front: even at any count. */
function split(n: number, base: number) {
  let part = 1;
  let sum = 0;
  for (; n > 0; n = Math.floor(n / base)) {
    part /= base;
    sum += part * (n % base);
  }
  return sum;
}

export function makeStage(canvas: HTMLCanvasElement, first: Quality) {
  let level = first;
  const renderer = new WebGLRenderer({
    canvas,
    antialias: false,
    alpha: false,
    powerPreference: "high-performance",
  });
  renderer.autoClear = false;
  renderer.info.autoReset = false;
  const deep = renderer.extensions.has("EXT_color_buffer_float");
  const scene = new Scene();
  const camera = new PerspectiveCamera(24, 1, 20, 4000);
  const all = () => {
    for (const layer of [0, CASTS, MOVES]) camera.layers.enable(layer);
  };
  all();
  let { ratio, draft, shadow, rounds, samples, traces } = LEVELS[level];
  common.traces.value = traces ? 1 : 0;

  // Four shadows side by side in one picture of depths.
  const lamps = () => {
    const depth = new DepthTexture(shadow, shadow);
    return {
      depth,
      into: new WebGLRenderTarget(shadow, shadow, { depthTexture: depth }),
      way: Array.from({ length: LAMPS }, () => new Vector3(0, 1, 0)),
      color: Array.from({ length: LAMPS }, () => new Color(0)),
      space: Array.from({ length: LAMPS }, () => new Matrix4()),
    };
  };
  type Lamps = ReturnType<typeof lamps>;
  /** The draft keeps its four lamps, the slow picture has new ones each time. */
  const [steady, other] = [lamps(), lamps()];
  function use(it: Lamps) {
    common.shadows.value = it.depth;
    common.lampWay.value = it.way;
    common.lampColor.value = it.color;
    common.lampSpace.value = it.space;
  }
  const lamp = new OrthographicCamera(-1, 1, 1, -1, 1, 1600);
  lamp.layers.set(CASTS);
  // And one from straight above, for what stands in the way of mirrors.
  const heightDepth = new DepthTexture(1024, 1024);
  const heights = new WebGLRenderTarget(1024, 1024, {
    depthTexture: heightDepth,
  });
  common.heights.value = heightDepth;
  const above = new OrthographicCamera(-80, 80, 80, -80, 0, 200);
  above.layers.set(CASTS);
  above.rotation.x = -Math.PI / 2;
  const plain = new MeshBasicMaterial({ colorWrite: false });
  const list = rays(ALL);

  // The draft's shadow on the floor is so soft that a small picture of it,
  // seen from above, does.
  const onFloor = new WebGLRenderTarget(512, 512, {
    type: HalfFloatType,
    depthBuffer: false,
  });
  const reachOf = { value: new Vector3() };
  /** So few lamps make a shadow too dark in its middle: 1 with only four. */
  const few = { value: 1 };
  /** What each lamp leaves of the floor, one tile for every lamp. */
  const sheet = new WebGLRenderTarget(384 * SHEET, 384 * SHEET, {
    format: RedFormat,
    type: UnsignedByteType,
    depthBuffer: false,
  });
  const bright = { value: new Array<number>(FLOOR_LAMPS).fill(1) };

  // The floor takes the shadows, and is white everywhere else.
  const ground = new Mesh(
    new PlaneGeometry(9000, 9000).rotateX(-Math.PI / 2),
    new ShaderMaterial({
      glslVersion: GLSL3,
      uniforms: {
        ...common,
        round_: common.round,
        onFloor: { value: onFloor.texture },
        reach: reachOf,
        few,
      },
      vertexShader: `out vec3 vAt; void main() { vec4 p = modelMatrix * vec4(position, 1.); vAt = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`,
      fragmentShader: /* glsl */ `
      precision highp float;
      precision highp int;
      in vec3 vAt;
      out vec4 color_;
      uniform sampler2D onFloor;
      uniform vec3 reach;
      uniform float few;
      ${STUDIO_GLSL}
      ${LIGHT_GLSL}
      void main() {
        float got = 0., all = 1e-5;
        vec3 at = vAt;
        if (round_ == 0.) {
          vec2 q = (vAt.xz - reach.xy) / reach.z * .5 + .5;
          vec2 sum = vec2(0.);
          for (int i = 0; i < 4; i++)
            sum += texture(onFloor, q + (vec2(i % 2, i / 2) * 2. - 1.) / 420.).rg;
          float part = sum.r / max(sum.g, 1e-5);
          part = mix(part, 1., .1 * few) * mix(1., floorShade(vAt.xz, .1), .35 * few);
          color_ = vec4(vec3(${plan.white.toFixed(5)}) * part, 1.);
          return;
        }
        {
          // Away from the player its shadow is soft anyway, so a few
          // millimetres of chance spread out what so few lamps leave.
          vec2 q = abs(vAt.xz - shade.xy) - shade.zw;
          float far = length(max(q, 0.));
          float a = (even(gl_FragCoord.xy) + round_ * .618034) * 6.2832;
          float wide = sqrt(fract(even(gl_FragCoord.yx + 37.) + round_ * .754877));
          at.xz += vec2(cos(a), sin(a)) * min(7., far * .16) * wide;
        }
        for (int i = 0; i < LAMPS; i++) {
          float l = lampColor[i].g * max(0., lampWay[i].y);
          all += l;
          got += l * open_(i, at, vec3(0., 1., 0.));
        }
        float part = got / all;
        color_ = vec4(vec3(${plan.white.toFixed(5)}) * part, 1.);
      }`,
    }),
  );
  scene.add(ground);

  const type = deep ? FloatType : HalfFloatType;
  const target = (more = {}) =>
    new WebGLRenderTarget(4, 4, {
      type: HalfFloatType,
      magFilter: NearestFilter,
      minFilter: NearestFilter,
      depthBuffer: false,
      ...more,
    });
  const now = target({ depthBuffer: true, samples });
  // On the move the whole picture is a little smaller, which nobody sees.
  const small = target({
    depthBuffer: true,
    samples,
    magFilter: LinearFilter,
    minFilter: LinearFilter,
  });
  const once = target({ depthBuffer: true });
  let [sum, next, kept] = [1, 2, 3].map(() => target({ type })) as [
    WebGLRenderTarget,
    WebGLRenderTarget,
    WebGLRenderTarget,
  ];
  /** Where parts have moved since the slow picture, and the kept one, began. */
  let [mask, maskKept] = [1, 2].map(() =>
    target({ depthBuffer: true, type: UnsignedByteType }),
  ) as [WebGLRenderTarget, WebGLRenderTarget];

  // What was drawn a moment ago helps: every frame looks a little beside the
  // last, and all together they have smooth edges and no grain.
  small.depthTexture = new DepthTexture(4, 4);
  let [calm, calmer] = [1, 2].map(() =>
    target({ magFilter: LinearFilter, minFilter: LinearFilter }),
  ) as [WebGLRenderTarget, WebGLRenderTarget];
  /** So many frames are in there, none after a jump. */
  let remembers = 0;
  const [here, before] = [new Matrix4(), new Matrix4()];

  const flat = new Mesh(new PlaneGeometry(2, 2));
  const flatScene = new Scene();
  flatScene.add(flat);
  const eye = new OrthographicCamera();
  const over = (
    fragmentShader: string,
    uniforms: Record<string, { value: unknown }>,
  ) =>
    new ShaderMaterial({
      glslVersion: GLSL3,
      vertexShader: screen,
      fragmentShader,
      uniforms,
      depthTest: false,
      depthWrite: false,
    });
  const add = over(
    `in vec2 at; out vec4 color_; uniform sampler2D was, fresh; uniform float part;
    void main() { color_ = mix(texture(was, at), texture(fresh, at), part); }`,
    { was: { value: null }, fresh: { value: null }, part: { value: 1 } },
  );
  const recall = over(
    `precision highp float;
    in vec2 at; out vec4 color_;
    uniform sampler2D fresh, was;
    uniform highp sampler2D depth;
    uniform mat4 back, before;
    uniform float part;
    // Bright spots count less, or one of them would light up a whole edge.
    vec3 low(vec3 c) { return c / (1. + max(c.r, max(c.g, c.b))); }
    vec3 high(vec3 c) { return c / max(1. - max(c.r, max(c.g, c.b)), 1e-3); }
    void main() {
      vec2 texel = 1. / vec2(textureSize(fresh, 0));
      vec3 mid = low(texture(fresh, at).rgb), sum = vec3(0.), square = vec3(0.);
      float near = 1.;
      for (int i = 0; i < 9; i++) {
        vec2 q = at + vec2(i % 3 - 1, i / 3 - 1) * texel;
        vec3 c = low(texture(fresh, q).rgb);
        sum += c; square += c * c;
        float z = texture(depth, q).r;
        near = min(near, z);
      }
      // Where this spot was in the last picture, if only the eye has moved.
      vec4 p = back * vec4(vec3(at, near) * 2. - 1., 1.);
      vec4 old = before * vec4(p.xyz / p.w, 1.);
      vec2 q = old.xy / old.w * .5 + .5;
      sum /= 9.;
      vec3 wide = sqrt(max(square / 9. - sum * sum, 0.)) * 1.1 + .002;
      vec3 then = low(texture(was, q).rgb);
      vec3 kept = clamp(then, sum - wide, sum + wide);
      float k = part;
      if (q.x < 0. || q.y < 0. || q.x > 1. || q.y > 1.) k = 1.;
      color_ = vec4(high(mix(kept, mid, k)), 1.);
    }`,
    {
      fresh: { value: small.texture },
      depth: { value: small.depthTexture },
      was: { value: null },
      back: { value: here },
      before: { value: before },
      part: { value: 1 },
    },
  );
  /** The part of the picture the draft covers: its corner and its size. */
  const piece = new Vector4(0, 0, 1, 1);
  const finish = over(
    `in vec2 at; out vec4 color_;
    uniform sampler2D quick, slow, kept, moving, moved;
    uniform float part, keeps, ghost;
    uniform vec4 piece;
    ${FILM_GLSL}
    float noise(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
    void main() {
      vec3 a = texture(quick, (at - piece.xy) / piece.zw).rgb;
      vec3 low = a;
      if (keeps > 0.) low = mix(texture(kept, at).rgb, a, texture(moved, at).r);
      else if (ghost > 0.) low = mix(a, texture(kept, at).rgb, ghost);
      if (part > 0.) low = mix(low, mix(texture(slow, at).rgb, a, texture(moving, at).r), part);
      color_ = vec4(show(low) + (noise(gl_FragCoord.xy) - .5) / 255., 1.);
    }`,
    {
      quick: { value: null },
      slow: { value: null },
      kept: { value: null },
      moving: { value: null },
      moved: { value: null },
      part: { value: 0 },
      keeps: { value: 0 },
      ghost: { value: 0 },
      piece: { value: piece },
    },
  );
  /** One lamp's shadow on the floor, seen from above. It needs no chance. */
  const fallen = new ShaderMaterial({
    glslVersion: GLSL3,
    uniforms: {
      ...common,
      round_: { value: 0 },
      reach: reachOf,
      only: { value: 0 },
    },
    vertexShader: screen,
    fragmentShader: /* glsl */ `
    precision highp float;
    precision highp int;
    in vec2 at;
    out vec4 color_;
    uniform vec3 reach;
    uniform int only;
    ${LIGHT_GLSL}
    vec2 ring(int k, float n) {
      float a = float(k) * 2.399963;
      return vec2(cos(a), sin(a)) * sqrt((float(k) + .5) / n);
    }
    void main() {
      vec2 far = at * 2. - 1.;
      vec3 p = vec3(reach.x + far.x * reach.z, grain * 2.2, reach.y + far.y * reach.z);
      vec3 q = (lampSpace[only] * vec4(p, 1.)).xyz;
      vec2 corner = vec2(only % 2, only / 2) * .5, texel = 1. / vec2(textureSize(shadows, 0));
      vec2 low = corner + texel, high = corner + .5 - texel, spot = corner + q.xy * .5;
      float found = 0., gap = 0.;
      for (int k = 0; k < 20; k++) {
        vec2 off = ring(k, 20.) * 12. / grain;
        float z = texture(shadows, clamp(spot + off * texel, low, high)).r;
        if (z < q.z - length(off) * .00012 * grain) { found += 1.; gap += (q.z - z) * 1600.; }
      }
      float open = 1.;
      if (found > 0.) {
        float wide = clamp(gap / found * .55 / grain, 1.6, 60.);
        open = 0.;
        for (int k = 0; k < 48; k++) {
          vec2 off = ring(k, 48.) * wide;
          float z = texture(shadows, clamp(spot + off * texel, low, high)).r;
          open += smoothstep(-.0004, .0004, z - q.z + length(off) * .00012 * grain) / 48.;
        }
      }
      // Out to its rim it fades, so that nobody sees where it ends.
      open = mix(1., open, smoothstep(1., .85, max(abs(far.x), abs(far.y))));
      color_ = vec4(open);
    }`,
    depthTest: false,
    depthWrite: false,
  });
  /** All tiles together, or one more lamp on top of what is there. */
  const gather = new ShaderMaterial({
    glslVersion: GLSL3,
    uniforms: {
      sheet: { value: sheet.texture },
      bright,
      one: { value: -1 },
      part: { value: 1 },
    },
    vertexShader: screen,
    fragmentShader: /* glsl */ `
    precision highp float;
    precision highp int;
    in vec2 at;
    out vec4 color_;
    uniform sampler2D sheet;
    uniform float bright[${FLOOR_LAMPS}], part;
    uniform int one;
    void main() {
      float got = 0., all = 0.;
      vec2 inside = clamp(at, .002, .998);
      for (int i = 0; i < ${FLOOR_LAMPS}; i++) {
        if (one >= 0 && i != one) continue;
        got += bright[i] * texture(sheet, (vec2(i % ${SHEET}, i / ${SHEET}) + inside) / ${SHEET}.).r;
        all += bright[i];
      }
      float n = one < 0 ? ${FLOOR_LAMPS}. : 1.;
      color_ = vec4(got / n, all / n, 0., part);
    }`,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const paint = (material: ShaderMaterial, into: WebGLRenderTarget | null) => {
    flat.material = material;
    renderer.setRenderTarget(into);
    renderer.render(flatScene, eye);
  };
  const covered = new MeshBasicMaterial({ color: "#fff" });

  let round = 0;
  let count_ = 0;
  let drafts = 0;
  let steps = 0;
  /** How far the slow picture has faded in. */
  let shown = 0;
  /** The last finished picture stays while single parts of it move. */
  let keeps = false;
  /** Or fades away when everything moves. */
  let ghost = 0;
  /** The finished picture is out of date, and is made again behind itself. */
  let stale = false;
  let last = 0;
  const reach = { middle: new Vector3(20, 10, 0), size: 170 };
  const size = new Vector2();

  /** One lamp's light, and what stands in it. */
  function light(it: Lamps, i: number, ray: Ray) {
    const { into: shadows, way, color, space } = it;
    common.grain.value = (2 * reach.size) / (shadow / 2);
    scene.overrideMaterial = plain;
    way[i]!.copy(ray.way);
    color[i]!.copy(ray.color).multiplyScalar(ALL / LAMPS);
    lamp.left = lamp.bottom = -reach.size;
    lamp.right = lamp.top = reach.size;
    lamp.position.copy(reach.middle).addScaledVector(ray.way, 800);
    lamp.up.set(
      Math.abs(ray.way.y) > 0.99 ? 1 : 0,
      Math.abs(ray.way.y) > 0.99 ? 0 : 1,
      0,
    );
    lamp.lookAt(reach.middle);
    lamp.updateProjectionMatrix();
    lamp.updateMatrixWorld();
    space[i]!.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(lamp.projectionMatrix)
      .multiply(lamp.matrixWorldInverse);
    const half = shadow / 2;
    shadows.viewport.set((i % 2) * half, Math.floor(i / 2) * half, half, half);
    shadows.scissor.copy(shadows.viewport);
    shadows.scissorTest = true;
    renderer.setRenderTarget(shadows);
    renderer.clear(true, true, false);
    renderer.render(scene, lamp);
    shadows.scissorTest = false;
    shadows.viewport.set(0, 0, shadow, shadow);
    scene.overrideMaterial = null;
  }

  /** For the draft one lamp after the other: shadows may be a little late. */
  let next_ = 0;
  let nextFloor = 0;
  let fresh = false;
  /** So many lamps are in the draft's shadow on the floor. */
  let lit = 0;
  /** Lets a lamp of a set fall on its tile of the floor's sheet. */
  function fall(it: Lamps, i: number, tile: number) {
    use(it);
    fallen.uniforms["only"]!.value = i;
    bright.value[tile] = it.color[i]!.g * Math.max(0, it.way[i]!.y);
    const wide = sheet.width / SHEET;
    sheet.viewport.set(
      (tile % SHEET) * wide,
      Math.floor(tile / SHEET) * wide,
      wide,
      wide,
    );
    paint(fallen, sheet);
    sheet.viewport.set(0, 0, sheet.width, sheet.height);
  }
  const floorLamp = (tile: number) => list[(3 + tile * 5) % ALL]!;
  function lights(each: number) {
    reachOf.value.set(reach.middle.x, reach.middle.z, reach.size);
    const { one, part } = gather.uniforms as Record<string, { value: number }>;
    if (!each && fresh) {
      // Only the camera moves: more and more lamps make the shadow better.
      if (lit < 160) {
        const i = lit % LAMPS;
        light(other, i, list[(lit * 7 + 40) % ALL]!);
        // It takes the place of a lamp that is in the sum already.
        const tile = lit % FLOOR_LAMPS;
        const was = bright.value[tile]!;
        fall(other, i, tile);
        one!.value = tile;
        part!.value = 1 / ++lit;
        paint(gather, onFloor);
        bright.value[tile] = was;
        worn = true;
      }
    } else {
      const all = !fresh || worn;
      fresh = true;
      worn = false;
      // The first four also shine on the things themselves.
      for (let k = 0; k < (all ? LAMPS : 1); k++) {
        next_ = (next_ + 1) % LAMPS;
        light(steady, next_, floorLamp(next_));
        fall(steady, next_, next_);
        if (next_ === 0) measure();
      }
      const more = FLOOR_LAMPS - LAMPS;
      for (let k = 0; k < (all ? more : each); k++) {
        nextFloor = (nextFloor + 1) % more;
        const tile = LAMPS + nextFloor;
        light(other, tile % LAMPS, floorLamp(tile));
        fall(other, tile % LAMPS, tile);
      }
      one!.value = -1;
      part!.value = 1;
      lit = FLOOR_LAMPS;
      paint(gather, onFloor);
    }
    few.value = Math.max(0, 0.45 * (1 - (lit - FLOOR_LAMPS) / 60));
    use(steady);
  }
  /** Some tiles were lent to other lamps while only the camera moved. */
  let worn = false;

  function measure() {
    const { x, y } = common.shade.value;
    common.field.value.set(x, y, 80, 200);
    above.position.set(x, 200, y);
    above.updateMatrixWorld();
    scene.overrideMaterial = plain;
    renderer.setRenderTarget(heights);
    renderer.clear(true, true, false);
    renderer.render(scene, above);
    scene.overrideMaterial = null;
  }

  function take(into: WebGLRenderTarget) {
    renderer.setRenderTarget(into);
    renderer.setClearColor(new Color(1, 1, 1).multiplyScalar(plan.white), 1);
    renderer.clear();
    renderer.render(scene, camera);
  }

  /** Where the works have moved since the slow picture began. */
  const spot = { left: 1, low: 1, right: -1, high: -1 };
  const middle = new Vector3();
  function follow(it: Object3D) {
    if (!it.visible) return;
    if (it instanceof Mesh && it.layers.isEnabled(MOVES)) {
      const { geometry, matrixWorld } = it as Mesh;
      if (!geometry.boundingSphere) geometry.computeBoundingSphere();
      const ball = geometry.boundingSphere!;
      middle.copy(ball.center).applyMatrix4(matrixWorld);
      const wide = Math.min(
        ball.radius * matrixWorld.getMaxScaleOnAxis(),
        it.userData["shows"] ?? Infinity,
      );
      const far = -middle.applyMatrix4(camera.matrixWorldInverse).z - wide;
      middle.applyMatrix4(camera.projectionMatrix);
      const up =
        (wide * camera.projectionMatrix.elements[5]!) / Math.max(1, far);
      const side = up / camera.aspect;
      spot.left = Math.min(spot.left, middle.x - side);
      spot.right = Math.max(spot.right, middle.x + side);
      spot.low = Math.min(spot.low, middle.y - up);
      spot.high = Math.max(spot.high, middle.y + up);
    }
    for (const child of it.children) follow(child);
  }
  /** Only a part of the picture is drawn again, if any. */
  function cut(it: WebGLRenderTarget) {
    follow(scene);
    const x = Math.max(0, Math.floor((spot.left * 0.5 + 0.5) * size.x) - 2);
    const y = Math.max(0, Math.floor((spot.low * 0.5 + 0.5) * size.y) - 2);
    const x2 = Math.min(
      size.x,
      Math.ceil((spot.right * 0.5 + 0.5) * size.x) + 2,
    );
    const y2 = Math.min(
      size.y,
      Math.ceil((spot.high * 0.5 + 0.5) * size.y) + 2,
    );
    if (x2 <= x || y2 <= y) return false;
    const wide = Math.ceil((x2 - x) / 64) * 64;
    const high = Math.ceil((y2 - y) / 64) * 64;
    if (it.width !== wide || it.height !== high) it.setSize(wide, high);
    camera.setViewOffset(size.x, size.y, x, size.y - y - high, wide, high);
    piece.set(x / size.x, y / size.y, wide / size.x, high / size.y);
    return true;
  }

  function refine() {
    round++;
    common.round.value = round;
    // Every point a little beside the last one makes the edges smooth.
    // More often near its middle, as the grain of a film is.
    const lens = (n: number) => {
      const k = n % 1;
      return k < 0.5 ? Math.sqrt(2 * k) - 1 : 1 - Math.sqrt(2 - 2 * k);
    };
    const [x, y] = [lens(split(round, 2)), lens(split(round, 3))];
    camera.setViewOffset(size.x, size.y, x, y, size.x, size.y);
    for (let i = 0; i < LAMPS; i++)
      light(other, i, list[(round * LAMPS + i) % ALL]!);
    use(other);
    take(once);
    camera.clearViewOffset();
    add.uniforms["was"]!.value = sum.texture;
    add.uniforms["fresh"]!.value = once.texture;
    add.uniforms["part"]!.value = 1 / round;
    paint(add, next);
    [sum, next] = [next, sum];
  }

  /** Marks where the parts are that move right now. */
  function mark(it: WebGLRenderTarget) {
    renderer.setRenderTarget(it);
    renderer.clearDepth();
    // Only what throws a shadow hides them, glass doesn't.
    camera.layers.set(CASTS);
    scene.overrideMaterial = plain;
    renderer.render(scene, camera);
    camera.layers.set(MOVES);
    scene.overrideMaterial = covered;
    renderer.render(scene, camera);
    scene.overrideMaterial = null;
    all();
  }
  /** The slow picture begins from nothing. */
  function begin() {
    round = shown = 0;
    renderer.setRenderTarget(mask);
    renderer.setClearColor(0, 0);
    renderer.clear();
  }
  const nowhere = () =>
    Object.assign(spot, { left: 1, low: 1, right: -1, high: -1 });

  /**
   * `moves` is what goes on: nothing, only single parts of the works, only
   * the one who looks, or everything.
   */
  function draw(moves: "nothing" | "works" | "view" | "all") {
    renderer.info.reset();
    const time = performance.now();
    const passed = Math.min(0.05, (time - last) / 1000);
    last = time;
    const works = moves === "works";
    const whole = moves === "all" || moves === "view";
    common.stir.value =
      !whole && (shown >= 1 || keeps) ? 0 : (++drafts * 0.618034) % 1;
    if (whole) {
      if (shown >= 1) [kept, sum] = [sum, kept];
      if (shown >= 1 || keeps) ghost = 1;
      keeps = stale = false;
      begin();
      nowhere();
    } else if (stale && shown >= 1) {
      [kept, sum] = [sum, kept];
      [maskKept, mask] = [mask, maskKept];
      keeps = true;
      stale = false;
      begin();
    } else if (stale && shown === 0) {
      stale = false;
      begin();
    }
    ghost = Math.max(0, ghost - passed / 0.16);

    // As soon as a finished picture is there, only parts are drawn quickly.
    const some = shown >= 1 || keeps;
    if (works && (!some || ++count_ % 3 === 0)) {
      mark(mask);
      if (keeps) mark(maskKept);
    }
    if (moves !== "nothing" || (round === 0 && !keeps)) {
      common.round.value = 0;
      lights(moves === "view" ? 0 : works ? 1 : 2);
      if (!some) {
        piece.set(0, 0, 1, 1);
        const n = (++steps % 8) + 1;
        const { width, height } = small;
        camera.setViewOffset(
          width,
          height,
          split(n, 2) - 0.5,
          split(n, 3) - 0.5,
          width,
          height,
        );
        take(small);
        camera.clearViewOffset();
        here
          .multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
          .invert();
        recall.uniforms["was"]!.value = calm.texture;
        recall.uniforms["part"]!.value = Math.max(0.16, 1 / ++remembers);
        paint(recall, calmer);
        before.copy(here).invert();
        [calm, calmer] = [calmer, calm];
        finish.uniforms["quick"]!.value = calm.texture;
      } else if (((remembers = 0), cut(now))) {
        take(now);
        camera.clearViewOffset();
        finish.uniforms["quick"]!.value = now.texture;
      }
    }
    if (moves !== "all" && moves !== "view") {
      const each = level === "high" && !works ? 2 : 1;
      for (let i = 0; i < each && round < rounds; i++) refine();
      // It comes in softly, once it is better than what is there.
      if (round >= Math.min(26, rounds / 2) && shown < 1) {
        shown = Math.min(1, shown + passed / 0.5);
        if (shown === 1) {
          keeps = false;
          nowhere();
        }
      }
    }
    Object.assign(finish.uniforms["slow"]!, { value: sum.texture });
    Object.assign(finish.uniforms["kept"]!, { value: kept.texture });
    Object.assign(finish.uniforms["moving"]!, { value: mask.texture });
    Object.assign(finish.uniforms["moved"]!, { value: maskKept.texture });
    finish.uniforms["part"]!.value = shown * shown * (3 - 2 * shown);
    finish.uniforms["keeps"]!.value = keeps ? 1 : 0;
    finish.uniforms["ghost"]!.value = ghost;
    paint(finish, null);
  }
  function again() {
    begin();
    nowhere();
    keeps = stale = fresh = false;
    ghost = remembers = 0;
  }
  function choose(it: Quality) {
    if (it === level) return;
    level = it;
    ({ ratio, draft, shadow, rounds, samples, traces } = LEVELS[level]);
    common.traces.value = traces ? 1 : 0;
    now.samples = small.samples = samples;
    now.dispose();
    small.dispose();
    for (const { into } of [steady, other]) into.setSize(shadow, shadow);
    resize(canvas.clientWidth, canvas.clientHeight);
  }
  /** What one draft costs on this computer, in milliseconds. */
  function cost() {
    const gl = renderer.getContext();
    const one = new Uint8Array(4);
    const wait = () =>
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one);
    let best = Infinity;
    draw("all");
    wait();
    for (let k = 0; k < 4; k++) {
      const from = performance.now();
      for (let i = 0; i < 3; i++) draw("all");
      wait();
      best = Math.min(best, (performance.now() - from) / 3);
    }
    again();
    return best;
  }
  function resize(width: number, height: number) {
    renderer.setPixelRatio(Math.min(devicePixelRatio, ratio));
    renderer.setSize(width, height, false);
    renderer.getDrawingBufferSize(size);
    for (const it of [once, sum, next, kept, mask, maskKept])
      it.setSize(size.x, size.y);
    // A small picture has points to spare.
    const most = draft * Math.max(1, Math.sqrt(1.3e6 / (width * height)));
    const less = Math.min(1, most / renderer.getPixelRatio());
    for (const it of [small, calm, calmer])
      it.setSize(Math.round(size.x * less), Math.round(size.y * less));
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    again();
  }

  return {
    piece,
    renderer,
    scene,
    camera,
    draw,
    resize,
    reach,
    /** The picture is finished, and stays as it is. */
    get done() {
      return round >= rounds && shown >= 1 && !ghost && !stale;
    },
    /** From nothing, for instance when the camera was put elsewhere. */
    again,
    /** A part has come to rest: a new picture fades in over the finished one. */
    renew() {
      stale = true;
    },
    choose,
    cost,
    get level() {
      return level;
    },
    cast(it: Object3D, moves = false) {
      it.layers.enable(CASTS);
      if (moves) it.layers.enable(MOVES);
    },
    /** This part always moves by itself, or not at all. */
    moves(it: Object3D) {
      it.traverse((part) => part.layers.enable(MOVES));
    },
    dispose() {
      for (const it of [
        now,
        small,
        once,
        sum,
        next,
        kept,
        mask,
        maskKept,
        onFloor,
        sheet,
        calm,
        calmer,
        heights,
      ])
        it.dispose();
      for (const it of [steady, other]) {
        it.into.dispose();
        it.depth.dispose();
      }
      heightDepth.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
export type Stage = ReturnType<typeof makeStage>;
