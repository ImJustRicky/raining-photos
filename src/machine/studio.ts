import { Color, Vector2, Vector3, Vector4 } from "three";
import plan from "./studio.json" with { type: "json" };

/*
 * The photographer's studio: a white floor, a pale room and four soft boxes.
 * The plan is shared with Blender. Mirrors ask the shader below what they see
 * in a direction; matt surfaces get light from a list of directions, which is
 * sorted so that the first few are a fair picture of all of them.
 */

export { plan };
/** From the plan's measures (z up) to those of the page (y up). */
const turned = ([x, y, z]: number[]) => new Vector3(x, z, -y!);

type Soft = {
  at: Vector3;
  /** Half of its width and height, as directions. */
  side: Vector3;
  up: Vector3;
  way: Vector3;
  half: Vector2;
  color: Color;
  fade: number;
};
export const boxes: Soft[] = plan.lights.map((light) => {
  const at = turned(light.at);
  const way = turned(light.to).sub(at).normalize();
  // As Blender turns it: its top points to where its y axis goes.
  const up = new Vector3(0, 1, 0);
  up.addScaledVector(way, -up.dot(way)).normalize();
  const side = new Vector3().crossVectors(way, up);
  const color = new Color(light.color).multiplyScalar(light.power);
  const [w, h] = light.size as [number, number];
  return {
    at,
    side,
    up,
    way,
    half: new Vector2(w / 2, h / 2),
    color,
    fade: light.fade,
  };
});

const smooth = (t: number) => {
  const k = Math.min(1, Math.max(0, t));
  return k * k * (3 - 2 * k);
};
/** The light that comes from a direction, seen from the middle of the floor. */
function seen(way: Vector3, out: Color) {
  const { world } = plan;
  if (way.y < 0) return out.setScalar(FLOOR);
  // The walls are lit from below, in some directions more than in others, so
  // that metal has a soft course of light from wherever one looks at it.
  const band = (way.y - world.at) / world.wide;
  const flat = way.x * way.x + way.z * way.z || 1;
  const turn =
    (way.x * way.x - way.z * way.z) * Math.cos(world.turn) +
    2 * way.x * way.z * Math.sin(world.turn);
  out.setScalar(
    world.side +
      (world.top - world.side) * smooth(way.y / 0.9) +
      world.band * Math.exp(-band * band) * (0.55 + (0.45 * turn) / flat),
  );
  for (const box of boxes) {
    const down = -way.dot(box.way);
    if (down <= 0) continue;
    const t = box.at.dot(box.way) / way.dot(box.way);
    const hit = way.clone().multiplyScalar(t).sub(box.at);
    const u = hit.dot(box.side) / box.half.x;
    const v = hit.dot(box.up) / box.half.y;
    if (Math.abs(u) > 1 || Math.abs(v) > 1) continue;
    const far = Math.hypot(u, v) / 2;
    out
      .copy(box.color)
      .multiplyScalar(1 - box.fade * smooth((far - 0.12) / 0.5));
  }
  return out;
}

export type Ray = { way: Vector3; color: Color };
let FLOOR = 0;

/** A low spiral over the ball, even everywhere. */
const spiral = (i: number, n: number) => {
  const y = 1 - (2 * i + 1) / n;
  const r = Math.sqrt(1 - y * y);
  const a = i * 2.399963;
  return new Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
};

/** The brightness of the bare floor, and of everything that is matt and white. */
function floorLight() {
  let sum = 0;
  const n = 20_000;
  const color = new Color();
  for (let i = 0; i < n / 2; i++) {
    const way = spiral(i, n);
    seen(way, color);
    sum += color.g * way.y;
  }
  return (sum * 4 * plan.floor) / n;
}
FLOOR = floorLight();
export const floorShine = FLOOR;

/**
 * So many directions, more of them where more light comes from. Every one of
 * them brings the same amount, so any few of them are a fair choice.
 */
export function rays(count: number): Ray[] {
  const n = 24_000;
  const ways: Vector3[] = [];
  const colors: Color[] = [];
  const sums: number[] = [];
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const way = spiral(i, n);
    const color = seen(way, new Color());
    ways.push(way);
    colors.push(color);
    // The floor's own light is weak and wide, a few directions are enough.
    sum += (color.r + color.g + color.b) / 3;
    sums.push(sum);
  }
  const each = (sum * 4 * Math.PI) / n / count;
  // One after the other in the order of the ball would run from top to bottom.
  const list: Ray[] = [];
  for (let k = 0; k < count; k++) {
    const goal = (((k * 0.6180339887498949 + 0.31) % 1) * sum) as number;
    let [low, high] = [0, n - 1];
    while (low < high) {
      const mid = (low + high) >> 1;
      if (sums[mid]! < goal) low = mid + 1;
      else high = mid;
    }
    const color = colors[low]!.clone();
    color.multiplyScalar((each * 3) / (color.r + color.g + color.b));
    list.push({ way: ways[low]!, color });
  }
  return list;
}

/** Nine numbers that say how much light falls on a matt spot, by its slope. */
export function spread() {
  const out = Array.from({ length: 9 }, () => new Vector3());
  const n = 24_000;
  const color = new Color();
  for (let i = 0; i < n; i++) {
    const { x, y, z } = spiral(i, n);
    seen(new Vector3(x, y, z), color);
    const by = [
      0.282095,
      0.488603 * y,
      0.488603 * z,
      0.488603 * x,
      1.092548 * x * y,
      1.092548 * y * z,
      0.315392 * (3 * z * z - 1),
      1.092548 * x * z,
      0.546274 * (x * x - y * y),
    ];
    by.forEach((b, k) => {
      out[k]!.x += (color.r * b * 4 * Math.PI) / n;
      out[k]!.y += (color.g * b * 4 * Math.PI) / n;
      out[k]!.z += (color.b * b * 4 * Math.PI) / n;
    });
  }
  return out;
}

export const studioUniforms = {
  boxAt: { value: boxes.map(({ at }) => at) },
  boxSide: { value: boxes.map(({ side }) => side) },
  boxUp: { value: boxes.map(({ up }) => up) },
  boxWay: { value: boxes.map(({ way }) => way) },
  boxLook: {
    value: boxes.map(({ half, fade }) => new Vector4(half.x, half.y, fade, 0)),
  },
  boxColor: { value: boxes.map(({ color }) => color) },
  spread: { value: spread() },
};

export const STUDIO_GLSL = /* glsl */ `
#define BOXES ${boxes.length}
uniform vec3 boxAt[BOXES], boxSide[BOXES], boxUp[BOXES], boxWay[BOXES], boxColor[BOXES];
uniform vec4 boxLook[BOXES];
uniform vec3 spread[9];
/** The player's middle and half its size on the floor, for its own shade. */
uniform vec4 shade;
uniform vec2 shadeTurn;

float floorShade(vec2 p, float blur) {
  vec2 q = p - shade.xy;
  q = vec2(q.x * shadeTurn.x - q.y * shadeTurn.y, q.x * shadeTurn.y + q.y * shadeTurn.x);
  vec2 d = abs(q) - shade.zw;
  float far = length(max(d, 0.)) + min(max(d.x, d.y), 0.);
  return 1. - .82 * exp(-max(far, 0.) / (9. + blur * 60.));
}
/** What is seen from a place in a direction. Rough mirrors see it blurred. */
vec3 studio(vec3 p, vec3 way, float blur) {
  float band = (way.y - ${plan.world.at.toFixed(3)}) / (${plan.world.wide.toFixed(3)} + blur * .5);
  vec2 turn = way.xz / max(length(way.xz), 1e-3);
  float side = (turn.x * turn.x - turn.y * turn.y) * ${Math.cos(plan.world.turn).toFixed(4)} + 2. * turn.x * turn.y * ${Math.sin(plan.world.turn).toFixed(4)};
  vec3 c = vec3(mix(${plan.world.side.toFixed(3)}, ${plan.world.top.toFixed(3)}, smoothstep(0., .9, way.y))
    + ${plan.world.band.toFixed(3)} * exp(-band * band) * (.55 + .45 * side));
  for (int i = 0; i < BOXES; i++) {
    float facing = dot(way, boxWay[i]);
    if (facing > -.02) continue;
    float t = dot(boxAt[i] - p, boxWay[i]) / facing;
    if (t <= 0.) continue;
    vec3 hit = p + way * t - boxAt[i];
    vec2 q = vec2(dot(hit, boxSide[i]), dot(hit, boxUp[i]));
    float soft = 1.5 + blur * t;
    vec2 edge = smoothstep(boxLook[i].xy + soft, boxLook[i].xy - soft, abs(q));
    float far = length(q / boxLook[i].xy) * .5;
    float glow = 1. - boxLook[i].z * smoothstep(.12, .62, far);
    c = mix(c, boxColor[i] * glow, edge.x * edge.y);
  }
  float under = smoothstep(blur * .5 + .003, -blur * .5 - .003, way.y);
  if (under > 0.) {
    vec2 hit = p.xz + way.xz * (max(p.y, 0.) / max(-way.y, .02));
    // The lamps make a pool of light on the table. Out of it, it is darker.
    float pool = ${plan.pool.dark.toFixed(3)} + ${(plan.pool.bright - plan.pool.dark).toFixed(3)} * exp(-dot(hit, hit) / ${(plan.pool.wide ** 2).toFixed(1)});
    c = mix(c, vec3(${FLOOR.toFixed(4)}) * pool * floorShade(hit, blur), under);
  }
  return c;
}
/** All the light on a matt spot that faces this way, with nothing around it. */
vec3 allLight(vec3 n) {
  return max(vec3(0.),
    .886227 * spread[0]
    + 1.023328 * (spread[1] * n.y + spread[2] * n.z + spread[3] * n.x)
    + .858086 * (spread[4] * n.x * n.y + spread[5] * n.y * n.z + spread[7] * n.x * n.z)
    + .247708 * spread[6] * (3. * n.z * n.z - 1.)
    + .429043 * spread[8] * (n.x * n.x - n.y * n.y));
}
`;
