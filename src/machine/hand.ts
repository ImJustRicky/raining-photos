import { Vector3 } from "three";
import { type Key, type Machine, RAIL } from "./machine.ts";
import { size } from "./size.ts";
import { N, RATE, type Slide } from "./slide.ts";
import type { World } from "./world.ts";

/*
 * What a hand does when only a button was pressed: the same pushes, with the
 * same limited force, that a finger on the screen gives. The machine does not
 * know the difference.
 */

export type Task = Generator<void, void, void>;

export function* wait(seconds: number): Task {
  for (let i = seconds * RATE; i > 0; i--) yield;
}

/** Leads a part somewhere, at the pace of a hand, and lets go of it. */
export function* lead(
  part: Slide,
  to: number,
  seconds: number,
  force: number,
  rest = 0.05,
): Task {
  const from = part.at;
  const steps = Math.max(1, Math.round(seconds * RATE));
  try {
    for (let i = 1; i <= steps + rest * RATE; i++) {
      const k = Math.min(1, i / steps);
      part.hand = { to: from + (to - from) * k * k * (3 - 2 * k), force };
      yield;
    }
  } finally {
    part.hand = null;
  }
}

export function* together(...tasks: Task[]): Task {
  try {
    while (tasks.length) {
      for (let i = tasks.length - 1; i >= 0; i--)
        if (tasks[i]!.next().done) tasks.splice(i, 1);
      if (tasks.length) yield;
    }
  } finally {
    for (const task of tasks) task.return();
  }
}

/** A finger on a key, all the way down. */
export const press = (m: Machine, key: Key, seconds = 0.09) =>
  lead(m.keys[key], size.keys.travel + 0.4, seconds, 9 * N, 0.06);

/** Shuts the lid, the cassette inside goes along. */
export function* shut(m: Machine): Task {
  if (m.lid.at > 0.02) yield* lead(m.lid, -0.02, 0.42, 420 * N, 0.12);
}

export function* open(m: Machine): Task {
  if (m.lid.at > 0.6) return;
  if (m.down_) {
    yield* press(m, "stop");
    yield* wait(0.25);
  }
  yield* press(m, "eject", 0.12);
  yield* wait(0.8);
}

/** Turns the player on its face, or back. */
export function* over(world: World, face: boolean): Task {
  const { tip, machine } = world;
  if (face) yield* shut(machine);
  else yield* closeBack(world);
  yield* lead(tip, face ? Math.PI : 0, 0.9, 60_000 * N, 0.1);
}

/** Takes out all screws and lays them aside with the cover. */
export function* openBack(world: World): Task {
  yield* over(world, true);
  const { screws, aside, cover } = world.machine;
  for (let i = 0; i < screws.length; i++) {
    if (screws[i]!.at < screws[i]!.high - 0.05)
      yield* lead(screws[i]!, screws[i]!.high, 0.85, 120 * N, 0.02);
    yield* lead(aside[i]!, 1, 0.3, 3 * N, 0.02);
  }
  yield* lead(cover, cover.high, 0.8, 6 * N, 0.05);
}

export function* closeBack(world: World): Task {
  const { screws, aside, cover } = world.machine;
  if (cover.at > 0.01) yield* lead(cover, 0, 0.8, 6 * N, 0.05);
  for (let i = 0; i < screws.length; i++) {
    if (aside[i]!.at > 0.001) yield* lead(aside[i]!, 0, 0.3, 3 * N, 0.02);
    if (screws[i]!.at > 0.01) yield* lead(screws[i]!, -0.4, 0.8, 120 * N, 0.02);
  }
}

/** One screw out or back in, whichever it isn't. */
export function* unscrew(m: Machine, i: number): Task {
  const [screw, aside] = [m.screws[i]!, m.aside[i]!];
  if (aside.at > 0.5) {
    if (m.cover.at > 0.5) return;
    yield* lead(aside, 0, 0.3, 3 * N, 0.02);
    yield* lead(screw, -0.4, 0.8, 120 * N, 0.02);
    return;
  }
  yield* lead(screw, screw.high, 0.85, 120 * N, 0.02);
  yield* lead(aside, 1, 0.3, 3 * N, 0.02);
}

/** Carries the cassette somewhere, in a low bow. */
export function* carry(
  world: World,
  to: Vector3,
  seconds: number,
  flat = true,
  bow = 24,
): Task {
  const { loose } = world;
  const from = loose.at.clone();
  const steps = Math.round(seconds * RATE);
  try {
    for (let i = 1; i <= steps + 0.12 * RATE; i++) {
      if (world.machine.held) return;
      const t = Math.min(1, i / steps);
      const k = t * t * (3 - 2 * t);
      const at = from.clone().lerp(to, k);
      at.y += bow * Math.sin(Math.PI * k);
      loose.hand = { at, flat };
      yield;
    }
  } finally {
    loose.hand = null;
  }
}

/** Opens the lid and takes the cassette out, if there is one. */
export function* takeOut(world: World): Task {
  const { machine: m } = world;
  if (world.tip.at > 0.02) yield* over(world, false);
  yield* open(m);
  if (!m.held) return;
  yield* lead(m.rail, RAIL - 0.5, 0.45, 3 * N, 0.05);
  world.take();
}

/** Puts it into the holder, and shuts the lid. */
export function* putIn(world: World): Task {
  const { machine: m } = world;
  if (!world.tape) return;
  if (!m.held) {
    if (world.tip.at > 0.02) yield* over(world, false);
    yield* open(m);
    const mouth = world.inHolder(RAIL).at;
    const above = mouth.clone().add(new Vector3(0, 26, 6));
    yield* carry(world, above, 0.5, false);
    // It is led down slowly, until the holder has it.
    yield* carry(world, mouth, 0.35, false, 0);
    if (!m.held) yield* carry(world, mouth, 0.2, false, 0);
    if (!m.held) return;
  }
  yield* lead(m.rail, 0, 0.35, 3 * N, 0.04);
  yield* shut(m);
}

/** The same cassette with its other side up. */
export function* turnTape(world: World): Task {
  yield* takeOut(world);
  if (!world.tape) return;
  yield* carry(world, new Vector3(-10, 96, 70), 0.4);
  world.flip("over");
  yield* carry(world, new Vector3(-10, 96, 70), 0.45);
  yield* putIn(world);
}

/** Takes one cassette away and brings another. `bring` puts it in the hand. */
export function* change(world: World, bring: () => void): Task {
  const { loose } = world;
  yield* takeOut(world);
  if (world.tape) yield* carry(world, new Vector3(-420, 60, 60), 0.55);
  bring();
  if (!world.tape) {
    yield* shut(world.machine);
    return;
  }
  loose.at.set(-420, 60, 60);
  loose.speed.set(0, 0, 0);
  yield* putIn(world);
}
