/** Off until the person turns it on. */
const wanted = () =>
  localStorage.getItem("tell") === "yes" &&
  "Notification" in window &&
  Notification.permission === "granted";

/** Some questions are answered by the program itself a moment later. */
const SETTLE = 2500;

/** Says in the tab, and on the desktop if wanted, that somebody needs you. */
export function makeCalls() {
  const title = document.title;
  let unseen = 0;
  let waiting: string[] | null = null;
  let open = () => {};

  function write() {
    const names = waiting ?? [];
    const needs =
      names.length > 1
        ? `${names.length} agents need you`
        : names[0]
          ? `${names[0]} needs you`
          : title;
    const text = unseen ? `(${unseen}) ${needs}` : needs;
    if (document.title !== text) document.title = text;
  }

  function notify(name: string) {
    if (!waiting?.includes(name) || !wanted() || document.hasFocus()) return;
    // The same tag, so that two open pages do not say it twice.
    const note = new Notification(`${name} needs you`, {
      tag: `rain-${name}`,
      icon: "/icon.svg",
    });
    note.addEventListener("click", () => {
      window.focus();
      note.close();
      open();
    });
  }

  addEventListener("visibilitychange", () => {
    if (document.hidden) return;
    unseen = 0;
    write();
  });

  return {
    fell() {
      if (!document.hidden) return;
      unseen++;
      write();
    },
    /** Hears who waits right now. Who waited already is not called again. */
    hear(names: string[]) {
      const before = waiting ?? [];
      waiting = names;
      write();
      for (const name of names)
        if (!before.includes(name)) setTimeout(() => notify(name), SETTLE);
    },
    answer: (what: () => void) => (open = what),
  };
}

export type Calls = ReturnType<typeof makeCalls>;

/** Asks the browser once. Says whether it is on now. */
export async function turnCalls(on: boolean) {
  const may =
    on &&
    "Notification" in window &&
    (await Notification.requestPermission()) === "granted";
  localStorage.setItem("tell", may ? "yes" : "no");
  return may;
}

export const callsAreOn = wanted;
