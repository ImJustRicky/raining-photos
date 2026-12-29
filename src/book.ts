import * as THREE from "three";
import {
  blank,
  drawPage,
  HOLE,
  HOLES,
  PAGE,
  pagesOf,
  type Page,
  type Pictures,
  type Spot,
} from "./pages.ts";
import {
  BINDER,
  box,
  makeBack,
  thickOf,
  type Album,
  type Stuff,
} from "./shelf.ts";

const PARTS = 28;
/** Pages that stay drawn, so that leafing back is instant. */
const KEEP = 10;

/**
 * A closed steel ring, seen from its end: straight where the pages lie on it,
 * round above them.
 */
function ringOf(half: number, straight: number, round: number, wire: number) {
  // It leaves the rail in the middle and bends up to where the holes are.
  const corner = Math.min(half * 0.9, straight);
  const line = new THREE.Path();
  line.moveTo(0.04, 0);
  line.quadraticCurveTo(half, 0, half, corner);
  line.lineTo(half, straight);
  line.absellipse(0, straight, half, round, 0, Math.PI);
  line.lineTo(-half, corner);
  line.quadraticCurveTo(-half, 0, -0.04, 0);
  const points = line
    .getSpacedPoints(70)
    .map(({ x, y }) => new THREE.Vector3(x, 0, y));
  return new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(points, true),
    140,
    wire,
    12,
    true,
  );
}

/** One album that can be opened and leafed through. */
export function makeBook(
  album: Album,
  width: number,
  stuff: Stuff,
  pictureOf: (id: string) => Promise<ImageBitmap | null>,
  wake: () => void,
) {
  const pages = pagesOf(album.name, album.photos);
  const leaves = Math.ceil(pages.length / 2);
  const cloth = stuff.cloth(album.paper);
  const group = new THREE.Group();
  const { height, deep, board } = BINDER;
  const thick = thickOf(album.photos.length);
  // The rings are made for these pages: more of them need larger ones.
  const inner = 0.14 + thick * 0.12;
  const half = inner + HOLE;
  const straight = thick + 0.03;
  const round = half * 0.8;

  // The right cover lies still. The back and the left cover fold over it.
  const right = new THREE.Mesh(
    box(deep, height, board, width / 2 + deep / 2, 0, -board / 2),
    cloth,
  );
  const hinge = new THREE.Group();
  hinge.position.x = width / 2;
  const spine = new THREE.Mesh(
    box(width, height, board, -width / 2, 0, -board / 2),
    cloth,
  );
  const second = new THREE.Group();
  second.position.x = -width;
  const left = new THREE.Mesh(
    box(deep, height, board, -deep / 2, 0, -board / 2),
    cloth,
  );
  second.add(left);
  const label = makeBack(album, width, stuff);
  label.back.position.set(-width / 2, 0, -board);
  label.back.rotation.y = Math.PI;
  hinge.add(spine, second, label.back);
  const block = new THREE.Group();
  group.add(right, hinge, block);

  const stack = () => {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(PAGE.width, PAGE.height, 1).translate(0, 0, 0.5),
      stuff.paper,
    );
    mesh.castShadow = mesh.receiveShadow = true;
    block.add(mesh);
    return mesh;
  };
  const stacks = { left: stack(), right: stack() };
  stacks.left.position.x = -inner - PAGE.width / 2;
  stacks.right.position.x = inner + PAGE.width / 2;

  const sheetOf = (geometry: THREE.BufferGeometry, side: THREE.Side) => {
    const mesh = new THREE.Mesh(
      geometry,
      new THREE.MeshStandardMaterial({
        roughness: 0.86,
        side,
        envMapIntensity: 0.4,
      }),
    );
    mesh.receiveShadow = true;
    block.add(mesh);
    return mesh;
  };
  const flat = new THREE.PlaneGeometry(PAGE.width, PAGE.height);
  const faces = {
    left: sheetOf(flat, THREE.FrontSide),
    right: sheetOf(flat, THREE.FrontSide),
  };
  faces.left.position.x = stacks.left.position.x;
  faces.right.position.x = stacks.right.position.x;

  /** What lies on the left goes with the cover when the book is shut. */
  const read = new THREE.Group();
  read.add(stacks.left, faces.left);
  block.add(read);

  const front = new THREE.PlaneGeometry(1, PAGE.height, PARTS, 1);
  const behind = front.clone();
  behind.setAttribute("position", front.getAttribute("position"));
  behind.setAttribute("normal", front.getAttribute("normal"));
  const uv = behind.getAttribute("uv");
  for (let index = 0; index < uv.count; index++)
    uv.setX(index, 1 - uv.getX(index));
  const leaf = {
    front: sheetOf(front, THREE.FrontSide),
    back: sheetOf(behind, THREE.BackSide),
  };
  leaf.front.castShadow = true;
  leaf.front.frustumCulled = leaf.back.frustumCulled = false;

  const rings = new THREE.Group();
  block.add(rings);
  const wire = 0.024 + thick * 0.012;
  const shape = ringOf(half, straight, round, wire);
  for (const y of HOLES) {
    const ring = new THREE.Mesh(shape, stuff.steel);
    ring.position.set(0, y, wire);
    // Where the two halves meet.
    const seam = new THREE.Mesh(
      new THREE.CylinderGeometry(wire * 1.04, wire * 1.04, 0.007, 16),
      stuff.hole,
    );
    seam.rotation.z = Math.PI / 2;
    seam.position.set(0, 0, straight + round);
    ring.add(seam);
    ring.castShadow = ring.receiveShadow = true;
    rings.add(ring);
  }
  const wide = Math.min(0.15, inner * 0.85);
  const rail = new THREE.Mesh(
    new THREE.CylinderGeometry(wide, wide, 2.3, 32).scale(1, 1, 0.42),
    stuff.rail,
  );
  rail.receiveShadow = rail.castShadow = true;
  // It is riveted to the back and moves with it.
  const base = new THREE.Group();
  base.position.x = -width / 2;
  base.add(rail);
  hinge.add(base);
  for (const y of [-1.02, 1.02]) {
    const rivet = new THREE.Mesh(
      new THREE.SphereGeometry(0.045, 20, 10).scale(1, 1, 0.4),
      stuff.steel,
    );
    rivet.position.set(0, y, wide * 0.42);
    rivet.castShadow = true;
    base.add(rivet);
  }

  /** Where the hole of a page is on its way over the ring, from right to left. */
  function along(at: number, from: number, to: number) {
    const up = Math.max(0, straight - from);
    const down = Math.max(0, straight - to);
    const over = (Math.PI * (half + round)) / 2;
    const way = at * (up + over + down);
    if (way < up) return { x: half, z: from + way };
    if (way > up + over) return { x: -half, z: straight - (way - up - over) };
    const turn = ((way - up) / over) * Math.PI;
    return {
      x: half * Math.cos(turn),
      z: straight + round * Math.sin(turn),
    };
  }

  /** Drawn pages, the one used last at the end. */
  const drawn = new Map<number, THREE.CanvasTexture>();
  const pictures: Pictures = new Map();
  let gone = false;

  async function fill(index: number, page: Page, map: THREE.CanvasTexture) {
    if (page.title) return;
    await Promise.all(
      page.photos.map(async ({ id, file }) => {
        if (file && !pictures.has(id)) pictures.set(id, await pictureOf(id));
      }),
    );
    if (gone || drawn.get(index) !== map) return;
    drawPage(map.image, page, index % 2 === 0, pictures);
    map.needsUpdate = true;
    for (const { id } of page.photos) {
      pictures.get(id)?.close();
      pictures.delete(id);
    }
    wake();
  }

  function pageAt(index: number) {
    const page = pages[index];
    if (!page) return null;
    const known = drawn.get(index);
    if (known) {
      drawn.delete(index);
      drawn.set(index, known);
      return known;
    }
    const canvas = blank();
    drawPage(canvas, page, index % 2 === 0, pictures);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 16;
    drawn.set(index, map);
    void fill(index, page, map);
    return map;
  }

  function put(mesh: THREE.Mesh, index: number) {
    const map = pageAt(index);
    const material = mesh.material as THREE.MeshStandardMaterial;
    mesh.visible = !!map;
    if (map === material.map) return;
    if (!material.map !== !map) material.needsUpdate = true;
    material.map = map;
  }

  let now = 0;
  let turning: { from: number; to: number; at: number } | null = null;
  let wanted = 0;
  let open = 0;
  let opens = false;

  const slope = (index: number, from: number) =>
    Math.max(0.012, (index / leaves) * thick) * (index || from ? 1 : 0);

  /** Which pages lie where, also while one is on its way. */
  function lay() {
    const from = turning ? Math.min(turning.from, turning.to) : now;
    const to = turning ? Math.max(turning.from, turning.to) : now;
    put(faces.left, from * 2 - 1);
    put(faces.right, to * 2);
    leaf.front.visible = leaf.back.visible = !!turning;
    if (turning) {
      put(leaf.front, from * 2);
      put(leaf.back, to * 2 - 1);
    }
    const highLeft = slope(from, 0);
    const highRight = to < leaves ? Math.max(0.012, thick - highLeft) : 0;
    stacks.left.visible = highLeft > 0;
    stacks.right.visible = highRight > 0;
    stacks.left.scale.z = highLeft || 1;
    stacks.right.scale.z = highRight || 1;
    faces.left.position.z = highLeft + 0.002;
    faces.right.position.z = highRight + 0.002;
    for (const [index, map] of drawn) {
      if (drawn.size <= KEEP) break;
      map.dispose();
      drawn.delete(index);
    }
  }

  /** A sheet of paper that is led over by its outer edge. */
  function curl(at: number) {
    const angle = at * Math.PI;
    const place = front.getAttribute("position") as THREE.BufferAttribute;
    const normal = front.getAttribute("normal") as THREE.BufferAttribute;
    const step = PAGE.width / PARTS;
    const hole = along(at, faces.right.position.z, faces.left.position.z);
    const first = angle - Math.sin(angle) * 1.1 * 0.55;
    let x = hole.x - Math.cos(first) * HOLE;
    let z = hole.z - Math.sin(first) * HOLE + 0.004;
    for (let part = 0; part <= PARTS; part++) {
      const far = part / PARTS;
      const lean = angle + Math.sin(angle) * 1.1 * (far - 0.55);
      for (const row of [0, 1]) {
        const index = part + row * (PARTS + 1);
        place.setXYZ(index, x, place.getY(index), z);
        normal.setXYZ(index, -Math.sin(lean), 0, Math.cos(lean));
      }
      x += Math.cos(lean) * step;
      z += Math.sin(lean) * step;
    }
    place.needsUpdate = normal.needsUpdate = true;
  }

  function fold() {
    const shut = (1 - open) * (Math.PI / 2);
    hinge.rotation.y = shut;
    second.rotation.y = shut;
    block.position.x = (1 - open) * (width / 2 + 0.2 - inner);
    block.position.z = 0.002;
    // Nobody sees them in a shut book, and they would not fit in its back.
    rings.visible = open > 0.2;
    const room = THREE.MathUtils.smoothstep(open, 0.2, 0.6);
    rings.scale.set(0.3 + 0.7 * room, 1, 0.5 + 0.5 * room);
    rings.position.x = (1 - room) * inner;
    read.rotation.y = 2 * shut;
    read.position.z = (1 - open) * thick;
  }

  lay();
  fold();

  const ray = new THREE.Raycaster();
  return {
    group,
    album,
    pages,
    /** 0 is shut, 1 is open. */
    run(seconds: number) {
      const aim = opens ? 1 : 0;
      const moved = Math.abs(aim - open) > 0.0005;
      open = moved ? open + (aim - open) * (1 - Math.exp(-6.5 * seconds)) : aim;
      fold();
      if (!turning && wanted !== now && open > 0.8)
        turning = { from: now, to: wanted, at: 0 };
      if (turning) {
        const waits = wanted !== turning.to;
        turning.at = Math.min(1, turning.at + seconds / (waits ? 0.24 : 0.62));
        const even = turning.at * turning.at * (3 - 2 * turning.at);
        lay();
        curl(turning.to > turning.from ? even : 1 - even);
        if (turning.at >= 1) {
          now = turning.to;
          turning = null;
          lay();
        }
      }
      return moved || !!turning || wanted !== now;
    },
    open(yes: boolean) {
      opens = yes;
    },
    opened: () => open,
    turn(by: number) {
      wanted = Math.min(
        Math.max(0, Math.ceil((pages.length - 1) / 2)),
        Math.max(0, wanted + by),
      );
      wake();
    },
    turnTo(photo: string) {
      const index = pages.findIndex(
        (page) => !page.title && page.photos.some(({ id }) => id === photo),
      );
      if (index > 0) wanted = Math.ceil(index / 2);
      wake();
    },
    /** The photo at this place of the screen, and where it lies. */
    under(pointer: THREE.Vector2, camera: THREE.Camera) {
      if (turning || open < 0.9) return null;
      ray.setFromCamera(pointer, camera);
      const [hit] = ray.intersectObjects([faces.left, faces.right], false);
      if (!hit?.uv || !hit.object.visible) return null;
      const page = pages[hit.object === faces.left ? now * 2 - 1 : now * 2];
      const x = hit.uv.x * PAGE.width;
      const y = (1 - hit.uv.y) * PAGE.height;
      const spot = page?.spots.find(
        (one) =>
          Math.abs(one.x - x) < one.width / 2 &&
          Math.abs(one.y - y) < one.height / 2,
      );
      return spot ? { spot, at: placeOf(spot, hit.object) } : null;
    },
    find(photo: string) {
      for (const [face, index] of [
        [faces.left, now * 2 - 1],
        [faces.right, now * 2],
      ] as const) {
        const spot = pages[index]?.spots.find((one) => one.photo.id === photo);
        if (spot && !turning) return { spot, at: placeOf(spot, face) };
      }
      return null;
    },
    dispose() {
      gone = true;
      label.dispose();
      for (const map of drawn.values()) map.dispose();
      for (const picture of pictures.values()) picture?.close();
      group.traverse((one) => {
        if (one instanceof THREE.Mesh) one.geometry.dispose();
      });
      for (const mesh of [...Object.values(faces), ...Object.values(leaf)])
        mesh.material.dispose();
    },
  };

  function placeOf(spot: Spot, face: THREE.Object3D) {
    return face.localToWorld(
      new THREE.Vector3(
        spot.x - PAGE.width / 2,
        PAGE.height / 2 - spot.y,
        0.004,
      ),
    );
  }
}
export type Book = ReturnType<typeof makeBook>;
