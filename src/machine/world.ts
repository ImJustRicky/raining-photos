import { Quaternion, Vector3 } from "three";
import { Cord, type Box } from "./cord.ts";
import type { Task } from "./hand.ts";
import { Machine, RAIL } from "./machine.ts";
import { hangs } from "./band.ts";
import { Reels } from "./reels.ts";
import { DEGREE, size } from "./size.ts";
import { clamp, GRAVITY, H, N, Slide } from "./slide.ts";

/*
 * What lies on the floor: the player, a cassette, and the headphones with
 * their cord. Millimetres, y up. The player lies on its back, its keys to the
 * front.
 */

const { body, lid, cassette, phones, jack } = size;
const DEEP = body.depth / 2;
const TALL = (body.high - size.keys.low) / 2;
const MIDDLE = (body.high + size.keys.low) / 2;
const GRAMS = 240;
/** The cups are thicker than the band, so the headphones lie at a slope. */
const LEAN = -4.2 * DEGREE;
const LIES = 1.1;
const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);

/** A cassette that is not in the player: in a hand, or falling, or lying. */
export type Loose = {
  at: Vector3;
  speed: Vector3;
  turn: Quaternion;
  /** Where a hand wants it, or nobody holds it. */
  hand: { at: Vector3; flat: boolean } | null;
};

export type Tape = { id: string; reels: Reels };

export class World {
  machine = new Machine();
  at = new Vector3(0, DEEP, 0);
  turn = new Quaternion();
  /** Turned round on the floor, and tipped up on its far edge. */
  yaw = new Slide(
    "yaw",
    {
      mass: 340_000,
      low: -9,
      high: 9,
      dry: 30 * N,
      wet: 9 * N,
      stiff: 0.0006,
    },
    0,
  );
  tip = new Slide("tip", {
    mass: 520_000,
    low: 0,
    high: Math.PI,
    dry: 0,
    wet: 9 * N,
    bounce: 0.08,
    stiff: 0.0006,
  });
  tape: Tape | null = null;
  loose: Loose = {
    at: new Vector3(-110, 6, 40),
    speed: new Vector3(),
    turn: new Quaternion(),
    hand: null,
  };
  /** The headphones lie flat. Their band is a spring, the cups turn. */
  phones = {
    at: new Vector3(236, LIES, -34),
    turn: -1.02,
    hand: null as Vector3 | null,
    grip: new Vector3(),
    speed: new Vector3(),
  };
  band = new Slide(
    "band",
    {
      mass: 900,
      low: -20 * DEGREE,
      high: 27 * DEGREE,
      dry: 1.2 * N,
      wet: 20_000,
    },
    0,
  );
  /** One shows its back, the other its foam. */
  cups = [-1, 1].map(
    (side) =>
      new Slide(
        "cup",
        {
          mass: 500,
          low: -90 * DEGREE,
          high: 90 * DEGREE,
          dry: 3 * N,
          wet: 9_000,
        },
        side * 88 * DEGREE,
      ),
  );
  cord: Cord;
  private box: Box;
  private rest = 0;
  /** What a hand is doing right now, step by step. */
  private task: Task | null = null;

  constructor(narrow = false) {
    // On a small screen they lie in front of the player, not beside it.
    if (narrow) {
      this.phones.at.set(6, LIES, 190);
      this.phones.turn = 0.2;
    }
    this.box = {
      at: this.at,
      turn: this.turn,
      half: new Vector3(body.width / 2, TALL, DEEP),
      middle: new Vector3(0, MIDDLE, DEEP),
    };
    this.place();
    const plug = this.plugAt();
    const cups = [0, 1].map((i) => this.cupAt(i).at) as [Vector3, Vector3];
    const split = narrow ? new Vector3(118, 2, 96) : new Vector3(118, 2, 122);
    this.cord = new Cord(plug.at, split, cups);
    this.holdCord();
    for (let i = 0; i < 260 && !this.cord.asleep; i++)
      this.cord.update(0.02, this.box);
    this.cord.asleep = true;
  }

  /** Goes on by so much time. What is left over waits for the next call. */
  run(seconds: number) {
    this.rest += Math.min(seconds, 0.25);
    const steps = Math.floor(this.rest / H + 1e-9);
    this.rest -= steps * H;
    for (let i = 0; i < steps; i++) this.step();
    this.place();
    this.movePhones(steps * H);
    this.holdCord();
    this.cord.update(steps * H, this.box);
    return steps;
  }

  /** A hand does something. Whatever it did before, it leaves. */
  do(task: Task | null) {
    this.task?.return();
    this.task = task;
  }
  get busy() {
    return !!this.task;
  }

  step() {
    if (this.task?.next().done) this.task = null;
    const { tip, yaw, machine } = this;
    // It rolls over its edges, and its weight pulls it down from there.
    const [s, c] = [Math.sin(tip.at), Math.cos(tip.at)];
    const lever = TALL * c - DEEP * Math.sign(c) * s;
    if (tip.at > 0.001 && tip.at < Math.PI - 0.001)
      tip.force -= GRAMS * GRAVITY * lever;
    // It cannot be turned on its face while the lid stands open.
    tip.high =
      machine.lid.at > 4 * DEGREE
        ? Math.max(0.5, Math.min(tip.at, 0.8))
        : Math.PI;
    // With its screws out it stays on its face, or it would fall apart.
    tip.low =
      machine.screws.some((it) => it.at > 1) && tip.at > 3 ? Math.PI : 0;
    tip.step(this.knock);
    yaw.step(this.knock);
    machine.down.y = -Math.sin(tip.at);
    machine.down.z = -Math.cos(tip.at);
    machine.step();
    this.band.force -= this.band.at * 60 * N;
    this.band.step(this.knock);
    for (const cup of this.cups) cup.step(this.knock);
    if (this.tape && !machine.held) this.fall();
  }
  private knock = (what: string, hard: number) =>
    void this.machine.knocks.push({ at: this.machine.now, what, hard });

  private place() {
    const tip = this.tip.at;
    this.turn
      .setFromAxisAngle(Y, this.yaw.at)
      .multiply(spin.setFromAxisAngle(X, tip - Math.PI / 2));
    // The middle of the body is as high as the edge that it stands on needs.
    const high =
      TALL * Math.abs(Math.sin(tip)) + DEEP * Math.abs(Math.cos(tip));
    this.at.set(0, MIDDLE, DEEP).applyQuaternion(this.turn).multiplyScalar(-1);
    // Its rubber feet, while it stands on them.
    this.at.y += high + body.feet * Math.max(0, Math.cos(tip));
  }

  /** From the player's own measures to the floor's. */
  toWorld(p: Vector3) {
    return p.applyQuaternion(this.turn).add(this.at);
  }
  toPlayer(p: Vector3) {
    return p.sub(this.at).applyQuaternion(spin.copy(this.turn).invert());
  }

  /** The middle of the cassette, so far out of the holder. */
  inHolder(rail: number, angle = this.machine.lid.at) {
    const { y, z } = lid.hinge;
    const [s, c] = [Math.sin(angle), Math.cos(angle)];
    const [dy, dz] = [cassette.y + rail - y, cassette.z - z];
    const at = new Vector3(0, y + dy * c - dz * s, z + dy * s + dz * c);
    const turn = this.turn
      .clone()
      .multiply(new Quaternion().setFromAxisAngle(X, angle));
    return { at: this.toWorld(at), turn };
  }

  /** Where the cassette is, and which way its side A looks. */
  tapeAt() {
    const { machine, loose } = this;
    if (machine.held) {
      const { at, turn } = this.inHolder(machine.rail.at);
      return { at, turn: turn.multiply(this.faced()) };
    }
    return {
      at: loose.at.clone(),
      turn: loose.turn.clone().multiply(this.faced()),
    };
  }
  /** The two ways to turn a cassette in the hand. */
  private faced() {
    const { over, upside } = this.machine.facing;
    const turn = new Quaternion();
    if (upside) turn.setFromAxisAngle(Z, Math.PI);
    if (over) turn.multiply(spin.setFromAxisAngle(Y, Math.PI));
    return turn;
  }

  private fall() {
    const { loose, machine } = this;
    const { hand, at, speed, turn } = loose;
    if (hand) {
      // A hand follows quickly, but no quicker than a hand is.
      gap.subVectors(hand.at, at).multiplyScalar(160);
      speed.addScaledVector(gap.addScaledVector(speed, -25), H);
      speed.clampLength(0, 900);
    } else speed.y -= GRAVITY * H;
    at.addScaledVector(speed, H);
    const mouth = this.inHolder(RAIL);
    const open = machine.lid.at > 40 * DEGREE;
    const near = at.distanceTo(mouth.at);
    const goal = hand && !hand.flat && open && near < 130 ? mouth.turn : flat;
    turn.slerp(goal, 1 - Math.exp(-9 * H));
    if (!hand) this.aside(at);
    if (at.y < cassette.depth / 2) {
      if (speed.y < -60) this.knock("tape", -speed.y);
      at.y = cassette.depth / 2;
      speed.y *= -0.2;
      const keep = Math.max(
        0,
        1 - (0.5 * GRAVITY * H) / (Math.hypot(speed.x, speed.z) || 1),
      );
      speed.x *= keep;
      speed.z *= keep;
    }
    if (
      hand &&
      !hand.flat &&
      open &&
      near < 1.6 &&
      turn.angleTo(mouth.turn) < 0.12
    )
      machine.load(this.tape!.reels, machine.facing, RAIL - 1);
  }

  /** A cassette that falls next to the player slides off its side. */
  private aside(at: Vector3) {
    if (at.y > body.depth + cassette.depth) return;
    gap.copy(at).applyAxisAngle(Y, -this.yaw.at);
    const wide = (body.width + cassette.width) / 2 + 3 - Math.abs(gap.x);
    const deep = TALL + cassette.height / 2 + 3 - Math.abs(gap.z);
    if (wide <= 0 || deep <= 0) return;
    const by = Math.min(400 * H, wide, deep);
    if (wide < deep) gap.x += by * (Math.sign(gap.x) || -1);
    else gap.z += by * (Math.sign(gap.z) || 1);
    gap.applyAxisAngle(Y, this.yaw.at);
    at.x = gap.x;
    at.z = gap.z;
  }

  /** Takes the cassette out of the mouth of the holder. */
  take() {
    const { machine, loose } = this;
    if (!machine.held || machine.rail.at < RAIL - 3) return false;
    const { at, turn } = this.inHolder(machine.rail.at);
    loose.at.copy(at);
    loose.turn.copy(turn);
    loose.speed.set(0, 0, 0);
    machine.rail.hand = null;
    machine.load(null, machine.facing);
    machine.reels = null;
    return true;
  }

  /**
   * Turns the cassette in the hand, over or upside down. It stays as it is
   * and the hand then turns it. Its other side runs from the other reel.
   */
  flip(how: "over" | "upside") {
    const { machine, loose, tape } = this;
    if (!tape || machine.held) return;
    const was = this.faced();
    machine.facing = { ...machine.facing, [how]: !machine.facing[how] };
    loose.turn.multiply(was).multiply(this.faced().invert());
    if (how === "over") {
      const { reels } = tape;
      tape.reels = new Reels(reels.seconds, reels.seconds - reels.time);
    }
  }

  /** The plug's end where the cord leaves, and its direction. */
  plugAt() {
    const out = jack.long - this.machine.plug.at;
    const at = this.toWorld(
      new Vector3(body.width / 2 + 17 + out, jack.y, jack.z),
    );
    if (out > jack.long - 0.5) at.y = Math.max(2.6, at.y - 6);
    return { at, along: X.clone().applyQuaternion(this.turn) };
  }

  /** The turn of the headphones: the cups lift their end a little. */
  phonesTurn() {
    return new Quaternion()
      .setFromAxisAngle(Y, this.phones.turn)
      .multiply(spin.setFromAxisAngle(X, LEAN - Math.PI / 2));
  }

  /** Where the cord goes into a cup, and in which direction it leaves that. */
  cupAt(i: number) {
    const side = i ? 1 : -1;
    const top = phones.tall * 0.38;
    const { at: hung, turn: open } = hangs(-this.band.at, side);
    // First round the cup's own axis, then as the band holds it.
    const spot = new Vector3(side * 4.2, -phones.cup - 3.8, 0)
      .applyAxisAngle(Y, side * this.cups[i]!.at)
      .applyAxisAngle(Z, open)
      .add(hung);
    spot.y += top;
    spot.z += 5.6;
    const lies = this.phonesTurn();
    const along = new Vector3(0, -1, 0).applyAxisAngle(Z, open);
    const at = spot.applyQuaternion(lies).add(this.phones.at);
    at.y = Math.max(1, at.y);
    along.applyQuaternion(lies);
    along.y = -0.12;
    return { at, along: along.normalize() };
  }

  private movePhones(seconds: number) {
    const { phones: it } = this;
    if (!it.hand || !seconds) {
      it.speed.multiplyScalar(0.6);
      return;
    }
    // Pulled at one spot, it follows and turns its weight behind the hand.
    arm.copy(it.grip).applyAxisAngle(Y, it.turn);
    gap.subVectors(it.hand, it.at).sub(arm).setY(0);
    const part = 1 - Math.exp(-12 * seconds);
    const long = Math.max(60, arm.length());
    it.turn += ((arm.z * gap.x - arm.x * gap.z) / (long * long)) * part * 0.8;
    it.at.addScaledVector(gap, part * 0.7);
    it.at.x = clamp(it.at.x, -60, 380);
    it.at.z = clamp(it.at.z, -190, 260);
  }

  private holdCord() {
    const plug = this.plugAt();
    this.cord.hold(0, plug.at, plug.along);
    for (const i of [0, 1]) {
      const cup = this.cupAt(i);
      this.cord.hold(i + 1, cup.at, cup.along);
    }
  }

  /** Whether anything still moves by itself. */
  get moves() {
    const { machine: m, tip, yaw, band, cups, loose } = this;
    const slides = [
      ...Object.values(m.keys),
      ...m.screws,
      ...m.aside,
      ...cups,
      m.bar,
      m.plate,
      m.arm,
      m.catch,
      m.lid,
      m.rail,
      m.volume,
      m.plug,
      m.reset,
      m.cover,
      tip,
      yaw,
      band,
    ];
    return (
      !!this.task ||
      !this.cord.asleep ||
      m.running ||
      m.drive.wheel.speed > 0.01 ||
      slides.some(({ hand, speed }) => hand || Math.abs(speed) > 0.02) ||
      Math.abs(m.reels?.speed ?? 0) > 0.05 ||
      (!!this.tape &&
        !m.held &&
        (!!loose.hand || loose.speed.lengthSq() > 4)) ||
      !!this.phones.hand
    );
  }
}

const gap = new Vector3();
const arm = new Vector3();
const spin = new Quaternion();
/** A cassette that lies on the floor, side A up. */
const flat = new Quaternion().setFromAxisAngle(X, -Math.PI / 2);
