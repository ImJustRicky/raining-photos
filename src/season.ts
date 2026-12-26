import type { makeParty } from "./party.ts";

/** More would only be in the way. */
const MOST = 20;

export const seasonIsOn = () => localStorage.getItem("party") !== "no";
export function turnSeason(on: boolean) {
  localStorage.setItem("party", on ? "yes" : "no");
  dispatchEvent(new Event("season"));
}

/** Quiet snow while agents work, and one show when the year begins. */
export function makeSeason(
  floor: HTMLCanvasElement,
  calm: boolean,
  shelf: () => boolean,
  reading: () => boolean,
) {
  let party: ReturnType<typeof makeParty> | null = null;
  let working = 0;
  const start = async () => {
    const { makeParty } = await import("./party.ts");
    return (party ??= makeParty(floor, shelf, reading));
  };

  /** The more agents work, the more it snows. When all are done, it stops. */
  async function snow() {
    const wanted =
      seasonIsOn() && !calm && new Date().getMonth() === 11 && working;
    if (!wanted) return party?.snow(0);
    (await start()).snow(5 + Math.min(working, MOST) * 1.5);
  }
  addEventListener("season", () => void snow());

  /** At midnight, or when the page is first seen on that day. Only once. */
  async function newYear() {
    const today = new Date();
    if (today.getMonth() || today.getDate() !== 1) return;
    const year = String(today.getFullYear());
    if (!seasonIsOn() || calm || document.hidden) return;
    if (localStorage.getItem("year") === year) return;
    localStorage.setItem("year", year);
    void snow();
    (await start()).show(year);
  }
  void newYear();
  setInterval(() => void newYear(), 1000);

  return {
    /** Hears how many agents are at work right now. */
    busy(count: number) {
      working = count;
      void snow();
    },
    shake: () => party?.shake(),
    /** The show on any day, by key. */
    async again() {
      const today = new Date();
      const next = today.getFullYear() + (today.getMonth() === 11 ? 1 : 0);
      (await start()).show(String(next));
    },
  };
}
export type Season = ReturnType<typeof makeSeason>;
