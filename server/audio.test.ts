import assert from "node:assert/strict";
import { test, after } from "node:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { makeApp } from "./app.ts";
import { glass } from "./sounds.ts";
import { openStore } from "./store.ts";
const home = mkdtempSync(join(tmpdir(), "tapes-"));
const store = openStore(home);
const app = makeApp(store),
  address = await app.listen(0);
after(() => {
  app.close();
  rmSync(home, { recursive: true });
});
const wav = glass(240);
const post = (body: object) =>
  fetch(address + "/api/photos", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ agent: "Bee", ...body }),
  });
test("contents determine type, old notes and tapes survive reopening", async () => {
  const note = store.add({ agent: "Bee", message: "Hello" });
  const path = join(home, "image.png");
  writeFileSync(path, wav);
  const r = await post({ image_path: path, message: "Glass" });
  assert.equal(r.status, 201);
  const p = await r.json();
  assert.equal(p.tape.kind, "wav");
  assert.equal(p.tape.duration, 16);
  assert.equal(p.tape.title, "Glass");
  const reopened = openStore(home);
  assert.deepEqual(
    reopened.all().find((x) => x.id === note.id),
    note,
  );
  assert.deepEqual(
    reopened.all().find((x) => x.id === p.id),
    p,
  );
  reopened.putAway();
  assert.ok(reopened.album().some((x) => x.id === p.id));
  reopened.putAway(p.id);
  assert.ok(!reopened.album().some((x) => x.id === p.id));
});
test("WAVE INFO text is bounded and kept as text", async () => {
  function chunk(name: string, bytes: Buffer) {
    const header = Buffer.alloc(8);
    header.write(name);
    header.writeUInt32LE(bytes.length, 4);
    return Buffer.concat([header, bytes, Buffer.alloc(bytes.length % 2)]);
  }
  const info = chunk(
    "LIST",
    Buffer.concat([
      Buffer.from("INFO"),
      chunk("INAM", Buffer.from("<Glass>\0")),
      chunk("IART", Buffer.from("A".repeat(400) + "\0")),
      chunk("IPRD", Buffer.from("Day\0")),
    ]),
  );
  const tagged = Buffer.concat([wav.subarray(0, 36), info, wav.subarray(36)]);
  tagged.writeUInt32LE(tagged.length - 8, 4);
  const { tape } = await (
    await post({ audio_base64: tagged.toString("base64") })
  ).json();
  assert.equal(tape.title, "<Glass>");
  assert.equal(tape.album, "Day");
  assert.equal(tape.artist.length, 160);
});
test("junk, truncated audio and oversized input are refused", async () => {
  for (const text of ["ID3", "RIFF....WAVE", "OggS", "fLaC"])
    assert.equal(
      (await post({ audio_base64: Buffer.from(text).toString("base64") }))
        .status,
      400,
    );
  await assert.rejects(
    store.receive({ agent: "Bee", image: Buffer.alloc(25 * 1024 * 1024 + 1) }),
    /25 MB/,
  );
});
test("single ranges, suffixes, HEAD, invalid ranges and unknown ids", async () => {
  const { id } = await store.receive({ agent: "Bee", image: wav });
  const path = address + "/api/pictures/" + id;
  const get = (range: string) => fetch(path, { headers: { range } });
  for (const [range, start, end] of [
    ["bytes=0-1", 0, 1],
    ["bytes=-12", wav.length - 12, wav.length - 1],
    ["bytes=100-", 100, wav.length - 1],
  ] as const) {
    const r = await get(range);
    assert.equal(r.status, 206);
    assert.equal(r.headers.get("content-type"), "audio/wav");
    assert.equal(
      r.headers.get("content-range"),
      `bytes ${start}-${end}/${wav.length}`,
    );
    assert.deepEqual(
      Buffer.from(await r.arrayBuffer()),
      wav.subarray(start, end + 1),
    );
  }
  for (const r of [
    "bytes=10-5",
    "bytes=-0",
    "bytes=99999999-",
    "bytes=0-1,3-4",
  ])
    assert.equal((await get(r)).status, 416);
  assert.equal(
    (await fetch(path, { method: "HEAD" })).headers.get("accept-ranges"),
    "bytes",
  );
  assert.equal(
    (await fetch(address + "/api/pictures/..%2Fphotos.json")).status,
    404,
  );
});

test("the audio field also works over MCP", async () => {
  const { Client } = await import("@modelcontextprotocol/sdk/client/index.js");
  const { StreamableHTTPClientTransport } =
    await import("@modelcontextprotocol/sdk/client/streamableHttp.js");
  const client = new Client({ name: "test", version: "1" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(address + "/mcp")),
  );
  try {
    const path = join(home, "glass.wav");
    writeFileSync(path, wav);
    const result = await client.callTool({
      name: "share_progress",
      arguments: { agent: "Demo", audio_path: path },
    });
    assert.ok(!result.isError);
    assert.equal(store.all().at(-1)?.tape?.title, "glass");
  } finally {
    await client.close();
  }
});
