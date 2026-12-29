import "@fontsource-variable/schibsted-grotesk";
import type { Agent, News, Photo } from "../server/store.ts";
import type { Albums } from "./albums.ts";
import { makeBar } from "./bar.ts";
import { makeCalls } from "./calls.ts";
import { makeFall, type Sheet } from "./fall.ts";
import { makeHands } from "./hands.ts";
import { makeSeason } from "./season.ts";
import * as hiding from "./hide.ts";
import { loadTapes } from "./tape.ts";
import { measureFrame } from "./quality.ts";
import { makeRoom } from "./room.ts";

/** So many of the latest photos fall when the page opens. */
const FIRST = 20;
/** How long a new photo stays close, when that is switched on. */
const LOOK = 5000;

const pause = (long: number) => new Promise((done) => setTimeout(done, long));

const canvas = document.querySelector("canvas")!;
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const room = makeRoom(canvas);
const [fall] = await Promise.all([
  makeFall(room, calm),
  document.fonts.load('800 20px "Schibsted Grotesk Variable"'),
]);

let last = 0;
let frame = 0;

/** Draws only while something moves, so that a quiet page costs nothing. */
function wake() {
  if (frame) return;
  last = performance.now();
  frame = requestAnimationFrame(tick);
}

function tick(now: number) {
  const seconds = Math.min(0.05, (now - last) / 1000);
  measureFrame(now - last);
  last = now;
  if (albums?.isOn()) {
    const moves = albums.run(seconds);
    albums.draw();
    frame = moves ? requestAnimationFrame(tick) : 0;
    return;
  }
  const walking = room.run(seconds);
  const held = hands.run(seconds);
  const moving = fall.run(seconds, hands.held()) || walking;
  if (!document.querySelector("#music[open]")) room.draw(fall.sheets.length);
  frame = held || moving ? requestAnimationFrame(tick) : 0;
}

async function pictureOf(id: string) {
  try {
    const answer = await fetch(`/api/pictures/${id}`);
    if (!answer.ok) return null;
    return await hiding.pictureOf(await createImageBitmap(await answer.blob()));
  } catch {
    return null;
  }
}

addEventListener("floor", wake);
let albums: Albums | null = null;
const elsewhere = () => !!albums?.isOn();

/** The shelf is only fetched when somebody wants to see it. */
async function toAlbums(yes: boolean) {
  canvas.classList.add("away");
  await pause(200);
  if (!albums) {
    const { makeAlbums } = await import("./albums.ts");
    albums = await makeAlbums(canvas, room, pictureOf, wake, () => bar.draw());
  }
  await albums.show(yes);
  sessionStorage.setItem("shelf", yes ? "yes" : "no");
  canvas.classList.toggle("shelf", yes);
  canvas.classList.remove("away");
}

const hands = makeHands(
  canvas,
  room,
  fall,
  pictureOf,
  wake,
  () => bar.draw(),
  elsewhere,
);
const season = makeSeason(
  canvas,
  calm,
  elsewhere,
  () => !!hands.held() || !!albums?.reading(),
);
const calls = makeCalls();
if (import.meta.env.DEV) Object.assign(window, { fall, room, hands });
const bar = makeBar(
  fall,
  hands,
  wake,
  calls,
  {
    now: () => albums,
    show: (yes) => void toAlbums(yes),
  },
  season,
);

const known = new Set<string>();
const coming: { photo: Photo; live: boolean }[] = [];
let raining = false;
let waiting: Sheet | null = null;

async function rain() {
  if (raining) return;
  raining = true;
  for (let next = coming.shift(); next; next = coming.shift()) {
    const { photo, live } = next;
    const picture =
      photo.file && !photo.tape ? await pictureOf(photo.id) : null;
    if ((photo.file && !photo.tape && !picture) || !known.has(photo.id))
      continue;
    if (waiting && !waiting.leaving) {
      if (hands.held() === waiting) hands.putDown();
      waiting.leaving = 0.001;
    }
    if (photo.tape) await loadTapes();
    const sheet = fall.drop(photo, picture);
    picture?.close();
    bar.draw();
    wake();
    if (live) calls.fell();
    if (live && elsewhere()) void albums?.load();
    if (
      live &&
      !document.querySelector("#music[open]") &&
      !photo.tape &&
      bar.close() &&
      !elsewhere() &&
      !hands.held() &&
      sheet.look.mesh.visible
    ) {
      await pause(500);
      void hands.pickUp(sheet);
      await pause(LOOK);
      if (hands.held() === sheet) hands.putDown();
    }
    if (coming.length) await pause(170);
  }
  raining = false;
}

function take(photos: Photo[], live = false, most = FIRST) {
  const fresh = photos.filter(
    ({ id, tape }) => !(hiding.hidden && tape) && !known.has(id),
  );
  for (const { id } of fresh) known.add(id);
  coming.push(...fresh.slice(-most).map((photo) => ({ photo, live })));
  void rain();
}

async function catchUp() {
  void fetch("/api/agents")
    .then((answer) => answer.json() as Promise<Agent[]>)
    .then((agents) => bar.hear(agents.map(hiding.agentOf)));
  const all = (await (await fetch("/api/photos")).json()) as Photo[];
  const photos = all.map(hiding.photoOf);
  const here = new Set(photos.map(({ id }) => id));
  leave([...known].filter((id) => !here.has(id)));
  take(photos);
  if (!photos.some((p) => !hiding.hidden || !p.tape)) greet();
}

function leave(ids: string[]) {
  if (!ids.length) return;
  for (const id of ids) known.delete(id);
  const held = hands.held();
  if (held && ids.includes(held.photo.id)) hands.putDown();
  fall.blowAway(new Set(ids));
  bar.draw();
  wake();
}

/** One note, so that an empty floor explains itself. */
function greet() {
  if (waiting && !waiting.leaving) return;
  waiting = fall.drop(
    {
      id: "waiting",
      agent: "Raining Photos",
      job: "",
      project: "",
      message:
        "Nothing here. The next photo falls as soon as an agent shares one.",
      paper: 1,
      file: null,
      at: 0,
    },
    null,
  );
  wake();
}

const events = new EventSource("/api/events");
events.addEventListener("open", () => void catchUp());
events.addEventListener("message", ({ data }) => {
  const news = hiding.newsOf(JSON.parse(data as string) as News);
  if (news.kind === "left") return bar.leave(news.name);
  if (news.kind === "agent") return bar.hear([news.agent]);
  if (news.kind === "gone") leave(news.ids);
  else if (news.kind === "new") take([news.photo], true);
  else take(news.photos, false, Infinity);
  bar.offerBack(news.kind === "gone");
});

/** Pictures from the desk or the clipboard fall as well. */
async function give(files: Iterable<File>) {
  for (const file of files) {
    if (file.size > 25 * 1024 * 1024) {
      alert("Choose a file up to 25 MB.");
      continue;
    }
    const reader = new FileReader();
    const read = new Promise((done) => (reader.onload = done));
    reader.readAsDataURL(file);
    await read;
    const result = await fetch("/api/photos", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        agent: "Me",
        message: file.name.replace(/\.\w+$/, ""),
        image_base64: reader.result,
      }),
    });
    if (!result.ok) alert((await result.json()).error);
  }
}
const sign = document.querySelector<HTMLElement>("#drop")!;
addEventListener("dragover", (event) => {
  event.preventDefault();
  sign.hidden = false;
});
addEventListener("dragleave", (event) => {
  if (!event.relatedTarget) sign.hidden = true;
});
addEventListener("drop", (event) => {
  event.preventDefault();
  sign.hidden = true;
  void give(event.dataTransfer?.files ?? []);
});
addEventListener(
  "paste",
  (event) => void give(event.clipboardData?.files ?? []),
);

addEventListener("resize", () => {
  room.resize();
  albums?.resize();
  if (fall.order() === "pile") fall.measure();
  else fall.layOut();
  wake();
});
wake();
// Who hides the names on the shelf stays there.
if (hiding.hidden && sessionStorage.getItem("shelf") === "yes")
  void toAlbums(true);
