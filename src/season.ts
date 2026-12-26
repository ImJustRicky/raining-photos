import type { makeParty } from "./party.ts";

type Party = "snow" | "fireworks";

/** What is celebrated on this day, if anything. */
export function partyOn(day: Date): Party | null {
  const month = day.getMonth();
  const date = day.getDate();
  if ((month === 11 && date === 31) || (month === 0 && date === 1))
    return "fireworks";
  return month === 11 ? "snow" : null;
}

export const seasonIsOn = () => localStorage.getItem("party") !== "no";
export const turnSeason = (on: boolean) =>
  localStorage.setItem("party", on ? "yes" : "no");

/** Decides when something silly happens over the page. */
export function makeSeason(
  floor: HTMLCanvasElement,
  calm: boolean,
  shelf: () => boolean,
  reading: () => boolean,
) {
  let party: ReturnType<typeof makeParty> | null = null;
  const start = async () => {
    const { makeParty } = await import("./party.ts");
    return (party ??= makeParty(floor, shelf, reading));
  };
  /** In December the next year is the one to look forward to. */
  const year = () => {
    const today = new Date();
    return today.getFullYear() + (today.getMonth() === 11 ? 1 : 0);
  };
  const today = () =>
    seasonIsOn() && !calm && !document.hidden ? partyOn(new Date()) : null;

  async function open() {
    const kind = today();
    if (kind === "snow") (await start()).snow(18);
    if (kind === "fireworks") (await start()).show(year());
  }
  void open();

  // Whoever still has the page open at midnight sees the year change.
  let now = new Date().getFullYear();
  setInterval(() => {
    if (document.hidden || now === new Date().getFullYear()) return;
    now = new Date().getFullYear();
    void open();
  }, 1000);

  let next: Party | null = null;
  return {
    async fell() {
      const kind = today();
      if (kind === "snow") (await start()).snow(9);
      if (kind === "fireworks") (await start()).rocket();
    },
    shake: () => party?.shake(),
    /** On any day, by key: one after the other. */
    async again() {
      const kind = next ?? partyOn(new Date()) ?? "snow";
      next = kind === "snow" ? "fireworks" : "snow";
      const here = await start();
      if (kind === "snow") here.snow(18);
      else here.show(year());
    },
  };
}
export type Season = ReturnType<typeof makeSeason>;
