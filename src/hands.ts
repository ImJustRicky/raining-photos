import { deck, play, audio } from "./deck.ts";
import * as THREE from "three";
import { FLAT, turnOf, type Fall, type Sheet } from "./fall.ts";
import { print } from "./print.ts";
import type { Room } from "./room.ts";

const TURN_UP = new THREE.Quaternion().setFromAxisAngle(
  new THREE.Vector3(1, 0, 0),
  Math.PI / 2,
);

/** Room for the bar below a photo that is held close, in pixels. */
const BAR = 72;

/** Picking up, looking closely, and throwing around. */
export function makeHands(
  canvas: HTMLCanvasElement,
  room: Room,
  fall: Fall,
  pictureOf: (id: string) => Promise<ImageBitmap | null>,
  wake: () => void,
  changed: () => void,
  /** Something else has the screen. */
  elsewhere: () => boolean,
) {
  const { camera } = room;
  const ray = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const said = document.querySelector("#said")!;
  let held: Sheet | null = null;
  let close = 0;
  let grip: {
    sheet: Sheet;
    /** Where on the sheet it was taken. */
    hold: THREE.Vector3;
    from: THREE.Vector2;
    drags: boolean;
  } | null = null;

  function point(event: PointerEvent) {
    pointer.set(
      (event.clientX / innerWidth) * 2 - 1,
      1 - (event.clientY / innerHeight) * 2,
    );
  }

  function under() {
    ray.setFromCamera(pointer, camera);
    const [hit] = ray.intersectObjects(
      fall.sheets
        .filter(({ look }) => look.mesh.visible)
        .map(({ look }) => look.mesh),
      false,
    );
    const sheet = hit?.object.userData["sheet"] as Sheet | undefined;
    return hit && sheet && !sheet.leaving ? { sheet, at: hit.point } : null;
  }

  function putDown() {
    if (!held) return;
    const { look } = held;
    const { position, quaternion } = look.mesh;
    look.above = false;
    look.clear = held.goal && !held.turning ? FLAT : 0;
    look.show(null);
    if (held.goal) {
      held = null;
      changed();
      wake();
      return;
    }
    fall.release(held, position, quaternion);
    held = null;
    changed();
    wake();
  }

  async function pickUp(sheet: Sheet) {
    if (held === sheet) return;
    putDown();
    held = sheet;
    close = 0;
    const at = sheet.body.translation();
    sheet.spot.set(at.x, 0, at.z);
    sheet.body.setEnabled(false);
    fall.wakeAround(sheet);
    sheet.look.above = true;
    const { agent, job, message } = sheet.photo;
    changed();
    said.textContent = [agent, job, message].filter(Boolean).join(". ");
    wake();
    if (sheet.photo.tape) {
      play(sheet.photo, [sheet.photo]);
      return;
    }
    const picture = sheet.photo.file ? await pictureOf(sheet.photo.id) : null;
    const sharp = Math.min(
      3200,
      Math.max(innerWidth, innerHeight) * Math.min(devicePixelRatio, 2),
    );
    const canvas = print(sheet.photo, picture, sheet.layout, sharp);
    picture?.close();
    if (held !== sheet) return;
    sheet.look.show(canvas);
    wake();
  }

  function step(by: 1 | -1) {
    const staying = fall.sheets
      .filter(({ leaving, look }) => !leaving && look.mesh.visible)
      .sort((a, b) => a.photo.at - b.photo.at);
    const now = held ? staying.indexOf(held) : -1;
    const next = now < 0 ? staying.at(-1) : staying[now + by];
    if (next) void pickUp(next);
  }

  const goal = new THREE.Vector3();
  const facing = new THREE.Quaternion();
  const lean = new THREE.Quaternion();
  const push = new THREE.Vector3();

  /** Brings the held sheet to the eye. Says whether it still moves. */
  function run(seconds: number) {
    if (grip?.drags) {
      const { sheet, hold } = grip;
      const { body } = sheet;
      const to = room.at(pointer.x, pointer.y, 0.7);
      if (to && sheet.goal && !sheet.turning) {
        const { position } = sheet.look.mesh;
        position.lerp(
          to.sub(hold.clone().setY(0)),
          1 - Math.exp(-18 * seconds),
        );
        sheet.goal.wait = 0.05;
      } else if (to) {
        const at = hold
          .clone()
          .applyQuaternion(turnOf(body))
          .add(body.translation() as THREE.Vector3);
        push
          .copy(to)
          .sub(at)
          .multiplyScalar(60)
          .addScaledVector(body.linvel() as THREE.Vector3, -11)
          .setY(push.y + 9.8)
          .clampLength(0, 90)
          .multiplyScalar(seconds);
        fall.wakeUp(sheet);
        body.applyImpulseAtPoint(push, at, true);
        body.setAngvel(
          new THREE.Vector3()
            .copy(body.angvel() as THREE.Vector3)
            .multiplyScalar(Math.exp(-5 * seconds)),
          true,
        );
      }
      return true;
    }
    if (!held) return false;
    const { layout, look } = held;
    const whole = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const bar = (held.photo.tape ? 130 : BAR) / innerHeight;
    const high = whole * (0.97 - bar);
    const away = Math.max(
      layout.height / high,
      layout.width / (whole * 0.94 * camera.aspect),
    );
    goal
      .set(0, (away * whole * bar) / 2, -away - (held.photo.tape ? 0.08 : 0))
      .applyMatrix4(camera.matrixWorld);
    lean.setFromEuler(new THREE.Euler(-pointer.y * 0.05, pointer.x * 0.07, 0));
    facing.copy(camera.quaternion).multiply(lean).multiply(TURN_UP);
    const { position, quaternion } = look.mesh;
    const near = 1 - Math.exp(-9 * seconds);
    position.lerp(goal, near);
    quaternion.slerp(facing, near);
    look.bend.multiplyScalar(1 - near);
    if (held.photo.tape) {
      look.spin();
      const title = deck.error || held.photo.tape.title;
      if (said.textContent !== title) said.textContent = title;
    }
    close += (1 - close) * near;
    look.clear = close * 0.9;
    return (
      (!!held.photo.tape && !audio.paused) ||
      position.distanceTo(goal) > 0.001 ||
      quaternion.angleTo(facing) > 0.003
    );
  }

  canvas.addEventListener("pointerdown", (event) => {
    if (elsewhere()) return;
    point(event);
    if (held) {
      putDown();
      return;
    }
    const hit = under();
    if (!hit) return;
    canvas.setPointerCapture(event.pointerId);
    grip = {
      sheet: hit.sheet,
      hold: hit.sheet.look.mesh.worldToLocal(hit.at),
      from: new THREE.Vector2(event.clientX, event.clientY),
      drags: false,
    };
  });
  canvas.addEventListener("pointermove", (event) => {
    if (elsewhere()) return;
    point(event);
    if (grip && !grip.drags)
      grip.drags =
        grip.from.distanceTo(push2(event.clientX, event.clientY)) > 6;
    if (!grip) canvas.style.cursor = held ? "zoom-out" : under() ? "grab" : "";
    else canvas.style.cursor = "grabbing";
    if (held || grip) wake();
  });
  const let_go = (e: PointerEvent) => {
    if (
      grip?.drags &&
      grip.sheet.photo.tape &&
      document
        .elementFromPoint(e.clientX, e.clientY)
        ?.closest('[data-do="player"]')
    ) {
      dispatchEvent(new CustomEvent("insert", { detail: grip.sheet.photo }));
    }
    if (elsewhere()) return;
    if (grip && !grip.drags) void pickUp(grip.sheet);
    grip = null;
    canvas.style.cursor = "";
    wake();
  };
  canvas.addEventListener("pointerup", let_go);
  canvas.addEventListener("pointercancel", () => {
    grip = null;
    wake();
  });
  addEventListener("keydown", (event) => {
    if (elsewhere()) return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if ((event.target as Element).closest?.("#agents") && !held) return;
    if (held?.photo.tape && event.key === " ") {
      if (audio.paused) {
        play(held.photo);
        wake();
      } else audio.pause();
    } else if (event.key === "ArrowLeft") step(-1);
    else if (
      event.key === "ArrowRight" ||
      ((event.key === " " || event.key === "Enter") &&
        !(event.target as Element).closest("button"))
    )
      step(1);
    else if (event.key === "Escape" && held) putDown();
    else return;
    event.preventDefault();
  });

  return { run, putDown, pickUp, step, held: () => held };
}

const spare = new THREE.Vector2();
const push2 = (x: number, y: number) => spare.set(x, y);
