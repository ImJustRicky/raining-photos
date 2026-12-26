import type { Photo } from "../server/store.ts";
import { inkOn, paperOf } from "./papers.ts";

const FONT = '"Schibsted Grotesk Variable", system-ui, sans-serif';
const EDGE = 0.085;
const LINE = 0.092;
const MESSAGE = 0.074;
const MOST_LINES = 5;
const measure = document.createElement("canvas").getContext("2d")!;

/** Size of a sheet in the world, and where the picture lies on it. */
export function layoutOf(
  photo: Photo,
  picture: { width: number; height: number } | null,
) {
  if (!picture)
    return { width: 1.5, height: 1.1, picture: null, edge: 0.12 } as const;
  const shape = picture.width / picture.height;
  const wide = Math.min(2, 1.62 * shape);
  const high = wide / shape;
  const width = Math.max(wide, 1.2) + EDGE * 2;
  // Measured large, because browsers round small letters.
  measure.font = `520 ${MESSAGE * 1000}px ${FONT}`;
  const lines = photo.message
    ? linesOf(measure, photo.message, (width - EDGE * 2) * 1000, MOST_LINES)
        .length
    : 0;
  return {
    width,
    height: high + EDGE + (lines ? 0.2 + lines * LINE + 0.02 : 0.22),
    picture: { x: (width - wide) / 2, y: EDGE, width: wide, height: high },
    edge: Math.max(EDGE, 0.085),
  } as const;
}

export type Layout = ReturnType<typeof layoutOf>;

function linesOf(
  pen: CanvasRenderingContext2D,
  text: string,
  width: number,
  most: number,
) {
  const lines: string[] = [];
  let line = "";
  const words = text.split(" ");
  for (const [index, word] of words.entries()) {
    const longer = line ? `${line} ${word}` : word;
    if (pen.measureText(longer).width <= width || !line) {
      line = longer;
      continue;
    }
    if (lines.length === most - 1) {
      line = `${line} ${words.slice(index).join(" ")}`;
      break;
    }
    lines.push(line);
    line = word;
  }
  lines.push(line);
  return lines.map((line) => fitted(pen, line, width));
}

function fitted(pen: CanvasRenderingContext2D, text: string, width: number) {
  if (pen.measureText(text).width <= width) return text;
  let short = text;
  while (short && pen.measureText(`${short}…`).width > width)
    short = short.slice(0, -1);
  return `${short.trimEnd()}…`;
}

/** Prints the front of a sheet. `longest` is the length of its longest side. */
export function print(
  photo: Photo,
  picture: ImageBitmap | null,
  layout: Layout,
  longest: number,
) {
  const canvas = document.createElement("canvas");
  const scale = longest / Math.max(layout.width, layout.height);
  canvas.width = Math.round(layout.width * scale);
  canvas.height = Math.round(layout.height * scale);
  const pen = canvas.getContext("2d")!;
  pen.scale(scale, scale);
  pen.imageSmoothingQuality = "high";
  const paper = paperOf(photo.paper);
  pen.fillStyle = paper;
  pen.fillRect(0, 0, layout.width, layout.height);
  pen.fillStyle = inkOn(paper);
  pen.textBaseline = "alphabetic";

  const left = layout.edge;
  const room = layout.width - left * 2;
  const font = (weight: number, size: number) =>
    (pen.font = `${weight} ${size}px ${FONT}`);

  if (!layout.picture || !picture) {
    font(820, 0.14);
    pen.fillText(fitted(pen, photo.agent, room), left, 0.23);
    font(480, 0.075);
    pen.fillText(fitted(pen, photo.job, room), left, 0.335);
    font(560, 0.105);
    linesOf(pen, photo.message, room, 4).forEach((line, index) =>
      pen.fillText(line, left, 0.56 + index * 0.13),
    );
    return canvas;
  }

  const { x, y, width, height } = layout.picture;
  pen.drawImage(picture, x, y, width, height);

  const top = y + height;
  font(480, 0.066);
  const time = new Date(photo.at).toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });
  const clock = pen.measureText(time).width;
  pen.fillText(time, layout.width - left - clock, top + 0.145);
  font(820, 0.108);
  const name = fitted(pen, photo.agent, room - clock - 0.08);
  pen.fillText(name, left, top + 0.145);
  const after = pen.measureText(name).width + 0.06;
  font(480, 0.066);
  const rest = room - after - clock - 0.08;
  if (photo.job && rest > 0.3)
    pen.fillText(fitted(pen, photo.job, rest), left + after, top + 0.145);
  font(520, MESSAGE);
  if (photo.message)
    linesOf(pen, photo.message, room, MOST_LINES).forEach((line, index) =>
      pen.fillText(line, left, top + 0.265 + index * LINE),
    );
  return canvas;
}
