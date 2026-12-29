// node models/prints.mjs : draws everything that is printed on the player.
// A browser draws it, because it sets type well. Our own design, no real maker.
import { readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";

const root = new URL("..", import.meta.url);
const plan = JSON.parse(readFileSync(new URL("src/machine/prints.json", root)));
const sizes = JSON.parse(readFileSync(new URL("src/machine/sizes.json", root)));
const font = readFileSync(
  new URL(
    "node_modules/@fontsource-variable/schibsted-grotesk/files/schibsted-grotesk-latin-wght-normal.woff2",
    root,
  ),
).toString("base64");

function draw({ plan, sizes }) {
  const n = 2048;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = n;
  const c = canvas.getContext("2d");
  /** Draw in millimetres, y up, in one area of the sheet. */
  const area = (name, work) => {
    const { from = [0, 0, 1, 1], to } = plan[name];
    const [x0, y0, x1, y1] = from;
    const [u0, v0, u1, v1] = to.map((v) => v * n);
    c.save();
    c.beginPath();
    c.rect(u0, n - v1, u1 - u0, v1 - v0);
    c.clip();
    c.setTransform(
      (u1 - u0) / (x1 - x0),
      0,
      0,
      (v1 - v0) / (y1 - y0),
      u0,
      n - v1,
    );
    c.translate(-x0, y1);
    work();
    c.restore();
  };
  const text = (
    words,
    x,
    y,
    high,
    { bold = 600, space = 0, align = "left", ink = "#1b1c1e", wide = 100 } = {},
  ) => {
    c.save();
    c.translate(x, -y);
    c.scale(0.05 * (wide / 100), 0.05);
    c.font = `${bold} ${high * 20 * 1.4}px Grotesk`;
    c.letterSpacing = `${space * 20}px`;
    c.textAlign = align;
    c.fillStyle = ink;
    c.fillText(words, 0, 0);
    c.restore();
  };
  const line = (x0, y0, x1, y1, w = 0.12, ink = "#1b1c1e") => {
    c.strokeStyle = ink;
    c.lineWidth = w;
    c.beginPath();
    c.moveTo(x0, -y0);
    c.lineTo(x1, -y1);
    c.stroke();
  };
  area("front", () => {
    text("RAIN", -49.6, 35.6, 3.1, { bold: 800, space: 0.28 });
    text("STEREO", 49.6, 36.3, 1.25, { align: "right", space: 0.3 });
    // Which way the tape runs, under the window.
    text("CASSETTE PLAYER", -35.2, -4.2, 1.25, { space: 0.3 });
    line(9, -3.6, 31, -3.6, 0.16);
    c.fillStyle = "#c8501f";
    c.beginPath();
    c.moveTo(31, 2.8 + 0);
    c.lineTo(33.4, 3.6);
    c.lineTo(31, 4.4);
    c.fill();
    const { keys, counter, light } = sizes;
    ["EJECT", "REWIND", "PLAY", "F.FWD", "STOP"].forEach((name, i) =>
      text(name, keys.left + i * keys.pitch + keys.wide / 2, -33.7, 1, {
        align: "center",
        space: 0.16,
        ink: i === 2 ? "#b8451a" : "#1b1c1e",
      }),
    );
    text("RP-11", -49.6, -27.4, 2.1, { bold: 700, space: 0.12 });
    text("AUTO STOP", -36.4, -27.4, 1.05, { space: 0.2 });
    text("BATT", light.x - 2, light.y - 0.34, 0.9, {
      align: "right",
      space: 0.14,
    });
    text("TAPE", counter.x, -25.3, 0.9, { align: "center", space: 0.14 });
    text("RESET", counter.reset.x - 0.2, -25.3, 0.8, {
      align: "center",
      space: 0.06,
      wide: 90,
    });
  });
  area("back", () => {
    c.fillStyle = "#b9bab6";
    c.beginPath();
    c.roundRect(-24, -28, 60, 28, 0.8);
    c.fill();
    c.strokeStyle = "#2a2b2d";
    c.lineWidth = 0.18;
    c.beginPath();
    c.roundRect(-23, -27, 58, 26, 0.4);
    c.stroke();
    text("RAIN", -20.6, 20.6, 3.4, { bold: 800, space: 0.3 });
    text("STEREO CASSETTE PLAYER", 32.6, 21.9, 1.25, {
      align: "right",
      space: 0.18,
    });
    text("MODEL RP-11", 32.6, 19.6, 1.25, { align: "right", space: 0.18 });
    line(-20.6, 18, 32.6, 18);
    [
      ["Power", "3 V  ⎓  two 1.5 V cells"],
      ["Tape speed", "4.76 cm/s"],
      ["Headphones", "3.5 mm, 16–32 Ω"],
      ["Serial no.", "004 713"],
    ].forEach(([a, b], i) => {
      text(a, -20.6, 14.7 - i * 2.9, 1.15, { bold: 500 });
      text(b, -6.6, 14.7 - i * 2.9, 1.15, { bold: 700 });
    });
    line(-20.6, 3.9, 32.6, 3.9);
    text("Open source. Take it apart: four screws.", -20.6, 1.9, 1.05, {
      bold: 500,
    });
    // Bars that mean nothing.
    for (let i = 0, x = 18; x < 32.4; i++) {
      const w = [0.2, 0.5, 0.3, 0.7][(i * 7 + (i >> 2)) % 4];
      c.fillStyle = "#1b1c1e";
      c.fillRect(x, -14.8, w, 7);
      x += w + [0.3, 0.5, 0.25][(i * 5) % 3];
    }
  });
  area("right", () => {
    const pale = { ink: "#c9cac6", align: "center", space: 0.16 };
    const { jack, volume } = sizes;
    text("PHONES", jack.y, 15, 1.3, pale);
    text("VOLUME", volume.y, 15, 1.3, pale);
    text("0", volume.y - 11.6, 8.6, 1.3, pale);
    text("10", volume.y + 11.4, 8.6, 1.3, pale);
  });
  // White print on the board: what belongs where.
  area("board", () => {
    const pale = { ink: "#ddd6c4", bold: 600 };
    const ring = (x, y, r) => {
      c.strokeStyle = "#ddd6c4";
      c.lineWidth = 0.14;
      c.beginPath();
      c.arc(x, -y, r, 0, 7);
      c.stroke();
    };
    // Copper on the other side shines through as darker ways.
    c.strokeStyle = "#5a3513aa";
    c.lineWidth = 0.9;
    c.lineJoin = "round";
    for (const way of [
      [
        [-24, 24],
        [-21, 24],
        [-19, 22],
        [-19, 16.5],
      ],
      [
        [-23, 30],
        [-8, 30],
        [-6, 28],
        [-1, 28],
      ],
      [
        [-9, 21],
        [-7, 19],
        [-7, 16.5],
      ],
      [
        [-23.5, 20.5],
        [-15, 20.5],
        [-13, 23],
      ],
      [
        [-9, 26],
        [-2, 26],
        [2, 30],
        [2, 34],
      ],
      [
        [-22, 34.6],
        [-9, 34.6],
      ],
    ]) {
      c.beginPath();
      way.forEach(([x, y], i) => c[i ? "lineTo" : "moveTo"](x, -y));
      c.stroke();
    }
    ring(-22.6, 18.4, 2.35);
    ring(-17.6, 18.2, 2.35);
    ring(-5.4, 31.4, 2.85);
    ring(0.9, 32.6, 2.05);
    text("C1", -24.9, 21.3, 0.95, pale);
    text("C2", -20.1, 21.1, 0.95, pale);
    text("C3", -9.9, 32.6, 0.95, pale);
    text("IC1", -19.4, 21.5, 0.95, { ...pale, align: "right" });
    text("R4", -9, 16.4, 0.95, pale);
    text("VR1", -3.6, 23.9, 0.95, pale);
    text("RAIN-11 B", -24.6, 15.4, 0.95, pale);
  });
  area("sticker", () => {
    c.fillStyle = "#e9e4d2";
    c.fillRect(-47, 18, 14, 5);
    text("004713 R", -45.3, -21.6, 1.9, { bold: 600, space: 0.12 });
  });
  // The wrap of a battery: x along it, 44.5 mm, y once round, 32.7 mm.
  {
    const [u0, v0, u1, v1] = plan.cell.to.map((v) => v * n);
    c.save();
    c.beginPath();
    c.rect(u0, n - v1, u1 - u0, v1 - v0);
    c.clip();
    c.setTransform((u1 - u0) / 44.5, 0, 0, (v1 - v0) / 32.7, u0, n - v1);
    c.fillStyle = "#23413d";
    c.fillRect(0, 0, 45, 33);
    c.fillStyle = "#d9d4c4";
    c.fillRect(35, 0, 9.5, 33);
    c.fillStyle = "#c8501f";
    c.fillRect(33.4, 0, 1.6, 33);
    c.fillRect(0, 0, 2.5, 33);
    // The name twice, so that it is seen from all sides.
    for (const y of [16.35, 0, 32.7]) {
      c.save();
      c.translate(0, y);
      text("DROPLET", 4.6, -1.9, 3.6, {
        bold: 800,
        ink: "#e9e4d4",
        space: 0.24,
      });
      text("ALKALINE  ·  1.5 V  ·  AAA", 4.8, -4.6, 1.3, {
        ink: "#d9d4c4",
        space: 0.16,
      });
      text("+", 38.2, -1.6, 4.4, { bold: 700 });
      c.restore();
    }
    for (const y of [8.2, 24.5]) {
      c.save();
      c.translate(0, y);
      text(
        "Do not burn, open or charge.  Best before 03 / 2031",
        4.8,
        0.4,
        0.8,
        { bold: 500, ink: "#b9b9a9" },
      );
      c.restore();
    }
    c.restore();
  }
  return canvas.toDataURL("image/webp", 0.9);
}

const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage();
  await page.setContent(
    `<style>@font-face{font-family:Grotesk;font-weight:400 900;src:url(data:font/woff2;base64,${font})}</style>`,
  );
  await page.evaluate(() =>
    Promise.all(
      [500, 600, 700, 800].map((w) => document.fonts.load(`${w} 20px Grotesk`)),
    ),
  );
  const data = await page.evaluate(draw, { plan, sizes });
  const file = Buffer.from(data.split(",")[1], "base64");
  writeFileSync(new URL("public/player/prints.webp", root), file);
  console.log("prints", Math.round(file.length / 1024), "KB");
} finally {
  await browser.close();
}
