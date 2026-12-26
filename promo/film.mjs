/**
 * Films the page for the readme. Needs ffmpeg, and a page with nothing on it
 * that does not look for agents: rain agents off.
 */
import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";

const address = process.argv[2];
if (!address) throw new Error("Say where the page runs.");
const folder = mkdtempSync(join(tmpdir(), "rain-film-"));
mkdirSync("docs", { recursive: true });
const browser = await chromium.launch({
  channel: "chrome",
  args: ["--mute-audio", "--use-angle=metal", "--ignore-gpu-blocklist"],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const share = async (photo) =>
  fetch(`${address}/api/photos`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(photo),
  });
const photos = JSON.parse(readFileSync("demo/photos.json", "utf8"));
await page.goto(address);
await page.waitForTimeout(3500);

const frames = [];
const lens = await page.context().newCDPSession(page);
lens.on("Page.screencastFrame", ({ data, metadata, sessionId }) => {
  const file = join(folder, `${frames.length}.jpg`);
  writeFileSync(file, Buffer.from(data, "base64"));
  frames.push({ file, at: metadata.timestamp });
  void lens.send("Page.screencastFrameAck", { sessionId });
});
await lens.send("Page.startScreencast", { format: "jpeg", quality: 92 });
const wait = (time) => page.waitForTimeout(time);
for (const { picture, ...photo } of photos) {
  await share({ ...photo, image_path: join(process.cwd(), "demo", picture) });
  await wait(330);
}
await wait(3600);
await page.mouse.move(640, 400);
await page.keyboard.press("ArrowRight");
await wait(1700);
await page.keyboard.press("Escape");
await wait(1200);
await page.click("[data-do=tidy]");
await wait(2300);
await page.screenshot({ path: "docs/tidy.jpg", type: "jpeg", quality: 88 });
await page.click("[data-do=toss]");
await wait(2200);
await page.click("[data-do=agents]");
await wait(1100);
const report = (agent, message, progress, state) =>
  fetch(`${address}/api/agents`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ agent, message, progress, state }),
  });
await report("Mabel", "Four more icons, now for the menu.", 75);
await wait(700);
await report("Pico", "The table is in. Now the shadows.", 55);
await wait(700);
await report("Juniper", "The new checkout works.", 100, "done");
await wait(1500);
await page.screenshot({ path: "docs/agents.jpg", type: "jpeg", quality: 88 });
await lens.send("Page.stopScreencast");

// The albums are only two pictures, a film of them would be too large.
for (const [index, name] of ["Mabel", "Otis", "Mabel", "Pico"].entries())
  for (const { picture, message, job } of photos.slice(
    index * 2,
    index * 2 + 5,
  ))
    await share({
      agent: name,
      job,
      message,
      image_path: join(process.cwd(), "demo", picture),
    });
await page.keyboard.press("Escape");
await page.keyboard.press("b");
await wait(5000);
await page.mouse.move(5, 5);
await page.screenshot({ path: "docs/shelf.jpg", type: "jpeg", quality: 88 });
await page.keyboard.press("ArrowRight");
await page.keyboard.press("Enter");
await wait(3500);
await page.keyboard.press("ArrowRight");
await wait(2500);
await page.screenshot({ path: "docs/album.jpg", type: "jpeg", quality: 88 });
await browser.close();

const list = frames
  .map(({ file, at }, index) => {
    const next = frames[index + 1]?.at ?? at + 0.05;
    return `file '${file}'\nduration ${(next - at).toFixed(4)}`;
  })
  .join("\n");
writeFileSync(join(folder, "list.txt"), list);
execFileSync("ffmpeg", [
  ...["-v", "error", "-y", "-f", "concat", "-safe", "0"],
  ...["-i", join(folder, "list.txt"), "-vf"],
  "fps=14,scale=720:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle",
  "docs/rain.gif",
]);
rmSync(folder, { recursive: true });
