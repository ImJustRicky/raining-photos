import { BufferAttribute, BufferGeometry, Mesh } from "three";
import { pieces } from "./path.ts";
import { size } from "./size.ts";
import { type Skin } from "./skins.ts";

/** The tape between the reels, laid anew along its way whenever that changes. */
export function makeRibbon(look: Skin) {
  const most = 90;
  const place = new BufferAttribute(new Float32Array(most * 2 * 3), 3);
  const normal = new BufferAttribute(new Float32Array(most * 2 * 3), 3);
  const uv = new BufferAttribute(new Float32Array(most * 2 * 2), 2);
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", place);
  geometry.setAttribute("normal", normal);
  geometry.setAttribute("uv", uv);
  geometry.setAttribute("uv1", uv);
  const index: number[] = [];
  for (let i = 0; i + 1 < most; i++) {
    const a = i * 2;
    index.push(
      a,
      a + 1,
      a + 2,
      a + 1,
      a + 3,
      a + 2,
      a,
      a + 2,
      a + 1,
      a + 1,
      a + 2,
      a + 3,
    );
  }
  geometry.setIndex(index);
  const mesh = new Mesh(geometry, look);
  mesh.frustumCulled = false;
  const { z, tapeWide } = size.cassette;
  let stamp = "";
  function lay(supply: number, take: number, plate: number, slack: number) {
    const next = [supply, take, plate, slack].map((n) => n.toFixed(2)).join();
    if (next === stamp) return false;
    stamp = next;
    const points: [number, number, number, number][] = [];
    for (const piece of pieces(supply, take, plate)) {
      if (piece.kind === "line") {
        const [x0, y0] = piece.from;
        const [x1, y1] = piece.to;
        const course = Math.atan2(y1 - y0, x1 - x0);
        // Loose tape hangs in a bow between two rollers.
        const bow = Math.sqrt(Math.max(0, slack) * piece.long) * 0.28;
        const steps = bow > 0.05 ? 8 : 1;
        for (let i = 0; i <= steps; i++) {
          const k = i / steps;
          const off = bow * Math.sin(Math.PI * k);
          points.push([
            x0 + (x1 - x0) * k + Math.sin(course) * off,
            y0 + (y1 - y0) * k - Math.cos(course) * off,
            Math.sin(course),
            -Math.cos(course),
          ]);
        }
      } else {
        const { bend, from, turn } = piece;
        const steps = Math.max(2, Math.ceil(Math.abs(turn) / 0.16));
        for (let i = 0; i <= steps; i++) {
          const course = from + (turn * i) / steps;
          const [nx, ny] = [Math.sin(course), -Math.cos(course)];
          points.push([
            bend.x + bend.way * bend.r * nx,
            bend.y + bend.way * bend.r * ny,
            nx,
            ny,
          ]);
        }
      }
    }
    points.length = Math.min(points.length, most);
    points.forEach(([x, y, nx, ny], i) => {
      for (const k of [0, 1]) {
        const at = i * 2 + k;
        place.setXYZ(at, x, y, z + (k - 0.5) * tapeWide);
        normal.setXYZ(at, nx, ny, 0);
        uv.setXY(at, i * 0.05, k * 0.06);
      }
    });
    geometry.setDrawRange(0, (points.length - 1) * 12);
    place.needsUpdate = normal.needsUpdate = uv.needsUpdate = true;
    return true;
  }
  return { mesh, lay };
}
