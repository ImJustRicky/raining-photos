import { Quaternion, Vector3 } from "three";
import { size } from "./size.ts";
import { GRAVITY } from "./slide.ts";

/*
 * The cord of the headphones: many short pieces of a stiff rubber line with
 * weight, lying on the floor. It pushes itself off the floor, off the player
 * and off itself, and rubs on the floor, so it stays as it was left.
 */

const PIECE = 9;
const STEP = 1 / 400;
const WIDE = size.phones.cord;
/** Slower than this for a while, and it is asleep. */
const STILL = 3;

export type Box = {
  at: Vector3;
  turn: Quaternion;
  half: Vector3;
  middle: Vector3;
};
type Link = { a: number; b: number; rest: number; soft: number };

export class Cord {
  readonly points: Vector3[] = [];
  private was: Vector3[] = [];
  private speed: Vector3[] = [];
  private seen: Vector3[] = [];
  private held = new Set<number>();
  private links: Link[] = [];
  /** The three lines it is drawn as, as numbers of points. */
  readonly lines: number[][] = [];
  /** Ends: the plug, and the left and right cup. Two points each. */
  readonly ends: [number, number][] = [];
  asleep = false;
  private calm = 0;
  private left = 0;

  constructor(from: Vector3, split: Vector3, cups: [Vector3, Vector3]) {
    const line = (a: Vector3, b: Vector3, long: number, first?: number) => {
      const count = Math.round(long / PIECE);
      const list = first === undefined ? [] : [first];
      const across = new Vector3().subVectors(b, a);
      const straight = across.length();
      const side = new Vector3(-across.z, 0, across.x).normalize();
      // What is too long lies in a few bows from the start.
      const extra = Math.sqrt(Math.max(0, long / straight - 1)) * straight;
      for (let i = list.length; i <= count; i++) {
        const k = i / count;
        const bow = Math.sin(k * Math.PI * 2) * Math.sin(k * Math.PI);
        list.push(this.points.length);
        this.points.push(
          new Vector3()
            .lerpVectors(a, b, k)
            .addScaledVector(side, bow * extra * 0.36)
            .setY(WIDE + 1 + 3 * Math.sin(k * 9)),
        );
      }
      for (let i = 0; i + 1 < list.length; i++) {
        this.links.push({ a: list[i]!, b: list[i + 1]!, rest: PIECE, soft: 0 });
        // It does not like to be bent.
        if (i + 2 < list.length)
          this.links.push({
            a: list[i]!,
            b: list[i + 2]!,
            rest: PIECE * 2,
            soft: 2e-5,
          });
        if (i + 4 < list.length)
          this.links.push({
            a: list[i]!,
            b: list[i + 4]!,
            rest: PIECE * 4,
            soft: 9e-4,
          });
      }
      this.lines.push(list);
      return list;
    };
    const main = line(from, split, size.phones.before);
    this.ends.push([main[0]!, main[1]!]);
    for (const cup of cups) {
      const arm = line(split, cup, size.phones.after, main.at(-1)!);
      this.ends.push([arm.at(-1)!, arm.at(-2)!]);
    }
    for (const p of this.points) {
      this.was.push(p.clone());
      this.seen.push(p.clone());
      this.speed.push(new Vector3());
    }
  }

  /** Holds an end there, so that it leaves in this direction. */
  hold(end: number, at: Vector3, along: Vector3) {
    const [first, second] = this.ends[end]!;
    const [a, b] = [this.points[first]!, this.points[second]!];
    const to = spot.copy(at).addScaledVector(along, PIECE);
    to.y = Math.max(WIDE, to.y);
    if (a.distanceToSquared(at) + b.distanceToSquared(to) > 1e-4) this.wake();
    a.copy(at);
    b.copy(to);
    this.held.add(first).add(second);
  }

  wake() {
    this.asleep = false;
    this.calm = 0;
  }

  update(seconds: number, box: Box | null) {
    if (this.asleep) return;
    this.left += Math.min(seconds, 0.05);
    while (this.left >= STEP) {
      this.left -= STEP;
      this.step(box);
    }
    // How far it really got counts, not how much it trembles on the way.
    let far = 0;
    this.points.forEach((p, i) => {
      far = Math.max(far, p.distanceTo(this.seen[i]!));
      this.seen[i]!.copy(p);
    });
    this.calm = far < STILL * seconds ? this.calm + seconds : 0;
    if (this.calm > 0.6) this.asleep = true;
  }

  private step(box: Box | null) {
    const { points, was, speed, held } = this;
    points.forEach((p, i) => {
      was[i]!.copy(p);
      if (held.has(i)) return;
      speed[i]!.y -= GRAVITY * STEP;
      p.addScaledVector(speed[i]!, STEP);
    });
    for (let round = 0; round < 6; round++)
      for (const { a, b, rest, soft } of this.links) {
        const [p, q] = [points[a]!, points[b]!];
        gap.subVectors(q, p);
        const long = gap.length() || 1e-6;
        // A bend only pushes, it never pulls two points together.
        if (soft && long >= rest) continue;
        const [wp, wq] = [held.has(a) ? 0 : 1, held.has(b) ? 0 : 1];
        const all = wp + wq + soft / (STEP * STEP);
        if (wp + wq === 0) continue;
        gap.multiplyScalar((long - rest) / long / all);
        p.addScaledVector(gap, wp);
        q.addScaledVector(gap, -wq);
      }
    this.apart();
    points.forEach((p, i) => {
      if (held.has(i)) return;
      if (box) out(p, box);
      const down = p.y < WIDE;
      if (down) p.y = WIDE;
      const v = speed[i]!.subVectors(p, was[i]!).divideScalar(STEP);
      if (down) {
        // Rubber on the floor: slow pieces stop, fast ones are braked.
        const fast = Math.hypot(v.x, v.z);
        const keep = Math.max(0, 1 - (0.6 * GRAVITY * STEP) / (fast || 1));
        v.x *= keep;
        v.z *= keep;
        p.x = was[i]!.x + v.x * STEP;
        p.z = was[i]!.z + v.z * STEP;
      }
      v.multiplyScalar(0.994).clampLength(0, 6000);
    });
  }

  /** Where it crosses itself, one part lies on the other. */
  private apart() {
    const { points } = this;
    for (let i = 0; i < points.length; i++)
      for (let j = i + 4; j < points.length; j++) {
        const [p, q] = [points[i]!, points[j]!];
        const [dx, dz] = [p.x - q.x, p.z - q.z];
        const near = PIECE * 0.6;
        if (Math.abs(dx) > near || Math.abs(dz) > near) continue;
        const flat = Math.hypot(dx, dz);
        if (flat > near) continue;
        const need = 2 * WIDE * (1 - (flat / near) ** 4);
        const high = p.y >= q.y ? p : q;
        const low = high === p ? q : p;
        const miss = need - (high.y - low.y);
        if (miss > 0 && !this.held.has(high === p ? i : j))
          high.y += miss * 0.25;
      }
  }
}

const gap = new Vector3();
const spot = new Vector3();
const inner = new Vector3();
const back = new Quaternion();

/** Pushes a point out of a box, by the shortest way. */
function out(p: Vector3, box: Box) {
  if (p.distanceToSquared(box.at) > 90 * 90) return;
  back.copy(box.turn).invert();
  inner.subVectors(p, box.at).applyQuaternion(back).sub(box.middle);
  const { half } = box;
  const deep = {
    x: half.x + WIDE - Math.abs(inner.x),
    y: half.y + WIDE - Math.abs(inner.y),
    z: half.z + WIDE - Math.abs(inner.z),
  };
  if (deep.x <= 0 || deep.y <= 0 || deep.z <= 0) return;
  const axis =
    deep.x < deep.y && deep.x < deep.z ? "x" : deep.y < deep.z ? "y" : "z";
  inner[axis] += Math.sign(inner[axis] || 1) * deep[axis];
  p.copy(inner.add(box.middle).applyQuaternion(box.turn).add(box.at));
}
