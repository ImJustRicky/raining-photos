import {
  BoxGeometry,
  CylinderGeometry,
  CanvasTexture,
  Group,
  Mesh,
  Object3D,
  SRGBColorSpace,
} from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { COVER, KEYS, lift } from "./machine.ts";
import { AXLES, size, SPINDLES, WIND } from "./size.ts";
import { common, skin, type Skin, tile } from "./skins.ts";
import type { Stage } from "./stage.ts";
import type { World } from "./world.ts";

/*
 * The player as one sees it. Nothing is decided in here: every part is put
 * where the simulation says it is.
 */

const { gears: g } = size;
/** So far beside the player the cover of its back lies. */
const ASIDE = -(size.body.width + 16);
const TURNS = ["nylon", "acetal"];
const PRINTED = ["alu", "frame", "cellWrap", "board", "paper"];
/** Whatever only shows with the back off or the lid open. */
const INSIDE = [
  ..."flywheel rotor idler clutch transfer arm wind counterPulley".split(" "),
  ...(
    "zinc brass belt board felt canBlue cellWrap chip cloth discGreen grease " +
    "ceramic bandDark bandRed paper nylon wireBlue wireRed wireBlack wireWhite"
  )
    .split(" ")
    .map((look) => `player-${look}`),
];

/** A place on the belt that runs round the motor's pulley and the flywheel. */
function beltAt(far: number) {
  const { motor, capstan, flywheel, belt } = size;
  const [r, s] = [
    flywheel.groove + belt.thick / 2,
    motor.pulley + belt.thick / 2,
  ];
  const [dx, dy] = [motor.x - capstan.x, motor.y - capstan.y];
  const apart = Math.hypot(dx, dy);
  const way = Math.atan2(dy, dx);
  const lean = Math.acos((r - s) / apart);
  const free = Math.sqrt(apart * apart - (r - s) ** 2);
  // Round the flywheel, along to the motor, round that, and back.
  const [a, b] = [r * (2 * Math.PI - 2 * lean), s * 2 * lean];
  const all = a + b + 2 * free;
  let at = ((far % all) + all) % all;
  const round = (x: number, y: number, k: number, angle: number) => ({
    x: x + k * Math.cos(angle),
    y: y + k * Math.sin(angle),
    turn: angle + Math.PI / 2,
  });
  const along = (from: Spot, to: Spot, k: number) => ({
    x: from.x + (to.x - from.x) * k,
    y: from.y + (to.y - from.y) * k,
    turn: from.turn,
  });
  const big = (angle: number) => round(capstan.x, capstan.y, r, angle);
  const small = (angle: number) => round(motor.x, motor.y, s, angle);
  if (at < a) return big(way + lean + at / r);
  at -= a;
  if (at < free) return along(big(way - lean), small(way - lean), at / free);
  at -= free;
  if (at < b) return small(way - lean + at / s);
  return along(small(way + lean), big(way + lean), (at - b) / free);
}
type Spot = { x: number; y: number; turn: number };

export async function loadModel(name: string) {
  const { scene } = await new GLTFLoader().loadAsync(`/player/${name}.glb`);
  return scene;
}

/** The digits of the counter, printed on a strip that goes round a wheel. */
function digits() {
  const canvas = document.createElement("canvas");
  canvas.width = 1280;
  canvas.height = 128;
  const pen = canvas.getContext("2d")!;
  pen.fillStyle = "#17181a";
  pen.fillRect(0, 0, 1280, 128);
  pen.fillStyle = "#eceae2";
  pen.font = '640 92px "Schibsted Grotesk Variable", sans-serif';
  pen.textAlign = "center";
  pen.textBaseline = "middle";
  for (let i = 0; i < 10; i++) {
    pen.save();
    pen.translate(i * 128 + 64, 66);
    pen.rotate(-Math.PI / 2);
    pen.scale(0.86, 1);
    pen.fillText(String(i), 0, 0);
    pen.restore();
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

export async function makeBody(world: World, stage: Stage) {
  const model = await loadModel("player");
  const root = new Group();
  root.add(model);
  root.matrixAutoUpdate = true;
  // One sheet of print for the whole player, and one of its deep corners.
  const print = tile("prints");
  print.colorSpace = SRGBColorSpace;
  const baked = tile("shade");
  const own = new Map<string, Skin>();
  const look = (name: string) => {
    if (!own.has(name))
      own.set(
        name,
        // What turns can't carry the shade of one moment.
        skin(name, {
          ...(!TURNS.includes(name) && { baked }),
          ...(PRINTED.includes(name) && { print }),
        }),
      );
    return own.get(name)!;
  };
  const find = (name: string) => {
    const it = model.getObjectByName(name);
    if (!it) throw new Error(`The model has no ${name}`);
    return it;
  };
  const meshes: Mesh[] = [];
  model.traverse((it) => {
    if (it instanceof Mesh) meshes.push(it);
  });
  for (const mesh of meshes) {
    const name = (mesh.material as { name: string }).name;
    mesh.material = look(name);
    if (name !== "clear") stage.cast(mesh);
    else mesh.renderOrder = 5;
  }
  const node = Object.fromEntries(
    [
      "lid",
      "cover",
      "flywheel",
      "rotor",
      "idler",
      "clutch",
      "take",
      "supply",
      "transfer",
      "arm",
      "wind",
      "plate",
      "pinch",
      "bar",
      "catch",
      "volume",
      "reset",
      "counterPulley",
    ].map((name) => [name, find(name)]),
  ) as Record<string, Object3D>;
  const keys = KEYS.map((name) => find(`key_${name}`));
  const drums = [0, 1, 2].map((i) => find(`drum_${i}`));
  const screws = size.screws.at.map((_, i) => find(`screw_${i}`));
  const home = new Map<Object3D, { x: number; y: number; z: number }>();
  for (const it of [...Object.values(node), ...keys, ...screws])
    home.set(it, it.position.clone());

  // The printed strip on each wheel of the counter.
  const numbers = digits();
  const { drum, digit } = size.counter;
  for (const it of drums) {
    const band = new CylinderGeometry(
      drum + 0.02,
      drum + 0.02,
      digit,
      60,
      1,
      true,
    ).rotateZ(-Math.PI / 2);
    band.setAttribute("uv1", band.getAttribute("uv"));
    const mesh = new Mesh(band, skin("drum", { print: numbers }));
    stage.cast(mesh);
    it.add(mesh);
  }
  stage.scene.add(root);

  // A mark on the belt, as its maker prints one, to see it run.
  const mark = new Mesh(new BoxGeometry(2.6, 0.94, 0.93), look("white"));
  mark.geometry.setAttribute("uv1", mark.geometry.getAttribute("uv"));
  stage.cast(mark);
  root.add(mark);

  const inside = INSIDE.map((name) => model.getObjectByName(name)).filter(
    (it) => !!it,
  );
  const lamp = look("lampOff");
  /** The turn that puts the teeth of one gear into the gaps of the next. */
  const mesh = (
    from: { x: number; y: number },
    to: { x: number; y: number },
    turn: number,
    teethA: number,
    teethB: number,
  ) => {
    const way = Math.atan2(to.y - from.y, to.x - from.x);
    return way + Math.PI + ((way - turn) * teethA) / teethB + Math.PI / teethB;
  };
  const teeth = (r: number) => Math.round((2 * r) / g.module);

  function update() {
    const { machine: m } = world;
    root.position.copy(world.at);
    root.quaternion.copy(world.turn);
    root.updateMatrixWorld();
    // The floor's own shade, for what is mirrored of it.
    common.shade.value.set(world.at.x, world.at.z, size.body.width / 2, 44);
    common.shadeTurn.value.set(Math.cos(world.yaw.at), Math.sin(world.yaw.at));
    const { drive, spindles } = m;
    // A machine that is shut isn't drawn from inside.
    const open =
      m.lid.at > 0.012 || m.cover.at > 0.05 || m.screws.some((it) => it.at > 1);
    for (const it of inside) it.visible = open;
    mark.visible = open;
    const fly = drive.wheel.at;
    node["flywheel"]!.rotation.z = fly;
    node["rotor"]!.rotation.z = drive.motor.at;
    const idler = mesh(
      AXLES.flywheel,
      AXLES.idler,
      fly,
      teeth(g.pinion),
      teeth(g.idlerBig),
    );
    node["idler"]!.rotation.z = idler;
    node["clutch"]!.rotation.z = mesh(
      AXLES.idler,
      SPINDLES.take,
      idler,
      teeth(g.idlerSmall),
      teeth(g.take),
    );
    node["take"]!.rotation.z = spindles.take.at;
    node["supply"]!.rotation.z = spindles.supply.at;
    node["transfer"]!.rotation.z = mesh(
      SPINDLES.supply,
      AXLES.transfer,
      spindles.supply.at,
      teeth(g.reel),
      teeth(g.transfer),
    );
    const arm = m.swing();
    node["arm"]!.rotation.z = arm;
    // Rolling round the pinion turns the gear as well.
    node["wind"]!.rotation.z =
      Math.PI + Math.PI / teeth(g.wind) + (arm - fly) * WIND;
    node["counterPulley"]!.rotation.z =
      (spindles.take.at * size.counter.spindle) / size.counter.pulley.r;
    const spot = beltAt(drive.belt);
    mark.position.set(spot.x, spot.y, size.belt.z);
    mark.rotation.z = spot.turn;
    KEYS.forEach((name, i) => (keys[i]!.position.y = m.keys[name].at));
    node["bar"]!.position.x = home.get(node["bar"]!)!.x + m.bar.at;
    node["plate"]!.position.y = m.plate.at;
    const { plate, pinch } = size;
    // The roller stays behind when it meets the capstan. Its spring gives.
    const over = Math.max(0, m.plate.at - (plate.travel - pinch.press));
    node["pinch"]!.position.y = home.get(node["pinch"]!)!.y - over;
    const pinched = over > 0.05 ? (m.reels?.past ?? 0) : pinchAt;
    pinchAt = pinched;
    node["pinch"]!.rotation.z = -pinched / pinch.r;
    node["catch"]!.position.y = home.get(node["catch"]!)!.y + m.catch.at;
    node["lid"]!.rotation.x = m.lid.at;
    node["volume"]!.rotation.z = m.volume.at - 2.2;
    node["reset"]!.position.z = home.get(node["reset"]!)!.z - m.reset.at;
    drums.forEach(
      (it, i) => (it.rotation.x = (m.drums[i]! - 0.05) * 2 * Math.PI),
    );
    const part = m.cover.at / COVER;
    const off = Math.max(0, (part - 0.06) / 0.94);
    // Seen from behind, left and right are the other way round.
    node["cover"]!.position.set(
      ASIDE * off * off * (3 - 2 * off),
      0,
      -lift(m.cover.at),
    );
    screws.forEach((it, i) => {
      const { at } = m.screws[i]!;
      const t = m.aside[i]!.at;
      const first = home.get(it)!;
      const out = (at / (2 * Math.PI)) * size.screws.pitch;
      const k = t * t * (3 - 2 * t);
      const lies = [76 + (i % 2) * 9 + i * 1.5, 20 - i * 15] as const;
      it.position.set(
        first.x + (lies[0] - first.x) * k,
        first.y + (lies[1] - first.y) * k,
        -out - 26 * Math.sin(Math.PI * k) + (size.body.depth - 2 + out) * k * k,
      );
      it.rotation.set(0, k * (Math.PI / 2 + 0.16), at + k * i * 1.9, "ZYX");
    });
    // A small bulb: far less light when the battery gives in.
    const volts = m.running ? drive.volts : 0;
    lamp.uniforms["glow"]!.value = volts
      ? 9 * Math.max(0, (volts - 1.75) / 1.25) ** 3.2
      : 0;
  }
  let pinchAt = 0;
  update();
  return {
    root,
    node,
    keys,
    drums,
    screws,
    mark,
    lamp: { mesh: find("player-lampOff"), skin: lamp },
    update,
    look,
    meshes,
  };
}
export type Body = Awaited<ReturnType<typeof makeBody>>;
