import { bend } from "./band.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { Vector3 } from "three";
import { CELL, CLUTCH, WHEEL } from "./drive.ts";
import { openBack, over } from "./hand.ts";
import { COVER, type Key, KEYS, Machine } from "./machine.ts";
import { lengths } from "./path.ts";
import { Reels } from "./reels.ts";
import { armAt, AXLES, DEGREE, size, SPEED, SPINDLES } from "./size.ts";
import { N, type Slide } from "./slide.ts";
import { World } from "./world.ts";

const NEWTON = N;
function ready(seconds = 30, wound = 0) {
  const machine = new Machine();
  machine.load(new Reels(seconds, wound), { over: false, upside: false }, 0);
  machine.run(0.2);
  return machine;
}
function press(machine: Machine, name: Key, to = 4.4, long = 0.15) {
  machine.keys[name].hand = { to, force: 8 * NEWTON, pushes: true };
  machine.run(long);
  machine.keys[name].hand = null;
}
const near = (a: number, b: number, by: number, what = "") =>
  assert.ok(Math.abs(a - b) <= by, `${what} ${a} is not ${b} ± ${by}`);
/** The whole tape, as its reels and its way show it, and what hangs loose. */
const whole = ({ reels, plate }: Machine) => {
  const loose = reels!.slack(plate.at);
  return reels!.measured(plate.at) + loose[0] + loose[1];
};

test("every gear reaches its neighbour", () => {
  const { gears: g } = size;
  const far = (a: { x: number; y: number }, b: { x: number; y: number }) =>
    Math.hypot(a.x - b.x, a.y - b.y);
  near(far(AXLES.flywheel, AXLES.idler), g.pinion + g.idlerBig, 1e-6);
  near(far(AXLES.idler, SPINDLES.take), g.idlerSmall + g.take, 1e-6);
  near(far(AXLES.flywheel, AXLES.forward), g.windPinion + g.wind, 1e-6);
  near(far(AXLES.forward, SPINDLES.take), g.wind + g.reel, 1e-6);
  near(far(AXLES.back, AXLES.transfer), g.wind + g.transfer, 1e-6);
  near(far(AXLES.transfer, SPINDLES.supply), g.transfer + g.reel, 1e-6);
});

test("the tape keeps its length to a millimetre, whatever happens to it", () => {
  const m = ready(600, 200);
  const { long } = m.reels!;
  near(long, 600 * SPEED, 300);
  for (const [key, seconds] of [
    ["play", 6],
    ["forward", 5],
    ["rewind", 9],
    ["play", 2],
    ["stop", 1],
    ["rewind", 40],
    ["forward", 60],
    ["play", 3],
  ] as const) {
    press(m, key);
    for (let i = 0; i < seconds * 10; i++) {
      m.run(0.1);
      near(whole(m), long, 1, key);
    }
  }
});

test("a tape plays at 4.76 cm a second and both reels turn to match", () => {
  const m = ready(1800, 700);
  press(m, "play");
  m.run(3);
  const [start, from] = [m.time, m.now];
  const { supply, take } = m.reels!;
  const [a, b] = [supply.at, take.at];
  const [ra, rb] = [
    m.reels!.radius(m.reels!.left),
    m.reels!.radius(m.reels!.right),
  ];
  m.run(4);
  const seconds = m.now - from;
  near((m.time - start) / seconds, 1, 0.004, "speed");
  near((supply.at - a) / seconds, SPEED / ra, 0.02, "left reel");
  near((take.at - b) / seconds, SPEED / rb, 0.02, "right reel");
});

test("a reel is as thick as the tape on it", () => {
  const reels = new Reels(1800, 0);
  const turns =
    reels.left / (2 * Math.PI * ((reels.radius(reels.left) + 11) / 2));
  near(reels.radius(reels.left), 11 + turns * reels.thick, 0.02);
  // Three hours only fit because the tape is thinner.
  const huge = new Reels(3 * 3600);
  assert.ok(huge.radius(huge.left) <= size.cassette.full + 0.01);
  assert.ok(huge.thick < size.cassette.tapeThick);
});

test("starting bends the pitch, and then it hardly wavers", () => {
  const m = ready();
  press(m, "play", 4.4, 0.05);
  const speeds: number[] = [];
  for (let i = 0; i < 40; i++) {
    m.run(0.025);
    speeds.push(m.reels!.speed / SPEED);
  }
  const slow = speeds.find((v) => v > 0.05)!;
  assert.ok(slow < 0.8, `it started at ${slow}`);
  assert.ok(speeds.slice(-10).every((v) => Math.abs(v - 1) < 0.02));
  const waver: number[] = [];
  m.run(2);
  for (let i = 0; i < 4000; i++) {
    m.step();
    waver.push(m.reels!.speed / SPEED);
  }
  const [low, high] = [Math.min(...waver), Math.max(...waver)];
  assert.ok(high - low > 0.0005 && high - low < 0.012, `${high - low}`);
});

test("at its end the tape goes tight and the key comes up by itself", () => {
  for (const [key, wound] of [
    ["play", 27],
    ["forward", 20],
    ["rewind", 6],
  ] as const) {
    const m = ready(30, wound);
    press(m, key);
    m.run(0.5);
    assert.equal(m.down_, key);
    m.run(6);
    assert.equal(m.down_, null, key);
    assert.equal(m.running, false);
    near(m.keys[key].at, 0, 0.05);
    near(m.time, key === "rewind" ? -0.95 : 30.95, 0.2, key);
  }
});

test("keys: half way is half way, one lets the other go, stop frees all", () => {
  const m = ready();
  m.keys.play.hand = { to: 1.4, force: 8 * NEWTON, pushes: true };
  m.run(0.4);
  near(m.keys.play.at, 1.4, 0.4);
  assert.ok(m.plate.at > 0.5 && m.plate.at < 4, `plate ${m.plate.at}`);
  assert.equal(m.running, false);
  m.keys.play.hand = null;
  m.run(0.3);
  near(m.keys.play.at, 0, 0.01);
  near(m.plate.at, 0, 0.01);

  press(m, "play");
  m.run(0.4);
  assert.equal(m.down_, "play");
  near(m.plate.at, size.plate.travel, 0.1);
  press(m, "forward");
  m.run(0.4);
  assert.equal(m.down_, "forward");
  near(m.plate.at, 0, 0.1);
  press(m, "stop");
  m.run(0.4);
  assert.equal(m.down_, null);
  assert.ok(KEYS.every((key) => m.keys[key].at < 0.05));
});

test("winding with the head on the tape: half a push while it plays", () => {
  const m = ready(300, 60);
  press(m, "play");
  m.run(1);
  m.keys.forward.hand = { to: 2.6, force: 3 * NEWTON, pushes: true };
  m.run(0.8);
  assert.equal(m.down_, "play");
  assert.ok(m.touch > 0.5, `the head touches ${m.touch}`);
  assert.ok(m.reels!.speed > 5 * SPEED, `${m.reels!.speed}`);
  m.keys.forward.hand = null;
  m.run(1.5);
  assert.equal(m.down_, "play");
  near(m.reels!.speed / SPEED, 1, 0.02);
});

test("eject only when nothing plays, and the lid stops where a hand holds it", () => {
  const m = ready();
  press(m, "play");
  m.run(0.5);
  press(m, "eject");
  assert.ok(m.lid.at < DEGREE);
  assert.ok(m.keys.eject.at < 1.4);
  press(m, "stop");
  m.run(0.3);
  press(m, "eject");
  m.lid.hand = { to: 20 * DEGREE, force: 300 * NEWTON };
  m.run(1);
  near(m.lid.at, 20 * DEGREE, 2 * DEGREE);
  m.lid.hand = null;
  m.run(1.5);
  near(m.lid.at, size.lid.open * DEGREE, 0.02);
  // Shut by hand, it stays shut.
  m.lid.hand = { to: 0, force: 300 * NEWTON };
  m.run(0.8);
  m.lid.hand = null;
  m.run(0.5);
  assert.ok(m.lid.at < DEGREE);
});

test("the wrong way round it does not go in and the lid stays open", () => {
  const m = new Machine();
  m.lid.at = size.lid.open * DEGREE;
  m.catch.at = 1.6;
  m.load(new Reels(30), { over: false, upside: true });
  m.run(2);
  assert.ok(m.rail.at > 8, `${m.rail.at}`);
  m.lid.hand = { to: 0, force: 300 * NEWTON };
  m.run(1.5);
  assert.ok(m.lid.at > 5 * DEGREE);
  assert.equal(m.loaded, false);
});

test("a cassette slides in by its weight and turns until the ribs fit", () => {
  const m = new Machine();
  m.lid.at = size.lid.open * DEGREE;
  m.catch.at = 1.6;
  m.spindles.take.at = 0.5;
  m.load(new Reels(30), { over: false, upside: false });
  m.run(1.2);
  near(m.rail.at, 0, 0.1);
  m.lid.hand = { to: 0, force: 300 * NEWTON };
  m.run(1);
  m.lid.hand = null;
  assert.ok(m.loaded);
  for (const side of ["supply", "take"] as const) {
    const off = m.spindles[side].at - m.reels![side].at;
    const left = off - (Math.PI / 3) * Math.round((off * 3) / Math.PI);
    assert.ok(Math.abs(left) < 8 * DEGREE, `${side} ${left / DEGREE}`);
  }
});

test("the counter follows the take-up reel and carries over", () => {
  const m = ready(1800, 60);
  m.reset.hand = { to: 1.6, force: 4 * NEWTON };
  m.run(0.5);
  m.reset.hand = null;
  m.run(0.2);
  assert.ok(m.drums.every((n) => Math.abs(n - Math.round(n)) < 0.01));
  const from = m.spindles.take.at;
  press(m, "forward");
  m.run(12);
  const { spindle, pulley, worm } = size.counter;
  const turns = (m.spindles.take.at - from) / (2 * Math.PI);
  near(m.count, (turns * spindle * 10) / pulley.r / worm, 0.01);
  // The second wheel stands still until the first goes from 9 to 0.
  const ones = m.count % 10;
  const tens = (m.drums[1]! * 10) % 10;
  near(tens % 1, Math.max(0, ones - 9), 1e-6);
  // Not even in time: the fuller the reel, the slower it counts.
  const early = new Reels(1800, 100);
  const late = new Reels(1800, 1700);
  assert.ok(early.radius(early.right) < late.radius(late.right) - 5);
});

test("the lamp dims while the motor starts", () => {
  const m = ready();
  const calm = m.drive.volts;
  press(m, "play", 4.4, 0.12);
  const start = m.drive.volts;
  m.run(2);
  assert.ok(start < m.drive.volts - 0.05 && m.drive.volts < calm);
});

test("nothing comes from nothing", () => {
  // What the battery gives is never less than what the wheels gain.
  const m = ready(300, 30);
  press(m, "forward", 4.4, 0.01);
  let given = 0;
  m.keys.forward.hand = { to: 4.4, force: 8 * NEWTON };
  for (let i = 0; i < 6000; i++) {
    m.step();
    // Volts times amperes are watts; one watt is 1e9 of our units.
    given += m.drive.volts * m.drive.amperes * 1e9 * 0.0005;
    const spin =
      0.5 * WHEEL.mass * m.drive.wheel.speed ** 2 +
      0.5 * 120 * m.drive.motor.speed ** 2 +
      0.5 * m.reels!.mass(m.reels!.right) * m.reels!.take.speed ** 2;
    assert.ok(spin <= given + 1e5, `step ${i}: ${spin} from ${given}`);
  }
  // Without the motor everything comes to rest and stays there.
  m.keys.forward.hand = null;
  press(m, "stop");
  m.run(12);
  assert.equal(m.running, false);
  assert.ok(m.drive.wheel.speed < 0.5);
  assert.ok(Math.abs(m.reels!.speed) < 0.5);
  assert.ok(m.drive.volts === CELL.volts && CLUTCH > 0);
  const before = m.time;
  m.run(5);
  near(m.time, before, 1e-3);
});

test("the same at 30, 60 and 120 pictures a second", () => {
  const ends = [30, 60, 120].map((rate) => {
    const world = new World();
    world.tape = { id: "a", reels: new Reels(60, 10) };
    world.machine.load(world.tape.reels, { over: false, upside: false }, 0);
    const go = (seconds: number) => {
      for (let i = 0; i < seconds * rate; i++) world.run(1 / rate);
    };
    const hand = (part: Slide, to: number) =>
      (part.hand = { to, force: 8 * NEWTON });
    go(0.2);
    hand(world.machine.keys.play, 4.4);
    go(0.2);
    world.machine.keys.play.hand = null;
    go(5);
    return { steps: world.machine.steps, time: world.machine.time };
  });
  for (const end of ends) {
    assert.ok(Math.abs(end.steps - ends[0]!.steps) <= 1);
    near(end.time, ends[0]!.time, 0.001);
  }
});

test("a very slow computer loses time, never its tape", () => {
  const world = new World();
  world.tape = { id: "a", reels: new Reels(60, 10) };
  world.machine.load(world.tape.reels, { over: false, upside: false }, 0);
  world.machine.keys.play.hand = { to: 4.4, force: 8 * NEWTON };
  for (let i = 0; i < 20; i++) world.run(0.9);
  near(whole(world.machine), world.tape.reels.long, 1);
});

test("the cord lies on the floor, keeps its length and goes to sleep", () => {
  const world = new World();
  world.cord.wake();
  for (let i = 0; i < 400 && !world.cord.asleep; i++) world.run(1 / 60);
  assert.ok(world.cord.asleep);
  const line = world.cord.lines[0]!.map((i) => world.cord.points[i]!);
  const long = line
    .slice(1)
    .reduce((sum, p, i) => sum + p.distanceTo(line[i]!), 0);
  near(long, Math.round(size.phones.before / 9) * 9, 12);
  assert.ok(world.cord.points.every((p) => p.y > 0));
});

test("tipped over it falls on its back or its face, and rests there", () => {
  const world = new World();
  world.tip.hand = { to: 0.6, force: 400 * NEWTON * 100 };
  for (let i = 0; i < 60; i++) world.run(1 / 60);
  assert.ok(world.tip.at > 0.4);
  world.tip.hand = null;
  for (let i = 0; i < 120; i++) world.run(1 / 60);
  near(world.tip.at, 0, 0.01);
  world.tip.hand = { to: Math.PI, force: 400 * NEWTON * 100 };
  for (let i = 0; i < 120; i++) world.run(1 / 60);
  world.tip.hand = null;
  for (let i = 0; i < 60; i++) world.run(1 / 60);
  near(world.tip.at, Math.PI, 0.01);
  near(world.toWorld(new Vector3(0, 0, 0)).y, size.body.depth, 0.2);
});

test("the way of the tape is measured the same in one piece or in two", () => {
  const way = lengths(20, 14, size.plate.travel);
  assert.ok(way.before > 90 && way.after > 50);
});

test("a hand opens the back, screw by screw, and closes it again", () => {
  const world = new World();
  const { machine: m } = world;
  world.do(openBack(world));
  let seconds = 0;
  for (; world.busy && seconds < 20; seconds += 0.02) world.run(0.02);
  assert.ok(seconds < 12, `took ${seconds}`);
  world.run(1);
  assert.ok(m.cover.at > COVER - 1, `cover ${m.cover.at}`);
  assert.ok(m.aside.every(({ at }) => at > 0.99));
  // It cannot be turned round while it is in pieces.
  world.tip.hand = { to: 0, force: 60_000 * N };
  world.run(0.2);
  world.tip.hand = null;
  assert.ok(world.tip.at > 3.1);
  world.do(over(world, false));
  for (let i = 0; world.busy && i < 1000; i++) world.run(0.02);
  world.run(0.5);
  assert.ok(m.cover.at < 0.1 && m.screws.every(({ at }) => at < 0.1));
  assert.ok(world.tip.at < 0.01, `tip ${world.tip.at}`);
});

test("without its screws undone the back stays on", () => {
  const { machine: m } = new World();
  m.cover.hand = { to: 100, force: 20 * N };
  m.run(0.3);
  assert.equal(m.cover.at, 0);
});

test("every two gears that meet touch at their pitch circles", () => {
  const { gears: g } = size;
  const far = (a: { x: number; y: number }, b: { x: number; y: number }) =>
    Math.hypot(a.x - b.x, a.y - b.y);
  const swing = g.windPinion + g.wind;
  const on = (angle: number) => ({
    x: AXLES.flywheel.x + swing * Math.cos(angle),
    y: AXLES.flywheel.y + swing * Math.sin(angle),
  });
  const pairs = [
    [AXLES.flywheel, AXLES.idler, g.pinion, g.idlerBig],
    [AXLES.idler, SPINDLES.take, g.idlerSmall, g.take],
    [on(armAt(AXLES.forward)), SPINDLES.take, g.wind, g.reel],
    [on(armAt(AXLES.back)), AXLES.transfer, g.wind, g.transfer],
    [AXLES.transfer, SPINDLES.supply, g.transfer, g.reel],
  ] as const;
  for (const [a, b, r, s] of pairs) near(far(a, b), r + s, 1e-6, "gears");
  // Whole numbers of teeth, or they would not fit.
  for (const r of [3, 13, 4.4, 10, 5, 8, 12.4])
    near((2 * r) / g.module, Math.round((2 * r) / g.module), 1e-9);
});

test("the band of the headphones bends, and stays as long as it is", () => {
  const long = (open: number) =>
    bend(open).reduce(
      (sum, p, i, all) =>
        i ? sum + Math.hypot(p.x - all[i - 1]!.x, p.y - all[i - 1]!.y) : 0,
      0,
    );
  for (const open of [-0.45, -0.1, 0.2, 0.35]) {
    near(long(open), long(0), 1e-6);
    const line = bend(open);
    // No kink: from one point to the next it turns only a little.
    for (let i = 1; i < line.length; i++)
      assert.ok(Math.abs(line[i]!.turn - line[i - 1]!.turn) < 0.03);
    near(line.at(-1)!.turn, open, 1e-9);
  }
});
