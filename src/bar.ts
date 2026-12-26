import type { Fall, Order } from "./fall.ts";
import type { makeHands } from "./hands.ts";
import { makeAgents } from "./agents.ts";

const STILL = 3500;

/** The controls. They fade away while nobody uses the mouse or the keys. */
export function makeBar(
  fall: Fall,
  hands: ReturnType<typeof makeHands>,
  wake: () => void,
) {
  const bar = document.querySelector<HTMLElement>("#bar")!;
  const find = (name: string) =>
    bar.querySelector<HTMLButtonElement>(`[data-do="${name}"]`)!;
  const agents = makeAgents(fall.only, (name) => {
    hands.putDown();
    fall.show(fall.order(), fall.only() === name ? null : name);
    agents.open(false);
    draw();
    wake();
  });
  let close = localStorage.getItem("close") === "yes";
  let away = false;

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
    agent: () => arrange("agent"),
    toss() {
      hands.putDown();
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
    older: () => hands.step(-1),
    newer: () => hands.step(1),
    down: () => hands.putDown(),
    save() {
      const photo = hands.held()?.photo;
      if (!photo?.file) return;
      const link = document.createElement("a");
      link.href = `/api/pictures/${photo.id}`;
      const name = `${photo.agent} ${photo.message}`.toLowerCase();
      link.download = `${name.replace(/[^\p{L}\p{N}]+/gu, "-").slice(0, 60)}.${photo.file.split(".").pop()}`;
      link.click();
    },
    remove() {
      const photo = hands.held()?.photo;
      if (!photo) return;
      hands.putDown();
      ask(`/api/photos/${photo.id}`, "DELETE");
    },
  };
  const keys: Record<string, string> = {
    a: "agents",
    t: "tidy",
    g: "agent",
    r: "toss",
    s: "save",
    Backspace: "remove",
    Delete: "remove",
  };

  function draw() {
    const held = hands.held();
    bar.dataset["held"] = held ? "yes" : "no";
    find("save").hidden = !held?.photo.file;
    find("tidy").ariaPressed = String(fall.order() === "time");
    find("agent").ariaPressed = String(fall.order() === "agent");
    find("close").ariaPressed = String(close);
    find("back").hidden = !away;

    const only = fall.only();
    find("agents").firstChild!.textContent = only ?? "Agents ";
    find("agents").ariaPressed = String(!!only);
    document.querySelector<HTMLElement>("#count")!.hidden = !!only;
    find("agents").ariaExpanded = String(agents.isOpen());
    find("clear").disabled = !fall.sheets.some(
      ({ photo, leaving }) => photo.at && !leaving,
    );
    agents.draw();
  }

  bar.addEventListener("click", (event) => {
    const button = (event.target as Element).closest("button");
    if (!button) return;
    actions[button.dataset["do"] ?? ""]?.();
  });
  addEventListener("keydown", (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const action = keys[event.key];
    if (action) actions[action]?.();
    if (event.key !== "Escape") return;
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
