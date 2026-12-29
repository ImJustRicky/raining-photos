import type { Photo } from "../server/store.ts";
import { inkOn, paperOf } from "./papers.ts";
import { time } from "./deck.ts";

/** The label's own measures on a cassette, in millimetres. */
const [WIDE, HIGH] = [88, 42.2];
const FONT = '"Schibsted Grotesk Variable", sans-serif';

/**
 * Both labels of a cassette in one picture, side A above side B. The hole in
 * the middle is not drawn: the paper itself has it.
 */
export function labels(
  photo: Pick<Photo, "paper" | "agent" | "tape" | "at">,
  wide = 1024,
) {
  const canvas = document.createElement("canvas");
  canvas.width = wide;
  canvas.height = Math.round((wide * HIGH * 2) / WIDE);
  const c = canvas.getContext("2d")!;
  const scale = wide / WIDE;
  const color = paperOf(photo.paper);
  const tape = photo.tape!;

  /** Writes smaller first, and only then leaves out the last words. */
  function words(
    text: string,
    x: number,
    y: number,
    high: number,
    bold: number,
    most: number,
    align: CanvasTextAlign = "left",
  ) {
    c.textAlign = align;
    const set = (size: number) => {
      c.font = `${bold} ${size}px ${FONT}`;
      return c.measureText(short).width;
    };
    let short = text.replaceAll("_", " ").trim();
    const wide = set(high);
    const size = Math.max(high * 0.76, Math.min(high, (high * most) / wide));
    while (short.length > 2 && set(size) > most) {
      const cut = short.replace(/[\s,;:.–-]+\S*…?$/, "");
      // One very long word is cut in the middle of it.
      short = `${cut.length > 8 && cut !== short ? cut : short.slice(0, -2)}…`;
    }
    c.fillText(short, x, y);
  }

  for (const [side, letter] of ["A", "B"].entries()) {
    c.setTransform(scale, 0, 0, scale, 0, side * HIGH * scale);
    c.fillStyle = "#f3efe2";
    c.fillRect(0, 0, WIDE, HIGH);
    // Lines to write on, as every label has them.
    c.fillStyle = "#26272a48";
    c.fillRect(4, 6.5, WIDE - 8, 0.14);
    c.fillStyle = color;
    c.fillRect(0, 13.5, WIDE, 18.7);
    c.fillRect(0, 33.2, WIDE, 0.8);
    c.fillStyle = "#202124";
    const day = new Date(photo.at).toLocaleDateString("en", {
      day: "numeric",
      month: "short",
    });
    words(photo.agent, 9, 5.1, 3, 650, 50);
    words(day, WIDE - 9, 5.1, 3, 600, 18, "right");
    // The title stands where the window of the player shows it.
    words(tape.title, 9.4, 11.8, 5, 780, WIDE - 18.8);
    words("NORMAL POSITION", 9, 39.3, 2.1, 600, 34);
    words(`SIDE ${letter}`, WIDE - 9, 39.3, 2.1, 700, 20, "right");
    c.fillStyle = inkOn(color);
    words(letter, 6.8, 26, 9, 800, 12, "center");
    words(time(tape.duration ?? NaN), WIDE - 6.7, 24, 3.7, 700, 11, "center");
  }
  return canvas;
}
