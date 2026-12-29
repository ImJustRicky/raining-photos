export type Quality = "light" | "medium" | "high";
const weak = matchMedia("(max-width: 600px), (prefers-reduced-motion: reduce)");
const ORDER: Quality[] = ["light", "medium", "high"];
/** One draft of the player may take so many milliseconds, or less is drawn. */
export const FASTEST = 9;
let level: Quality = "high";
let frames: number[] = [];

const chosen = () =>
  ORDER.find((it) => it === localStorage.getItem("quality")) ?? null;
/** Whether the page may find the level by itself. */
export const allowed = () => !weak.matches && !chosen();

export function quality(): Quality {
  return weak.matches ? "light" : (chosen() ?? level);
}
/** Only ever goes down: a picture that changes back and forth is worse. */
export function settle(to: Quality) {
  if (ORDER.indexOf(to) >= ORDER.indexOf(level)) return false;
  level = to;
  frames = [];
  return true;
}
/** Hears how long each picture took. Says so when there should be less. */
export function measureFrame(ms: number) {
  // Waking up and coming back from another window don't count.
  if (ms < 4 || ms > 160 || document.hidden || !allowed()) return false;
  frames.push(ms);
  if (frames.length < 80) return false;
  frames.sort((a, b) => a - b);
  const middle = frames[48]!;
  frames = [];
  if (middle > 24) return settle(level === "high" ? "medium" : "light");
  return middle > 18.5 && level === "high" && settle("medium");
}
