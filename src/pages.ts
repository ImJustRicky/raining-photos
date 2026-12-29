import { hidden } from "./hide.ts";
import type { Photo } from "../server/store.ts";
import { inkOn, paperOf } from "./papers.ts";

const FONT = '"Schibsted Grotesk Variable", system-ui, sans-serif';
export const PAGE = { width: 2.6, height: 2.9 };
const SCALE = 520;
const WIDE = PAGE.width * SCALE;
const HIGH = PAGE.height * SCALE;
const INK = "#26241f";
const PALE = "#77726a";
/** Room for the holes on the inside, and a little air on the outside. */
const INSIDE = 150;
const OUTSIDE = 80;
const TOP = 128;
const ON_PAGE = 2;

type Pen = CanvasRenderingContext2D;
export type Spot = {
  photo: Photo;
  x: number;
  y: number;
  width: number;
  height: number;
};
export type Page = { title?: string; photos: Photo[]; spots: Spot[] };

export const dayOf = (at: number) =>
  new Date(at).toLocaleDateString([], {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
export const timeOf = (at: number) =>
  new Date(at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

/** From when to when, without saying the same day twice. */
export function spanOf(photos: Photo[]) {
  const from = photos[0]!.at;
  const to = photos.at(-1)!.at;
  if (dayOf(from) !== dayOf(to)) return `${dayOf(from)} to ${dayOf(to)}`;
  const times =
    timeOf(from) === timeOf(to)
      ? timeOf(from)
      : `${timeOf(from)} to ${timeOf(to)}`;
  return `${dayOf(from)}, ${times}`;
}

/** A title page, then two photos on each, and every day begins a page. */
export function pagesOf(name: string, photos: Photo[]) {
  const pages: Page[] = [{ title: name, photos, spots: [] }];
  for (const photo of photos) {
    const page = pages.at(-1)!;
    const fits =
      !page.title &&
      page.photos.length < ON_PAGE &&
      dayOf(page.photos[0]!.at) === dayOf(photo.at);
    if (fits) page.photos.push(photo);
    else pages.push({ photos: [photo], spots: [] });
  }
  return pages;
}

export function linesOf(pen: Pen, text: string, width: number) {
  const lines: string[] = [];
  let line = "";
  for (let word of text.split(" ").filter(Boolean)) {
    const longer = line ? `${line} ${word}` : word;
    if (pen.measureText(longer).width <= width) {
      line = longer;
      continue;
    }
    if (line) lines.push(line);
    while (pen.measureText(word).width > width && word.length > 1) {
      let end = word.length - 1;
      while (end > 1 && pen.measureText(word.slice(0, end)).width > width)
        end--;
      lines.push(word.slice(0, end));
      word = word.slice(end);
    }
    line = word;
  }
  if (line) lines.push(line);
  return lines;
}

export function blank() {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(WIDE);
  canvas.height = Math.round(HIGH);
  return canvas;
}

function paper(pen: Pen, right: boolean) {
  pen.fillStyle = "#faf6ec";
  pen.fillRect(0, 0, WIDE, HIGH);
  // The page dips towards the rings.
  const edge = right ? 0 : WIDE;
  const dip = pen.createLinearGradient(edge, 0, right ? 260 : WIDE - 260, 0);
  dip.addColorStop(0, "rgb(70 55 30 / 20%)");
  dip.addColorStop(0.35, "rgb(70 55 30 / 6%)");
  dip.addColorStop(1, "rgb(70 55 30 / 0%)");
  pen.fillStyle = dip;
  pen.fillRect(0, 0, WIDE, HIGH);
  for (const y of HOLES) {
    const at = HIGH / 2 - y * SCALE;
    const x = right ? HOLE * SCALE : WIDE - HOLE * SCALE;
    pen.fillStyle = "#8f8a80";
    pen.beginPath();
    pen.arc(x, at, 15, 0, 7);
    pen.fill();
    pen.strokeStyle = "rgb(0 0 0 / 22%)";
    pen.lineWidth = 3;
    pen.beginPath();
    pen.arc(x, at, 15, 3.4, 6);
    pen.stroke();
  }
}

/** Where the rings go through, from the middle, and from the inner edge. */
export const HOLES = [0.75, -0.75];
export const HOLE = 0.12;

function shadowed(pen: Pen, draw: () => void) {
  pen.save();
  pen.shadowColor = "rgb(50 38 16 / 38%)";
  pen.shadowBlur = 16;
  pen.shadowOffsetY = 6;
  draw();
  pen.restore();
}

/** Little paper corners that hold a photo. */
function corners(pen: Pen, wide: number, high: number) {
  const size = 40;
  for (const [x, y] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ] as const) {
    const at = [(x * wide) / 2 + x * 5, (y * high) / 2 + y * 5] as const;
    shadowed(pen, () => {
      pen.shadowBlur = 5;
      pen.shadowOffsetY = 2;
      pen.fillStyle = "#e9e1cd";
      pen.beginPath();
      pen.moveTo(at[0], at[1]);
      pen.lineTo(at[0] - x * size, at[1]);
      pen.lineTo(at[0], at[1] - y * size);
      pen.fill();
    });
  }
}

/** Always the same small lean for the same photo, as if stuck in by hand. */
const leanOf = (id: string) =>
  (((id.charCodeAt(0) + id.charCodeAt(5) * 7) % 11) - 5) * 0.0022;

export type Pictures = Map<string, ImageBitmap | null>;

/** Draws a page. Pictures that are still on their way are left out. */
export function drawPage(
  canvas: HTMLCanvasElement,
  page: Page,
  right: boolean,
  pictures: Pictures,
) {
  const pen = canvas.getContext("2d")!;
  pen.setTransform(1, 0, 0, 1, 0, 0);
  pen.textAlign = "left";
  pen.imageSmoothingQuality = "high";
  paper(pen, right);
  const left = right ? INSIDE : OUTSIDE;
  const room = WIDE - INSIDE - OUTSIDE;

  if (page.title) {
    pen.fillStyle = INK;
    pen.font = `800 104px ${FONT}`;
    const lines = linesOf(pen, page.title, room);
    let y = HIGH * 0.36 - lines.length * 50;
    for (const line of lines) pen.fillText(line, left, (y += 112));
    pen.fillStyle = PALE;
    pen.font = `460 40px ${FONT}`;
    y += 26;
    const count = page.photos.length;
    const jobs = [
      ...new Set(page.photos.map(({ job }) => job).filter(Boolean)),
    ];
    for (const text of [
      jobs.slice(-3).join(", "),
      hidden ? "" : `${count} ${count === 1 ? "photo" : "photos"}`,
      spanOf(page.photos),
    ])
      for (const line of linesOf(pen, text, room))
        pen.fillText(line, left, (y += 56));
    return;
  }

  pen.fillStyle = PALE;
  pen.font = `460 32px ${FONT}`;
  pen.fillText(dayOf(page.photos[0]!.at), left, 78);

  const slot = (HIGH - TOP - 60) / ON_PAGE;
  page.spots = page.photos.map((photo, index) => {
    const top = TOP + index * slot;
    pen.font = `500 32px ${FONT}`;
    const time = timeOf(photo.at);
    const clock = pen.measureText(time).width + 26;
    const lines = linesOf(pen, photo.message, room - clock);
    const text = photo.file ? Math.max(1, lines.length) * 41 + 26 : 0;
    const high = slot - text - 40;
    const picture = pictures.get(photo.id);
    const shape = picture ? picture.width / picture.height : 1.5;
    const width = Math.min(room, high * shape);
    const height = width / shape;
    const x = left + (room - width) / 2;
    const y = top + (high - height) / 2;

    pen.save();
    pen.translate(x + width / 2, y + height / 2);
    pen.rotate(leanOf(photo.id));
    if (!photo.file) {
      const card = paperOf(photo.paper);
      shadowed(pen, () => {
        pen.fillStyle = card;
        pen.fillRect(-width / 2, -height / 2, width, height);
      });
      pen.fillStyle = inkOn(card);
      pen.font = `560 44px ${FONT}`;
      linesOf(pen, photo.message, width - 90).forEach((line, turn) =>
        pen.fillText(line, 45 - width / 2, 90 - height / 2 + turn * 58),
      );
      pen.font = `460 32px ${FONT}`;
      pen.fillText(time, 45 - width / 2, height / 2 - 40);
    } else if (picture) {
      shadowed(pen, () => {
        pen.fillStyle = "#fff";
        pen.fillRect(-width / 2, -height / 2, width, height);
      });
      const rim = 11;
      pen.drawImage(
        picture,
        rim - width / 2,
        rim - height / 2,
        width - rim * 2,
        height - rim * 2,
      );
      corners(pen, width, height);
    }
    pen.restore();

    if (photo.file) {
      let line = Math.max(y + height, top + high * 0.5) + 56;
      pen.fillStyle = PALE;
      pen.font = `500 32px ${FONT}`;
      const start = left + Math.max(0, (room - width) / 2 - 0);
      const fits = lines.every(
        (one) => start + clock + pen.measureText(one).width <= left + room,
      );
      const from = fits ? start : left;
      pen.fillText(time, from, line);
      pen.fillStyle = INK;
      for (const one of lines) {
        pen.fillText(one, from + clock, line);
        line += 41;
      }
    }
    return {
      photo,
      x: (x + width / 2) / SCALE,
      y: (y + height / 2) / SCALE,
      width: width / SCALE,
      height: height / SCALE,
    };
  });
}
