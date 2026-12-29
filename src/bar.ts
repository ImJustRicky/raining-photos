import type { Fall, Order } from "./fall.ts";
import type { makeHands } from "./hands.ts";
import { makeAgents } from "./agents.ts";
import type { Albums } from "./albums.ts";
import type { Calls } from "./calls.ts";
import { hidden, hide } from "./hide.ts";
import type { Season } from "./season.ts";

const STILL = 3500;

/** The controls. They fade away while nobody uses the mouse or the keys. */
export function makeBar(
  fall: Fall,
  hands: ReturnType<typeof makeHands>,
  wake: () => void,
  calls: Calls,
  shelf: { now: () => Albums | null; show: (yes: boolean) => void },
  season: Season,
) {
  const bar = document.querySelector<HTMLElement>("#bar")!;
  const find = (name: string) =>
    bar.querySelector<HTMLButtonElement>(`[data-do="${name}"]`)!;
  const agents = makeAgents(
    fall.only,
    (name) => {
      hands.putDown();
      fall.show(fall.order(), fall.only() === name ? null : name);
      agents.open(false);
      draw();
      wake();
    },
    calls,
    season.busy,
  );
  calls.answer(() => {
    agents.open(true);
    draw();
  });
  let close = localStorage.getItem("close") === "yes";
  let away = false;
  const reading = () => !!shelf.now()?.isOn();

  const ask = (path: string, method = "POST") => void fetch(path, { method });

  function arrange(order: Order) {
    hands.putDown();
    fall.show(fall.order() === order ? "pile" : order);
    draw();
    wake();
  }

  const actions: Record<string, () => void> = {
    agents() {
      agents.open(!agents.isOpen());
      draw();
    },
    tidy: () => arrange("time"),
    albums() {
      hands.putDown();
      agents.open(false);
      shelf.show(!reading());
    },
    party: season.again,
    // Only on: a wrong key must not show everything in the middle of a film.
    hide: () => hide(true),
    toss() {
      hands.putDown();
      season.shake();
      if (fall.order() === "pile") fall.toss();
      else fall.show("pile");
      draw();
      wake();
    },
    close() {
      close = !close;
      localStorage.setItem("close", close ? "yes" : "no");
      draw();
    },
    clear: () => ask("/api/clear"),
    back: () => ask("/api/back"),
    older: () => (reading() ? shelf.now()!.step(-1) : hands.step(-1)),
    newer: () => (reading() ? shelf.now()!.step(1) : hands.step(1)),
    down: () => (reading() ? shelf.now()!.back() : hands.putDown()),
    save() {
      const photo = shelf.now()?.photo() ?? hands.held()?.photo;
      if (hidden || !photo?.file) return;
      const link = document.createElement("a");
      link.href = `/api/pictures/${photo.id}`;
      const name = `${photo.agent} ${photo.message}`.toLowerCase();
      link.download = `${name.replace(/[^\p{L}\p{N}]+/gu, "-").slice(0, 60)}.${photo.file.split(".").pop()}`;
      link.click();
    },
    remove() {
      const photo = hands.held()?.photo;
      if (!photo?.at) return;
      hands.putDown();
      ask(`/api/photos/${photo.id}`, "DELETE");
    },
  };
  const keys: Record<string, string> = {
    a: "agents",
    t: "tidy",
    b: "albums",
    r: "toss",
    s: "save",
    x: "party",
    h: "hide",
    Backspace: "remove",
    Delete: "remove",
  };

  function draw() {
    const held = hands.held();
    const books = reading();
    const album = shelf.now();
    bar.dataset["held"] = held || album?.reading() ? "yes" : "no";
    find("save").hidden = hidden || !(album?.photo() ?? held?.photo)?.file;
    // On the shelf there is nothing to tidy.
    for (const name of ["agents", "tidy", "toss", "close"])
      find(name).hidden = books;
    find("tidy").ariaPressed = String(fall.order() === "time");
    find("albums").ariaPressed = String(books);
    find("close").ariaPressed = String(close);
    find("back").hidden = !away || books;

    const only = fall.only();
    find("agents").firstChild!.textContent = only ?? "Agents ";
    find("agents").ariaPressed = String(!!only);
    document.querySelector<HTMLElement>("#count")!.hidden = !!only;
    find("agents").ariaExpanded = String(agents.isOpen());
    // Only what can be seen is cleared, so not while others are hidden.
    find("clear").hidden = !!only || books;
    find("clear").disabled = !fall.sheets.some(
      ({ photo, leaving }) => photo.at && !leaving,
    );
    // The note on an empty floor is no photo.
    for (const name of ["older", "newer", "remove"])
      find(name).hidden = held?.photo.at === 0;
    if (books) find("remove").hidden = true;
    agents.draw();
  }

  bar.addEventListener("click", (event) => {
    const button = (event.target as Element).closest("button");
    if (!button) return;
    actions[button.dataset["do"] ?? ""]?.();
  });
  addEventListener("keydown", (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const typing = (event.target as Element).closest?.("input:not([type])");
    const action = keys[event.key];
    if (reading() && !typing) {
      const album = shelf.now()!;
      if (event.key === "ArrowLeft") album.step(-1);
      else if (event.key === "ArrowRight") album.step(1);
      else if (
        event.key === "Enter" &&
        !(event.target as Element).closest("button")
      )
        album.enter();
      else if (event.key === "Escape") {
        if (!album.back()) shelf.show(false);
      } else if (action && ["albums", "save", "party", "hide"].includes(action))
        actions[action]?.();
      return;
    }
    if (action && !typing) actions[action]?.();
    // One press takes back one thing. The photo in the hand comes first.
    if (event.key !== "Escape" || event.defaultPrevented) return;
    if (agents.isOpen()) {
      agents.open(false);
      draw();
    } else if (fall.only()) {
      fall.show(fall.order(), null);
      draw();
      wake();
    }
  });

  let timer = 0;
  function awake() {
    bar.dataset["still"] = "no";
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      if (!agents.isOpen() && !bar.matches(":hover, :has(:focus-visible)"))
        bar.dataset["still"] = "yes";
    }, STILL);
  }
  for (const kind of ["pointermove", "pointerdown", "keydown"])
    addEventListener(kind, awake);
  awake();
  draw();

  return {
    draw,
    hear: agents.hear,
    leave: agents.leave,
    close: () => close,
    /** Offers to undo, until something new arrives. */
    offerBack(yes: boolean) {
      away = yes;
      draw();
    },
  };
}
