import { size, SPINDLES } from "./size.ts";

/*
 * The way of the tape: from one reel over the rollers, the head and the
 * capstan to the other reel. Every bend is a circle, and between two circles
 * the tape is straight.
 */

/** `way` is 1 where the tape runs round it against the clock, or else -1. */
export type Bend = { x: number; y: number; r: number; way: 1 | -1 };
export type Piece =
  | { kind: "line"; from: [number, number]; to: [number, number]; long: number }
  | { kind: "arc"; bend: Bend; from: number; turn: number; long: number };

const { roller, y: middle } = size.cassette;
const left: Bend = { x: -roller.x, y: middle + roller.y, r: roller.r, way: 1 };
const right: Bend = { ...left, x: roller.x };
/** The tape runs along here while nothing pushes into it. */
export const LINE = left.y - roller.r;
/** The head is rounded in front, as if it were this large a wheel. */
const NOSE = 9;
export const PINCH_X = size.capstan.x;
/** Where the pinch roller presses the tape against the capstan. */
export const NIP = size.capstan.y - size.capstan.r;

/** How high the tip of the head and the pinch roller are with the plate there. */
export const headAt = (plate: number) =>
  LINE - (size.plate.travel - size.head.reach) + plate - 0.35;
export const pinchAt = (plate: number) =>
  Math.min(
    NIP - size.pinch.r,
    NIP - size.pinch.r + plate - (size.plate.travel - size.pinch.press),
  );

/** The straight line between two bends, as the angle at which it leaves both. */
function between(a: Bend, b: Bend) {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const d = Math.hypot(dx, dy);
  // Running against the clock the wheel is on the left of the tape.
  const lean = Math.asin((b.way * b.r - a.way * a.r) / d);
  const course = Math.atan2(dy, dx) - lean;
  return {
    course,
    long: Math.sqrt(d * d - (b.way * b.r - a.way * a.r) ** 2),
  };
}
/** Where the tape touches a bend while it runs in this direction. */
const touch = (bend: Bend, course: number): [number, number] => [
  bend.x + bend.way * bend.r * Math.sin(course),
  bend.y - bend.way * bend.r * Math.cos(course),
];
const wrap = (angle: number) =>
  angle - 2 * Math.PI * Math.floor(angle / (2 * Math.PI));

/** What is pushed into the straight part of the tape, from left to right. */
function bends(supply: number, take: number, plate: number) {
  const list: Bend[] = [{ ...SPINDLES.supply, r: supply, way: 1 }, left];
  const tip = headAt(plate);
  const roll = pinchAt(plate) + size.pinch.r;
  const head: Bend = { x: size.head.x, y: tip - NOSE, r: NOSE, way: -1 };
  const pinch: Bend = {
    x: PINCH_X,
    y: roll - size.pinch.r,
    r: size.pinch.r,
    way: -1,
  };
  const pinched = roll > LINE + 0.01;
  // The head only bends the tape where it stands out over the line.
  const part = (size.head.x - left.x) / (PINCH_X - left.x);
  if (tip > (pinched ? LINE + (roll - LINE) * part * 0.92 : LINE) + 0.01)
    list.push(head);
  if (pinched) list.push(pinch);
  list.push(right, { ...SPINDLES.take, r: take, way: 1 });
  return { list, split: pinched ? pinch : null };
}

/** Goes along all bends. One that the tape would not touch is left out. */
function follow(supply: number, take: number, plate: number) {
  const { list, split } = bends(supply, take, plate);
  for (;;) {
    const lines = list.slice(1).map((next, i) => between(list[i]!, next));
    const turns = lines
      .slice(1)
      .map((line, i) =>
        wrap(list[i + 1]!.way * (line.course - lines[i]!.course)),
      );
    const loose = turns.findIndex((turn) => turn > 5);
    if (loose < 0) return { list, split, lines, turns };
    list.splice(loose + 1, 1);
  }
}

/** The lengths before and after the capstan, without the reels themselves. */
export function lengths(supply: number, take: number, plate: number) {
  const { list, split, lines, turns } = follow(supply, take, plate);
  let before = 0;
  let after = 0;
  let passed = false;
  lines.forEach((line, i) => {
    const here = list[i]!;
    if (i > 0) {
      const arc = here.r * turns[i - 1]!;
      if (here === split) {
        before += arc / 2;
        after += arc / 2;
        passed = true;
      } else if (passed) after += arc;
      else before += arc;
    }
    if (!passed && list[i + 1] === right) {
      // Nothing holds it: the capstan's place on the straight line divides it.
      const [x] = touch(here, line.course);
      const [end] = touch(right, line.course);
      const share = (PINCH_X - x) / (end - x);
      before += line.long * share;
      after += line.long * (1 - share);
      passed = true;
    } else if (passed) after += line.long;
    else before += line.long;
  });
  return { before, after };
}

/** The same way, piece by piece, for the picture. */
export function pieces(supply: number, take: number, plate: number) {
  const { list, lines, turns } = follow(supply, take, plate);
  return lines.flatMap(({ course, long }, i): Piece[] => {
    const here = list[i]!;
    const line: Piece = {
      kind: "line",
      from: touch(here, course),
      to: touch(list[i + 1]!, course),
      long,
    };
    if (!i) return [line];
    const turn = turns[i - 1]!;
    return [
      {
        kind: "arc",
        bend: here,
        from: lines[i - 1]!.course,
        turn: here.way * turn,
        long: here.r * turn,
      },
      line,
    ];
  });
}
