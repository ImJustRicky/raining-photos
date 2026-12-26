import type { Agent } from "../server/store.ts";
import { paperOf } from "./papers.ts";

const MINUTE = 60_000;
/** Without a word for this long, an agent counts as quiet. */
const QUIET = 45 * MINUTE;
/** After this long a name leaves the list. */
const GONE = 3 * 60 * MINUTE;
const FINISHED = 30 * MINUTE;

function ago(at: number) {
  const minutes = Math.floor((Date.now() - at) / MINUTE);
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes} min ago`;
  return `${Math.floor(minutes / 60)} h ago`;
}

/** The live list of everybody who is at work. */
export function makeAgents(
  only: () => string | null,
  choose: (agent: string) => void,
) {
  const panel = document.querySelector<HTMLElement>("#agents")!;
  const list = panel.querySelector<HTMLElement>(".list")!;
  const pictures = panel.querySelector("input")!;
  pictures.addEventListener("change", () => {
    void fetch("/api/settings", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ pictures: pictures.checked }),
    });
  });
  const count = document.querySelector("#count")!;
  const agents = new Map<string, Agent>();
  const rows = new Map<string, HTMLButtonElement>();

  const isQuiet = ({ at }: Agent) => Date.now() - at > QUIET;
  const rank = (agent: Agent) =>
    agent.state === "waiting"
      ? 0
      : agent.state === "done"
        ? 3
        : isQuiet(agent)
          ? 2
          : 1;

  function rowOf(name: string) {
    const known = rows.get(name);
    if (known) return known;
    const row = document.createElement("button");
    row.type = "button";
    row.append(
      ...["paper", "who", "when", "doing", "far"].map((part) => {
        const span = document.createElement("span");
        span.className = part;
        return span;
      }),
    );
    row.addEventListener("click", () => choose(name));
    rows.set(name, row);
    return row;
  }

  /** Changes rows in place, so that bars grow and the focus stays. */
  function draw() {
    const seen = [...agents.values()]
      .filter(
        ({ at, state }) =>
          Date.now() - at < (state === "done" ? FINISHED : GONE),
      )
      .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
    count.textContent = String(
      seen.filter((agent) => agent.state !== "done" && !isQuiet(agent)).length,
    );
    if (panel.hidden) return;
    const wanted = seen.map((agent) => {
      const { name, job, program, paper, doing, progress, state, at } = agent;
      const row = rowOf(name);
      row.className = state === "working" && isQuiet(agent) ? "quiet" : state;
      row.ariaPressed = String(only() === name);
      row.style.setProperty("--paper", paperOf(paper));
      row.style.setProperty("--far", String((progress ?? 0) / 100));
      const part = (kind: string) =>
        row.querySelector<HTMLElement>(`.${kind}`)!;
      const strong = document.createElement("b");
      strong.textContent = name;
      const about = [job, program].filter((part) => part && part !== name);
      part("who").replaceChildren(strong, ` ${about.join(", ")}`);
      part("when").textContent =
        state === "done" ? "Done" : state === "waiting" ? "Needs you" : ago(at);
      part("doing").textContent = doing;
      const far = part("far");
      far.hidden = progress === null || state === "done";
      far.role = "meter";
      far.ariaLabel = "How far";
      far.ariaValueNow = String(progress ?? 0);
      return row;
    });
    if (!wanted.length) {
      const note = document.createElement("p");
      note.textContent = "Nobody is working yet.";
      list.replaceChildren(note);
    } else if (
      wanted.some((row, index) => list.children[index] !== row) ||
      list.children.length !== wanted.length
    ) {
      const focus = document.activeElement;
      list.replaceChildren(...wanted);
      if (focus instanceof HTMLElement && list.contains(focus)) focus.focus();
    }
  }
  setInterval(draw, 15_000);

  return {
    draw,
    isOpen: () => !panel.hidden,
    open(yes: boolean) {
      panel.hidden = !yes;
      draw();
      if (yes)
        void fetch("/api/settings")
          .then((answer) => answer.json() as Promise<{ pictures: boolean }>)
          .then((settings) => (pictures.checked = settings.pictures));
    },
    leave(name: string) {
      agents.delete(name.toLowerCase());
      draw();
    },
    hear(news: Agent[]) {
      for (const agent of news) agents.set(agent.name.toLowerCase(), agent);
      draw();
    },
  };
}
