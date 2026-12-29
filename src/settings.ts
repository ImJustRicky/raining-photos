import { seasonIsOn, turnSeason } from "./season.ts";
import { hidden, hide } from "./hide.ts";
import { callsAreOn, turnCalls } from "./calls.ts";

const send = (path: string, body: unknown) =>
  fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

/** The few things that can be set. Gives a way to read them again. */
export function makeSettings() {
  const find = <Kind extends Element>(name: string) =>
    document.querySelector<Kind>(name)!;
  const graphics = find<HTMLSelectElement>("#quality");
  graphics.value = localStorage.getItem("quality") || "";
  graphics.onchange = () => {
    localStorage.setItem("quality", graphics.value);
    dispatchEvent(new Event("floor"));
  };
  const pictures = find<HTMLInputElement>("#pictures");
  const tell = find<HTMLInputElement>("#tell");
  const party = find<HTMLInputElement>("#party");
  const form = find<HTMLFormElement>("#folders");
  const typed = find<HTMLInputElement>("#folder");
  const note = form.querySelector("p")!;
  const advice = note.textContent;

  pictures.addEventListener(
    "change",
    () => void send("/api/settings", { pictures: pictures.checked }),
  );
  const hides = find<HTMLInputElement>("#hide");
  hides.checked = hidden;
  hides.addEventListener("change", () => hide(hides.checked));
  // A folder says a lot about its owner.
  if (hidden) form.style.display = "none";
  party.checked = seasonIsOn();
  party.addEventListener("change", () => turnSeason(party.checked));
  tell.addEventListener("change", async () => {
    const wanted = tell.checked;
    tell.checked = await turnCalls(wanted);
    if (wanted && !tell.checked)
      tell.nextSibling!.textContent =
        " Your browser blocks notifications for this page";
  });

  async function change(folder: string, on: boolean) {
    const answer = await send("/api/folders", { folder, on });
    const said = (await answer.json()) as string[] | { error: string };
    if (Array.isArray(said)) show(said);
    note.textContent = Array.isArray(said) ? advice : said.error;
  }

  function show(folders: string[]) {
    form.querySelector("ul")!.replaceChildren(
      ...folders.map((folder) => {
        const row = document.createElement("li");
        const name = document.createElement("span");
        name.textContent = name.title = folder;
        const stop = document.createElement("button");
        stop.type = "button";
        stop.textContent = "Stop";
        stop.addEventListener("click", () => void change(folder, false));
        row.append(name, stop);
        return row;
      }),
    );
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    void change(typed.value, true);
  });

  return async () => {
    tell.checked = callsAreOn();
    const [settings, folders] = await Promise.all(
      ["/api/settings", "/api/folders"].map(async (path) =>
        (await fetch(path)).json(),
      ),
    );
    pictures.checked = (settings as { pictures: boolean }).pictures;
    if (!hidden) show(folders as string[]);
  };
}
