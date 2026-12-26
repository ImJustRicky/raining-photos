import assert from "node:assert/strict";
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { setTimeout as pause } from "node:timers/promises";

const home = mkdtempSync(join(tmpdir(), "raining-photos-"));
process.env["RAINING_PHOTOS_HOME"] = join(home, "data");
const { openStore } = await import("./store.ts");
const { folderFor, watchFolder, watchFolders } = await import("./watch.ts");
const { mentions } = await import("./found.ts");

/** Every picture is a little different, as real ones are. */
let count = 0;
const png = () =>
  Buffer.concat([
    Buffer.from("89504e470d0a1a0a0000000d49484452", "hex"),
    Buffer.from([count++]),
  ]);
const store = openStore();
const root = join(home, "Agent pictures");
mkdirSync(join(root, "otis"), { recursive: true });
for (const name of ["old.png", "otis/old.png"])
  writeFileSync(join(root, name), png());

const stop = watchFolders(store, async (path) =>
  path.endsWith("known.png")
    ? { agent: "Juniper", job: "Shop", state: "working" }
    : null,
);
after(() => {
  stop();
  rmSync(home, { recursive: true });
});

async function until(ready: () => boolean) {
  for (let turn = 0; turn < 80 && !ready(); turn++) await pause(100);
  assert.ok(ready());
}

test("loose pictures fall, old ones stay where they are", async () => {
  watchFolder(root, true);
  await pause(1800);
  assert.equal(store.all().length, 0);
  writeFileSync(join(root, "new.png"), png());
  writeFileSync(join(root, "new.txt"), "The front page");
  writeFileSync(join(root, "known.png"), png());
  writeFileSync(join(root, "otis", "chart.png"), png());
  await until(() => store.all().length === 3);
  const by = (agent: string) =>
    store.all().find((photo) => photo.agent === agent);
  assert.equal(by("Agent pictures")?.message, "The front page");
  assert.equal(by("Juniper")?.job, "Shop");
  assert.ok(by("Otis"));
  const working = store.agents().map(({ name }) => name);
  assert.deepEqual(working.sort(), ["Juniper", "Otis"]);
});

test("a whole heap does not all fall at once", async () => {
  const before = store.all().length;
  for (let turn = 0; turn < 30; turn++) {
    const path = join(root, `heap ${turn}.png`);
    writeFileSync(path, png());
    utimesSync(path, 1000 + turn, 1000 + turn);
  }
  await until(() => store.all().length >= before + 12);
  await pause(3200);
  assert.ok(store.all().length <= before + 24);
});

test("a folder is taken as it is typed", async () => {
  assert.equal(await folderFor("~"), homedir());
  assert.equal(await folderFor(join(home, "shots")), join(home, "shots"));
  await assert.rejects(folderFor("shots"));
  await assert.rejects(folderFor(join(home, "no", "such", "place")));
});

test("only the whole path says who made a picture", () => {
  const path = "/work/My shots/a.png";
  assert.ok(mentions(`shoot "/work/My shots/a.png"`, path));
  assert.ok(mentions("shoot /work/My\\ shots/a.png", path));
  assert.ok(mentions("shoot ~/a.png", join(homedir(), "a.png")));
  assert.ok(!mentions("shoot a.png", path));
  assert.ok(!mentions("shoot /old/work/My shots/a.png", path));
});
