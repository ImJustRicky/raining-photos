import {
  type Mesh,
  type Object3D,
  Plane,
  Raycaster,
  Vector2,
  Vector3,
} from "three";
import * as hand from "./hand.ts";
import { type Key, KEYS, RAIL } from "./machine.ts";
import type { Scene } from "./scene.ts";
import { DEGREE, size } from "./size.ts";
import { N, type Slide } from "./slide.ts";
import type { Stage } from "./stage.ts";
import type { World } from "./world.ts";

/*
 * Fingers on the machine. A finger takes hold of the spot it touches and
 * pulls that along, with the force of a hand and no more. What the part then
 * does is up to the simulation.
 */

/** A part that can be led: how it moves, and how hard one may pull at it. */
type Part = {
  slide: Slide;
  /** Its axis in its own measures, to slide along it or to turn round it. */
  it: Object3D;
  axis: Vector3;
  turns: boolean;
  force: number;
};
type Held = {
  name: string;
  spot: Vector3;
  on: Object3D;
  from: Vector2;
  since: number;
  moved: boolean;
  part: Part | null;
};

const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);
/** A finger that stays closer than this to where it came down only taps. */
const TAP = 5;
/** A key goes this much less far than the finger, so half way is easy. */
const FINE = 2.2;
/** Small parts can be hit from so far, in pixels. */
const NEAR = { mouse: 9, touch: 24 };

export function makeTouch(
  canvas: HTMLCanvasElement,
  world: World,
  scene: Scene,
  stage: Stage,
  does: {
    wake: () => void;
    /** Turns the eye round the table, by so many pixels. */
    orbit: (x: number, y: number) => void;
    /** Goes closer to a spot on the table, or away from it. */
    zoom: (by: number, spot: Vector3 | null) => void;
  },
) {
  const { machine: m } = world;
  const { body, tape, phones, cups, plug } = scene;
  const { camera } = stage;
  const ray = new Raycaster();
  const at = new Vector2();
  const names = new Map<Object3D, string>([
    ...body.keys.map((it, i) => [it, `key ${KEYS[i]}`] as const),
    ...body.screws.map((it, i) => [it, `screw ${i}`] as const),
    [body.node["lid"]!, "lid"],
    [body.node["cover"]!, "cover"],
    [body.node["volume"]!, "volume"],
    [body.node["reset"]!, "reset"],
    [tape.group, "tape"],
    [plug, "plug"],
    ...cups.map((it, i) => [it, `cup ${i}`] as const),
    [phones, "phones"],
    [body.root, "body"],
  ]);
  const small = () => [
    body.node["volume"]!,
    body.node["reset"]!,
    plug,
    ...(world.tip.at > 2 ? body.screws : []),
  ];

  const fingers = new Map<number, Vector2>();
  let held: Held | null = null;
  let wide = 0;

  const seen = (it: Object3D | null): boolean =>
    !it || (it.visible && seen(it.parent));
  /** With the lid open one can reach what is behind its window. */
  const through = (it: Object3D) =>
    m.lid.at > 0.5 && it.parent === body.node["lid"] && it.renderOrder === 5;
  const show = (p: Vector3) => {
    const q = p.clone().project(camera);
    return new Vector2(
      (q.x * 0.5 + 0.5) * canvas.clientWidth,
      (0.5 - q.y * 0.5) * canvas.clientHeight,
    );
  };
  const spotOf = (event: PointerEvent) => {
    const box = canvas.getBoundingClientRect();
    return new Vector2(event.clientX - box.left, event.clientY - box.top);
  };
  function aim(p: Vector2) {
    at.set(
      (p.x / canvas.clientWidth) * 2 - 1,
      1 - (p.y / canvas.clientHeight) * 2,
    );
    ray.setFromCamera(at, camera);
  }

  /** What is under a finger, and where exactly. */
  function find(p: Vector2, type: string) {
    aim(p);
    const hit = ray
      .intersectObjects([body.root, tape.group, phones, plug], true)
      .find(({ object }) => seen(object) && !through(object));
    let name = "";
    let on: Object3D | null = hit?.object ?? null;
    while (on && !(name = names.get(on) ?? "")) on = on.parent;
    // While its screws hold it, the cover is just the back of the player.
    if (name === "cover" && !m.cover.high) name = "body";
    // Next to something very small is close enough.
    if (!name || name === "body" || name === "phones") {
      let best = type === "touch" ? NEAR.touch : NEAR.mouse;
      for (const it of small()) {
        const middle = centre(it);
        const far = show(middle).distanceTo(p);
        if (far >= best) continue;
        if (hit && hit.distance < middle.distanceTo(camera.position) - 34)
          continue;
        best = far;
        return { name: names.get(it)!, on: it, point: middle };
      }
    }
    return on && hit ? { name, on, point: hit.point } : null;
  }
  function centre(it: Object3D) {
    const sum = new Vector3();
    let count = 0;
    it.traverse((part) => {
      const { geometry } = part as Mesh;
      if (!geometry) return;
      if (!geometry.boundingSphere) geometry.computeBoundingSphere();
      sum.add(part.localToWorld(geometry.boundingSphere!.center.clone()));
      count++;
    });
    return count ? sum.divideScalar(count) : it.getWorldPosition(sum);
  }

  function partOf(name: string, spot: Vector3): Part | null {
    const [kind, which = ""] = name.split(" ");
    const { node, root } = body;
    const line = (slide: Slide, axis: Vector3, force: number): Part => ({
      slide,
      it: root,
      axis,
      turns: false,
      force: force * N,
    });
    const wheel = (
      slide: Slide,
      it: Object3D,
      axis: Vector3,
      force: number,
    ): Part => ({ slide, it, axis, turns: true, force: force * N });
    const i = Number(which);
    if (kind === "lid") return wheel(m.lid, node["lid"]!, X, 420);
    if (kind === "volume") return wheel(m.volume, node["volume"]!, Z, 60);
    if (kind === "plug") return line(m.plug, X.clone().negate(), 8);
    if (kind === "cup")
      return wheel(
        world.cups[i]!,
        cups[i]!,
        Y.clone().multiplyScalar(i ? 1 : -1),
        40,
      );
    if (kind === "cover") return line(m.cover, X.clone().negate(), 6);
    if (kind === "tape" && m.held)
      return {
        ...line(m.rail, Y, 3),
        it: node["lid"]!,
      };
    if (kind === "phones") {
      // Taken by one of its arms the band opens, by its bow it all moves.
      const half = phones.worldToLocal(spot.clone());
      if (half.y > -size.phones.tall * 0.12) return null;
      const side = half.x > 0 ? 1 : 0;
      return wheel(
        world.band,
        phones,
        Z.clone().multiplyScalar(side ? -1 : 1),
        60,
      );
    }
    return null;
  }

  /** How the held spot goes over the screen when its part moves on. */
  function way({ part }: Held, p: Vector3) {
    const { it, axis, turns } = part!;
    const along = axis.clone().transformDirection(it.matrixWorld);
    if (turns) along.cross(p.clone().sub(it.getWorldPosition(new Vector3())));
    const tiny = turns ? 0.02 : 0.5;
    return show(p.clone().addScaledVector(along, tiny))
      .sub(show(p))
      .divideScalar(tiny);
  }

  const floor = new Plane(Y.clone(), 0);
  function onFloor(p: Vector2, high: number) {
    aim(p);
    floor.constant = -high;
    return ray.ray.intersectPlane(floor, new Vector3());
  }

  function finger(slide: Slide, to: number, force: number) {
    slide.hand = { to, force };
  }
  function letGo() {
    for (const it of [
      ...Object.values(m.keys),
      ...m.screws,
      ...world.cups,
      m.lid,
      m.rail,
      m.volume,
      m.plug,
      m.reset,
      m.cover,
      world.tip,
      world.yaw,
      world.band,
    ])
      it.hand = null;
    world.loose.hand = null;
    world.phones.hand = null;
  }

  function down(event: PointerEvent) {
    if (event.button) return;
    canvas.setPointerCapture(event.pointerId);
    const p = spotOf(event);
    fingers.set(event.pointerId, p);
    does.wake();
    if (fingers.size === 2) {
      // Two fingers are for looking.
      letGo();
      held = null;
      wide = spread();
      return;
    }
    if (fingers.size > 2) return;
    const it = find(p, event.pointerType);
    held = null;
    if (!it) return;
    world.do(null);
    held = {
      name: it.name,
      on: it.on,
      spot: it.on.worldToLocal(it.point.clone()),
      from: p.clone(),
      since: performance.now(),
      moved: false,
      part: partOf(it.name, it.point),
    };
    if (it.name === "phones" && !held.part)
      world.phones.grip
        .copy(it.point)
        .sub(world.phones.at)
        .applyAxisAngle(Y, -world.phones.turn);
    if (it.name === "reset") finger(m.reset, m.reset.high, 3 * N);
    follow();
  }
  const spread = () => {
    const [a, b] = [...fingers.values()];
    return a && b ? a.distanceTo(b) : 0;
  };

  function move(event: PointerEvent) {
    const p = spotOf(event);
    const was = fingers.get(event.pointerId);
    if (!was) {
      if (event.pointerType === "mouse") hover(p);
      return;
    }
    const [x, y] = [p.x - was.x, p.y - was.y];
    was.copy(p);
    does.wake();
    if (fingers.size === 2) {
      const now = spread();
      if (wide && now) {
        const [a, b] = [...fingers.values()];
        const middle = a!.clone().add(b!).divideScalar(2);
        does.zoom(wide / now, onFloor(middle, 20));
      }
      wide = now;
      does.orbit(x / 2, y / 2);
      return;
    }
    if (!held) return does.orbit(x, y);
    if (
      !held.moved &&
      held.from.distanceTo(p) > (held.name.startsWith("key") ? 3 : TAP)
    )
      held.moved = true;
    if (!held.moved) return;
    // A wheel goes on turning, however far the finger goes.
    if (held.name === "volume") {
      const go = way(held, held.on.localToWorld(held.spot.clone()));
      const step = clampStep(go.x * x + go.y * y, go);
      const to = (m.volume.hand?.to ?? m.volume.at) + step;
      finger(
        m.volume,
        Math.max(-0.1, Math.min(m.volume.high + 0.1, to)),
        60 * N,
      );
    }
    const [kind, i] = held.name.split(" ");
    if (kind === "screw") {
      const middle = show(centre(held.on));
      const [a, b] = [
        new Vector2(p.x - x, p.y - y).sub(middle),
        p.clone().sub(middle),
      ];
      const turn = Math.atan2(a.cross(b), a.dot(b));
      const screw = m.screws[Number(i)]!;
      // To the left it comes out, as every screw does.
      finger(screw, (screw.hand?.to ?? screw.at) - turn * 4, 120 * N);
    }
  }
  const clampStep = (n: number, go: Vector2) => n / Math.max(go.lengthSq(), 60);

  /** Pulls at what is held. Called before each time the machine goes on. */
  function follow() {
    const p = [...fingers.values()][0];
    if (!held || !p || fingers.size !== 1) return;
    const [kind, which] = held.name.split(" ");
    if (kind === "key") {
      const key = m.keys[which as Key];
      const { travel } = size.keys;
      const far = held.from.distanceTo(p);
      const long = performance.now() - held.since;
      // It rests on the key, then pushes. Drawn away, it goes just as far.
      const deep = held.moved
        ? 0.6 + far / pixels() / FINE
        : 1 + Math.max(0, long - 150) / 28;
      finger(key, Math.min(travel + 0.4, deep), 9 * N);
      return;
    }
    if (!held.moved) return;
    if (kind === "body") {
      // Across it turns round, up and down it is rolled on its other side.
      if (held.part === null) {
        const off = p.clone().sub(held.from);
        const tips = Math.abs(off.y) > Math.abs(off.x) * 1.4;
        held.part = tips
          ? {
              slide: world.tip,
              it: body.root,
              axis: X,
              turns: true,
              force: 60_000 * N,
            }
          : {
              slide: world.yaw,
              it: body.root,
              axis: new Vector3(0, 0, 0),
              turns: true,
              force: 9_000 * N,
            };
        held.spot.set(world.tip.at, world.yaw.at, 0);
        held.from.copy(p);
      }
      const { slide, force } = held.part;
      const off = p.clone().sub(held.from);
      const tips = slide === world.tip;
      const to = tips
        ? held.spot.x - (off.y / 260) * Math.PI
        : held.spot.y + off.x * 0.0085;
      finger(slide, to, force);
      return;
    }
    if (kind === "tape" && !m.held) return carry(p);
    if (kind === "phones" && !held.part) {
      const to = onFloor(p, 4);
      if (to) world.phones.hand = to;
      return;
    }
    const { part } = held;
    if (!part || kind === "volume") return;
    const spot = held.on.localToWorld(held.spot.clone());
    const go = way(held, spot);
    const off = p.clone().sub(show(spot));
    let step = off.dot(go) / Math.max(go.lengthSq(), part.turns ? 900 : 0.6);
    if (part.turns) step = Math.max(-0.4, Math.min(0.4, step));
    const { slide } = part;
    finger(slide, slide.at + step, part.force);
    // Pulled all the way out of the holder, it is in the hand.
    if (kind === "tape" && m.rail.at > RAIL - 3 && step > 0) {
      if (world.take()) carry(p);
    }
  }
  /** One millimetre near the middle, in pixels. */
  const pixels = () =>
    show(new Vector3(0, 20, 40)).distanceTo(show(new Vector3(10, 20, 40))) / 10;

  function carry(p: Vector2) {
    const mouth = world.inHolder(RAIL);
    const open = m.lid.at > 40 * DEGREE;
    const near = show(mouth.at).distanceTo(p) < pixels() * 34;
    // Close to the holder the hand finds the way in.
    if (open && near) world.loose.hand = { at: mouth.at, flat: false };
    else {
      const to = onFloor(p, 44);
      if (to) world.loose.hand = { at: to.clampLength(0, 420), flat: true };
    }
  }

  function up(event: PointerEvent) {
    fingers.delete(event.pointerId);
    does.wake();
    if (!held) return;
    const { name, moved, since } = held;
    held = null;
    letGo();
    if (moved || event.type === "pointercancel") return;
    const [kind, i] = name.split(" ");
    const quick = performance.now() - since < 400;
    if (!quick) return;
    if (kind === "key") world.do(hand.press(m, i as Key));
    if (kind === "reset")
      world.do(hand.lead(m.reset, m.reset.high, 0.1, 3 * N, 0.25));
    if (kind === "screw") world.do(hand.unscrew(m, Number(i)));
    if (kind === "cover" && world.tip.at > 3)
      world.do(m.cover.at > 10 ? hand.closeBack(world) : hand.openBack(world));
    if (kind === "plug") world.do(plugging());
    if (kind === "lid") world.do(m.lid.at > 0.1 ? hand.shut(m) : hand.open(m));
    if (kind === "tape")
      world.do(
        m.held && m.rail.at < 5 ? hand.takeOut(world) : hand.putIn(world),
      );
  }
  const plugging = () =>
    hand.lead(m.plug, m.plugged ? 0 : m.plug.high + 0.3, 0.3, 8 * N);

  function hover(p: Vector2) {
    const it = find(p, "mouse");
    const [kind] = (it?.name ?? "").split(" ");
    canvas.style.cursor = ["key", "reset", "screw"].includes(kind!)
      ? "pointer"
      : it
        ? "grab"
        : "";
  }
  function wheel(event: WheelEvent) {
    event.preventDefault();
    does.wake();
    const p = new Vector2(event.offsetX, event.offsetY);
    if (find(p, "mouse")?.name === "volume") {
      const to = m.volume.at - event.deltaY * 0.004;
      world.do(hand.lead(m.volume, to, 0.06, 60 * N, 0.02));
    } else does.zoom(Math.exp(event.deltaY * 0.0012), onFloor(p, 20));
  }

  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  canvas.addEventListener("wheel", wheel, { passive: false });
  return {
    follow,
    plugging,
    get busy() {
      return fingers.size > 0;
    },
  };
}
