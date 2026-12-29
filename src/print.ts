import { size } from "./machine/size.ts";
import type { Photo } from "../server/store.ts";
import { inkOn, paperOf } from "./papers.ts";

const FONT = '"Schibsted Grotesk Variable", system-ui, sans-serif';
const EDGE = 0.085;
/** Letters are measured this much larger, because browsers round small ones. */
const LARGE = 1000;
const measure = document.createElement("canvas").getContext("2d")!;

type Style = { weight: number; size: number; line: number };
type Row = Style & { text: string; x: number; y: number };
const NAME: Style = { weight: 820, size: 0.108, line: 0.118 };
const SMALL: Style = { weight: 480, size: 0.066, line: 0.086 };
const MESSAGE: Style = { weight: 520, size: 0.074, line: 0.092 };
const NOTE_NAME: Style = { weight: 820, size: 0.14, line: 0.15 };
const NOTE: Style = { weight: 560, size: 0.105, line: 0.13 };

const fontOf = ({ weight, size }: Style, times = 1) =>
  `${weight} ${size * times}px ${FONT}`;

function widthOf(text: string, style: Style) {
  measure.font = fontOf(style, LARGE);
  return measure.measureText(text).width / LARGE;
}

/** Breaks a text so that all of it can be read, also without any spaces. */
function linesOf(text: string, style: Style, width: number) {
  const lines: string[] = [];
  let line = "";
  for (let word of text.split(" ").filter(Boolean)) {
    const longer = line ? `${line} ${word}` : word;
    if (widthOf(longer, style) <= width) {
      line = longer;
      continue;
    }
    if (line) lines.push(line);
    while (widthOf(word, style) > width) {
      let end = word.length - 1;
      while (end > 1 && widthOf(word.slice(0, end), style) > width) end--;
      lines.push(word.slice(0, end));
      word = word.slice(end);
    }
    line = word;
  }
  if (line) lines.push(line);
  return lines;
}

const timeOf = (at: number) =>
  new Date(at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

/** Everything that is written on a sheet, below `top`. The paper grows with it. */
function writingOf(photo: Photo, width: number, left: number, top: number) {
  const rows: Row[] = [];
  const room = width - left * 2;
  const isNote = !photo.file;
  let y = top;
  const write = (text: string, style: Style, wide = room) => {
    for (const line of linesOf(text, style, wide)) {
      y += style.line;
      rows.push({ ...style, text: line, x: left, y });
    }
  };
  const time = photo.at && !isNote ? timeOf(photo.at) : "";
  const clock = time ? widthOf(time, SMALL) : 0;
  const name = isNote ? NOTE_NAME : NAME;
  y += isNote ? 0.08 : 0.027;
  write(photo.agent, name, room - (clock ? clock + 0.08 : 0));
  if (time)
    rows.push({
      ...SMALL,
      text: time,
      x: width - left - clock,
      y: top + 0.145,
    });
  const last = rows.findLast(({ size }) => size === name.size);
  const after = last ? widthOf(last.text, name) + 0.06 : 0;
  const beside =
    !isNote &&
    last &&
    widthOf(photo.job, SMALL) <= room - after - (clock ? clock + 0.08 : 0);
  if (photo.job && beside)
    rows.push({ ...SMALL, text: photo.job, x: left + after, y });
  else if (photo.job) {
    y += 0.012;
    write(photo.job, SMALL);
  }
  if (photo.message) {
    y += isNote ? 0.09 : 0.028;
    write(photo.message, isNote ? NOTE : MESSAGE);
  }
  return { rows, bottom: y };
}

/** Size of a sheet in the world, and what lies where on it. */
export function layoutOf(
  photo: Photo,
  picture: { width: number; height: number } | null,
) {
  if (photo.tape)
    return {
      width: size.cassette.width / 100,
      height: size.cassette.height / 100,
      picture: null,
      rows: [],
    };
  if (!picture) {
    const { rows, bottom } = writingOf(photo, 1.5, 0.12, 0);
    const height = Math.max(1.1, bottom + 0.12);
    return { width: 1.5, height, picture: null, rows };
  }
  const shape = picture.width / picture.height;
  const wide = Math.min(2, 1.62 * shape);
  const high = wide / shape;
  const width = Math.max(wide, 1.2) + EDGE * 2;
  const { rows, bottom } = writingOf(photo, width, EDGE, EDGE + high);
  return {
    width,
    height: bottom + 0.08,
    picture: { x: (width - wide) / 2, y: EDGE, width: wide, height: high },
    rows,
  };
}

export type Layout = ReturnType<typeof layoutOf>;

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
  if (layout.picture && picture) {
    const { x, y, width, height } = layout.picture;
    pen.drawImage(picture, x, y, width, height);
  }
  pen.fillStyle = inkOn(paper);
  for (const row of layout.rows) {
    pen.font = fontOf(row);
    pen.fillText(row.text, row.x, row.y);
  }
  return canvas;
}
