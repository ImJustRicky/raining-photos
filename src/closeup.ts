import { Spherical, Vector3 } from "three";
import type { Photo } from "../server/store.ts";
import { labels } from "./label.ts";
import { Reels } from "./machine/reels.ts";
import { makeLooks, makeTape } from "./machine/scene.ts";
import { size } from "./machine/size.ts";
import { common } from "./machine/skins.ts";
import { makeStage } from "./machine/stage.ts";
import { quality } from "./quality.ts";

const LENS = 17;

/** One cassette on the white table, in the same light as the player. */
export function closeUp(host: HTMLElement, spot: () => number) {
  const canvas = document.createElement("canvas");
  canvas.className = "tape";
  host.append(canvas);
  const stage = makeStage(canvas, quality());
  const { camera, reach } = stage;
  camera.fov = LENS;
  reach.middle.set(0, 5, 0);
  reach.size = 90;
  common.shade.value.set(0, 0, size.cassette.width / 2, 32);
  common.shadeTurn.value.set(1, 0);
  const home = new Spherical(420, 0.56, -0.12);
  const eye = home.clone();
  let model: Awaited<ReturnType<typeof makeTape>> | null = null;
  let reels: Reels | null = null;
  let over = false;
  let frame = 0;
  let was = NaN;
  let looks = true;

  function put(photo: Photo) {
    reels = new Reels(photo.tape?.duration || 60);
    model!.label(labels(photo, quality() === "light" ? 1024 : 1800));
    was = NaN;
    stage.again();
    wake();
  }
  let next: Photo | null = null;
  void makeTape(makeLooks(), stage).then((it) => {
    if (over) return it.dispose();
    model = it;
    it.group.rotation.x = -Math.PI / 2;
    it.group.position.y = size.cassette.depth / 2;
    for (const reel of it.reels) stage.moves(reel);
    stage.scene.add(it.group);
    if (next) put(next);
    canvas.classList.add("ready");
  });

  function wake() {
    if (!frame && !over && model) frame = requestAnimationFrame(tick);
  }
  function tick() {
    frame = 0;
    if (!model || !reels || over) return;
    const now = spot();
    const runs = now !== was;
    if (runs) {
      reels.wind(now);
      model.wind(
        reels.radius(reels.left),
        reels.radius(reels.right),
        reels.supply.at,
        reels.take.at,
      );
      was = now;
    }
    if (looks) {
      const high = 2 * Math.tan((LENS * Math.PI) / 360);
      eye.radius = Math.max(84 / high, 128 / (high * camera.aspect)) + 20;
      camera.position.setFromSpherical(eye);
      camera.lookAt(new Vector3(0, 4, 2));
      camera.updateMatrixWorld();
    }
    stage.draw(looks ? "view" : runs ? "works" : "nothing");
    looks = false;
    if (runs || !stage.done) wake();
  }
  const watch = new ResizeObserver(() => {
    stage.resize(host.clientWidth, host.clientHeight);
    looks = true;
    wake();
  });
  watch.observe(host);

  // It can be looked at from all around.
  canvas.onpointerdown = (e) => canvas.setPointerCapture(e.pointerId);
  canvas.onpointermove = (e) => {
    if (!canvas.hasPointerCapture(e.pointerId)) return;
    eye.theta -= e.movementX * 0.008;
    eye.phi = Math.min(1.35, Math.max(0.05, eye.phi - e.movementY * 0.007));
    looks = true;
    wake();
  };
  return {
    show(photo: Photo) {
      next = photo;
      if (model) put(photo);
    },
    wake,
    dispose() {
      over = true;
      cancelAnimationFrame(frame);
      watch.disconnect();
      model?.dispose();
      stage.dispose();
      canvas.remove();
    },
  };
}
