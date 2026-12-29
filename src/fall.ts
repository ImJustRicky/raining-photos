import RAPIER from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import type { Photo } from "../server/store.ts";
import { layoutOf, print, type Layout } from "./print.ts";
import type { Room } from "./room.ts";
import { makeSheet, THICK, type Look } from "./sheet.ts";
import { makeTapeSheet } from "./tape.ts";

const STEP = 1 / 120;
const PULL = 9.8;
/** How fast a sheet comes down when it lies flat on the air. */
const FLOAT = 2.5;
/** Less shine while the floor is tidy, so that everything reads well. */
export const FLAT = 0.7;
type Vector = { x: number; y: number; z: number };
/** So long it takes until the lowest sheet of a pile flies as well. */
const PEEL = 0.75;
const UP = new THREE.Vector3(0, 1, 0);

export type Sheet = {
  photo: Photo;
  layout: Layout;
  look: Look;
  body: RAPIER.RigidBody;
  spot: THREE.Vector3;
  /** Speed of the bending, so that a sheet springs back. */
  spring: THREE.Vector3;
  landed: boolean;
  /** How long it has been lying almost still. */
  calm: number;
  /** Where it was one step ago, so that it moves evenly on every screen. */
  was: { at: THREE.Vector3; facing: THREE.Quaternion };
  /** On its way to lie face up again. */
  turning: boolean;
  leaving: number;
  /** Thrown with all the others: it keeps flat, to leave them room. */
  crowd: boolean;
  /** Waits for its turn to fly up. */
  jump: { wait: number; high: number } | null;
  /** Its place while the floor is tidy. */
  goal: {
    at: THREE.Vector3;
    facing: THREE.Quaternion;
    wait: number;
    /** Everyone has a height of their own on the way, so nobody gets cut. */
    over: number;
  } | null;
};

const spin = new THREE.Quaternion();
/**
 * The rotation of a body as three.js needs it. The one of Rapier only looks
 * the same: calculating with it gives nothing but NaN.
 */
export const turnOf = (body: RAPIER.RigidBody) =>
  spin.copy(body.rotation() as THREE.Quaternion);

export type Order = "pile" | "time";

const tall = (row: Sheet[]) =>
  Math.max(...row.map(({ layout }) => layout.height));
const across = (row: Sheet[], gap: number) =>
  row.reduce((sum, { layout }) => sum + layout.width + gap, -gap);

export async function makeFall(room: Room, calm: boolean) {
  await RAPIER.init();
  const world = new RAPIER.World({ x: 0, y: -PULL, z: 0 });
  world.timestep = STEP;
  world.numSolverIterations = 6;
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(60, 1, 60)
      .setTranslation(0, -1, 0)
      .setFriction(0.7),
  );
  const sheets: Sheet[] = [];
  let rest = 0;

  let order: Order = "pile";
  let only: string | null = null;

  /** The four edges of the floor that can be seen, each with its way inside. */
  let edges: { inside: THREE.Vector3; at: number }[] = [];

  function measure() {
    const corner = (x: number, y: number) => room.at(x, y, 0, room.aim)!;
    const around = [
      corner(-0.985, 0.97),
      corner(-0.985, -0.97),
      corner(0.985, -0.97),
      corner(0.985, 0.97),
    ];
    edges = around.map((from, index) => {
      const to = around[(index + 1) % 4]!;
      const inside = new THREE.Vector3(to.z - from.z, 0, from.x - to.x);
      inside.normalize();
      return { inside, at: inside.dot(from) };
    });
    wakeAll();
  }

  function wakeAll() {
    for (const sheet of sheets) wakeUp(sheet);
  }

  function wakeUp(sheet: Sheet) {
    sheet.calm = 0;
    if (sheet.body.isEnabled()) sheet.body.wakeUp();
  }

  /** Whoever lay on this sheet has to come down now. */
  function wakeAround({ body, layout }: Sheet) {
    const at = body.translation();
    const reach = Math.hypot(layout.width, layout.height) / 2;
    for (const other of sheets) {
      const { x, z } = other.body.translation();
      const { width, height } = other.layout;
      if (
        Math.hypot(x - at.x, z - at.z) <
        reach + Math.hypot(width, height) / 2
      )
        wakeUp(other);
    }
  }

  /** Puts the body where the sheet is seen, lying still, ready to fall. */
  function release(sheet: Sheet, at: Vector, facing: THREE.Quaternion) {
    const { body } = sheet;
    body.setEnabled(true);
    body.setTranslation(at, true);
    body.setRotation(facing, true);
    body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    body.setLinearDamping(0.05);
    body.setAngularDamping(0.7);
    sheet.landed = sheet.turning = false;
    sheet.jump = null;
    sheet.crowd = false;
    sheet.calm = 0;
    sheet.was.at.copy(at);
    sheet.was.facing.copy(facing);
  }
  measure();

  const most = () => {
    const wide = room.at(0, 0, 0, room.aim)!;
    const side = room.at(1, 0, 0, room.aim)!.x - wide.x;
    return innerWidth >= 768
      ? 100
      : Math.round(Math.min(70, Math.max(14, side * 6)));
  };

  /** The emptiest place that can be seen, not too close to an edge. */
  function freeSpot() {
    let best = new THREE.Vector3();
    let most = -Infinity;
    for (let turn = 0; turn < 40; turn++) {
      const place = room.at(
        (Math.random() * 2 - 1) * 0.76,
        Math.random() * 1.24 - 0.62,
        0,
        room.aim,
      )!;
      let free = 2.6;
      for (const { body, spot, landed, leaving } of sheets) {
        if (leaving) continue;
        const at = landed ? body.translation() : spot;
        free = Math.min(free, Math.hypot(at.x - place.x, at.z - place.z));
      }
      const score = free - Math.abs(place.x) * 0.05 + place.z * 0.06;
      if (score > most) {
        most = score;
        best = place;
      }
    }
    return best;
  }

  const staying = () => sheets.filter(({ leaving }) => !leaving);

  /** Lays every sheet in rows and steps back until all of them can be seen. */
  function layOut() {
    const all = staying()
      .filter(({ photo }) => !only || photo.agent === only)
      .sort((a, b) => a.photo.at - b.photo.at);
    const gap = 0.16;
    room.stepBack(1);
    const near = room.at(1, -0.86, 0, room.aim)!;
    const far = room.at(1, 0.93, 0, room.aim)!;
    let best = { back: Infinity, rows: [] as Sheet[][] };
    for (let columns = 1; columns <= Math.max(1, all.length); columns++) {
      const rows: Sheet[][] = [];
      for (let from = 0; from < all.length; from += columns)
        rows.push(all.slice(from, from + columns));
      const wide = Math.max(...rows.map((row) => across(row, gap)), 1);
      const deep = rows.reduce((sum, row) => sum + tall(row) + gap, 0);
      const back = Math.max(wide / (near.x * 1.9), deep / (near.z - far.z));
      if (back < best.back) best = { back, rows };
    }
    room.stepBack(Math.max(0.74, best.back));
    measure();
    const front = room.at(0, -0.86, 0, room.aim)!.z;
    const back = room.at(0, 0.93, 0, room.aim)!.z;
    const deep = best.rows.reduce((sum, row) => sum + tall(row) + gap, -gap);
    let z = (front + back - deep) / 2;
    let index = 0;
    for (const row of best.rows) {
      let x = -across(row, gap) / 2;
      for (const sheet of row) {
        sheet.body.setEnabled(false);
        sheet.turning = false;
        sheet.look.clear = FLAT;
        sheet.goal = {
          at: new THREE.Vector3(
            x + sheet.layout.width / 2,
            (sheet.photo.tape ? 0.12 : THICK) / 2 + 0.004,
            z + tall(row) - sheet.layout.height / 2,
          ),
          facing: new THREE.Quaternion(),
          wait: index * 0.018,
          over: 0.05 + index++ * 0.03,
        };
        x += sheet.layout.width + gap;
      }
      z += tall(row) + gap;
    }
  }

  function show(next: Order, agent = only) {
    only = agent;
    for (const { photo, look } of staying()) {
      const seen = !only || photo.agent === only;
      look.opacity = seen ? 1 : 0;
      look.mesh.visible = seen;
    }
    if (next !== "pile") {
      order = next;
      layOut();
      return;
    }
    const tossed = order !== "pile";
    order = next;
    room.stepBack(1);
    measure();
    if (tossed) toss();
  }

  /** Throws everything into the air, the pile peels off from the top. */
  function toss() {
    const all = staying().sort(
      (a, b) => b.look.mesh.position.y - a.look.mesh.position.y,
    );
    for (const [index, sheet] of all.entries()) {
      const { look } = sheet;
      sheet.goal = null;
      look.clear = 0;
      release(sheet, look.mesh.position, look.mesh.quaternion);
      sheet.spot = freeSpot();
      if (calm) continue;
      sheet.jump = {
        wait: (index * PEEL) / Math.max(1, all.length),
        high: 13.5 - (9.5 * index) / all.length,
      };
    }
  }

  function jump(sheet: Sheet) {
    if (!sheet.jump) return;
    sheet.calm = 0;
    sheet.jump.wait -= STEP;
    if (sheet.jump.wait > 0) return;
    const by = (much: number) => (Math.random() - 0.5) * much;
    sheet.body.setLinvel({ x: by(2), y: sheet.jump.high, z: by(2) }, true);
    sheet.body.setAngvel({ x: by(1.6), y: by(5), z: by(1.6) }, true);
    sheet.body.setAngularDamping(4);
    sheet.crowd = true;
    sheet.landed = false;
    sheet.jump = null;
  }

  /** One gust takes them away. */
  function blowAway(ids: Set<string>) {
    for (const sheet of staying()) {
      if (!ids.has(sheet.photo.id)) continue;
      const { body, look } = sheet;
      sheet.goal = null;
      sheet.leaving = 0.001;
      release(sheet, look.mesh.position, look.mesh.quaternion);
      if (calm) continue;
      body.setLinvel(
        { x: 7 + Math.random() * 6, y: 4 + Math.random() * 4, z: -3 },
        true,
      );
      body.setAngvel({ x: 2, y: Math.random() * 4, z: -5 }, true);
    }
    if (order !== "pile") layOut();
  }

  function drop(photo: Photo, picture: ImageBitmap | null) {
    const layout = layoutOf(photo, picture);
    const look = photo.tape
      ? makeTapeSheet(photo, sheets.length > 30 ? 512 : 800)
      : makeSheet(
          photo,
          layout,
          print(photo, picture, layout, sheets.length > 30 ? 512 : 900),
        );
    const spot = freeSpot();
    const turn = (Math.random() - 0.5) * 0.7;
    const lean = calm ? 0 : 0.9;
    const facing = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(
        (Math.random() - 0.5) * lean,
        turn,
        (Math.random() - 0.5) * lean,
        "YXZ",
      ),
    );
    const body = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(
          spot.x + (calm ? 0 : (Math.random() - 0.5) * 1.6),
          calm ? 0.3 : 6.6 + Math.random(),
          spot.z + (calm ? 0 : (Math.random() - 0.5) * 1.2),
        )
        .setRotation(facing)
        .setLinvel(0, calm ? 0 : -1.5, 0)
        .setAngularDamping(0.7)
        .setLinearDamping(0.05)
        // Paper is thin: it has to see others coming before it touches them.
        .setSoftCcdPrediction(0.25)
        .setCcdEnabled(true),
    );
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(
        layout.width / 2,
        (photo.tape ? 0.12 : THICK) / 2 + 0.004,
        layout.height / 2,
      )
        .setMass(1)
        .setFriction(0.55)
        .setRestitution(0),
      body,
    );
    const sheet: Sheet = {
      photo,
      layout,
      look,
      body,
      spot,
      spring: new THREE.Vector3(),
      landed: false,
      calm: 0,
      was: {
        at: new THREE.Vector3().copy(body.translation() as THREE.Vector3),
        facing: facing.clone(),
      },
      turning: false,
      leaving: 0,
      crowd: false,
      jump: null,
      goal: null,
    };
    look.mesh.userData["sheet"] = sheet;
    room.scene.add(look.mesh);
    sheets.push(sheet);
    const all = staying();
    for (const old of all.slice(0, Math.max(0, all.length - most())))
      old.leaving = 0.001;
    if (only && only !== photo.agent) {
      look.opacity = 0;
      look.mesh.visible = false;
    }
    look.mesh.position.copy(body.translation() as THREE.Vector3);
    look.mesh.quaternion.copy(facing);
    if (order !== "pile") layOut();
    return sheet;
  }

  const normal = new THREE.Vector3();
  const speed = new THREE.Vector3();
  const slide = new THREE.Vector3();
  const place = new THREE.Vector3();
  const twist = new THREE.Vector3();

  /** Nobody can read the back of a photo, so it is picked up and turned. */
  function turnOver(sheet: Sheet) {
    const { body } = sheet;
    const at = body.translation();
    const turned = new THREE.Quaternion(0, 0, 1, 0).premultiply(turnOf(body));
    const across = new THREE.Vector3(1, 0, 0).applyQuaternion(turned);
    sheet.turning = true;
    sheet.goal = {
      at: new THREE.Vector3(at.x, 1.3, at.z),
      facing: new THREE.Quaternion().setFromAxisAngle(
        UP,
        Math.max(-0.6, Math.min(0.6, Math.atan2(-across.z, across.x))),
      ),
      wait: 0,
      over: 0,
    };
    body.setEnabled(false);
    wakeAround(sheet);
  }

  /** Air under a flat sheet: this is what makes it sail and flutter. */
  function air(sheet: Sheet) {
    const { body, layout, spot } = sheet;
    const at = body.translation();
    normal.copy(UP).applyQuaternion(turnOf(body));
    speed.copy(body.linvel() as THREE.Vector3);
    // A sheet at rest is left alone, or it would never fall asleep.
    if (sheet.landed && speed.length() < 0.25) {
      if (normal.y < 0) turnOver(sheet);
      else settle(sheet);
      return 0;
    }
    sheet.calm = 0;
    // Coming down on its face: it turns while it is still in the air.
    if (normal.y < 0 && at.y < 1 && speed.y <= 0) {
      turnOver(sheet);
      return 0;
    }
    const through = speed.dot(normal);
    // On its way up it slips through the air, or a thrown pile would be
    // pressed into one layer, with everybody cutting through everybody.
    const thick = speed.y > 0.5 && !sheet.landed ? 0.15 : 1;
    const push = Math.min(
      (sheet.photo.tape ? 0.11 : 1) *
        thick *
        (PULL / FLOAT ** 2) *
        through *
        through *
        STEP,
      Math.abs(through) * 0.7,
    );
    slide.copy(speed).addScaledVector(normal, -through);
    const along = slide.length();
    place.copy(at as THREE.Vector3);
    if (along > 0.01)
      place.addScaledVector(
        slide,
        (0.17 * layout.height * (along / speed.length())) / along,
      );
    body.applyImpulseAtPoint(
      normal.clone().multiplyScalar(-Math.sign(through) * push),
      place,
      true,
    );
    if (at.y > 0.5 && !sheet.landed) {
      // The lower it is, the more it lies flat, and it never comes down edgewise.
      const flat = (sheet.crowd ? 2 : 0.6) + 1.6 / (0.6 + at.y);
      twist.crossVectors(normal, UP);
      if (normal.y < 0) {
        if (twist.length() < 0.01) twist.set(0, 0, 1);
        twist.normalize();
      }
      twist.multiplyScalar(flat * STEP);
      body.applyTorqueImpulse(twist, true);
      body.applyImpulse(
        {
          x: ((spot.x - at.x) * 1.6 - speed.x * 0.5) * STEP,
          y: 0,
          z: ((spot.z - at.z) * 1.6 - speed.z * 0.5) * STEP,
        },
        true,
      );
    } else if (!sheet.landed && at.y < 0.5 && speed.length() < 0.6) {
      sheet.landed = true;
      body.setLinearDamping(1.2);
      body.setAngularDamping(3.5);
      if (normal.y < 0 && speed.length() < 0.2) turnOver(sheet);
    }
    return Math.min(1, Math.abs(through) / FLOAT) * Math.sign(-through);
  }

  /** Counts how long a sheet has hardly moved. */
  function settle(sheet: Sheet) {
    const turn = sheet.body.angvel();
    const still =
      speed.length() < 0.06 && Math.hypot(turn.x, turn.y, turn.z) < 0.12;
    sheet.calm = still ? sheet.calm + STEP : 0;
  }

  /**
   * Everybody rests together. A single one must not be put to sleep by hand:
   * the ones around it would push it through the floor.
   */
  const atRest = () =>
    sheets.every(({ body, calm }) => !body.isEnabled() || calm > 0.4);

  const corner = new THREE.Vector3();

  /** Nothing gets over the edge of the screen: it is turned back there. */
  function keepIn(sheet: Sheet) {
    const { body, layout } = sheet;
    const at = body.translation();
    if (at.y > 3) return;
    // Between others at the edge it may lie a little over it, and rest.
    const slack = sheet.landed ? 0.12 : 0.02;
    for (const { inside, at: line } of edges) {
      let over = 0;
      for (const x of [-1, 1])
        for (const z of [-1, 1]) {
          corner
            .set((x * layout.width) / 2, 0, (z * layout.height) / 2)
            .applyQuaternion(turnOf(body))
            .add(at as THREE.Vector3);
          over = Math.max(over, line - corner.dot(inside));
        }
      if (over < slack) continue;
      const wanted = Math.min(4, (over - slack) * 6);
      const now = inside.dot(body.linvel() as THREE.Vector3);
      if (now < wanted)
        body.applyImpulse(
          corner.copy(inside).multiplyScalar((wanted - now) * 0.35),
          true,
        );
    }
  }

  /** Glides a sheet to its place in the rows, over the ones that lie there. */
  function glide(sheet: Sheet, seconds: number) {
    const { goal, look } = sheet;
    if (!goal) return false;
    if (goal.wait > 0) {
      goal.wait -= seconds;
      return true;
    }
    const { position, quaternion } = look.mesh;
    const near = calm ? 1 : 1 - Math.exp(-8 * seconds);
    const away = Math.hypot(goal.at.x - position.x, goal.at.z - position.z);
    position.x += (goal.at.x - position.x) * near;
    position.z += (goal.at.z - position.z) * near;
    const high =
      goal.at.y + Math.min(0.9 + goal.over, away * (0.5 + goal.over));
    position.y += (high - position.y) * near;
    // Turned over only once there is room for it above the others.
    if (!sheet.turning || calm || position.y > goal.at.y * 0.72)
      quaternion.slerp(goal.facing, near);
    bendTo(sheet, -Math.min(0.5, away * 0.25), Math.min(seconds, STEP));
    if (
      sheet.turning &&
      position.distanceTo(goal.at) < 0.12 &&
      quaternion.angleTo(goal.facing) < 0.12
    ) {
      sheet.goal = null;
      release(sheet, position, quaternion);
      return true;
    }
    return position.distanceTo(goal.at) > 0.0008;
  }

  function bendTo(sheet: Sheet, air: number, seconds: number) {
    // Curled up, the ones in a crowd would reach into each other.
    if (sheet.photo.tape) return;
    const load = sheet.crowd ? air * 0.25 : air;
    const { bend } = sheet.look;
    // Lying down it is as flat as the body the physics knows, or it would be
    // seen going through its neighbours.
    const lie = sheet.landed ? 0.002 : 0.03;
    const aim = [lie + load * 0.13, lie * 0.7 + load * 0.05, load * 0.05];
    (["x", "y", "z"] as const).forEach((axis, index) => {
      // In the air it springs, on the floor it gives in softly.
      const soft = sheet.landed ? 34 : 17;
      sheet.spring[axis] +=
        ((aim[index]! - bend[axis]) * 260 - sheet.spring[axis] * soft) *
        seconds;
      bend[axis] += sheet.spring[axis] * seconds;
    });
  }

  /** Moves everything on. Says whether anything still moves. */
  function run(seconds: number, held: Sheet | null) {
    rest = Math.min(rest + seconds, 0.06);
    const resting = atRest();
    if (resting) rest = 0;
    while (rest >= STEP) {
      rest -= STEP;
      for (const sheet of sheets) {
        if (!sheet.body.isEnabled()) continue;
        sheet.was.at.copy(sheet.body.translation() as THREE.Vector3);
        sheet.was.facing.copy(turnOf(sheet.body));
        jump(sheet);
        const asleep = sheet.body.isSleeping();
        if (asleep) sheet.calm += STEP;
        const load = asleep ? 0 : air(sheet);
        if (!sheet.leaving && !sheet.body.isSleeping()) keepIn(sheet);
        bendTo(sheet, load, STEP);
      }
      world.step();
    }
    let moving = false;
    for (const sheet of [...sheets]) {
      const { body, look } = sheet;
      if (sheet.leaving) {
        sheet.leaving += seconds / 1.4;
        look.opacity = Math.min(1, 2 - sheet.leaving * 2);
        look.mesh.castShadow = sheet.leaving < 0.5;
        moving = true;
        if (sheet.leaving >= 1) {
          remove(sheet);
          continue;
        }
      }
      if (sheet.goal && sheet !== held)
        moving = glide(sheet, seconds) || moving;
      if (!body.isEnabled()) continue;
      const between = resting ? 1 : rest / STEP;
      look.mesh.position
        .copy(sheet.was.at)
        .lerp(body.translation() as THREE.Vector3, between);
      look.mesh.quaternion.copy(sheet.was.facing).slerp(turnOf(body), between);
      moving ||= !resting;
    }
    return moving;
  }

  function remove(sheet: Sheet) {
    sheets.splice(sheets.indexOf(sheet), 1);
    room.scene.remove(sheet.look.mesh);
    wakeAround(sheet);
    world.removeRigidBody(sheet.body);
    sheet.look.dispose();
  }

  return {
    sheets,
    drop,
    run,
    show,
    toss,
    blowAway,
    release,
    wakeUp,
    wakeAround,
    measure,
    layOut,
    order: () => order,
    only: () => only,
  };
}

export type Fall = Awaited<ReturnType<typeof makeFall>>;
