import { Drive } from "./drive.ts";
import { type Hub, Reels } from "./reels.ts";
import { AXLES, armAt, DEGREE, PLAY, size, WIND } from "./size.ts";
import {
  clamp,
  GRAVITY,
  type Grip,
  H,
  type Knock,
  N,
  rub,
  Slide,
} from "./slide.ts";

/*
 * The whole player. Hands push, springs push back, and everything else
 * follows. The pictures and the sound only read what is in here.
 */

export type Key = "eject" | "rewind" | "play" | "forward" | "stop";
export const KEYS = size.keys.names as Key[];
/** Which way round the cassette is held: turned over, or upside down. */
export type Facing = { over: boolean; upside: boolean };

const TRAVEL = size.keys.travel;
/** The locking bar has to move this far to let a key pass, or go. */
const HOOK = 1.4;
/** Behind this point of its way a key is held by the bar. */
const CAUGHT = 3.4;
const RAMP = { from: 1.9, to: 3.3 };
const STIFF = 6 * N;
/** The lid is shut below this, in radians. */
const SHUT = 0.4 * DEGREE;
const OPEN = size.lid.open * DEGREE;
/** How far a cassette slides on its way into the holder. */
export const RAIL = 68;
/** The wrong way round it hits two pegs so far before the end. */
const PEGS = 9;
/** Six teeth in the hub, three ribs on the spindle. */
const SLOT = Math.PI / 3;
const FIT = 7 * DEGREE;
const NM = N;
/** How heavy the two reel tables are to turn, with their gears. */
const TABLE = { supply: 420, take: 190 };

/** The way of the cover from the back to the floor beside it. */
export const COVER = 190;
/** How high the cover is on that way, above the place where it belongs. */
export function lift(at: number) {
  const t = at / COVER;
  const down = size.body.depth - size.back.split;
  return 46 * Math.sin(Math.PI * Math.sqrt(t)) - down * t * t;
}
const steep = (at: number) => {
  const a = clamp(at, 0.5, COVER - 0.5);
  return lift(a + 0.5) - lift(a - 0.5);
};
const quiet = () => {};

/** How far the key's slope pushes the bar aside, and how steep it is there. */
function slope(at: number): [number, number] {
  const long = RAMP.to - RAMP.from;
  const part = clamp((at - RAMP.from) / long, 0, 1);
  return [part * (HOOK + 0.1), part > 0 && part < 1 ? (HOOK + 0.1) / long : 0];
}

export class Machine {
  steps = 0;
  drive = new Drive();
  keys = Object.fromEntries(
    KEYS.map((name) => [
      name,
      new Slide(name, {
        mass: 3,
        low: 0,
        high: TRAVEL,
        dry: 0.05 * N,
        wet: 700,
        bounce: 0.15,
      }),
    ]),
  ) as Record<Key, Slide>;
  /** Behind the bar, so that it holds the key down. */
  caught: Record<Key, boolean> = {
    eject: false,
    rewind: false,
    play: false,
    forward: false,
    stop: false,
  };
  bar = new Slide("bar", {
    mass: 4,
    low: 0,
    high: 2.2,
    dry: 0.04 * N,
    wet: 900,
  });
  /** Carries the head and the pinch roller towards the tape. */
  plate = new Slide("plate", {
    mass: 14,
    low: 0,
    high: size.plate.travel,
    dry: 0.1 * N,
    wet: 3500,
    bounce: 0.1,
  });
  /** The arm with the winding gear: -1 rewinds, 1 winds forward. */
  arm = new Slide(
    "arm",
    { mass: 6, low: -1, high: 1, dry: 0, wet: 900, bounce: 0.1 },
    0,
  );
  /** Feels how tight the tape is and stops the player at the end of it. */
  feeler = 0;
  catch = new Slide("catch", {
    mass: 1.5,
    low: 0,
    high: 1.8,
    dry: 0.03 * N,
    wet: 300,
  });
  lid = new Slide("lid", {
    mass: 66_000,
    low: 0,
    high: OPEN,
    dry: 1.2 * NM,
    wet: 21 * NM,
    bounce: 0.12,
    stiff: 0.014,
  });
  /** How far the cassette is from its place in the holder. */
  rail = new Slide("rail", {
    mass: 40,
    low: 0,
    high: RAIL,
    dry: 0.05 * N,
    wet: 260,
    bounce: 0.12,
    stiff: 0.004,
  });
  volume = new Slide(
    "volume",
    {
      mass: 90,
      low: 0,
      high: size.volume.sweep * DEGREE,
      dry: 2.5 * NM,
      wet: 5000,
    },
    0.62 * size.volume.sweep * DEGREE,
  );
  /** How far the plug sticks in its socket. */
  plug = new Slide(
    "plug",
    { mass: 4, low: 0, high: size.jack.long, dry: 0.5 * N, wet: 900 },
    size.jack.long,
  );
  reset = new Slide("reset", {
    mass: 1.5,
    low: 0,
    high: size.counter.reset.travel,
    dry: 0.03 * N,
    wet: 400,
  });
  /** Turned out so far, in radians, and lifted off the thread. */
  screws = size.screws.at.map(
    () =>
      new Slide("screw", {
        mass: 40,
        low: 0,
        high: ((size.screws.long + 0.4) / size.screws.pitch) * 2 * Math.PI,
        dry: 5 * NM,
        wet: 9000,
        bounce: 0,
      }),
  );
  /** From above its hole, 0, to its place on the floor, 1. */
  aside = size.screws.at.map(
    () =>
      new Slide("aside", {
        mass: 0.5,
        low: 0,
        high: 0,
        dry: 200,
        wet: 6,
        stiff: 0.05,
      }),
  );
  /** How far the cover of the back is on its way to the floor, in mm. */
  cover = new Slide("cover", {
    mass: 18,
    low: 0,
    high: 0,
    dry: 0.05 * N,
    wet: 900,
    bounce: 0.1,
    stiff: 0.002,
  });
  spindles = {
    supply: { at: 0, speed: 0 },
    take: { at: 0, speed: 0 },
  };
  /** The three wheels of the counter, in turns, and what the worm has done. */
  drums = [0, 0, 0];
  private spins = [0, 0, 0];
  count = 0;
  reels: Reels | null = null;
  /** The cassette is in the holder, or else in a hand or on the floor. */
  held = false;
  facing: Facing = { over: false, upside: false };
  /** Gravity along the player's own axes, for when it is turned over. */
  down = { y: 0, z: -1 };
  knocks: Knock[] = [];

  get now() {
    return this.steps * H;
  }
  /** The place on the recording that is at the head, in seconds. */
  get time() {
    return this.reels?.time ?? 0;
  }
  /** The cassette is on the spindles and the lid is shut. */
  get loaded() {
    return (
      this.held &&
      !this.facing.upside &&
      this.rail.at < 0.6 &&
      this.lid.at < 3 * DEGREE
    );
  }
  /** How firmly the head touches the tape, 0 to 1. */
  get touch() {
    if (!this.loaded) return 0;
    return clamp((this.plate.at - size.plate.touch) / 1.1, 0, 1);
  }
  get plugged() {
    return this.plug.at > size.jack.long - 1.2;
  }
  /** 0 to 1, as the wheel of the volume stands. */
  get loud() {
    return this.volume.at / this.volume.high;
  }
  get running() {
    return this.drive.on;
  }
  /** Which key is locked, if any. */
  get down_() {
    return KEYS.find((key) => this.caught[key]) ?? null;
  }

  /** Puts a cassette at the mouth of the holder, or takes it from there. */
  load(reels: Reels | null, facing: Facing = this.facing, at = RAIL) {
    this.reels = reels;
    this.facing = facing;
    this.held = !!reels;
    this.rail.at = reels ? at : RAIL;
    this.rail.speed = 0;
    if (!reels) return;
    for (const side of ["supply", "take"] as const)
      reels[side].rib = Math.round(
        (this.spindles[side].at - reels[side].at) / SLOT,
      );
  }

  private knock = (what: string, hard: number) => {
    if (this.knocks.length < 200)
      this.knocks.push({ at: this.now, what, hard });
  };

  /** Goes on by one step. Everything that moves, moves here. */
  step() {
    this.steps++;
    this.pushKeys();
    this.movePlate();
    this.turn();
    this.moveLid();
    this.moveRest();
  }

  /** Goes on for so many seconds. */
  run(seconds: number) {
    for (let i = Math.round(seconds / H); i > 0; i--) this.step();
  }

  private pushKeys() {
    const { keys, bar, caught } = this;
    bar.force -= 0.45 * N + 0.5 * N * bar.at;
    for (const name of KEYS) {
      const key = keys[name];
      // The spring, and a leaf that gives way with a small click.
      key.force -= (0.8 + 0.22 * key.at) * N;
      const past = (key.at - 2.5) / 0.32;
      key.force -= 0.9 * N * Math.exp(-past * past);
      if (name === "eject") {
        key.high = this.plate.at > 0.8 || caught.play ? 1.1 : TRAVEL;
        continue;
      }
      const locks = name !== "stop";
      if (locks && key.at > CAUGHT) {
        if (!caught[name] && bar.at < HOOK * 0.5) {
          caught[name] = true;
          this.knock("latch", 60);
        }
      } else if (!caught[name]) {
        const [out, steep] = slope(key.at);
        const over = out - bar.at;
        if (over > 0) {
          bar.force += STIFF * over;
          key.force -= STIFF * over * steep;
        }
      }
      if (caught[name]) {
        if (bar.at > HOOK - 0.15) {
          caught[name] = false;
          this.knock("free", 60);
        } else if (key.at < CAUGHT)
          key.force += STIFF * (CAUGHT - key.at) - 4000 * key.speed;
      }
    }
  }

  private movePlate() {
    const { keys, plate, arm, drive } = this;
    // A lever between the key and the plate, with a spring that gives.
    const wish =
      clamp((keys.play.at - 0.8) / 2, 0, 1) * (size.plate.travel + 0.9);
    const [r, f] = [keys.rewind.at, keys.forward.at];
    const wind = clamp((Math.max(r, f) - 0.7) / 0.9, 0, 1);
    // Winding pushes the roller off the tape. The head still touches it.
    const limit = size.plate.travel - wind * size.plate.cue;
    plate.force -= (0.5 + 0.1 * plate.at) * N;
    plate.force += clamp((wish - plate.at) * 3 * N, 0, 4.5 * N);
    if (plate.at > limit) plate.force -= (plate.at - limit) * 9 * N;
    if (keys.play.at > 0.9)
      keys.play.force -= clamp((wish - plate.at) * 0.12 * N, 0, 0.5 * N);
    arm.force +=
      (clamp((f - 0.9) / 1.1, 0, 1) - clamp((r - 0.9) / 1.1, 0, 1) - arm.at) *
      0.9 *
      N;

    // Tight tape bends the feeler. A cam on the flywheel then kicks the bar.
    const pull = this.loaded && this.reels ? this.reels.pulls[0] : 0;
    const bent = clamp((pull / N - 0.11) / 0.07, 0, 1);
    // An oil brake lets it bend quickly and come back slowly.
    this.feeler += (bent - this.feeler) * H * (bent > this.feeler ? 13 : 3);
    if (this.feeler > 0.62 && drive.wheel.speed > 3) {
      const cam = 2 * Math.max(0, Math.sin(drive.wheel.at));
      const over = cam - this.bar.at;
      if (over > 0) this.bar.force += STIFF * over;
    }
  }

  private turn() {
    const { drive, spindles, keys, arm, reels } = this;
    const most = Math.max(keys.play.at, keys.rewind.at, keys.forward.at);
    const on = most > 1.6;
    if (on !== drive.on) this.knock(on ? "on" : "off", 20);
    const full = Math.abs(arm.at) > 0.5;
    const { gears } = size;
    const { supply, take } = spindles;

    // The winding gear pushes the right reel, or by one more gear the left.
    const deep = clamp((Math.abs(arm.at) - 0.6) / 0.4, 0, 1);
    let [turnA, turnB] = [0, 0];
    let load = 0;
    if (arm.at > 0) {
      const push = drive.teeth(
        take.at * gears.reel,
        take.speed * gears.reel,
        deep,
      );
      turnB += push * gears.reel;
      load += push * gears.wind * WIND;
    } else {
      const push = drive.teeth(
        -supply.at * gears.reel,
        -supply.speed * gears.reel,
        deep,
      );
      turnA -= push * gears.reel;
      load += push * gears.wind * WIND;
    }
    // Brakes hold both reels until a key lifts them. A felt stays on the left.
    const brake = clamp((1.3 - most) / 0.6, 0, 1) * 7 * NM;
    turnA += rub(supply.speed, TABLE.supply, 0.3 * NM + brake);
    turnB += rub(take.speed, TABLE.take, 0.12 * NM + brake);

    if (reels && this.held) {
      // The hubs drop on the spindles, and turn a little until the ribs fit.
      const near = this.loaded
        ? 1
        : !this.facing.upside && this.rail.at < 0.6
          ? clamp((9 * DEGREE - this.lid.at) / (6 * DEGREE), 0, 1)
          : 0;
      const grab = (hub: Hub, it: { at: number; speed: number }) => {
        if (!near) return 0;
        const off = it.at - hub.at;
        // Once they are in each other, they stay with the ribs they have.
        if (near < 1) hub.rib = Math.round(off / SLOT);
        const left = off - SLOT * hub.rib;
        const past = Math.max(0, Math.abs(left) - FIT * near) * Math.sign(left);
        if (!past) return 0;
        const k = (near < 1 ? 1 : 60) * NM;
        return clamp(
          k * past + 9000 * near * (it.speed - hub.speed),
          -25 * NM,
          25 * NM,
        );
      };
      const a = grab(reels.supply, supply);
      const b = grab(reels.take, take);
      turnA -= a;
      turnB -= b;
      const playing = this.loaded ? this.plate.at : 0;
      const nip = this.loaded
        ? clamp(
            (this.plate.at - (size.plate.travel - size.pinch.press)) / 0.3,
            0,
            1,
          )
        : 0;
      load += reels.step(a, b, drive.skin(), playing, nip, this.touch);
    }
    const press = clamp((this.plate.at - 4.9) / 0.5, 0, 1);
    const felt = drive.clutch(take.speed, TABLE.take, turnB, press);
    turnB += felt;
    load += felt * PLAY;
    supply.speed += (turnA / TABLE.supply) * H;
    take.speed += (turnB / TABLE.take) * H;
    supply.at += supply.speed * H;
    take.at += take.speed * H;
    const jumps = drive.jumps;
    drive.step(on, full, load);
    if (drive.jumps !== jumps && deep > 0.9) this.knock("tooth", 20);
    this.countOn(take.speed * H);
  }

  private countOn(turn: number) {
    // A belt from the spindle, and a worm that turns the first wheel.
    const { spindle, pulley, worm } = size.counter;
    const { reset, drums, spins } = this;
    reset.force -= (0.5 + 0.3 * reset.at) * N;
    if (reset.at > 0.8) {
      // Each wheel has a heart on its side. A lever presses it round to zero.
      this.count = 0;
      for (let i = 0; i < 3; i++) {
        const off = drums[i]! - Math.round(drums[i]!);
        spins[i]! += (-off * 9000 - spins[i]! * 110) * H;
        drums[i]! += spins[i]! * H;
      }
      return;
    }
    if (reset.at > 0.2) return;
    this.count += (turn / (2 * Math.PI)) * (spindle / pulley.r) * (10 / worm);
    this.count = ((this.count % 1000) + 1000) % 1000;
    // A wheel is only taken along while the one before goes from 9 to 0.
    let carry = this.count;
    for (let i = 0; i < 3; i++) {
      drums[i] = carry / 10;
      spins[i] = 0;
      const whole = Math.floor(carry / 10);
      carry = whole + Math.max(0, (carry % 10) - 9);
    }
  }

  private moveLid() {
    const { lid, rail, keys, down } = this;
    const hook = this.catch;
    hook.force -= (0.6 + 0.3 * hook.at) * N;
    const push = clamp((keys.eject.at - 2) / 1.6, 0, 1) * 1.7;
    if (push > hook.at) hook.force += (push - hook.at) * STIFF;
    // The edge of the lid pushes the hook aside when it comes down.
    const near = 3.2 * DEGREE;
    if (lid.at < near && lid.at > 2.2 * SHUT) {
      const out = 1.2 * clamp((near - lid.at) / (near - 2 * SHUT), 0, 1);
      if (out > hook.at) {
        hook.force += (out - hook.at) * STIFF;
        lid.force += 0.18 * N * size.lid.high;
      }
    }
    const locked = hook.at < 0.7 && lid.at <= SHUT * 2.2;
    const was = lid.high;
    const roof = down.z > 0.1 ? 0 : OPEN;
    lid.high = locked ? SHUT : Math.max(roof, Math.min(lid.at, SHUT));
    if (roof && !locked) lid.high = roof;
    if (locked && was > SHUT) this.knock("shut", 80);
    if (!locked && was === SHUT && lid.high > SHUT) this.knock("open", 60);

    // A cassette that sticks out keeps the lid from closing.
    const out = this.held ? (this.facing.upside ? PEGS : 0) + rail.at : 0;
    lid.low = out > 1 ? clamp(out * 1.4, 6, 30) * DEGREE : 0;
    if (lid.low > lid.at) lid.low = Math.max(0, lid.at - 0.001);
    const grams = 34 + (this.held ? 42 : 0);
    const arm = 33;
    const weight =
      grams *
      GRAVITY *
      arm *
      (down.z * Math.cos(lid.at) + down.y * Math.sin(lid.at));
    lid.force += weight + (52 - 9 * lid.at) * NM;
    lid.step(this.knock);

    if (!this.held) return;
    // It slides down the holder by its own weight, once that stands up.
    const pulls =
      38 * GRAVITY * (down.z * Math.sin(lid.at) - down.y * Math.cos(lid.at));
    rail.force += pulls;
    rail.low = this.facing.upside ? PEGS : 0;
    if (lid.at < 4 * DEGREE) rail.high = Math.max(rail.at, 0.3);
    else rail.high = RAIL;
    // A small leaf spring holds it when it is all the way in.
    if (rail.at < 2.5)
      rail.force -= 0.35 * N * Math.sin((rail.at / 2.5) * Math.PI);
    rail.step(this.knock);
  }

  private moveRest() {
    for (const name of KEYS) this.keys[name].step(this.knock);
    this.bar.step(this.knock);
    this.plate.step(this.knock);
    this.arm.step(this.knock);
    this.catch.step(this.knock);
    this.reset.step(this.knock);
    this.volume.step(this.knock);
    // The tip of the plug has a groove that a spring falls into.
    const { plug, cover, screws, down } = this;
    const deep = size.jack.long - plug.at;
    if (deep < 1.6) plug.force += 2.4 * N * Math.sin((deep / 1.6) * Math.PI);
    plug.step(this.knock);
    let loose = true;
    screws.forEach((screw, i) => {
      const out = this.aside[i]!;
      screw.step(this.knock);
      // It comes off the thread at the top, and only there it goes back in.
      const free = screw.at > screw.high - 0.4;
      out.high = free ? 1 : 0;
      screw.low = out.at > 0.02 ? screw.high : 0;
      if (cover.at > 0.5) out.low = 1;
      else out.low = 0;
      out.step(quiet);
      if (out.at < 0.98) loose = false;
    });
    cover.high = loose ? COVER : 0;
    cover.force -= 18 * GRAVITY * steep(cover.at) * Math.max(0, down.z);
    cover.step(this.knock);
  }

  /** The direction of the arm with the winding gear, seen from the capstan. */
  swing() {
    const [back, forward] = [armAt(AXLES.back), armAt(AXLES.forward)];
    const middle = (back + forward) / 2;
    return this.arm.at > 0
      ? middle + (forward - middle) * this.arm.at
      : middle + (middle - back) * this.arm.at;
  }

  /** The hand on a part, or nobody. */
  hold(part: Slide, grip: Grip | null) {
    part.hand = grip;
  }
}
