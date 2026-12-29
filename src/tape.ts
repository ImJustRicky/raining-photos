import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import type { Photo } from "../server/store.ts";
import { audio, deck, spots } from "./deck.ts";
import { labels } from "./label.ts";
import looks from "./machine/looks.json" with { type: "json" };
import { Reels } from "./machine/reels.ts";
import { size } from "./machine/size.ts";
import type { Look } from "./sheet.ts";

/*
 * The cassettes on the floor: the same models as in the player, in the light
 * of the room. On the floor one is only three things to draw, and as soon as
 * it is picked up it is the fine model with reels that turn.
 */

type Kind = "solid" | "clear" | "label";
/** All that never moves in one piece for each kind, and what turns. */
type Model = {
  still: Map<Kind, THREE.BufferGeometry>;
  /** The two reels as they are at the start of a tape. */
  rest: THREE.BufferGeometry;
  hub: THREE.BufferGeometry;
  pack: THREE.BufferGeometry;
};
const { cassette } = size;
const AXES = [-cassette.spacing / 2, cassette.spacing / 2] as const;
const models = new Map<boolean, Promise<Model>>();
let near: Model | null = null;

const kindOf = (look: string): Kind =>
  look === "clear" || look === "label" ? look : "solid";

/** Colour and shine go into the corners, so one material does for all. */
function painted(mesh: THREE.Mesh, place: THREE.Matrix4) {
  const name = (mesh.material as THREE.Material).name;
  const from = mesh.geometry.toNonIndexed();
  const it = new THREE.BufferGeometry();
  const count = from.getAttribute("position").count;
  const point = new THREE.Vector3();
  const turn = new THREE.Matrix3().getNormalMatrix(place);
  const copy = (key: string, wide: number, as = key) => {
    const old = from.getAttribute(key);
    const list = new Float32Array(count * wide);
    for (let i = 0; i < count; i++) {
      if (wide === 2) {
        list[i * 2] = old.getX(i);
        list[i * 2 + 1] = old.getY(i);
        continue;
      }
      point.fromBufferAttribute(old, i);
      if (key === "normal") point.applyMatrix3(turn).normalize();
      else point.applyMatrix4(place);
      point.toArray(list, i * 3);
    }
    it.setAttribute(as, new THREE.BufferAttribute(list, wide));
  };
  copy("position", 3);
  copy("normal", 3);
  copy(name === "label" ? "uv1" : "uv", 2, "uv");
  const look = (
    looks as unknown as Record<
      string,
      { color: string; rough: number; metal: number }
    >
  )[name]!;
  const color = new THREE.Color(name === "shell" ? "#111214" : look.color);
  const colors = new Float32Array(count * 3);
  const shine = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    color.toArray(colors, i * 3);
    shine[i * 2] = look.rough;
    shine[i * 2 + 1] = look.metal;
  }
  it.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  it.setAttribute("shine", new THREE.BufferAttribute(shine, 2));
  return it;
}

async function read(small: boolean): Promise<Model> {
  const { scene } = await new GLTFLoader().loadAsync(
    `/player/${small ? "tape-small" : "tape"}.glb`,
  );
  scene.updateMatrixWorld(true);
  const still = new Map<Kind, THREE.BufferGeometry[]>();
  const parts = {
    hub: [] as THREE.BufferGeometry[],
    pack: [] as THREE.BufferGeometry[],
  };
  const [left, pack] = ["left", "left_pack"].map((name) =>
    scene.getObjectByName(name)!,
  );
  const right = scene.getObjectByName("right")!;
  const within = (it: THREE.Object3D | null, up: THREE.Object3D): boolean =>
    !!it && (it === up || within(it.parent, up));
  scene.traverse((it) => {
    if (!(it instanceof THREE.Mesh) || within(it, right)) return;
    if (within(it, left!)) {
      const to = within(it, pack!) ? pack! : left!;
      const place = to.matrixWorld.clone().invert().multiply(it.matrixWorld);
      parts[to === pack ? "pack" : "hub"].push(painted(it, place));
      return;
    }
    const kind = kindOf((it.material as THREE.Material).name);
    if (!still.has(kind)) still.set(kind, []);
    still.get(kind)!.push(painted(it, it.matrixWorld));
  });
  const hub = mergeGeometries(parts.hub)!;
  const wound = mergeGeometries(parts.pack)!;
  const at = (it: THREE.BufferGeometry, side: 0 | 1, wide = 1) =>
    it.clone().scale(wide, wide, 1).translate(AXES[side], cassette.axis, 0);
  return {
    still: new Map(
      [...still].map(([kind, list]) => [kind, mergeGeometries(list)!]),
    ),
    rest: mergeGeometries([
      at(hub, 0),
      at(hub, 1),
      at(wound, 0, FULL),
      at(wound, 1, cassette.hub + 0.2),
    ])!,
    hub,
    pack: wound,
  };
}
const FULL = 21;

/** The model for the floor. The fine one comes when a tape is picked up. */
export async function loadTapes() {
  models.set(true, models.get(true) ?? read(true));
  near = await models.get(true)!;
}

const grain = () => {
  const it = new THREE.TextureLoader().load("/player/grain.webp");
  it.wrapS = it.wrapT = THREE.RepeatWrapping;
  it.anisotropy = 4;
  return it;
};
let shared: Record<Kind, THREE.MeshPhysicalMaterial> | null = null;
function materials() {
  if (shared) return shared;
  const solid = new THREE.MeshPhysicalMaterial({
    vertexColors: true,
    // The room is so bright that black would look grey.
    specularIntensity: 0.35,
    normalMap: grain(),
    normalScale: new THREE.Vector2(0.3, 0.3),
  });
  solid.normalMap!.repeat.setScalar(2.6);
  solid.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nattribute vec2 shine;\nvarying vec2 vShine;",
      )
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvShine = shine;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vShine;")
      .replace(
        "#include <roughnessmap_fragment>",
        "float roughnessFactor = vShine.x;",
      )
      .replace(
        "#include <metalnessmap_fragment>",
        "float metalnessFactor = vShine.y;",
      )
      .replace(
        "#include <normal_fragment_maps>",
        THREE.ShaderChunk.normal_fragment_maps.replace(
          "mapN.xy *= normalScale;",
          "mapN.z = 1.; mapN.xy *= normalScale;",
        ),
      );
  };
  const clear = new THREE.MeshPhysicalMaterial({
    color: "#f4f7f7",
    roughness: 0.05,
    transparent: true,
    opacity: 0.12,
    depthWrite: false,
  });
  const label = new THREE.MeshPhysicalMaterial({
    roughness: 0.74,
    color: "#ededed",
  });
  shared = { solid, clear, label };
  return shared;
}

/** Hears of the light of the room, which plastic mirrors more than paper. */
export function lightTapes(room: THREE.Texture) {
  const { solid, clear } = materials();
  for (const it of [solid, clear]) {
    it.envMap = room;
    it.envMapIntensity = it === clear ? 0.5 : 0.42;
  }
}

export function makeTapeSheet(photo: Photo, small: number): Look {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(
      cassette.width / 100,
      cassette.depth / 100,
      cassette.height / 100,
    ),
    // Only to be touched. What is seen is inside.
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  const inner = new THREE.Group();
  inner.scale.setScalar(0.01);
  inner.rotation.x = -Math.PI / 2;
  mesh.add(inner);
  const paper = materials().label.clone();
  const own = new Set<THREE.Material>([paper]);
  let print: THREE.CanvasTexture | null = null;
  function write(wide: number) {
    print?.dispose();
    print = new THREE.CanvasTexture(labels(photo, wide));
    print.colorSpace = THREE.SRGBColorSpace;
    print.anisotropy = 8;
    paper.map = print;
    paper.needsUpdate = true;
  }
  write(small);

  let turning: { hub: THREE.Mesh; pack: THREE.Mesh }[] = [];
  let model: Model | null = null;
  let live = false;
  const add = (geometry: THREE.BufferGeometry, kind: Kind, casts = false) => {
    const it = new THREE.Mesh(
      geometry,
      kind === "label" ? paper : materials()[kind],
    );
    it.castShadow = casts;
    it.receiveShadow = kind !== "clear";
    inner.add(it);
    return it;
  };
  function build(from: Model, moves: boolean) {
    if (model === from && live === moves) return;
    model = from;
    live = moves;
    inner.clear();
    turning = [];
    for (const [kind, geometry] of from.still)
      add(geometry, kind, kind === "solid");
    if (!moves) {
      add(from.rest, "solid");
      return;
    }
    turning = AXES.map((x) => {
      const [hub, pack] = [add(from.hub, "solid"), add(from.pack, "solid")];
      hub.position.set(x, cassette.axis, 0);
      pack.position.copy(hub.position);
      return { hub, pack };
    });
  }
  const place = () =>
    photo.id === deck.current?.id
      ? audio.currentTime
      : (spots.get(photo.id) ?? 0);
  const seconds = photo.tape?.duration || 60;
  const reels = new Reels(seconds);
  function spin() {
    if (!live) return;
    reels.wind(place());
    const wide = [reels.radius(reels.left), reels.radius(reels.right)];
    const at = [reels.supply.at, reels.take.at];
    turning.forEach(({ hub, pack }, i) => {
      pack.scale.set(wide[i]!, wide[i]!, 1);
      hub.rotation.z = pack.rotation.z = at[i]!;
    });
  }
  function rest() {
    build(near!, place() > 2);
    spin();
  }
  rest();

  let held = false;
  return {
    mesh: mesh as unknown as Look["mesh"],
    spin,
    bend: new THREE.Vector3(),
    set clear(_: number) {},
    set opacity(value: number) {
      inner.visible = value > 0;
      if (value >= 1 && own.size === 1) return;
      // The others keep theirs, so this one gets its own.
      inner.traverse((it) => {
        if (!(it instanceof THREE.Mesh)) return;
        const material = it.material as THREE.MeshPhysicalMaterial;
        if (!own.has(material)) {
          it.material = material.clone();
          it.material.onBeforeCompile = material.onBeforeCompile;
          own.add(it.material);
        }
        const full = it.geometry === model?.still.get("clear") ? 0.12 : 1;
        it.material.transparent = true;
        it.material.opacity = value * full;
      });
    },
    set above(yes: boolean) {
      if (held === yes) return;
      held = yes;
      if (!yes) {
        write(small);
        rest();
        return;
      }
      write(1600);
      build(near!, true);
      spin();
      models.set(false, models.get(false) ?? read(false));
      void models.get(false)!.then((fine) => {
        if (!held) return;
        build(fine, true);
        spin();
        dispatchEvent(new Event("floor"));
      });
    },
    show() {},
    dispose() {
      print?.dispose();
      mesh.geometry.dispose();
      for (const it of own) it.dispose();
    },
  };
}
