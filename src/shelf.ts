import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Photo } from "../server/store.ts";
import { linesOf, spanOf } from "./pages.ts";
import { paperOf } from "./papers.ts";

/** One unit is ten centimetres. */
export const BINDER = { height: 3.1, deep: 2.86, board: 0.07 };
const FONT = '"Schibsted Grotesk Variable", system-ui, sans-serif';
const LABEL = 1.72;

export type Album = { name: string; paper: number; photos: Photo[] };

const loader = new THREE.TextureLoader();
async function texture(name: string, color = false) {
  const map = await loader.loadAsync(`/shelf/${name}.jpg`);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;
  if (color) map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

/** Lays a texture on by size, so that threads and grain are equally large. */
function clothe(
  shape: THREE.BufferGeometry,
  size: number,
  /** Wood grows along the board. */
  along = false,
) {
  const geometry = shape.index ? shape.toNonIndexed() : shape;
  const at = geometry.getAttribute("position");
  const normal = geometry.getAttribute("normal");
  const uv = new Float32Array(at.count * 2);
  for (let index = 0; index < at.count; index++) {
    const [x, y, z] = [at.getX(index), at.getY(index), at.getZ(index)];
    const [nx, ny, nz] = [
      Math.abs(normal.getX(index)),
      Math.abs(normal.getY(index)),
      Math.abs(normal.getZ(index)),
    ];
    const pair =
      nx > ny && nx > nz ? [z, y] : ny > nz ? [x, z] : ([x, y] as const);
    const [u, v] = along ? [pair[1]!, pair[0]!] : [pair[0]!, pair[1]!];
    uv[index * 2] = u / size;
    uv[index * 2 + 1] = v / size;
  }
  geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  return geometry;
}

export const box = (
  width: number,
  height: number,
  deep: number,
  x = 0,
  y = 0,
  z = 0,
) =>
  clothe(
    new RoundedBoxGeometry(
      width,
      height,
      deep,
      3,
      Math.min(0.028, deep / 2.2, width / 2.2),
    ).translate(x, y, z),
    1.4,
  );

/** How high the pages lie, with four photos on every sheet. */
export const thickOf = (count: number) => Math.min(0.9, 0.05 + count * 0.005);
/** The back is as wide as the pages need it. */
export const widthOf = (count: number) => Math.max(0.5, thickOf(count) + 0.24);

/** What everything on the shelf is made of. */
export async function makeStuff() {
  const [wood, grain, shine, weave] = await Promise.all([
    texture("wood", true),
    texture("wood-bumps"),
    texture("wood-shine"),
    texture("cloth-bumps"),
  ]);
  const cloths = new Map<number, THREE.MeshStandardMaterial>();
  return {
    wood: new THREE.MeshStandardMaterial({
      map: wood,
      normalMap: grain,
      roughnessMap: shine,
      roughness: 0.95,
      envMapIntensity: 0.5,
    }),
    paper: new THREE.MeshStandardMaterial({
      color: "#efe8d8",
      roughness: 0.95,
    }),
    steel: new THREE.MeshStandardMaterial({
      color: "#d6d7da",
      metalness: 1,
      roughness: 0.24,
      envMapIntensity: 3.4,
    }),
    /** Pressed sheet steel, duller than the rings. */
    rail: new THREE.MeshStandardMaterial({
      color: "#b4b6ba",
      metalness: 0.9,
      roughness: 0.4,
      envMapIntensity: 1.5,
    }),
    hole: new THREE.MeshBasicMaterial({ color: "#15130f" }),
    cloth(paper: number) {
      const color = paperOf(paper);
      const known = cloths.get(paper);
      if (known) return known;
      const cloth = new THREE.MeshStandardMaterial({
        color,
        normalMap: weave,
        normalScale: new THREE.Vector2(3.2, 3.2),
        roughness: 0.82,
        envMapIntensity: 0.6,
      });
      cloths.set(paper, cloth);
      return cloth;
    },
  };
}
export type Stuff = Awaited<ReturnType<typeof makeStuff>>;

/** The name on the back, as large as it fits, and all of it. */
function labelOf({ name, photos }: Album, width: number) {
  const canvas = document.createElement("canvas");
  const scale = 300;
  const high = (canvas.height = Math.round(LABEL * scale));
  const wide = (canvas.width = Math.round((width - 0.12) * scale));
  const pen = canvas.getContext("2d")!;
  pen.fillStyle = "#f7f2e6";
  pen.fillRect(0, 0, wide, high);
  pen.strokeStyle = "rgb(60 45 20 / 30%)";
  pen.lineWidth = 2;
  pen.strokeRect(7, 7, wide - 14, high - 14);
  pen.translate(wide / 2, 0);
  pen.rotate(Math.PI / 2);
  pen.fillStyle = "#211f1b";
  const room = high - 56;
  const count = `${photos.length} ${photos.length === 1 ? "photo" : "photos"}`;
  const about = name === count ? spanOf(photos) : `${count}. ${spanOf(photos)}`;
  let size = 58;
  let lines: string[] = [];
  let small: string[] = [];
  for (; size > 16; size -= 2) {
    pen.font = `760 ${size}px ${FONT}`;
    lines = linesOf(pen, name, room);
    pen.font = `460 ${Math.max(19, size * 0.46)}px ${FONT}`;
    small = linesOf(pen, about, room);
    const tall =
      lines.length * size * 1.08 +
      small.length * Math.max(19, size * 0.46) * 1.25;
    if (tall <= wide - 34) break;
  }
  const under = Math.max(19, size * 0.46);
  let y =
    -(lines.length * size * 1.08 + small.length * under * 1.25) / 2 -
    size * 0.2;
  pen.font = `760 ${size}px ${FONT}`;
  for (const line of lines) pen.fillText(line, 28, (y += size * 1.08));
  pen.font = `460 ${under}px ${FONT}`;
  pen.fillStyle = "#4f493e";
  y += 3;
  for (const line of small) pen.fillText(line, 28, (y += under * 1.25));
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 16;
  return map;
}

/** Label and finger hole, on the back that faces the room. */
export function makeBack(album: Album, width: number, stuff: Stuff) {
  const back = new THREE.Group();
  const map = labelOf(album, width);
  const label = new THREE.Mesh(
    new THREE.BoxGeometry(width - 0.12, LABEL, 0.008),
    new THREE.MeshStandardMaterial({ map, roughness: 0.8 }),
  );
  label.position.set(0, 0.5, 0.002);
  const size = Math.min(0.135, width * 0.3);
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(size, 0.024, 12, 40),
    stuff.steel,
  );
  const hole = new THREE.Mesh(new THREE.CircleGeometry(size, 32), stuff.hole);
  ring.position.set(0, -0.98, 0.004);
  hole.position.set(0, -0.98, 0.003);
  ring.castShadow = label.receiveShadow = true;
  back.add(label, ring, hole);
  return {
    back,
    dispose() {
      map.dispose();
      label.material.dispose();
      for (const mesh of [label, ring, hole]) mesh.geometry.dispose();
    },
  };
}

const bodies = new Map<number, [THREE.BufferGeometry, THREE.BufferGeometry]>();
function bodyOf(width: number) {
  const known = bodies.get(width);
  if (known) return known;
  const { height, deep, board } = BINDER;
  const side = (width - board) / 2;
  const made: [THREE.BufferGeometry, THREE.BufferGeometry] = [
    mergeGeometries([
      box(width, height, board, 0, 0, -board / 2),
      box(board, height, deep, side, 0, -deep / 2),
      box(board, height, deep, -side, 0, -deep / 2),
    ]),
    new THREE.BoxGeometry(width - board * 2, height - 0.2, deep - 0.3),
  ];
  made[1].translate(0, 0, -deep / 2);
  bodies.set(width, made);
  return made;
}

/** A binder that stands on the shelf with its back to the room. */
export function makeBinder(album: Album, stuff: Stuff) {
  const width = widthOf(album.photos.length);
  const [cover, inside] = bodyOf(width);
  const group = new THREE.Group();
  const cloth = new THREE.Mesh(cover, stuff.cloth(album.paper));
  const pages = new THREE.Mesh(inside, stuff.paper);
  cloth.castShadow = cloth.receiveShadow = pages.receiveShadow = true;
  const { back, dispose } = makeBack(album, width, stuff);
  group.add(cloth, pages, back);
  return { album, group, width, dispose };
}
export type Binder = ReturnType<typeof makeBinder>;

export function makeBoard(width: number, stuff: Stuff) {
  const deep = BINDER.deep + 0.34;
  const board = new THREE.Mesh(
    clothe(
      new RoundedBoxGeometry(width, 0.26, deep, 3, 0.022).translate(
        0,
        -0.13,
        0.16 - deep / 2,
      ),
      7,
      true,
    ),
    stuff.wood,
  );
  board.castShadow = board.receiveShadow = true;
  return board;
}
