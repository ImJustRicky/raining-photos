import { BufferAttribute, type Mesh, Vector3 } from "three";
import { size } from "./size.ts";

/*
 * The band of the headphones is a strip of spring steel. Pulled at its ends it
 * bends along its whole length: most at the top, where the pull has the
 * longest lever, and not at all where the cups are. Both halves are the same,
 * one the mirror of the other.
 */

const { span, tall } = size.phones;
/** From the top of the band down to a cup, as the model has it. */
const line: [number, number][] = [];
for (let i = 0; i <= 28; i++) {
  const a = (Math.PI / 2) * (i / 28);
  line.push([(span / 2) * Math.sin(a) ** 0.92, -62 * (1 - Math.cos(a))]);
}
for (let i = 1; i <= 8; i++) line.push([span / 2, -62 - ((tall - 62) * i) / 8]);

/** Which share of the whole turn has come together at each point. */
const share = [0];
for (let i = 1; i < line.length; i++) {
  const [a, b] = [line[i - 1]!, line[i]!];
  const lever = tall + (a[1] + b[1]) / 2;
  share.push(share[i - 1]! + lever * Math.hypot(b[0] - a[0], b[1] - a[1]));
}
const whole = share.at(-1)!;
for (let i = 0; i < share.length; i++) share[i] = share[i]! / whole;

type Bent = { x: number; y: number; turn: number };
/** The same line when its end is turned by so much, on the right side. */
export function bend(open: number): Bent[] {
  const out: Bent[] = [{ x: 0, y: 0, turn: 0 }];
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1]!, line[i]!];
    const was = out[i - 1]!;
    const half = (open * (share[i - 1]! + share[i]!)) / 2;
    const [c, s] = [Math.cos(half), Math.sin(half)];
    const [x, y] = [b[0] - a[0], b[1] - a[1]];
    out.push({
      x: was.x + x * c - y * s,
      y: was.y + x * s + y * c,
      turn: open * share[i]!,
    });
  }
  return out;
}

/** Bends everything that sits on one half of the band. */
export function bender(mesh: Mesh, side: number) {
  const { geometry } = mesh;
  // The file has small whole numbers. Bent ones need room, in millimetres.
  mesh.updateMatrix();
  const v = new Vector3();
  const roomy = (name: string, turn: (v: Vector3) => Vector3) => {
    const was = geometry.getAttribute(name);
    const all = new Float32Array(was.count * 3);
    for (let k = 0; k < was.count; k++)
      turn(v.fromBufferAttribute(was, k)).toArray(all, k * 3);
    const it = new BufferAttribute(all, 3);
    geometry.setAttribute(name, it);
    return it;
  };
  const place = roomy("position", (p) => p.applyMatrix4(mesh.matrix));
  const slope = roomy("normal", (n) => n.normalize());
  mesh.position.set(0, 0, 0);
  mesh.scale.set(1, 1, 1);
  const count = place.count;
  const own = new Float32Array(count * 6);
  for (let k = 0; k < count; k++) {
    const [x, y] = [place.getX(k) * side, place.getY(k)];
    let [best, near, part] = [Infinity, 0, 0];
    for (let i = 0; i + 1 < line.length; i++) {
      const [a, b] = [line[i]!, line[i + 1]!];
      const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
      let t = ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy);
      // Beyond its ends it goes straight on.
      if (i > 0) t = Math.max(0, t);
      if (i + 2 < line.length) t = Math.min(1, t);
      const far = Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t);
      if (far < best - 1e-9) [best, near, part] = [far, i, t];
    }
    const [a, b] = [line[near]!, line[near + 1]!];
    own.set(
      [
        near,
        part,
        x - a[0] - (b[0] - a[0]) * part,
        y - a[1] - (b[1] - a[1]) * part,
        slope.getX(k) * side,
        slope.getY(k),
      ],
      k * 6,
    );
  }
  return (open: number) => {
    const bent = bend(open);
    for (let k = 0; k < count; k++) {
      const at = k * 6;
      const [i, t] = [own[at]!, own[at + 1]!];
      const [a, b] = [bent[i]!, bent[i + 1]!];
      const turn = a.turn + (b.turn - a.turn) * Math.max(0, Math.min(1, t));
      const [c, s] = [Math.cos(turn), Math.sin(turn)];
      const [x, y] = [own[at + 2]!, own[at + 3]!];
      const [nx, ny] = [own[at + 4]!, own[at + 5]!];
      place.setX(k, (a.x + (b.x - a.x) * t + x * c - y * s) * side);
      place.setY(k, a.y + (b.y - a.y) * t + x * s + y * c);
      slope.setX(k, (nx * c - ny * s) * side);
      slope.setY(k, nx * s + ny * c);
    }
    place.needsUpdate = slope.needsUpdate = true;
    geometry.computeBoundingSphere();
  };
}

/** Where a cup hangs: its middle, seen from the top of the band. */
export function hangs(open: number, side: number) {
  const { x, y, turn } = bend(open).at(-1)!;
  return { at: new Vector3(x * side, y, 0), turn: turn * side };
}
