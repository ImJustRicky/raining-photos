import { Spherical, Vector3 } from "three";
import type { Photo } from "../server/store.ts";
import { audio, deck, load, play, spots, time, url } from "./deck.ts";
import { labels } from "./label.ts";
import * as hand from "./machine/hand.ts";
import type { Key } from "./machine/machine.ts";
import { Reels } from "./machine/reels.ts";
import { makeScene } from "./machine/scene.ts";
import { makeSound } from "./machine/sound.ts";
import { N } from "./machine/slide.ts";
import { makeStage } from "./machine/stage.ts";
import { makeTouch } from "./machine/touch.ts";
import { World } from "./machine/world.ts";
import { allowed, FASTEST, measureFrame, quality, settle } from "./quality.ts";

/*
 * The table with the player on it. Buttons, keys and fingers all do the same
 * thing: they push at the machine. What it then does, it does by itself.
 */

/** Where the eye is, and what it looks at, in millimetres. */
const VIEWS = {
  wide: { at: [88, 470, 520], to: [100, 6, 20], shows: [420, 215] },
  narrow: { at: [18, 540, 500], to: [9, 0, 66], shows: [158, 250] },
} as const;
const LENS = 21;

const wish = new Vector3();
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** How long a recording runs, where its file doesn't say so. */
async function lengthOf(photo: Photo) {
  const known = photo.tape?.duration;
  if (known) return known;
  const it = new Audio(url(photo));
  it.preload = "metadata";
  await Promise.race([
    new Promise((done) => (it.onloadedmetadata = it.onerror = done)),
    pause(4000),
  ]);
  return Number.isFinite(it.duration) && it.duration ? it.duration : 60;
}

export function device(dialog: HTMLElement, tapes: Photo[], back: () => void) {
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  dialog.insertAdjacentHTML(
    "afterbegin",
    `<div id="device">
      <canvas role="img" aria-label="A pocket cassette player on a white table, with headphones"></canvas>
      <div class="readout"><strong></strong><span></span></div>
      <div class="hidden" role="status"></div>
      <div class="works"></div>
      <div class="switches"></div>
    </div>`,
  );
  const host = dialog.querySelector<HTMLElement>("#device")!;
  const canvas = host.querySelector("canvas")!;
  const [title, clock] = [
    host.querySelector("strong")!,
    host.querySelector("span")!,
  ];
  const said = host.querySelector("[role=status]")!;
  const small = () => host.clientWidth / host.clientHeight < 0.95;
  const narrow = small();
  const world = new World(narrow);
  const { machine: m } = world;
  const sound = makeSound(world);

  let over = false;
  let photo: Photo | null = null;
  let stage: ReturnType<typeof makeStage> | null = null;
  let scene: Awaited<ReturnType<typeof makeScene>> | null = null;
  let touch: ReturnType<typeof makeTouch> | null = null;
  let frame = 0;
  let last = 0;

  // The eye goes round the table on a ball.
  const view = VIEWS[narrow ? "narrow" : "wide"];
  const to = new Vector3(...view.to);
  /** What it looks at beside that, and what it is about to. */
  const aside = new Vector3();
  const focus = new Vector3();
  const home = new Spherical().setFromVector3(new Vector3(...view.at).sub(to));
  const [eye, goal] = [home.clone(), home.clone()];
  let near = 1;
  let looks = true;
  function look(seconds: number) {
    if (!stage) return false;
    goal.phi = Math.min(1.42, Math.max(0.12, goal.phi));
    const { camera } = stage;
    // Far enough away that all of it fits, whatever the window's shape.
    const high = 2 * Math.tan((LENS * Math.PI) / 360);
    const [wide, tall] = view.shows;
    goal.radius =
      near * Math.max(tall / high, wide / (high * camera.aspect)) + 40;
    const part = calm ? 1 : 1 - Math.exp(-14 * seconds);
    // With the back off it looks at the works.
    const works = m.cover.at > 1 && !narrow ? -72 * Math.min(1, near) : 0;
    wish.copy(focus).setX(focus.x + works);
    const slow = calm ? 1 : 1 - Math.exp(-9 * seconds);
    const off =
      wish.distanceTo(aside) / 100 +
      Math.abs(goal.theta - eye.theta) +
      Math.abs(goal.phi - eye.phi) +
      Math.abs(goal.radius - eye.radius) / 500;
    if (off < 2e-4 && !looks) return false;
    const all = looks || off < 2e-3 ? 1 : part;
    looks = false;
    eye.theta += (goal.theta - eye.theta) * all;
    eye.phi += (goal.phi - eye.phi) * all;
    eye.radius += (goal.radius - eye.radius) * all;
    aside.lerp(wish, all === 1 ? 1 : slow);
    camera.position.setFromSpherical(eye).add(to).add(aside);
    camera.lookAt(aside.clone().add(to));
    camera.updateMatrixWorld();
    return true;
  }

  function wake() {
    sound.wake();
    if (frame || over || !stage) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }
  function goOn(seconds: number) {
    for (let left = seconds; left > 0; left -= 0.1)
      world.run(Math.min(0.1, left));
    // Who wants no movement gets what comes out of it.
    if (calm)
      for (let i = 0; i < 80 && world.busy && !touch?.busy; i++) world.run(0.2);
  }
  function tick(now: number) {
    frame = 0;
    if (!stage || !scene || over) return;
    const passed = Math.min(1, (now - last) / 1000);
    last = now;
    touch?.follow();
    goOn(passed);
    sound.listen();
    const what = scene.update();
    const walks = look(passed);
    const moves = what === "all" ? what : walks ? "view" : what;
    if (moves !== "nothing" || !stage.done) stage.draw(moves);
    if (measureFrame(passed * 1000)) stage.choose(quality());
    tell();
    if (moves !== "nothing" || !stage.done || world.moves || touch?.busy)
      frame = requestAnimationFrame(tick);
  }
  // Behind another window nothing is drawn, but the tape runs on.
  const behind = setInterval(() => {
    if (!document.hidden || !stage || !m.running) return;
    const now = performance.now();
    goOn(Math.min(5, (now - last) / 1000));
    last = now;
    sound.listen();
  }, 250);
  const shows = () => {
    if (document.hidden) {
      cancelAnimationFrame(frame);
      frame = 0;
    } else wake();
  };

  /** Where the head is on side A, whichever side is up. */
  const spot = () => {
    const { reels } = world.tape ?? {};
    if (!reels) return 0;
    const at = Math.min(reels.seconds, Math.max(0, reels.time));
    return m.facing.over ? reels.seconds - at : at;
  };
  let line = "";
  let state = "";
  function tell() {
    const { reels } = world.tape ?? {};
    const at = reels ? Math.max(0, Math.min(reels.seconds, reels.time)) : 0;
    const next = reels
      ? `${m.facing.over ? "Side B, blank · " : ""}${time(at)} / ${time(reels.seconds)}`
      : "";
    if (next !== line) clock.textContent = line = next;
    const now = !world.tape
      ? "No tape"
      : m.lid.at > 0.1
        ? "Lid open"
        : m.down_ === "rewind"
          ? "Rewinding"
          : m.down_ === "forward"
            ? "Winding forward"
            : m.down_ === "play"
              ? "Playing"
              : "Stopped";
    if (now !== state) {
      state = now;
      said.textContent = deck.error || now;
      for (const [name, it] of pressed)
        it.ariaPressed = String(m.down_ === name);
    }
    const opened = m.cover.at > 100;
    if (undo.dataset["on"] !== String(opened)) {
      undo.dataset["on"] = String(opened);
      undo.textContent = opened ? "Close back" : "Open back";
    }
    const plug = m.plugged ? "Unplug" : "Plug in";
    if (unplug.textContent !== plug) unplug.textContent = plug;
    const side = m.facing.over ? "Side A" : "Side B";
    if (turn.textContent !== side) turn.textContent = side;
    const loud = String(Math.round(m.loud * 100));
    if (slider.value !== loud && document.activeElement !== slider)
      slider.value = loud;
  }

  /** Puts a cassette in the hand, wound to where it was last. */
  function bring(next: Photo | null, seconds: number) {
    if (photo) spots.set(photo.id, spot());
    photo = next;
    m.facing = { over: false, upside: false };
    title.textContent = next?.tape?.title ?? "";
    if (!next) {
      world.tape = null;
      void sound.put(null, 0);
      return;
    }
    deck.error = "";
    const from = spots.get(next.id) ?? 0;
    // Run to its end, it was wound back before it was put away.
    const at = from > seconds - 1 ? 0 : from;
    world.tape = { id: next.id, reels: new Reels(seconds, at) };
    scene!.tape.label(labels(next, quality() === "light" ? 1024 : 1600));
    void sound.put(url(next), seconds).then((good) => {
      if (good || photo !== next) return;
      deck.error = "This browser can’t play this tape. Try WAV or MP3.";
      title.textContent = deck.error;
      said.textContent = deck.error;
    });
  }
  /** What is asked for while the hands are busy comes after that. */
  let later: (() => hand.Task) | null = null;
  let wanted: Photo | null = null;
  function* hands(task: () => hand.Task): hand.Task {
    try {
      yield* task();
      while (later) {
        const next: () => hand.Task = later;
        later = null;
        yield* next();
      }
    } finally {
      later = wanted = null;
    }
  }
  const does = (task: () => hand.Task) => () => {
    if (!scene) return;
    if (world.busy) later = task;
    else world.do(hands(task));
    wake();
  };
  async function change(step: number) {
    if (!tapes.length) return back();
    const i = tapes.findIndex(({ id }) => id === (wanted ?? photo)?.id);
    const next = tapes[(i + step + tapes.length) % tapes.length]!;
    wanted = next;
    const seconds = await lengthOf(next);
    if (over || wanted !== next) return;
    does(() => hand.change(world, () => bring(next, seconds)))();
  }
  const key = (name: Key) => does(() => hand.press(m, name));
  /** Whatever stands open or lies about is put right first. */
  function* playIt(): hand.Task {
    if (world.tip.at < 0.1 && (m.lid.at > 0.05 || !m.held))
      yield* world.tape ? hand.putIn(world) : hand.shut(m);
    yield* hand.press(m, "play");
  }
  const louder = (by: number) =>
    does(() =>
      hand.lead(m.volume, m.volume.at + by * m.volume.high, 0.09, 60 * N, 0.02),
    );
  /** Anything that opens or shuts the machine is one move there and back. */
  const lid = does(() => (m.lid.at > 0.1 ? hand.shut(m) : hand.open(m)));
  const works = does(() =>
    m.cover.at > 1 || m.screws.some((it) => it.at > 1)
      ? closed()
      : hand.openBack(world),
  );
  function* closed(): hand.Task {
    yield* hand.closeBack(world);
    yield* hand.over(world, false);
  }
  const over_ = does(() => hand.over(world, world.tip.at < 1.5));
  const plugs = does(() => touch!.plugging());
  const zero = does(() => hand.lead(m.reset, m.reset.high, 0.1, 3 * N, 0.25));
  const side = does(() => hand.turnTape(world));
  function hush() {
    sound.hush(!sound.quiet);
    noise.ariaPressed = String(!sound.quiet);
  }
  function upside() {
    if (m.held) return;
    world.flip("upside");
    wake();
  }

  const button = (
    into: string,
    name: string,
    hint: string,
    run: () => void,
  ) => {
    const it = document.createElement("button");
    it.textContent = name;
    it.title = hint;
    it.onclick = ({ detail }) => {
      run();
      // After a click the keys are for the player again, not for this button.
      if (detail) dialog.focus();
    };
    host.querySelector(into)!.append(it);
    return it;
  };
  const pressed = (
    [
      ["eject", "Eject", "E", lid],
      ["rewind", "Rewind", "←", key("rewind")],
      ["play", "Play", "Space", does(playIt)],
      ["forward", "Fast forward", "→", key("forward")],
      ["stop", "Stop", "S", key("stop")],
    ] as const
  ).map(
    ([name, says, hint, run]) =>
      [name, button(".works", says, hint, run)] as const,
  );
  button(".works", "Reset the counter", "0", zero);
  button(".works", "Turn the player over", "V", over_);
  const slider = document.createElement("input");
  Object.assign(slider, { type: "range", min: "0", max: "100" });
  slider.ariaLabel = "Volume";
  slider.oninput = () => {
    const goal = (Number(slider.value) / 100) * m.volume.high;
    does(() => hand.lead(m.volume, goal, 0.09, 60 * N, 0.03))();
  };
  host.querySelector(".works")!.append(slider);
  button(".switches", "Next tape", "N", () => void change(1));
  const turn = button(".switches", "Side B", "O", side);
  const undo = button(".switches", "Open back", "B", works);
  const unplug = button(".switches", "Unplug", "H", plugs);
  const noise = button(
    ".switches",
    "Clicks",
    "M: sounds of the machine itself",
    hush,
  );
  noise.ariaPressed = String(!sound.quiet);

  const keys: Record<string, () => void> = {
    " ": does(() => (m.down_ === "play" ? hand.press(m, "stop") : playIt())),
    ArrowLeft: key("rewind"),
    ArrowRight: key("forward"),
    ArrowUp: louder(0.06),
    ArrowDown: louder(-0.06),
    s: key("stop"),
    e: lid,
    n: () => void change(1),
    o: side,
    b: works,
    v: over_,
    h: plugs,
    u: upside,
    m: hush,
    0: zero,
    "+": () => zoom(0.85),
    "=": () => zoom(0.85),
    "-": () => zoom(1.18),
  };
  /** Whatever is under the finger stays there. */
  function zoom(by: number, spot: Vector3 | null = new Vector3(0, 20, 0)) {
    const was = near;
    near = Math.min(1.5, Math.max(0.22, near * by));
    if (spot && near < was) focus.lerp(spot.sub(to).setY(0), 1 - near / was);
    if (near > was)
      focus.multiplyScalar(Math.max(0, (1.2 - near) / (1.2 - was || 1)));
    if (near >= 1) focus.set(0, 0, 0);
    wake();
  }
  function orbit(x: number, y: number) {
    goal.theta -= x * 0.0065;
    goal.phi -= y * 0.0055;
    wake();
  }
  function onKey(e: KeyboardEvent) {
    if (e.key === "Escape") return back();
    const way = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1 }[
      e.key
    ];
    if (e.shiftKey && way) {
      e.preventDefault();
      return e.key === "ArrowLeft" || e.key === "ArrowRight"
        ? orbit(-way * 24, 0)
        : orbit(0, -way * 24);
    }
    // A button that was reached by keyboard answers to the space bar itself.
    const focus = e.target instanceof HTMLElement ? e.target : null;
    if (e.key === " " && focus?.matches("button:focus-visible")) return;
    if (e.key.startsWith("Arrow") && focus instanceof HTMLInputElement) return;
    const run = keys[e.key];
    if (!run || e.repeat) return;
    e.preventDefault();
    run();
  }

  function resize() {
    if (!stage) return;
    stage.resize(host.clientWidth, host.clientHeight);
    looks = true;
    wake();
  }

  async function start() {
    const playing = !audio.paused;
    const first =
      tapes.find(({ id }) => id === deck.current?.id) ?? tapes[0] ?? null;
    if (first && first.id === deck.current?.id)
      spots.set(first.id, audio.currentTime);
    const it = makeStage(canvas, quality());
    const [seconds, made] = await Promise.all([
      first ? lengthOf(first) : 0,
      makeScene(world, it),
      document.fonts.load('800 20px "Schibsted Grotesk Variable"'),
    ]);
    if (over) return it.dispose();
    stage = it;
    scene = made;
    if (first) {
      bring(first, seconds);
      m.load(world.tape!.reels, m.facing, 0);
    } else
      title.textContent = "Drop an audio file on the floor to make a tape.";
    it.camera.fov = LENS;
    it.resize(host.clientWidth, host.clientHeight);
    look(1);
    world.run(0.05);
    scene.update();
    // Finds out what this computer can do before anybody sees it.
    if (allowed()) {
      while (it.level !== "light" && it.cost() > FASTEST) {
        settle(it.level === "high" ? "medium" : "light");
        it.choose(quality());
      }
    }
    touch = makeTouch(canvas, world, scene, it, { wake, orbit, zoom });
    // What played on the floor plays on in here.
    if (playing) {
      audio.pause();
      world.do(hand.press(m, "play"));
    }
    looks = true;
    canvas.classList.add("ready");
    wake();
    if (import.meta.env.DEV)
      Object.assign(window, { player: { world, stage, scene, sound } });
  }
  const watch = new ResizeObserver(resize);
  watch.observe(host);
  document.addEventListener("visibilitychange", shows);
  const failed = () => {
    title.textContent = "This browser can’t draw the player.";
  };
  void start().catch(failed);

  return {
    key: onKey,
    dispose() {
      over = true;
      cancelAnimationFrame(frame);
      clearInterval(behind);
      watch.disconnect();
      document.removeEventListener("visibilitychange", shows);
      // The rest of the page goes on from where the tape stands.
      if (photo && scene) {
        const at = spot();
        spots.set(photo.id, at);
        audio.volume = Math.min(1, m.loud);
        if (deck.current?.id !== photo.id) load(photo, [photo]);
        audio.currentTime = at;
        if (m.touch > 0.9 && m.running && !m.facing.over) play(photo, [photo]);
      }
      world.do(null);
      sound.dispose();
      scene?.tape.dispose();
      stage?.dispose();
    },
  };
}
