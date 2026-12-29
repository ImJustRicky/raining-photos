import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Group,
  Mesh,
  type Object3D,
  Quaternion,
  SRGBColorSpace,
  Vector3,
} from "three";
import { loadModel, makeBody } from "./body.ts";
import { bender, hangs } from "./band.ts";
import type { Cord } from "./cord.ts";
import { makeRibbon } from "./ribbon.ts";
import { size } from "./size.ts";
import { common, skin, type Skin } from "./skins.ts";
import { MOVES, type Stage } from "./stage.ts";
import type { World } from "./world.ts";

/*
 * Everything that lies on the floor: the player, a cassette, the headphones
 * and their cord. All of it is put where the simulation says it is.
 */

const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);
const round = new Quaternion();

/** Gives all meshes of a model their look, and lets them throw shadows. */
export function dress(
  model: Object3D,
  look: (name: string) => Skin,
  stage: Pick<Stage, "cast">,
) {
  const meshes: Mesh[] = [];
  model.traverse((it) => {
    if (it instanceof Mesh) meshes.push(it);
  });
  for (const mesh of meshes) {
    const name = (mesh.material as { name: string }).name;
    mesh.material = look(name);
    if (name === "clear") mesh.renderOrder = 4;
    else stage.cast(mesh);
  }
  return meshes;
}

export function makeLooks() {
  const skins = new Map<string, Skin>();
  return (name: string) => {
    if (!skins.has(name)) skins.set(name, skin(name));
    return skins.get(name)!;
  };
}

/** Notices when something is not where it was the last time. */
function watch(it: Object3D) {
  const place = it.position.clone().setX(NaN);
  const turn = it.quaternion.clone();
  const wide = it.scale.clone();
  let seen = false;
  const shows = () => {
    for (let up: Object3D | null = it; up; up = up.parent)
      if (!up.visible) return false;
    return true;
  };
  return {
    it,
    moved() {
      const sees = shows();
      const same =
        sees === seen &&
        (!sees ||
          (place.distanceToSquared(it.position) < 1e-6 &&
            turn.angleTo(it.quaternion) < 2e-4 &&
            wide.distanceToSquared(it.scale) < 1e-6));
      if (same) return false;
      seen = sees;
      place.copy(it.position);
      turn.copy(it.quaternion);
      wide.copy(it.scale);
      return true;
    },
  };
}

/** The model of a cassette, with its reels as full as they should be. */
export async function makeTape(
  look: (name: string) => Skin,
  stage: Pick<Stage, "cast">,
  small = false,
) {
  const model = await loadModel(small ? "tape-small" : "tape");
  const paper = skin("label");
  dress(model, (name) => (name === "label" ? paper : look(name)), stage);
  const group = new Group();
  group.add(model);
  const part = (name: string) => model.getObjectByName(name)!;
  const [left, right] = [part("left"), part("right")];
  const [packLeft, packRight] = [part("left_pack"), part("right_pack")];
  const strip = part("strip");
  for (const reel of [left, right])
    reel.traverse((it) => {
      // Only so much of a reel shows through the windows of a cassette.
      it.userData["shows"] = 14;
    });
  let print: CanvasTexture | null = null;
  return {
    group,
    reels: [left, right, packLeft, packRight],
    strip,
    /** The radius of what is wound on each, and how far each has turned. */
    wind(a: number, b: number, turnA: number, turnB: number) {
      packLeft.scale.set(a, a, 1);
      packRight.scale.set(b, b, 1);
      left.rotation.z = turnA;
      right.rotation.z = turnB;
    },
    label(canvas: HTMLCanvasElement | null) {
      print?.dispose();
      print = canvas && new CanvasTexture(canvas);
      if (print) {
        print.colorSpace = SRGBColorSpace;
        print.anisotropy = 8;
      }
      paper.uniforms["print"]!.value = print;
      paper.uniforms["hasPrint"]!.value = print ? 1 : 0;
    },
    dispose: () => print?.dispose(),
  };
}
export type TapeModel = Awaited<ReturnType<typeof makeTape>>;

/** One round line through many points, laid anew when they have moved. */
function makeLine(count: number, r: number, look: Skin) {
  const SIDES = 9;
  const FINE = 5;
  const most = (count - 1) * FINE + 1;
  const place = new BufferAttribute(new Float32Array(most * SIDES * 3), 3);
  const normal = new BufferAttribute(new Float32Array(most * SIDES * 3), 3);
  const uv = new BufferAttribute(new Float32Array(most * SIDES * 2), 2);
  const index: number[] = [];
  for (let i = 0; i < most; i++)
    for (let k = 0; k < SIDES; k++) {
      uv.setXY(i * SIDES + k, i * 0.05, k * 0.01);
      if (i + 1 === most) continue;
      const [a, b] = [i * SIDES + k, i * SIDES + ((k + 1) % SIDES)];
      index.push(a, a + SIDES, b, b, a + SIDES, b + SIDES);
    }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", place);
  geometry.setAttribute("normal", normal);
  geometry.setAttribute("uv", uv);
  geometry.setAttribute("uv1", uv);
  geometry.setIndex(index);
  const mesh = new Mesh(geometry, look);
  mesh.frustumCulled = false;
  const [p, along, side, up] = [0, 1, 2, 3].map(() => new Vector3()) as [
    Vector3,
    Vector3,
    Vector3,
    Vector3,
  ];
  return {
    mesh,
    lay(points: Vector3[]) {
      for (let i = 0; i < most; i++) {
        const n = Math.min(count - 2, Math.floor(i / FINE));
        const t = i / FINE - n;
        const [b, c] = [points[n]!, points[n + 1]!];
        const [a, d] = [points[n - 1] ?? b, points[n + 2] ?? c];
        // A smooth bend through all points.
        for (const axis of ["x", "y", "z"] as const) {
          const [q, w, e, u] = [a[axis], b[axis], c[axis], d[axis]];
          const [k1, k2, k3] = [
            e - q,
            2 * q - 5 * w + 4 * e - u,
            3 * w - q - 3 * e + u,
          ];
          p[axis] = w + 0.5 * t * (k1 + t * (k2 + t * k3));
          along[axis] = 0.5 * (k1 + t * (2 * k2 + t * 3 * k3));
        }
        side.crossVectors(along, Y).normalize();
        up.crossVectors(side, along).normalize();
        for (let k = 0; k < SIDES; k++) {
          const turn = (k / SIDES) * 2 * Math.PI;
          const [s, c_] = [Math.sin(turn), Math.cos(turn)];
          const [nx, ny, nz] = [
            side.x * c_ + up.x * s,
            side.y * c_ + up.y * s,
            side.z * c_ + up.z * s,
          ];
          normal.setXYZ(i * SIDES + k, nx, ny, nz);
          place.setXYZ(i * SIDES + k, p.x + nx * r, p.y + ny * r, p.z + nz * r);
        }
      }
      place.needsUpdate = normal.needsUpdate = true;
    },
  };
}

function makeCords(cord: Cord, look: Skin) {
  const { cord: r } = size.phones;
  const lines = cord.lines.map((list, i) =>
    makeLine(list.length, i ? r * 0.82 : r, look),
  );
  return {
    meshes: lines.map(({ mesh }) => mesh),
    lay: () =>
      lines.forEach((line, i) =>
        line.lay(cord.lines[i]!.map((k) => cord.points[k]!)),
      ),
  };
}

export async function makeScene(world: World, stage: Stage) {
  const look = makeLooks();
  const [body, tape, phones, ends] = await Promise.all([
    makeBody(world, stage),
    makeTape(look, stage),
    loadModel("phones"),
    loadModel("ends"),
  ]);
  stage.scene.add(tape.group);

  const ribbon = makeRibbon(look("tape"));
  stage.cast(ribbon.mesh);
  body.root.add(ribbon.mesh);

  dress(phones, look, stage);
  dress(ends, look, stage);
  stage.scene.add(phones);
  const halves = [0, 1].map((i) => phones.getObjectByName(`half_${i}`)!);
  const cups = [0, 1].map((i) => phones.getObjectByName(`cup_${i}`)!);
  // The band and all that sits on it bends, only the cups stay as they are.
  const bends: ((open: number) => void)[] = [];
  halves.forEach((half, i) => {
    for (const it of half.children)
      if (it instanceof Mesh) bends.push(bender(it, i ? 1 : -1));
  });
  const hung = cups.map(({ position }) => position.z);
  let bent = 0;
  const plug = ends.getObjectByName("plug")!;
  const split = ends.getObjectByName("split")!;
  stage.scene.add(plug, split);
  const cords = makeCords(world.cord, look("cord"));
  for (const mesh of cords.meshes) {
    stage.cast(mesh);
    stage.scene.add(mesh);
  }
  const way = new Vector3();

  function put() {
    body.update();
    const { machine: m } = world;
    common.toPlayer.value.copy(body.root.matrixWorld).invert();
    common.toPlayerTurn.value.setFromMatrix4(common.toPlayer.value);

    tape.group.visible = !!world.tape;
    ribbon.mesh.visible = false;
    if (world.tape) {
      const { reels } = world.tape;
      const { at, turn } = world.tapeAt();
      tape.group.position.copy(at);
      tape.group.quaternion.copy(turn);
      const [a, b] = [reels.radius(reels.left), reels.radius(reels.right)];
      const { over } = m.facing;
      // Turned over, what was on the left is on the right.
      if (over) tape.wind(b, a, -reels.take.at, -reels.supply.at);
      else tape.wind(a, b, reels.supply.at, reels.take.at);
      ribbon.mesh.visible = m.loaded;
      tape.strip.visible = !m.loaded;
      if (m.loaded) {
        const plate = m.plate.at;
        const [before, after] = reels.slack(plate);
        ribbon.lay(a, b, plate, Math.max(0, before, after));
      }
    }

    phones.position.copy(world.phones.at);
    phones.quaternion.copy(world.phonesTurn());
    if (Math.abs(world.band.at - bent) > 1e-4) {
      bent = world.band.at;
      for (const bend of bends) bend(-bent);
    }
    cups.forEach((it, i) => {
      const side = i ? 1 : -1;
      const { at, turn } = hangs(-bent, side);
      it.position.copy(at).setZ(hung[i]!);
      it.quaternion
        .setFromAxisAngle(Z, turn)
        .multiply(round.setFromAxisAngle(Y, side * world.cups[i]!.at));
    });
    const { at, along } = world.plugAt();
    // The model's middle is where the grip begins.
    plug.position.copy(at).addScaledVector(along, -17);
    plug.quaternion.setFromUnitVectors(X, along);
    const { points, lines } = world.cord;
    const knot = lines[0]!.at(-1)!;
    way.subVectors(points[lines[1]![2]!]!, points[lines[0]!.at(-3)!]!);
    split.position.copy(points[knot]!);
    split.position.y = Math.max(2.9, split.position.y);
    split.quaternion.setFromUnitVectors(X, way.normalize());
    cords.lay();
  }

  /** What moves alone, and what changes the light on everything else. */
  const { node } = body;
  const inner =
    "flywheel rotor idler clutch take supply transfer arm wind plate pinch bar catch volume reset counterPulley";
  const parts = [
    ...inner.split(" ").map((name) => node[name]!),
    ...body.keys,
    ...body.drums,
    body.mark,
    ...tape.reels,
  ].map(watch);
  const whole = [
    body.root,
    node["lid"]!,
    node["cover"]!,
    ...body.screws,
    tape.group,
    phones,
    ...halves,
    ...cups,
    plug,
    split,
  ].map(watch);
  /** Since when a part that has moved lies still. */
  const still = new Map<Object3D, number>();
  let shone = -1;
  const mark = (it: Object3D, moves: boolean) =>
    it.traverse((part) =>
      moves ? part.layers.enable(MOVES) : part.layers.disable(MOVES),
    );

  /** Puts everything in its place, and says how much of it has moved. */
  function update(): "nothing" | "works" | "all" {
    put();
    let what: "nothing" | "works" | "all" = world.cord.asleep
      ? "nothing"
      : "all";
    for (const it of whole) if (it.moved()) what = "all";
    const now = performance.now();
    const goes = (it: Object3D) => {
      if (what === "nothing") what = "works";
      still.set(it, now);
      mark(it, true);
    };
    for (const part of parts) if (part.moved()) goes(part.it);
    const shine = body.lamp.skin.uniforms["glow"]!.value as number;
    if (Math.abs(shine - shone) > 0.03) {
      shone = shine;
      goes(body.lamp.mesh);
    }
    let rests = false;
    for (const [it, since] of still)
      if (now - since > 350) {
        still.delete(it);
        mark(it, false);
        rests = true;
      }
    if (rests) stage.renew();
    return what;
  }
  update();
  return { body, tape, phones, cups, plug, split, cords, ribbon, look, update };
}
export type Scene = Awaited<ReturnType<typeof makeScene>>;
