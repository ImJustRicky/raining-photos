import "./tapes.css";
import type { Photo } from "../server/store.ts";
import { closeUp } from "./closeup.ts";
import { audio, deck, load, skip, stop, time, toggle, url } from "./deck.ts";
import { inkOn, paperOf } from "./papers.ts";

const dialog = document.createElement("dialog");
dialog.id = "music";
dialog.setAttribute("aria-label", "Tapes and Player");
document.body.append(dialog);
let cleanup = () => {};
let key: (e: KeyboardEvent) => void = () => {};
let page = 0;
/** Which cases lean, and by how many degrees. */
const LEAN: Record<number, number> = { 3: 1.9, 10: 1.3, 15: 2.2 };
const find = <T extends HTMLElement = HTMLElement>(s: string) =>
  dialog.querySelector<T>(s)!;
dialog.oncancel = (e) => e.preventDefault();
window.addEventListener(
  "keydown",
  (e) => {
    if (!dialog.open || e.metaKey || e.ctrlKey || e.altKey) return;
    e.stopImmediatePropagation();
    if (e.key === "p") void show(true);
    else if (e.key === "c") void show(false);
    else key(e);
  },
  true,
);
function close() {
  page++;
  cleanup();
  cleanup = () => {};
  dialog.close();
  dispatchEvent(new Event("floor"));
  dialog.replaceChildren();
}
function bar(extra: string) {
  dialog.insertAdjacentHTML(
    "beforeend",
    '<nav><button id="shelf">Tapes</button><button id="player">Player</button>' +
      extra +
      '<button id="floor">Floor</button></nav>',
  );
  find("#shelf").onclick = () => void show(false);
  find("#player").onclick = () => void show(true);
  find("#floor").onclick = close;
}
export async function show(player: boolean) {
  const id = ++page;
  cleanup();
  cleanup = () => {};
  if (!dialog.open) dialog.showModal();
  dialog.innerHTML = "";
  dialog.focus();
  bar("");
  find(player ? "#player" : "#shelf").className = "chosen";
  key = (e) => {
    if (e.key === "Escape") close();
  };
  const all = (await fetch("/api/album")
    .then((r) => r.json())
    .catch(() => null)) as Photo[] | null;
  if (id === page && !all)
    dialog.insertAdjacentHTML(
      "afterbegin",
      '<div id="rack">Can’t reach the shelf. Try again.</div>',
    );
  if (!all) return;
  if (id !== page) return;
  const tapes = all
    .filter((p) => p.tape)
    .sort((a, b) => a.agent.localeCompare(b.agent) || a.at - b.at);
  if (player) {
    const { device } = await import("./player.ts");
    if (id !== page) return;
    const view = device(dialog, tapes, () => void show(false));
    cleanup = view.dispose;
    key = view.key;
    return;
  }
  dialog.insertAdjacentHTML(
    "afterbegin",
    '<div id="rack"><div id="cases"></div></div>',
  );
  const cases = find("#cases");
  if (!tapes.length) {
    find("#rack").textContent =
      "Drop an audio file on the floor to make a tape.";
    return;
  }
  for (const p of tapes) {
    const b = document.createElement("button"),
      date = new Date(p.at);
    b.className = "case";
    // One of three pictures of a case, never the same twice in a row.
    const place = cases.childElementCount;
    b.style.setProperty("--cut", (place % 3) * 50 + "%");
    b.style.setProperty("--air", (p.at % 7) * 0.09 + "");
    // Now and then one leans on the case before it.
    b.style.setProperty("--lean", String(LEAN[place % 17] ?? 0));
    b.style.setProperty("--case", paperOf(p.paper));
    const [before, after] = [tapes[place - 1], tapes[place + 1]];
    if (before) b.style.setProperty("--before", paperOf(before.paper));
    if (after) b.style.setProperty("--after", paperOf(after.paper));
    b.innerHTML = "<i><strong></strong><small></small><span><b></b></span></i>";
    b.querySelector("strong")!.textContent = p.tape!.title;
    b.querySelector("small")!.textContent = p.agent;
    const label = b.querySelector("span")!,
      color = paperOf(p.paper);
    label.style.color = inkOn(color);
    label.firstChild!.textContent = date.getMonth() + 1 + "/" + date.getDate();
    label.append(date.toTimeString().slice(0, 5));
    b.title = [p.agent, p.tape!.title, date.toLocaleString()].join(" · ");
    b.setAttribute("aria-label", b.title);
    b.onclick = () => {
      audio.pause();
      load(p, tapes);
      openTape(b.getBoundingClientRect());
    };
    cases.append(b);
  }
}
async function waveform(p: Photo) {
  // Decode only the selected short recording. Long ones still stream and seek.
  if (!p.tape?.duration || p.tape.duration > 360) return [];
  const bytes = await fetch(url(p)).then((r) => r.arrayBuffer());
  const samples = (
    await new OfflineAudioContext(1, 1, 8000).decodeAudioData(bytes)
  ).getChannelData(0);
  const peaks = new Float32Array(96);
  for (let i = 0; i < samples.length; i++) {
    const bin = Math.floor((i * 96) / samples.length);
    peaks[bin] = Math.max(peaks[bin]!, Math.abs(samples[i]!));
  }
  const top = Math.max(0.001, ...peaks);
  return Array.from(peaks, (n) => n / top);
}
function icon(name: string) {
  const path: Record<string, string> = {
    Previous: "M5 4h2v16H5zm14 0v16L8 12z",
    Next: "M17 4h2v16h-2zM5 4v16l11-8z",
    Pause: "M6 4h4v16H6zm8 0h4v16h-4z",
    Play: "M6 3v18l14-9z",
    Volume:
      "M3 9h4l5-5v16l-5-5H3zm12-2q6 5 0 10l-1-1.5q4-3.5 0-7zm3-3q9 8 0 16l-1-1.5q7-6.5 0-13z",
    Save: "M11 3h2v10l4-4 1.4 1.4L12 17l-6.4-6.6L7 9l4 4zM3 16h2v4h14v-4h2v6H3z",
    Delete: "M4 5h5V3h6v2h5v2H4zm2 4h12l-1 12H7zm3 2v8h1.5v-8zm4 0v8h1.5v-8z",
  };
  return `<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24"><path fill="currentColor" fill-rule="evenodd" d="${path[name]}"/></svg>`;
}
function openTape(from: DOMRect) {
  find("#rack").inert = true;
  dialog.focus();
  dialog.insertAdjacentHTML(
    "beforeend",
    `<div id="openTape">
 <figure></figure><h2></h2><p></p>
 <section><time></time><div id="wave"><canvas width="576" height="80"></canvas><input aria-label="Seek" type="range" max="1000"></div><time></time></section>
 <section class="transport"><button aria-label="Previous">${icon("Previous")}</button><button aria-label="Play"></button><button aria-label="Next">${icon("Next")}</button><label>${icon("Volume")}<input aria-label="Volume" type="range" max="100"></label><a download aria-label="Save">${icon("Save")}</a><button aria-label="Delete">${icon("Delete")}</button></section><div role="status"></div></div>`,
  );
  const area = find("#openTape");
  const fig = find("figure");
  fig.style.setProperty(
    "--left",
    from.x + from.width / 2 - innerWidth / 2 + "px",
  );
  fig.style.setProperty(
    "--top",
    from.y + from.height / 2 - innerHeight * 0.33 + "px",
  );
  const [prev, pause, next, remove] = area.querySelectorAll("button");
  prev!.onclick = () => skip(-1);
  next!.onclick = () => skip(1);
  pause!.onclick = toggle;
  remove!.onclick = async () => {
    const p = deck.current!;
    const here = page;
    const result = await fetch("/api/photos/" + p.id, {
      method: "DELETE",
    }).catch(() => null);
    if (!result?.ok) {
      deck.error = "Couldn’t delete this tape.";
      return;
    }
    stop(p.id);
    if (page === here) void show(false);
  };
  const volume = find<HTMLInputElement>("label input"),
    seek = find<HTMLInputElement>("#wave input");
  volume.value = String(audio.volume * 100);
  volume.oninput = () => (audio.volume = Number(volume.value) / 100);
  seek.oninput = () => {
    if (audio.duration)
      audio.currentTime = (Number(seek.value) / 1000) * audio.duration;
  };
  key = (e) => {
    if (e.key === "Escape") void show(false);
    if (e.key === " " && !(e.target instanceof HTMLButtonElement)) {
      e.preventDefault();
      toggle();
    }
  };
  const model = closeUp(fig, () => audio.currentTime);
  let current: Photo | null = null,
    peaks: number[] = [];
  const ctx = find<HTMLCanvasElement>("#wave canvas").getContext("2d")!;
  let stamp = "",
    revision = 0;
  let state = "";
  function draw() {
    const p = deck.current;
    if (!p) return;
    if (current !== p) {
      current = p;
      model.show(p);
      find("h2").textContent = p.tape!.title;
      find("p").textContent = p.tape!.artist + " · " + p.tape!.album;
      const save = find<HTMLAnchorElement>("a");
      save.href = url(p);
      save.download = p.tape!.title + "." + p.tape!.kind;
      peaks = [];
      void waveform(p)
        .then((w) => {
          if (current === p) {
            peaks = w;
            revision++;
          }
        })
        .catch(() => {});
    }
    const nextStamp = [
      p.id,
      audio.currentTime,
      audio.duration,
      audio.paused,
      deck.error,
      revision,
    ].join();
    if (stamp === nextStamp) return;
    stamp = nextStamp;
    model.wake();
    const action = audio.paused ? "Play" : "Pause";
    if (state !== action) {
      state = action;
      pause!.innerHTML = icon(action);
      pause!.ariaLabel = action;
    }
    find("[role=status]").textContent = deck.error;
    find("time").textContent = time(audio.currentTime);
    find("time:last-child").textContent = time(audio.duration);
    const part = audio.currentTime / audio.duration || 0;
    seek.value = String(part * 1000);
    ctx.clearRect(0, 0, 576, 80);
    for (let i = 0; i < 96; i++) {
      ctx.fillStyle = i <= part * 96 ? paperOf(p.paper) : "#aaa";
      const h = 3 + 34 * (peaks[i] ?? 0);
      ctx.fillRect(i * 6, 40 - h, 4, h * 2);
    }
  }
  draw();
  const timer = setInterval(draw, 45);
  cleanup = () => {
    model.dispose();
    current = null;
    clearInterval(timer);
  };
}
