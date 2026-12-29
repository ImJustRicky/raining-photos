// node models/rack.mjs <folder> : makes the page's pictures of the rack from
// what models/rack.py has taken.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright-core";

const from = process.argv[2];
const read = (name) =>
  "data:image/png;base64," +
  readFileSync(join(from, `${name}.png`)).toString("base64");
const shelf = new URL("../public/shelf/", import.meta.url);
const NAMES = ["white", "black", "alone", "empty", "mask"];

const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage();
  const out = await page.evaluate(
    async ({ boards, cases }) => {
      const load = async (url) => {
        const image = new Image();
        image.src = url;
        await image.decode();
        return image;
      };
      const sheet = (w, h) => {
        const canvas = document.createElement("canvas");
        [canvas.width, canvas.height] = [w, h];
        const pen = canvas.getContext("2d", { willReadFrequently: true });
        pen.imageSmoothingQuality = "high";
        return [canvas, pen];
      };
      const points = (image) => {
        const [, pen] = sheet(image.width, image.height);
        pen.drawImage(image, 0, 0);
        return pen.getImageData(0, 0, image.width, image.height);
      };
      const file = (it, quality) => it.toDataURL("image/webp", quality);
      const out = {};

      // ---- the cases: 10 points for a millimetre, seen from 20 mm to the
      // left of them and from 116 mm above their foot
      const mm = 10;
      const [left, top, wide, high] = [190, 15, 190, 1150];
      const [strip, pen] = sheet(wide * cases.length, high);
      let shade;
      for (const [n, urls] of cases.entries()) {
        const all = [];
        for (const url of urls) all.push(points(await load(url)));
        const { width, height } = all[0];
        const [w, b, alone, empty, mask] = all.map((it) => it.data);
        shade ??= {
          width,
          height,
          sum: new Float32Array(width * height),
        };
        const it = pen.createImageData(width, height);
        // How bright the white card came out, in the middle of it.
        const mid = (600 * width + 270) * 4;
        const paper = (w[mid] - b[mid]) / 255;
        for (let y = 0; y < height; y++) {
          // The thin gap of the lid belongs to the case.
          let [first, last] = [width, -1];
          for (let x = 0; x < width; x++)
            if (mask[(y * width + x) * 4] > 127) {
              first = Math.min(first, x);
              last = x;
            }
          for (let x = 0; x < width; x++) {
            const i = (y * width + x) * 4;
            const within =
              x >= first && x <= last ? 1 : Math.min(1, mask[i] / 249);
            // How much of a card is seen here, and what lies on top of it.
            let seen = 0;
            for (let k = 0; k < 3; k++) seen += (w[i + k] - b[i + k]) / 765;
            const most = Math.max(b[i], b[i + 1], b[i + 2]) / 255;
            const cover = Math.min(1, Math.max(1 - seen / paper, most));
            for (let k = 0; k < 3; k++)
              it.data[i + k] = cover ? Math.min(255, b[i + k] / cover) : 0;
            // The even veil of the room over the card would only make its
            // writing pale. What is brighter than that stays.
            const veil = seen / paper > 0.9 ? 0.8 * (b[mid] / 255) : 0;
            it.data[i + 3] =
              Math.max(0, (cover - veil) / (1 - veil)) * within * 255;
            let [a, e] = [0, 0];
            for (let k = 0; k < 3; k++) {
              a += alone[i + k];
              e += empty[i + k];
            }
            // Behind the case itself it is as dark as beside it.
            shade.sum[y * width + x] += within > 0.01 ? -9 : 1 - a / e;
          }
        }
        pen.putImageData(it, n * wide - left, -top, left, top, wide, high);
      }
      out.cases = file(strip, 0.88);

      // ---- the shadow of one case on the wood
      const { width, height, sum } = shade;
      const [dark, brush] = sheet(width, height);
      const it = brush.createImageData(width, height);
      for (let y = 0; y < height; y++) {
        const row = sum.subarray(y * width, (y + 1) * width);
        let [a, z] = [0, 0];
        for (let x = 1; x < width; x++) {
          if (row[x] < -2 && row[x - 1] >= -2) a = x - 3;
          if (row[x - 1] < -2 && row[x] >= -2) z = x + 2;
        }
        for (let x = 0; x < width; x++) {
          let v = row[x];
          if (z && x > a && x < z)
            v = row[a] + ((row[z] - row[a]) * (x - a)) / (z - a);
          const side = Math.min(1, x / 170, (width - 1 - x) / 170);
          const edge = side * side * (3 - 2 * side) * Math.min(1, y / 30);
          it.data[(y * width + x) * 4 + 3] =
            255 * Math.max(0, Math.min(1, (1.2 * v) / cases.length)) * edge;
        }
      }
      brush.putImageData(it, 0, 0);
      const [small, tiny] = sheet(width * 0.4, height * 0.4);
      tiny.drawImage(dark, 0, 0, small.width, small.height);
      out.shade = file(small, 0.8);

      // ---- the boards: 8 points for a millimetre, 3 rows
      const frame = await load(boards);
      const m = 8;
      const cut = (x, y, w, h, scale, quality) => {
        const [canvas, pen] = sheet(
          Math.round(w * m * scale),
          Math.round(h * m * scale),
        );
        pen.drawImage(
          frame,
          x * m,
          y * m,
          w * m,
          h * m,
          0,
          0,
          canvas.width,
          canvas.height,
        );
        return file(canvas, quality);
      };
      out.cut = {
        top: cut(0, 4, 429, 15, 1, 0.82),
        corner: cut(429, 4, 9, 15, 1, 0.85),
        rows: cut(9, 19, 420, 268, 1, 0.74),
        left: cut(0, 19, 9, 268, 1, 0.82),
        right: cut(429, 19, 9, 268, 1, 0.82),
      };
      return out;
    },
    {
      boards: read("boards"),
      cases: [0, 1, 2].map((i) => NAMES.map((name) => read(`${i}-${name}`))),
    },
  );
  const { cases, shade, cut } = out;
  for (const [name, url] of Object.entries({ cases, shade, ...cut })) {
    const bytes = Buffer.from(url.split(",")[1], "base64");
    writeFileSync(new URL(`${name}.webp`, shelf), bytes);
    console.log(name, Math.round(bytes.length / 1024), "KB");
  }
} finally {
  await browser.close();
}
